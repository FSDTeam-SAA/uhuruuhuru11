import { z } from "zod";
import { liveKitOrigin } from "../livekit-origin";
import { envValue } from "./config";

const provider = "https://api.liveavatar.com";
export const liveDurationSeconds = 180;
const uuid = z.uuid();

export function avatarCreationEnabled() {
  return process.env.LIVEAVATAR_ENABLE_CREATION === "true" && Boolean(envValue("LIVEAVATAR_API_KEY"));
}

/** Each lesson has its own LiveAvatar context, e.g. LIVEAVATAR_ROAD_RAGE_CONTEXT_ID. */
function contextId(scenarioId: string) {
  return uuid.safeParse(envValue(`LIVEAVATAR_${scenarioId.toUpperCase().replaceAll("-", "_")}_CONTEXT_ID`)).data;
}

export function liveEnabled(scenarioId: string) {
  return process.env.LIVEAVATAR_ENABLE_VOICE === "true" &&
    Boolean(envValue("LIVEAVATAR_API_KEY") && liveKitOrigin() && contextId(scenarioId)) &&
    uuid.safeParse(envValue("LIVEAVATAR_OPENAI_SECRET_ID")).success;
}

export class AvatarServiceError extends Error {
  constructor(public providerStatus: number) {
    super("LiveAvatar could not complete the request.");
  }
}

async function api(path: string, init?: RequestInit, scopedToken?: string) {
  const key = envValue("LIVEAVATAR_API_KEY");
  if (!key) throw new AvatarServiceError(503);
  const headers = new Headers(init?.headers);
  headers.set("Accept", "application/json");
  if (scopedToken) headers.set("Authorization", `Bearer ${scopedToken}`);
  else headers.set("X-API-KEY", key);
  const response = await fetch(`${provider}${path}`, {
    ...init, headers, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new AvatarServiceError(response.status);
  return response;
}

function read<T>(schema: z.ZodType<T>, response: Response) {
  return response.json().then((data) => z.object({ code: z.literal(100), data: schema }).parse(data).data);
}

function json(body: unknown): RequestInit {
  return { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

const avatarIdSchema = z.object({ id: uuid });
const avatarSchema = avatarIdSchema.extend({
  status: z.enum(["ACTIVE", "INIT", "DEPLOYING", "FAILED", "DEACTIVATED", "DELETED"]),
  is_expired: z.boolean(),
});

export async function submitAvatar(photo: Blob) {
  const form = new FormData();
  form.set("file", photo, "coach.jpg");
  form.set("resolution", "720");
  const result = await read(avatarIdSchema, await api("/v1-alpha/avatars/image", { method: "POST", body: form }));
  return result.id;
}

export async function avatarStatus(id: string) {
  const result = await read(avatarSchema, await api(`/v1/avatars/${uuid.parse(id)}`));
  if (result.id !== id) throw new Error("Unexpected avatar identity.");
  if (result.is_expired || ["FAILED", "DEACTIVATED", "DELETED"].includes(result.status)) return "failed";
  return result.status === "ACTIVE" ? "ready" : "processing";
}

export async function deleteAvatar(id: string) {
  try {
    await read(z.null(), await api(`/v1/avatars/${uuid.parse(id)}`, { method: "DELETE" }));
  } catch (error) {
    if (!(error instanceof AvatarServiceError && error.providerStatus === 404)) throw error;
  }
}

export async function issueLiveToken(avatarId: string, voice: "male" | "female", scenarioId: string) {
  return read(z.object({ session_id: uuid, session_token: z.string().min(1) }), await api("/v1/sessions/token", json({
    mode: "LITE",
    avatar_id: uuid.parse(avatarId),
    is_sandbox: process.env.LIVEAVATAR_SANDBOX !== "false",
    max_session_duration: liveDurationSeconds,
    openai_realtime_config: {
      secret_id: uuid.parse(envValue("LIVEAVATAR_OPENAI_SECRET_ID")),
      context_id: uuid.parse(contextId(scenarioId)),
      model: "gpt-realtime",
      voice: voice === "male" ? "onyx" : "shimmer",
    },
  })));
}

export async function connectLiveSession(session: Awaited<ReturnType<typeof issueLiveToken>>) {
  const value = await read(z.object({
    session_id: uuid, livekit_url: z.url(), livekit_client_token: z.string().min(1),
    max_session_duration: z.number().positive(),
  }), await api("/v1/sessions/start", { method: "POST" }, session.session_token));
  if (value.session_id !== session.session_id || new URL(value.livekit_url).origin !== liveKitOrigin()) {
    throw new Error("Unexpected LiveAvatar session transport.");
  }
  return {
    url: value.livekit_url,
    token: value.livekit_client_token,
    expiresAt: Date.now() + Math.min(value.max_session_duration, liveDurationSeconds) * 1000,
  };
}

export async function stopLiveSession(id: string) {
  try {
    await read(z.null(), await api("/v1/sessions/stop", json({ session_id: uuid.parse(id), reason: "USER_CLOSED" })));
  } catch (error) {
    if (!(error instanceof AvatarServiceError && error.providerStatus === 404)) throw error;
  }
}
