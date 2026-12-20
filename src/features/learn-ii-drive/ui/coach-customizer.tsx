"use client";

import { Check, ImagePlus, LoaderCircle, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { coachVoiceSchema } from "../avatar-contracts";
import {
  coachPictureConsentVersion, coachProfileSchema, lessonRequest, LessonRequestError, maxCoachNameLength, type CoachProfile,
} from "../contracts";
import { normalizePhoto, PhotoError } from "./prepare-photo";

type Voice = (typeof coachVoiceSchema.options)[number];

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
 * Lets the student make the coach their own: a picture, a name and a male or female voice. The
 * voice is used for spoken replies and live calls. The picture is converted on the device, cropped
 * square on the server and stored only to show the coach.
 */
export function CoachCustomizer({ coach, voiceEnabled, onChange, onAuthError, children }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(coach.custom ? coach.name : "");
  const [voice, setVoice] = useState<Voice | null>(coach.voice);
  const [picture, setPicture] = useState<{ blob: Blob; url: string } | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<"picture" | "save" | "reset" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const samples = useVoiceSamples();
  const nameId = useId();

  useEffect(() => () => { if (picture) URL.revokeObjectURL(picture.url); }, [picture]);

  function reset(next: CoachProfile) {
    setName(next.custom ? next.name : "");
    setVoice(next.voice);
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
      const { blob } = await normalizePhoto(file, { maxSide: 1600, quality: 0.9 });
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

  const hasPicture = picture !== null || coach.custom;
  const trimmed = name.trim();
  const ready = trimmed.length > 0 && voice !== null && hasPicture && (picture === null || consent) && busy === null;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!ready || !voice) return;
    samples.stop();
    const form = new FormData();
    form.set("name", trimmed);
    form.set("voice", voice);
    if (picture) {
      form.set("photo", picture.blob, "coach.jpg");
      form.set("consent", coachPictureConsentVersion);
    }
    setBusy("save");
    setError(null);
    try {
      const saved = await lessonRequest("/api/drive/coach-profile", coachProfileSchema, { method: "PUT", body: form });
      onChange(saved);
      setOpen(false);
    } catch (failure) {
      fail(failure);
    } finally {
      setBusy(null);
    }
  }

  async function switchToAcademyCoach() {
    if (!window.confirm(`Remove ${coach.name} and go back to the academy coach? Your coach's picture will be deleted.`)) return;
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

  const preview = picture?.url ?? (coach.custom ? coach.photo : null);

  return (
    <Dialog open={open} onOpenChange={toggle}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-md">
        <form onSubmit={save} className="grid gap-5" aria-busy={busy !== null}>
          <DialogHeader>
            <DialogTitle>{coach.custom ? "Your coach" : "Create your own coach"}</DialogTitle>
            <DialogDescription>Choose a picture, a name and a voice. Your coach uses this voice for spoken replies and live calls.</DialogDescription>
          </DialogHeader>

          <div className="flex items-center gap-4">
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
              <p className="text-xs text-muted-foreground">Any photo or image (iPhone photos too). It&apos;s cropped to a circle around the face.</p>
            </div>
          </div>

          {picture && (
            <label className="flex items-start gap-3 rounded-lg border border-border p-3 text-sm leading-relaxed">
              <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.currentTarget.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" />
              <span>I&apos;m allowed to use this picture (for example my own photo, or an image I have the rights to). It&apos;s stored only to show my coach and deleted if I remove the coach.</span>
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
          {!hasPicture && <p className="-mt-2 text-xs text-muted-foreground">Choose a picture, a name and a voice to create your coach.</p>}
        </form>
      </DialogContent>
    </Dialog>
  );
}
