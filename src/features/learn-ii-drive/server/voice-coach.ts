import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { coachLibrary, libraryCoach } from "../coach-library";
import { coachPictureConsentVersion, coachVoiceSchema, libraryCoachField, maxCoachNameLength, type CoachProfile, type CoachVoice } from "../contracts";
import { readBody } from "./access";
import { anamConfigured, AnamError, avatarErrors, createAvatar, deleteAvatar, findAvatarByName, type AvatarErrorKind } from "./anam";
import { academySpeechVoice, coachProfile, speechStyle } from "./coach-config";
import { aiModels } from "./config";
import { DriveError } from "./http";
import { maxImageBytes, prepareCoachPicture } from "./images";
import { synthesize } from "./openai";
import { allowAction, batch, query, queryOne } from "./store";

/**
 * Each choice uses one provider voice for spoken replies and live calls alike, so the coach
 * sounds the same everywhere. Both are documented for text-to-speech and Realtime, and were
 * checked against the configured models.
 */
export const coachVoices: Record<CoachVoice, string> = { male: "cedar", female: "marin" };

/** Everything about a stored coach except the picture, which is large and only needed when shown. */
export const coachColumns = "name, voice, updated_at, preset, avatar_id, avatar_state, avatar_error, avatar_job, avatar_started_at, avatar_seconds";

const row = z.object({
  name: z.string(),
  voice: coachVoiceSchema,
  updatedAt: z.string(),
  preset: z.string().nullable(),
  avatarId: z.string().nullable(),
  avatarState: z.enum(["creating", "ready", "failed"]).nullable(),
  avatarError: z.enum(avatarErrors).nullable(),
  avatarJob: z.string().nullable(),
  avatarStartedAt: z.string().nullable(),
  avatarSeconds: z.number().nullable(),
});

const formSchema = z.object({
  name: z.string().trim().min(1).max(maxCoachNameLength).regex(/^[^\p{Cc}<>]+$/u),
  voice: coachVoiceSchema,
});

export type StoredCoach = z.infer<typeof row>;

const day = 24 * 3600_000;
/** The server function that creates an avatar is stopped after five minutes; past that, nothing is still working on it. */
const creationTimeoutMs = 5 * 60_000;

const stillByVoice = "Your coach still talks with you by voice.";
const avatarMessages: Record<AvatarErrorKind, string> = {
  face: `We couldn't find one clear face in that photo. Try a sharp, front-facing photo with only one person in it. ${stillByVoice}`,
  rejected: `That photo couldn't be used for an animated coach. Choose a different photo of one adult. ${stillByVoice}`,
  limit: `No more animated coaches can be made right now. Choose a ready-made coach, or contact the academy. ${stillByVoice}`,
  busy: `The animation service is busy. Choose your photo again in a few minutes. ${stillByVoice}`,
  error: `We couldn't animate your coach this time. Choose your photo again to retry. ${stillByVoice}`,
};

export function parseStoredCoach(found: Record<string, unknown>): StoredCoach {
  return row.parse(found);
}

async function storedCoach(owner: string) {
  const found = await queryOne(`SELECT ${coachColumns} FROM drive_voice_coaches WHERE owner = $1`, [owner]);
  return found ? parseStoredCoach(found) : null;
}

/** The coach this student talks to: their own if they made one, otherwise the academy's. */
export async function coachFor(owner: string): Promise<CoachProfile> {
  return profileOf(await storedCoach(owner));
}

function avatarOf(own: StoredCoach): CoachProfile["avatar"] {
  const none = { startedAt: null, seconds: null, message: null };
  if (!anamConfigured()) return { status: "off", ...none };
  if (libraryCoach(own.preset)) return { status: "ready", ...none };
  if (!own.avatarState) return { status: "off", ...none };
  return {
    status: own.avatarState,
    startedAt: own.avatarStartedAt,
    seconds: own.avatarSeconds,
    message: own.avatarState === "failed" ? avatarMessages[own.avatarError ?? "error"] : null,
  };
}

/** The same profile from a coach row that a request has already loaded (no extra lookup). */
export function profileOf(own: StoredCoach | null): CoachProfile {
  if (!own) return coachProfile();
  // The version in the URL changes with every save, so browsers can cache each picture for good.
  const version = createHash("sha256").update(own.updatedAt).digest("hex").slice(0, 12);
  const library = libraryCoach(own.preset);
  return {
    name: own.name,
    title: "Your AI driving coach",
    photo: library?.photo ?? `/api/drive/coach-profile/photo?v=${version}`,
    photoAlt: `${own.name}, your driving coach`,
    placeholderPhoto: false,
    custom: true,
    voice: own.voice,
    preset: library?.id ?? null,
    avatar: avatarOf(own),
  };
}

