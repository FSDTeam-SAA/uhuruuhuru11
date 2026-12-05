import Image from "next/image";
import { ArrowRight, ImagePlus, Info, UserRound } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { coachConsentVersion } from "./contracts";
import {
  photoPreviewAccept,
  photoPreviewHint,
  validatePreviewPhoto,
} from "./photo-preview";

export function CoachSetup({ onPractice, onCreate }: {
  onPractice?: () => void;
  onCreate?: (form: FormData) => Promise<void>;
}) {
  const [preview, setPreview] = useState<{ url: string; file: File }>();
  const [photoError, setPhotoError] = useState<string>();
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const previewUrl = useRef<string>(null);
  const selection = useRef(0);

  useEffect(() => {
    return () => {
      selection.current += 1;
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    };
  }, []);

  function clearPhoto() {
    selection.current += 1;
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = null;
    setPreview(undefined);
    setPhotoError(undefined);
    setConsent(false);
  }

  async function selectPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    event.currentTarget.value = "";
    clearPhoto();
    const request = selection.current;
    try {
      const error = await validatePreviewPhoto(file);
      if (request !== selection.current) return;
      if (error) {
        setPhotoError(error);
        return;
      }

      const url = URL.createObjectURL(file);
      previewUrl.current = url;
      setPreview({ url, file });
    } catch {
      if (request === selection.current) {
        setPhotoError("This photo could not be opened. Choose another file.");
      }
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!onCreate || !consent || !preview || busy) return;
    const data = new FormData(event.currentTarget);
    data.set("photo", preview.file);
    data.set("consent", coachConsentVersion);
    setBusy(true);
    setSubmitError("");
    try {
      await onCreate(data);
      clearPhoto();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Could not create your coach.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1 tabIndex={-1} className="text-3xl font-bold tracking-tight sm:text-4xl">
        Create Your AI Coach
      </h1>
      <p className="mt-3 max-w-xl text-muted-foreground">
        Choose an authorized photo, a coach name, and a voice for practice.
      </p>

      <form onSubmit={submit} aria-busy={busy} className="mt-7 grid items-start gap-5 min-[850px]:grid-cols-2">
        <Card className="gap-4 p-4 sm:p-6">
          <div className="relative grid min-h-52 place-items-center overflow-hidden rounded-xl border bg-background">
            {preview ? (
              <Image
                unoptimized
                src={preview.url}
                alt="Selected coach photo preview"
                fill
                className="object-contain"
                onError={() => {
                  if (previewUrl.current !== preview.url) return;
                  clearPhoto();
                  setPhotoError("This photo could not be opened. Choose another file.");
                }}
              />
            ) : (
              <div className="grid justify-items-center gap-3 px-4 py-8 text-center">
                <span className="grid size-14 place-items-center rounded-full border bg-card text-primary">
                  <UserRound aria-hidden="true" />
                </span>
                <p className="text-sm text-muted-foreground">Photo preview</p>
              </div>
            )}
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <label className="relative inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border border-input bg-background px-4 text-sm font-medium hover:bg-accent focus-within:outline-2 focus-within:outline-offset-3 focus-within:outline-ring">
              <ImagePlus aria-hidden="true" className="size-4" />
              {preview ? "Change photo" : "Choose photo"}
              <input
                type="file"
                accept={photoPreviewAccept}
                onChange={selectPhoto}
                disabled={busy}
                aria-describedby={photoError ? "photo-help photo-error" : "photo-help"}
                aria-invalid={Boolean(photoError)}
                className="sr-only"
              />
            </label>
            {preview && (
              <Button type="button" variant="ghost" className="min-h-12" onClick={clearPhoto} disabled={busy}>
                Remove photo
              </Button>
            )}
          </div>
          <p id="photo-help" className="text-sm text-muted-foreground">
            {photoPreviewHint} {onCreate ? "Use a 16:9 or 9:16 photo with one person and a short side of at least 1080 pixels." : "Your preview stays in this tab."}
          </p>
          {preview && <p className="break-all text-sm" role="status">{preview.file.name}</p>}
          {photoError && (
            <p id="photo-error" role="alert" className="text-sm text-destructive">
              {photoError}
            </p>
          )}
        </Card>

        <Card className="gap-5 p-4 sm:p-6">
          <div className="grid gap-2">
            <Label htmlFor="coach-name">Coach name</Label>
            <Input id="coach-name" name="name" required disabled={busy} placeholder="Enter a name" maxLength={60} className="min-h-12 border-input" />
          </div>
          <fieldset disabled={busy}>
            <legend className="mb-2 text-sm font-medium">Coach voice</legend>
            <div className="grid grid-cols-2 gap-3">
              {["Male", "Female"].map((voice) => (
                <label key={voice} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border border-input bg-background px-3 text-sm has-checked:border-primary has-checked:bg-accent">
                  <input type="radio" name="voice" value={voice.toLowerCase()} required className="size-4 shrink-0 accent-primary" />
                  {voice}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border px-3 py-3 text-sm leading-relaxed">
            <input
              type="checkbox"
              className="mt-0.5 size-5 shrink-0 accent-primary"
              checked={consent}
              disabled={busy}
              onChange={(event) => setConsent(event.currentTarget.checked)}
            />
            <span>I confirm I am authorized to use this photo and consent to {onCreate ? "sending it to LiveAvatar to create my AI coach" : "using it to create my AI coach"}.</span>
          </label>
          {!onCreate && (
            <div id="coach-availability" className="flex items-start gap-2 text-sm text-muted-foreground">
              <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
              <p>Live coach creation is currently unavailable.</p>
            </div>
          )}
          {submitError && <p role="alert" className="text-sm text-destructive">{submitError}</p>}
          <Button type="submit" className="min-h-12 w-full" aria-describedby={onCreate ? undefined : "coach-availability"} disabled={!onCreate || !consent || !preview || busy}>
            {busy ? "Submitting photo…" : "Create My Coach"}
          </Button>
          {onPractice && (
            <Button type="button" variant="ghost" className="min-h-12 w-full whitespace-normal" onClick={onPractice}>
              Try the Road Rage sample <ArrowRight aria-hidden="true" />
            </Button>
          )}
        </Card>
      </form>
    </>
  );
}
