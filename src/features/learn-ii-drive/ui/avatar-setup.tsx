"use client";

import Image from "next/image";
import { ImagePlus } from "lucide-react";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { coachConsentVersion, coachVoiceSchema } from "../avatar-contracts";
import { PhotoError, preparePhoto } from "./prepare-photo";

export function AvatarSetup({ onCreate }: { onCreate: (form: FormData) => Promise<void> }) {
  const [photo, setPhoto] = useState<{ blob: Blob; url: string }>();
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  async function selectPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setError("");
    setConsent(false);
    try {
      const blob = await preparePhoto(file);
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch (failure) {
      setPhoto(undefined);
      setError(failure instanceof PhotoError ? failure.message : "This photo could not be opened. Choose another one.");
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!photo || !consent || busy) return;
    const data = new FormData(event.currentTarget);
    data.set("photo", photo.blob, "coach.jpg");
    data.set("consent", coachConsentVersion);
    setBusy(true);
    setError("");
    try {
      await onCreate(data);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not create your coach.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} aria-busy={busy} className="panel grid gap-5 p-5">
      <div className="grid gap-3">
        {photo && (
          <div className="relative h-64 overflow-hidden rounded-xl border bg-background">
            <Image unoptimized fill src={photo.url} alt="Selected coach photo" className="object-contain" />
          </div>
        )}
        <label className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border border-input px-4 text-sm font-semibold focus-within:outline-2 focus-within:outline-ring">
          <ImagePlus aria-hidden="true" className="size-4" />
          {photo ? "Change photo" : "Choose a photo"}
          <input type="file" accept="image/*" onChange={selectPhoto} disabled={busy} className="sr-only" />
        </label>
        <p className="text-sm text-muted-foreground">One person, facing the camera. The photo is cropped to fit the video frame.</p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="coach-name">Coach name</Label>
        <Input id="coach-name" name="name" required maxLength={60} disabled={busy} className="min-h-12" />
      </div>
      <fieldset disabled={busy}>
        <legend className="mb-2 text-sm font-medium">Coach voice</legend>
        <div className="grid grid-cols-2 gap-3">
          {coachVoiceSchema.options.map((voice) => (
            <label key={voice} className="flex min-h-12 items-center gap-2 rounded-lg border border-input px-3 text-sm capitalize has-checked:border-primary">
              <input type="radio" name="voice" value={voice} required className="size-4 accent-primary" />
              {voice}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex items-start gap-3 rounded-lg border p-3 text-sm leading-relaxed">
        <input type="checkbox" checked={consent} disabled={busy} onChange={(event) => setConsent(event.currentTarget.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" />
        <span>I am authorized to use this photo and consent to sending it to LiveAvatar to create my AI coach.</span>
      </label>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="min-h-12" disabled={!photo || !consent || busy}>{busy ? "Sending photo…" : "Create my coach"}</Button>
    </form>
  );
}