/** The provider avatar to show in this student's live calls, or null when there is only a still picture. */
export function avatarIdOf(own: StoredCoach | null) {
  if (profileOf(own).avatar.status !== "ready") return null;
  if (!own) return coachLibrary[0].avatarId;
  return libraryCoach(own.preset)?.avatarId ?? own.avatarId;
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
  const found = await queryOne("SELECT photo FROM drive_voice_coaches WHERE owner = $1 AND photo <> ''", [owner]);
  return found ? Buffer.from(z.string().parse(found.photo), "base64") : null;
}

/** Queues the student's current likeness for erasure at the provider; runs in the same transaction as the change. */
const queueErasure = (owner: string) => ({
  text: `INSERT INTO drive_avatar_deletions (avatar_id, requested_at)
    SELECT avatar_id, $2::text FROM drive_voice_coaches WHERE owner = $1 AND avatar_id IS NOT NULL ON CONFLICT DO NOTHING`,
  params: [owner, new Date().toISOString()],
});

/**
 * Erases queued likenesses at the provider. One that fails stays queued and is tried again after the
 * next coach change by any student, so an outage never leaves a removed photo behind unnoticed.
 */
export async function eraseQueuedAvatars() {
  if (!anamConfigured()) return;
  for (const { avatarId } of await query("SELECT avatar_id FROM drive_avatar_deletions ORDER BY requested_at LIMIT 5")) {
    try {
      await deleteAvatar(String(avatarId));
      await query("DELETE FROM drive_avatar_deletions WHERE avatar_id = $1", [avatarId]);
    } catch {
      console.warn("A removed coach could not be erased at the provider yet; it stays queued.");
    }
  }
}

async function finishAvatar(owner: string, job: string, startedAt: number, avatarId: string) {
  const kept = await queryOne(`
    UPDATE drive_voice_coaches SET avatar_state = 'ready', avatar_id = $3, avatar_error = NULL, avatar_seconds = $4
    WHERE owner = $1 AND avatar_job = $2 RETURNING owner
  `, [owner, job, avatarId, Math.max(1, Math.round((Date.now() - startedAt) / 1000))]);
  if (kept) return;
  // The student replaced or removed the coach while it was being made.
  await query("INSERT INTO drive_avatar_deletions (avatar_id, requested_at) VALUES ($1, $2) ON CONFLICT DO NOTHING", [avatarId, new Date().toISOString()]);
  await eraseQueuedAvatars();
}

async function failAvatar(owner: string, job: string, kind: AvatarErrorKind) {
  await query("UPDATE drive_voice_coaches SET avatar_state = 'failed', avatar_error = $3 WHERE owner = $1 AND avatar_job = $2 AND avatar_state = 'creating'", [owner, job, kind]);
}

async function makeAvatar(owner: string, job: string, startedAt: number, photo: Buffer) {
  let avatarId: string | null;
  try {
    avatarId = await createAvatar(photo, job);
  } catch (error) {
    if (error instanceof AnamError && error.status > 0) return failAvatar(owner, job, error.kind);
    // No clear answer (a timeout, say): the provider may hold the photo, so look for it before giving up.
    // If it isn't there yet the coach stays "creating", and coachStatus looks once more later.
    avatarId = await findAvatarByName(job).catch(() => null);
  }
  if (avatarId) await finishAvatar(owner, job, startedAt, avatarId);
}

/** The coach as it is now. A creation that nobody is working on any more is looked up once, then given up. */
export async function coachStatus(owner: string) {
  const own = await storedCoach(owner);
  const startedAt = Date.parse(own?.avatarStartedAt ?? "");
  if (own?.avatarState !== "creating" || !own.avatarJob || !anamConfigured() || Date.now() - startedAt < creationTimeoutMs) return profileOf(own);
  const found = await findAvatarByName(own.avatarJob).catch(() => null);
  if (found) await finishAvatar(owner, own.avatarJob, startedAt, found);
  else await failAvatar(owner, own.avatarJob, "error");
  return coachFor(owner);
}

