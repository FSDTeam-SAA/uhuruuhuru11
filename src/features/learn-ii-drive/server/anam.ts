import { z } from "zod";
import { envValue } from "./config";

/** Anam turns a photo into a live, lip-synced coach. The permanent key is only used here, on the server. */
const provider = "https://api.anam.ai/v1";
const avatarModel = "cara-4.1-express";
/** Matches the live call, so an abandoned video session cannot outlast it. Smaller plans end it sooner. */
const maxSessionSeconds = 600;
const tokenSeconds = 120;
const busyRetryMs = 5_000;

export function anamConfigured() {
  return Boolean(envValue("ANAM_API_KEY"));
}

/** Why a photo could not become a live coach; the wording for students is in voice-coach.ts. */
export const avatarErrors = ["face", "rejected", "limit", "busy", "error"] as const;
export type AvatarErrorKind = (typeof avatarErrors)[number];

export class AnamError extends Error {
  constructor(public kind: AvatarErrorKind, public status = 0) {
    super("Anam could not complete the request.");
  }
}

const failureKinds: Record<string, AvatarErrorKind> = {
  image_unprocessable: "face",
  moderation_blocked: "rejected",
  outpaint_content_blocked: "rejected",
  monthly_avatar_limit_reached: "limit",
  moderation_rate_limited: "busy",
  CREATION_BUSY: "busy",
};
const failureSchema = z.object({ code: z.string() });

async function api(path: string, init: RequestInit = {}, timeoutMs = 20_000) {
  const key = envValue("ANAM_API_KEY");
  if (!key) throw new AnamError("error", 503);
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${key}`);
  let response: Response;
  try {
    response = await fetch(`${provider}${path}`, { ...init, headers, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    throw new AnamError("error");
  }
  if (response.ok) return response;
  const code = failureSchema.safeParse(await response.json().catch(() => null)).data?.code;
  // The status and code are safe to log; the message can quote what was sent.
  console.warn("Anam request failed", { path: path.split("?")[0].replace(/[0-9a-f-]{36}/i, ":id"), status: response.status, code });
  throw new AnamError((code && failureKinds[code]) || "error", response.status);
}

const avatarSchema = z.object({ id: z.uuid(), displayName: z.string() });

/** `name` is a random reference: neither the student's nor the coach's name is sent to Anam. */
export async function createAvatar(photo: Buffer, name: string) {
  for (let attempt = 0; ; attempt += 1) {
    const form = new FormData();
    form.set("displayName", name);
    form.set("avatarModel", avatarModel);
    form.set("imageFile", new Blob([new Uint8Array(photo)], { type: "image/jpeg" }), "coach.jpg");
    try {
      return avatarSchema.parse(await (await api("/avatars", { method: "POST", body: form }, 200_000)).json()).id;
    } catch (error) {
      if (!(error instanceof AnamError)) throw new AnamError("error");
      if (error.kind !== "busy" || attempt >= 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, busyRetryMs));
    }
  }
}

/** Finds an avatar whose creation finished without us hearing back (for example after a timeout). */
export async function findAvatarByName(name: string) {
  const response = await api(`/avatars?perPage=10&search=${encodeURIComponent(name)}`);
  const { data } = z.object({ data: z.array(avatarSchema) }).parse(await response.json());
  return data.find((avatar) => avatar.displayName === name)?.id ?? null;
}

/** A hard delete also erases the photo Anam stored. Deleting twice is fine. */
export async function deleteAvatar(id: string) {
  try {
    await api(`/avatars/${z.uuid().parse(id)}?hard=true`, { method: "DELETE" });
  } catch (error) {
    if (!(error instanceof AnamError && error.status === 404)) throw error;
  }
}

/**
 * A short-lived token for one live video session with one avatar. The browser sends the coach's voice
 * and gets lip-synced video back; Anam never hears the student and keeps no recording or transcript.
 */
export async function issueAvatarToken(avatarId: string) {
  const response = await api("/auth/session-token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      expiresInSeconds: tokenSeconds,
      // The SDK may retry a failed start up to three times, and each try counts.
      maxSessions: 3,
      personaConfig: { avatarId, avatarModel, enableAudioPassthrough: true, maxSessionLengthSeconds: maxSessionSeconds },
      sessionOptions: { dataRetention: { recording: false, transcripts: false } },
    }),
  });
  return z.object({ sessionToken: z.string().min(1) }).parse(await response.json()).sessionToken;
}
