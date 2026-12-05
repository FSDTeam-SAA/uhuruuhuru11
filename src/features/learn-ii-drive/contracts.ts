import { z } from "zod";

export const coachVoiceSchema = z.enum(["male", "female"]);
export const coachConsentVersion = "liveavatar-photo-v1";

export const coachViewSchema = z.object({
  name: z.string(),
  voice: coachVoiceSchema,
  status: z.enum(["processing", "ready", "failed", "unavailable", "needs-review", "deleting"]),
});
export type CoachView = z.infer<typeof coachViewSchema>;

export const connectionSchema = z.object({
  lease: z.uuid(),
  url: z.string().min(1),
  token: z.string().min(1),
  expiresAt: z.number(),
});

export const decisionResponseSchema = z.object({
  safe: z.boolean(),
  chosen: z.string(),
  takeaway: z.string(),
});

export async function requestDrive<T>(path: string, schema: z.ZodType<T>, options?: RequestInit): Promise<T> {
  const response = await fetch(path, { ...options, cache: "no-store" });
  const data: unknown = await response.json();
  if (!response.ok) {
    const parsed = z.object({ error: z.string() }).safeParse(data);
    throw new Error(parsed.success ? parsed.data.error : "Something went wrong. Try again.");
  }
  return schema.parse(data);
}