/**
 * Creates or updates the student's coach from a multipart form: `name`, `voice` and, the first time,
 * either a library coach (`preset`) or a `photo` with `consent`. Leaving both out keeps the current
 * look. The coach is saved at once; animating a photo takes longer, so it is handed to `later`, which
 * keeps running after the response (the student can close the page).
 */
export async function saveVoiceCoach(request: Request, owner: string, later: (task: () => Promise<void>) => void) {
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
  const { name, voice } = fields.data;
  const now = new Date().toISOString();

  const photo = form.get("photo");
  const preset = form.get(libraryCoachField);
  if (photo instanceof Blob) {
    // A likeness is stored, and sent to be animated, only with the student's confirmation that they may use it.
    if (form.get("consent") !== coachPictureConsentVersion) throw new DriveError(400, "Confirm that you're allowed to use this picture.", "consent-required");
    const { picture, full } = await prepareCoachPicture(photo);
    const animate = anamConfigured();
    // Creations are capped by the provider's plan, so one student cannot use up everyone's. Refused before
    // anything is changed, so the coach the student already has keeps working.
    if (animate && !(await allowAction("avatar-create", owner, 5, day) && await allowAction("avatar-create", "all", 40, day))) {
      throw new DriveError(429, "No more photos can be animated today. Your current coach hasn't changed. Try again tomorrow, or choose a ready-made coach.", "rate-limited");
    }
    const job = `learner-${randomUUID()}`;
    const state = animate ? "creating" : null;
    await batch([queueErasure(owner), {
      text: `
        INSERT INTO drive_voice_coaches (owner, name, voice, photo, consent_version, consent_at, updated_at, avatar_state, avatar_job, avatar_started_at)
        VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8, $6)
        ON CONFLICT (owner) DO UPDATE SET name = EXCLUDED.name, voice = EXCLUDED.voice, photo = EXCLUDED.photo, preset = NULL,
          consent_version = EXCLUDED.consent_version, consent_at = EXCLUDED.consent_at, updated_at = EXCLUDED.updated_at,
          avatar_id = NULL, avatar_state = EXCLUDED.avatar_state, avatar_error = NULL, avatar_job = EXCLUDED.avatar_job,
          avatar_started_at = EXCLUDED.avatar_started_at, avatar_seconds = NULL
      `,
      params: [owner, name, voice, picture.toString("base64"), coachPictureConsentVersion, now, state, job],
    }]);
    later(async () => {
      if (state === "creating") await makeAvatar(owner, job, Date.parse(now), full);
      await eraseQueuedAvatars();
    });
  } else if (preset !== null) {
    const library = typeof preset === "string" ? libraryCoach(preset) : undefined;
    if (!library) throw new DriveError(400, "Choose a coach from the library.", "invalid-request");
    // No likeness of a real student is involved, so there is no picture and nothing to consent to.
    await batch([queueErasure(owner), {
      text: `
        INSERT INTO drive_voice_coaches (owner, name, voice, photo, consent_version, consent_at, updated_at, preset) VALUES ($1, $2, $3, '', 'library', $4, $4, $5)
        ON CONFLICT (owner) DO UPDATE SET name = EXCLUDED.name, voice = EXCLUDED.voice, photo = '', preset = EXCLUDED.preset,
          consent_version = EXCLUDED.consent_version, consent_at = EXCLUDED.consent_at, updated_at = EXCLUDED.updated_at,
          avatar_id = NULL, avatar_state = NULL, avatar_error = NULL, avatar_job = NULL, avatar_started_at = NULL, avatar_seconds = NULL
      `,
      params: [owner, name, voice, now, library.id],
    }]);
    later(eraseQueuedAvatars);
  } else {
    const saved = await queryOne("UPDATE drive_voice_coaches SET name = $2, voice = $3, updated_at = $4 WHERE owner = $1 RETURNING owner", [owner, name, voice, now]);
    if (!saved) throw new DriveError(400, "Choose a picture for your coach.", "photo-required");
  }
  return coachFor(owner);
}

/** Deletes the student's coach, its picture and its animated version; the academy coach takes over. Safe to repeat. */
export async function removeVoiceCoach(owner: string, later: (task: () => Promise<void>) => void) {
  await batch([queueErasure(owner), { text: "DELETE FROM drive_voice_coaches WHERE owner = $1", params: [owner] }]);
  later(eraseQueuedAvatars);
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
