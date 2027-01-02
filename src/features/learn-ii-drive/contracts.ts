import { z } from "zod";
import { clientEvents, persistedStates } from "./lesson-machine";

export const coachVoiceSchema = z.enum(["male", "female"]);
export type CoachVoice = z.infer<typeof coachVoiceSchema>;

export const coachMessageSchema = z.object({
  id: z.string(),
  role: z.enum(["student", "coach"]),
  text: z.string(),
  via: z.enum(["voice", "text", "system", "live"]),
  createdAt: z.string(),
});

/** Saved at the start of a student message that came with a photo; the photo itself is never stored. */
export const photoMarker = "[Photo] ";

/** The coach a student talks to: the academy's coach, or one the student made (picture, name and voice). */
export const coachProfileSchema = z.object({
  name: z.string(),
  title: z.string(),
  photo: z.string(),
  photoAlt: z.string(),
  /** True until the academy supplies an approved coach photograph (academy coach only). */
  placeholderPhoto: z.boolean(),
  /** The student's own coach, rather than the academy's. */
  custom: z.boolean(),
  /** The voice the student picked; null means the academy coach's configured voice. */
  voice: coachVoiceSchema.nullable(),
  /** The ready-made library coach in use, if any. */
  preset: z.string().nullable(),
  /**
   * Whether live calls can show this coach as lip-synced video. "off" means it was never set up (no
   * provider, or a picture saved before the student agreed to it), so calls use the still picture.
   */
  avatar: z.object({
    status: z.enum(["off", "creating", "ready", "failed"]),
    /** When creation started, to show how long it is taking. */
    startedAt: z.string().nullable(),
    /** How long creation took, once ready. */
    seconds: z.number().nullable(),
    /** Written for the student: why it failed. */
    message: z.string().nullable(),
  }),
});
export type CoachProfile = z.infer<typeof coachProfileSchema>;
/** Must be accepted when a student uploads a picture for their coach. */
export const coachPictureConsentVersion = "coach-picture-v2";
/** Sent instead of a photo when the student picks a coach from the library. */
export const libraryCoachField = "preset";
export const maxCoachNameLength = 40;

export const syncStatusSchema = z.enum(["synced", "pending", "failed", "not_configured"]);

export const sessionSnapshotSchema = z.object({
  id: z.uuid(),
  scenarioId: z.string(),
  attempt: z.number().int().positive(),
  state: z.enum(persistedStates),
  decision: z.object({
    choiceId: z.string(),
    outcome: z.enum(["safer", "risky"]),
    decidedAt: z.string(),
  }).nullable(),
  explanation: z.object({
    text: z.string(),
    /** "ai" is a personalized coach explanation; "lesson" is the approved scenario text used when the AI is unavailable. */
    source: z.enum(["ai", "lesson"]),
  }).nullable(),
  /** The student's tries in the practice step, oldest first. Outcomes come from the scenario configuration. */
  practice: z.array(z.object({ choiceId: z.string(), outcome: z.enum(["safer", "risky"]), at: z.string() })),
  /** The student's own one-sentence plan, written on the summary step; the coach reflects it, nothing grades it. */
  plan: z.object({ text: z.string(), reflectionId: z.string().nullable() }).nullable(),
  messages: z.array(coachMessageSchema),
  completion: z.object({ completedAt: z.string(), sync: syncStatusSchema }).nullable(),
});

export type SessionSnapshot = z.infer<typeof sessionSnapshotSchema>;
export type CoachMessage = z.infer<typeof coachMessageSchema>;
export type SyncStatus = z.infer<typeof syncStatusSchema>;

export const eventRequestSchema = z.object({ type: z.enum(clientEvents) }).strict();
export const decisionRequestSchema = z.object({ choiceId: z.string().regex(/^[a-z0-9-]{1,40}$/) }).strict();
export const textTurnRequestSchema = z.object({ text: z.string().trim().min(1).max(800) }).strict();
/** Speech for a saved coach message, or for the scripted coach cue of the student's current step (resolved on the server). */
export const speechRequestSchema = z.union([
  z.object({ messageId: z.uuid() }).strict(),
  z.object({ cueId: z.string().regex(/^[\w:.-]{1,60}$/) }).strict(),
]);
export const preferencesSchema = z.object({ autoVoice: z.boolean() }).strict();
export const planRequestSchema = z.object({ text: z.string().trim().min(3).max(400) }).strict();

