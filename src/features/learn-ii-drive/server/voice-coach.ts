import { createHash } from "node:crypto";
import { z } from "zod";
import { coachVoiceSchema } from "../avatar-contracts";
import { coachPictureConsentVersion, maxCoachNameLength, type CoachProfile } from "../contracts";
import { readBody } from "./access";
import { academySpeechVoice, coachProfile, speechStyle } from "./coach-config";
import { aiModels } from "./config";
import { DriveError } from "./http";
import { maxImageBytes, prepareCoachPicture } from "./images";
import { synthesize } from "./openai";
import { allowAction, query, queryOne } from "./store";

export type CoachVoice = z.infer<typeof coachVoiceSchema>;

/**
 * Each choice uses one provider voice for spoken replies and live calls alike, so the coach
 * sounds the same everywhere. Both are documented for text-to-speech and Realtime, and were
 * checked against the configured models.
 */
export const coachVoices: Record<CoachVoice, string> = { male: "cedar", female: "marin" };

const row = z.object({
  name: z.string(),
  voice: coachVoiceSchema,
  updatedAt: z.string(),
});

const formSchema = z.object({
  name: z.string().trim().min(1).max(maxCoachNameLength).regex(/^[^\p{Cc}<>]+$/u),
  voice: coachVoiceSchema,
});

export type StoredCoach = z.infer<typeof row>;

export function parseStoredCoach(found: Record<string, unknown>): StoredCoach {
  return row.parse(found);
}

async function storedCoach(owner: string) {
  const found = await queryOne("SELECT name, voice, updated_at FROM drive_voice_coaches WHERE owner = $1", [owner]);
  return found ? parseStoredCoach(found) : null;
}

/** The coach this student talks to: their own if they made one, otherwise the academy's. */
export async function coachFor(owner: string): Promise<CoachProfile> {
  return profileOf(await storedCoach(owner));
}

/** The same profile from a coach row that a request has already loaded (no extra lookup). */
export function profileOf(own: StoredCoach | null): CoachProfile {
  if (!own) return coachProfile();
  // The version in the URL changes with every save, so browsers can cache each picture for good.
  const version = createHash("sha256").update(own.updatedAt).digest("hex").slice(0, 12);
  return {
    name: own.name,
    title: "Your AI driving coach",
    photo: `/api/drive/coach-profile/photo?v=${version}`,
    photoAlt: `${own.name}, your driving coach`,
    placeholderPhoto: false,
    custom: true,
    voice: own.voice,
  };
}

/** The provider voices for this student's coach. */
export async function voicesFor(owner: string) {
  return voicesOf(await storedCoach(owner));
}

export function voicesOf(own: StoredCoach | null) {
  return own
    ? { speech: coachVoices[own.voice], realtime: coachVoices[own.voice] }
    : { speech: academySpeechVoice(), realtime: aiModels.realtimeVoice() };
}

export async function coachPicture(owner: string) {
  const found = await queryOne("SELECT photo FROM drive_voice_coaches WHERE owner = $1", [owner]);
  return found ? Buffer.from(z.string().parse(found.photo), "base64") : null;
}

/**
 * Creates or updates the student's coach from a multipart form: `name`, `voice` and, required the
 * first time, a `photo` with `consent`. Leaving the photo out keeps the current picture.
 */
export async function saveVoiceCoach(request: Request, owner: string) {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.startsWith("multipart/form-data;")) throw new DriveError(400, "Use the coach form to save your coach.", "invalid-request");
  if (!(await allowAction("voice-coach-save", owner, 20, 3600_000))) throw new DriveError(429, "You've changed your coach many times. Try again later.");
  let form: FormData;
  try {
    const body = await readBody(request, maxImageBytes + 16_384);
    form = await new Response(new Uint8Array(body), { headers: { "Content-Type": contentType } }).formData();
  } catch {
    throw new DriveError(413, "That picture is too large. Try a smaller one or a screenshot.", "upload-too-large");
  }
  const fields = formSchema.safeParse({ name: form.get("name"), voice: form.get("voice") });
  if (!fields.success) throw new DriveError(400, `Give your coach a name (up to ${maxCoachNameLength} characters) and choose a voice.`, "invalid-request");

  const photo = form.get("photo");
  let picture: string | null = null;
  if (photo instanceof Blob) {
    // A likeness is stored only with the student's confirmation that they may use it.
    if (form.get("consent") !== coachPictureConsentVersion) throw new DriveError(400, "Confirm that you're allowed to use this picture.", "consent-required");
    picture = (await prepareCoachPicture(photo)).toString("base64");
  }
  const now = new Date().toISOString();
  const { name, voice } = fields.data;
  const saved = picture
    ? await queryOne(`
        INSERT INTO drive_voice_coaches (owner, name, voice, photo, consent_version, consent_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $6)
        ON CONFLICT (owner) DO UPDATE SET name = EXCLUDED.name, voice = EXCLUDED.voice, photo = EXCLUDED.photo,
          consent_version = EXCLUDED.consent_version, consent_at = EXCLUDED.consent_at, updated_at = EXCLUDED.updated_at
        RETURNING owner
      `, [owner, name, voice, picture, coachPictureConsentVersion, now])
    : await queryOne("UPDATE drive_voice_coaches SET name = $2, voice = $3, updated_at = $4 WHERE owner = $1 RETURNING owner", [owner, name, voice, now]);
  if (!saved) throw new DriveError(400, "Choose a picture for your coach.", "photo-required");
  return coachFor(owner);
}

/** Deletes the student's coach and its picture; the academy coach takes over. Safe to repeat. */
export async function removeVoiceCoach(owner: string) {
  await query("DELETE FROM drive_voice_coaches WHERE owner = $1", [owner]);
  return coachProfile();
}

const samples = new Map<CoachVoice, Promise<ArrayBuffer>>();

/**
 * A short sample of each voice, so students can hear it before choosing. The text is fixed, so
 * one sample per voice is made once per server instance.
 */
export async function voiceSample(owner: string, voice: CoachVoice) {
  if (!(await allowAction("voice-sample", owner, 30, 10 * 60_000))) throw new DriveError(429, "Please wait a moment before playing another sample.");
  let sample = samples.get(voice);
  if (!sample) {
    sample = synthesize("Hi! I'm your driving coach. Whenever you're ready, I'm here to help you stay calm and safe on the road.", coachVoices[voice], speechStyle)
      .then((response) => response.arrayBuffer());
    samples.set(voice, sample);
    // A failed sample must not stay cached.
    sample.catch(() => samples.delete(voice));
  }
  try {
    return await sample;
  } catch {
    throw new DriveError(502, "The voice sample couldn't be played. Try again.", "audio-failed");
  }
}
