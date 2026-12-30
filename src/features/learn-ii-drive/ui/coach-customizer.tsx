"use client";

import Image from "next/image";
import { Check, ImagePlus, LoaderCircle, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { coachLibrary, libraryCoach } from "../coach-library";
import {
  coachPictureConsentVersion, coachProfileSchema, coachVoiceSchema, lessonRequest, LessonRequestError, libraryCoachField, maxCoachNameLength,
  type CoachProfile, type CoachVoice,
} from "../contracts";
import { AvatarProgress } from "./avatar-progress";
import { normalizePhoto, PhotoError } from "./prepare-photo";

type Voice = CoachVoice;
/** Where the coach's look comes from. */
type Source = "library" | "photo";

const sources: Record<Source, string> = { library: "Choose a coach", photo: "Use my photo" };

const voiceLabels: Record<Voice, { title: string; text: string }> = {
  male: { title: "Male voice", text: "Deep, calm and steady" },
  female: { title: "Female voice", text: "Warm, clear and friendly" },
};

type Props = {
  coach: CoachProfile;
  /** Spoken samples need the voice service; choosing still works without it. */
  voiceEnabled: boolean;
  onChange: (coach: CoachProfile) => void;
  onAuthError: (error: LessonRequestError) => void;
  /** The element that opens the dialog. */
  children: ReactNode;
};

/** Plays one voice sample at a time; stopping or closing the dialog silences it. */
function useVoiceSamples() {
  const player = useRef<HTMLAudioElement | null>(null);
  const cache = useRef(new Map<Voice, string>());
  const [state, setState] = useState<{ voice: Voice; status: "loading" | "playing" } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const stop = () => {
    player.current?.pause();
    setState(null);
  };

  useEffect(() => {
    const urls = cache.current;
    return () => {
      player.current?.pause();
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  async function play(voice: Voice) {
    if (state?.voice === voice) return stop();
    player.current?.pause();
    player.current ??= new Audio();
    const audio = player.current;
    // Start playback inside the tap so Safari allows it; the source follows once it has loaded.
    void audio.play().catch(() => undefined);
    setFailed(null);
    setState({ voice, status: "loading" });
    try {
      let url = cache.current.get(voice);
      if (!url) {
        const response = await fetch("/api/drive/coach-profile/voice-sample", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ voice }), cache: "no-store",
        });
        if (!response.ok || !(response.headers.get("content-type") ?? "").startsWith("audio/")) throw new Error("sample");
        url = URL.createObjectURL(await response.blob());
        cache.current.set(voice, url);
      }
      audio.src = url;
      audio.onended = () => setState(null);
      await audio.play();
      setState({ voice, status: "playing" });
    } catch {
      setState(null);
      setFailed("The voice sample couldn't be played. You can still choose this voice.");
    }
  }

  return { state, failed, play, stop };
}

/**
 * Lets the student make the coach their own: a ready-made coach or their own photo, a name and a male
 * or female voice. The voice is used for spoken replies and live calls. A photo is converted on the
 * device and becomes an animated coach in the background, so the dialog stays open to show progress.
 */
export function CoachCustomizer({ coach, voiceEnabled, onChange, onAuthError, children }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(coach.custom ? coach.name : "");
  const [voice, setVoice] = useState<Voice | null>(coach.voice);
  const [source, setSource] = useState<Source>(coach.custom && !coach.preset ? "photo" : "library");
  const [preset, setPreset] = useState(coach.custom ? coach.preset : null);
  const [picture, setPicture] = useState<{ blob: Blob; url: string } | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<"picture" | "save" | "reset" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const samples = useVoiceSamples();
  const nameId = useId();
  /** The student's own photo from an earlier visit. */
  const ownPhoto = coach.custom && !coach.preset ? coach.photo : null;

  useEffect(() => () => { if (picture) URL.revokeObjectURL(picture.url); }, [picture]);

  function reset(next: CoachProfile) {
    setName(next.custom ? next.name : "");
    setVoice(next.voice);
    setSource(next.custom && !next.preset ? "photo" : "library");
    setPreset(next.custom ? next.preset : null);
    setPicture(null);
    setConsent(false);
    setError(null);
  }

  function toggle(next: boolean) {
    if (!next) samples.stop();
    if (next) reset(coach);
    setOpen(next);
  }

  async function choosePicture(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setBusy("picture");
    setError(null);
    try {
      const { blob } = await normalizePhoto(file, { maxSide: 2048, quality: 0.9 });
      setPicture({ blob, url: URL.createObjectURL(blob) });
      setConsent(false);
    } catch (failure) {
      setError(failure instanceof PhotoError ? failure.message : "We couldn't open that picture. Try another one.");
    } finally {
      setBusy(null);
    }
  }

  function fail(failure: unknown) {
    if (failure instanceof LessonRequestError && (failure.status === 401 || failure.code === "not-enrolled")) {
      setOpen(false);
      onAuthError(failure);
      return;
    }
    setError(failure instanceof Error ? failure.message : "Something went wrong. Try again.");
  }

  function chooseLibraryCoach(id: string) {
    const chosen = libraryCoach(id);
    if (!chosen) return;
    const previous = libraryCoach(preset);
    setPreset(id);
    setVoice(chosen.voice);
    // Suggest the coach's own name, but never replace one the student typed.
    if (!name.trim() || name === previous?.name) setName(chosen.name);
  }

  const hasPicture = source === "library" ? preset !== null : picture !== null || ownPhoto !== null;
  const trimmed = name.trim();
  const ready = trimmed.length > 0 && voice !== null && hasPicture && (source === "library" || picture === null || consent) && busy === null;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!ready || !voice) return;
    samples.stop();
    const form = new FormData();
    form.set("name", trimmed);
    form.set("voice", voice);
    if (source === "library" && preset) {
      if (preset !== coach.preset || !coach.custom) form.set(libraryCoachField, preset);
    } else if (picture) {
      form.set("photo", picture.blob, "coach.jpg");
      form.set("consent", coachPictureConsentVersion);
    }
    setBusy("save");
    setError(null);
    try {
      const saved = await lessonRequest("/api/drive/coach-profile", coachProfileSchema, { method: "PUT", body: form });
      onChange(saved);
      if (saved.avatar.status === "creating" || saved.avatar.status === "failed") reset(saved);
      else setOpen(false);
    } catch (failure) {
      fail(failure);
    } finally {
      setBusy(null);
    }
  }

  async function switchToAcademyCoach() {
    if (!window.confirm(`Remove ${coach.name} and go back to the academy coach?${ownPhoto ? " Your photo and the animated coach made from it will be deleted." : ""}`)) return;
    samples.stop();
    setBusy("reset");
    setError(null);
    try {
      onChange(await lessonRequest("/api/drive/coach-profile", coachProfileSchema, { method: "DELETE" }));
      setOpen(false);
    } catch (failure) {
      fail(failure);
    } finally {
      setBusy(null);
    }
  }

  const preview = picture?.url ?? ownPhoto;

  return (
    <Dialog open={open} onOpenChange={toggle}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      {/* The dialog is placed outside the page's own container, so it needs the theme itself. */}
      <DialogContent className="drive-theme max-h-[calc(100svh-2rem)] overflow-y-auto text-foreground sm:max-w-md">
        <form onSubmit={save} className="grid gap-5" aria-busy={busy !== null}>
          <DialogHeader>
            <DialogTitle>{coach.custom ? "Your coach" : "Create your own coach"}</DialogTitle>
            <DialogDescription>Choose who you talk to, a name and a voice. Your coach uses this voice for spoken replies and live calls.</DialogDescription>
          </DialogHeader>

          {source === "photo" && !picture && <AvatarProgress coach={coach} />}

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1" role="group" aria-label="How to choose your coach">
            {(Object.keys(sources) as Source[]).map((option) => (
              <button key={option} type="button" aria-pressed={source === option} disabled={busy !== null} onClick={() => setSource(option)}
                className={cn("min-h-11 cursor-pointer rounded-lg px-2 text-sm font-semibold transition-colors", source === option ? "bg-gold text-background" : "text-muted-foreground hover:text-foreground")}>
                {sources[option]}
              </button>
            ))}
          </div>

          {source === "library" && (
            <fieldset className="grid gap-2">
              <legend className="sr-only">Ready-made coaches</legend>
              <div className="grid grid-cols-3 gap-2">
                {coachLibrary.map((option) => (
                  <label key={option.id} className={cn("relative grid cursor-pointer gap-1.5 rounded-xl border p-1.5 text-center transition-colors has-focus-visible:ring-2 has-focus-visible:ring-gold", preset === option.id ? "border-gold bg-gold/10" : "border-border")}>
                    <input type="radio" name="library-coach" value={option.id} checked={preset === option.id} onChange={() => chooseLibraryCoach(option.id)} className="sr-only" />
                    <Image src={option.photo} alt="" width={160} height={160} className="aspect-square w-full rounded-lg object-cover" />
                    <span className="text-sm font-semibold">{option.name}</span>
                    {preset === option.id && <span className="absolute right-2.5 top-2.5 grid size-6 place-items-center rounded-full bg-gold text-background"><Check aria-hidden="true" className="size-4" /></span>}
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {source === "photo" && <div className="flex items-center gap-4">
            <div className="relative grid size-24 shrink-0 place-items-center overflow-hidden rounded-full bg-surface-2 ring-2 ring-gold/50">
              {/* eslint-disable-next-line @next/next/no-img-element -- local preview or private picture */}
              {preview ? <img src={preview} alt="Your coach's picture" className="size-full object-cover" />
                : <ImagePlus aria-hidden="true" className="size-8 text-muted-foreground" />}
              {busy === "picture" && <span className="absolute inset-0 grid place-items-center bg-background/70"><LoaderCircle aria-hidden="true" className="size-6 animate-spin" /></span>}
            </div>
            <div className="grid gap-1.5">
              <input ref={fileInput} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={choosePicture} />
              <Button type="button" variant="outline" className="min-h-11 justify-self-start" disabled={busy !== null} onClick={() => fileInput.current?.click()}>
                <ImagePlus aria-hidden="true" /> {preview ? "Change picture" : "Choose a picture"}
              </Button>
              <p className="text-xs text-muted-foreground">Best result: a sharp, front-facing photo of one adult, with the whole head and shoulders in view. iPhone photos work.</p>
            </div>
          </div>}

          {source === "photo" && picture && (
            <label className="flex items-start gap-3 rounded-lg border border-border p-3 text-sm leading-relaxed">
              <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.currentTarget.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" />
              <span>The person in this photo is 18 or older, and I&apos;m that person or have their permission. I agree that the photo is sent to Anam, the service that turns it into an animated AI coach. Only I can see this coach, and the photo is deleted here and at Anam if I remove it.</span>
            </label>
          )}

          <div className="grid gap-2">
            <Label htmlFor={nameId}>Coach name</Label>
            <Input id={nameId} value={name} onChange={(event) => setName(event.target.value)} maxLength={maxCoachNameLength}
              placeholder="e.g. Coach Sam" autoComplete="off" className="min-h-12 text-base sm:text-sm" />
          </div>

          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">Voice</legend>
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
              {coachVoiceSchema.options.map((option) => {
                const selected = voice === option;
                const sample = samples.state?.voice === option ? samples.state.status : null;
                return (
                  <div key={option} className={cn("flex items-center gap-2 rounded-xl border p-2 pl-3 transition-colors", selected ? "border-gold bg-gold/10" : "border-border")}>
                    <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-2">
                      <input type="radio" name="voice" value={option} checked={selected} onChange={() => setVoice(option)} className="sr-only" />
                      <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border", selected ? "border-gold bg-gold text-background" : "border-muted-foreground")}>
                        {selected && <Check aria-hidden="true" className="size-3.5" />}
                      </span>
                      <span className="text-sm"><span className="block font-semibold">{voiceLabels[option].title}</span><span className="text-xs text-muted-foreground">{voiceLabels[option].text}</span></span>
                    </label>
                    {voiceEnabled && (
                      <Button type="button" variant="ghost" size="icon" className="size-10 shrink-0" onClick={() => void samples.play(option)}
                        aria-label={sample === "playing" ? `Stop the ${option} voice sample` : `Hear the ${option} voice`}>
                        {sample === "loading" ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : sample === "playing" ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
            {samples.failed && <p className="text-xs text-muted-foreground">{samples.failed}</p>}
          </fieldset>

          {error && <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm">{error}</p>}

          <DialogFooter className="gap-2 sm:justify-between">
            {coach.custom ? (
              <Button type="button" variant="ghost" className="min-h-11 text-muted-foreground" disabled={busy !== null} onClick={() => void switchToAcademyCoach()}>
                {busy === "reset" ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <RotateCcw aria-hidden="true" />} Use the academy coach
              </Button>
            ) : <span />}
            <Button type="submit" className="min-h-11" disabled={!ready}>
              {busy === "save" ? <><LoaderCircle aria-hidden="true" className="animate-spin" /> Saving…</> : coach.custom ? "Save changes" : "Create my coach"}
            </Button>
          </DialogFooter>
          {!hasPicture && <p className="-mt-2 text-xs text-muted-foreground">Choose {source === "library" ? "a coach" : "a photo"}, a name and a voice to continue.</p>}
        </form>
      </DialogContent>
    </Dialog>
  );
}