export const coachTurnResponseSchema = z.object({
  session: sessionSnapshotSchema,
  studentMessageId: z.uuid(),
  coachMessageId: z.uuid().nullable(),
  /** Set when the transcript was saved but the coach could not answer; the student may retry. */
  coachError: z.string().nullable(),
});

export const planResponseSchema = z.object({
  session: sessionSnapshotSchema,
  coachMessageId: z.uuid().nullable(),
  /** Set when the plan was saved but the coach could not reflect on it; the student may retry. */
  coachError: z.string().nullable(),
});

export const liveStartSchema = z.object({ sdp: z.string().min(20).max(16_384).startsWith("v=0") }).strict();
export const liveStartResponseSchema = z.object({ sdp: z.string(), lease: z.uuid(), expiresAt: z.number() });
export const liveTurnSchema = z.object({
  lease: z.uuid(),
  /** The provider's conversation item id; with the lease it makes saving a turn idempotent. */
  itemId: z.string().regex(/^[\w-]{1,64}$/),
  role: z.enum(["student", "coach"]),
  text: z.string().trim().min(1).max(2000),
}).strict();
export const liveTurnResponseSchema = z.object({ session: sessionSnapshotSchema });
export const liveLeaseSchema = z.object({ lease: z.uuid() }).strict();
export const liveContextResponseSchema = z.object({
  instructions: z.string(),
  /** One line telling the coach to react to a step change by voice; null when the step needs no reaction. */
  announce: z.string().nullable(),
});
export const liveAvatarResponseSchema = z.object({ sessionToken: z.string().min(1) });
export const livePhotoResponseSchema = z.object({ image: z.string().startsWith("data:image/jpeg;base64,") });

export class LessonRequestError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

const errorSchema = z.object({ error: z.string(), code: z.string().optional() });

const failureFrom = (status: number, data: unknown) => {
  const parsed = errorSchema.safeParse(data);
  return new LessonRequestError(
    status,
    parsed.success ? parsed.data.error : "Something went wrong. Please try again.",
    parsed.success ? parsed.data.code : undefined,
  );
};

const offline = () => new LessonRequestError(0, "You appear to be offline. Check your connection and try again.", "network");

/** Browser-side JSON request helper: server messages are already written for students. */
export async function lessonRequest<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { ...init, cache: "no-store" });
  } catch {
    throw offline();
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) throw failureFrom(response.status, data);
  return schema.parse(data);
}

const streamEvent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("delta"), text: z.string() }),
  z.object({ type: z.literal("done"), result: z.unknown() }),
  z.object({ type: z.literal("error"), status: z.number(), error: z.string(), code: z.string().optional() }),
]);

/**
 * Like `lessonRequest`, for an answer the server writes as it goes (newline-delimited JSON): `onDelta` gets each
 * piece of text as it arrives and the promise resolves with the final result. A server that answers with plain
 * JSON instead is handled too.
 */
export async function lessonStream<T>(path: string, schema: z.ZodType<T>, init: RequestInit, onDelta: (text: string) => void): Promise<T> {
  let response: Response;
  try {
    const headers = new Headers(init.headers);
    headers.set("Accept", "application/x-ndjson");
    response = await fetch(path, { ...init, headers, cache: "no-store" });
  } catch {
    throw offline();
  }
  if (!response.ok || !response.body || !(response.headers.get("content-type") ?? "").includes("ndjson")) {
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) throw failureFrom(response.status, data);
    return schema.parse(data);
  }
  let result: T | undefined;
  const handle = (line: string) => {
    if (!line.trim()) return;
    const event = streamEvent.parse(JSON.parse(line));
    if (event.type === "delta") onDelta(event.text);
    else if (event.type === "done") result = schema.parse(event.result);
    else throw new LessonRequestError(event.status, event.error, event.code);
  };
  try {
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let pending = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      pending += value;
      const lines = pending.split("\n");
      pending = lines.pop() ?? "";
      lines.forEach(handle);
    }
    handle(pending);
  } catch (failure) {
    if (failure instanceof LessonRequestError) throw failure;
    throw offline();
  }
  if (result === undefined) throw offline();
  return result;
}

export function postJson(body: unknown): RequestInit {
  return { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}
