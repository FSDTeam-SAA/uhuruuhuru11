import { z } from "zod";
import { coachVoiceSchema } from "./avatar-contracts";
import { clientEvents, persistedStates } from "./lesson-machine";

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
});
export type CoachProfile = z.infer<typeof coachProfileSchema>;
/** Must be accepted when a student uploads a picture for their coach. */
export const coachPictureConsentVersion = "coach-picture-v1";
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
  messages: z.array(coachMessageSchema),
  completion: z.object({ completedAt: z.string(), sync: syncStatusSchema }).nullable(),
});

export type SessionSnapshot = z.infer<typeof sessionSnapshotSchema>;
export type CoachMessage = z.infer<typeof coachMessageSchema>;
export type SyncStatus = z.infer<typeof syncStatusSchema>;

export const eventRequestSchema = z.object({ type: z.enum(clientEvents) }).strict();
export const decisionRequestSchema = z.object({ choiceId: z.string().regex(/^[a-z0-9-]{1,40}$/) }).strict();
export const textTurnRequestSchema = z.object({ text: z.string().trim().min(1).max(800) }).strict();
export const speechRequestSchema = z.object({ messageId: z.uuid() }).strict();

export const coachTurnResponseSchema = z.object({
  session: sessionSnapshotSchema,
  studentMessageId: z.uuid(),
  coachMessageId: z.uuid().nullable(),
  /** Set when the transcript was saved but the coach could not answer; the student may retry. */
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
export const liveContextResponseSchema = z.object({ instructions: z.string() });
export const livePhotoResponseSchema = z.object({ image: z.string().startsWith("data:image/jpeg;base64,") });

export class LessonRequestError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

const errorSchema = z.object({ error: z.string(), code: z.string().optional() });

/** Browser-side JSON request helper: server messages are already written for students. */
export async function lessonRequest<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { ...init, cache: "no-store" });
  } catch {
    throw new LessonRequestError(0, "You appear to be offline. Check your connection and try again.", "network");
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const parsed = errorSchema.safeParse(data);
    throw new LessonRequestError(
      response.status,
      parsed.success ? parsed.data.error : "Something went wrong. Please try again.",
      parsed.success ? parsed.data.code : undefined,
    );
  }
  return schema.parse(data);
}

export function postJson(body: unknown): RequestInit {
  return { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}
