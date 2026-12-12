import { z } from "zod";

export const coachVoiceSchema = z.enum(["male", "female"]);
export const coachConsentVersion = "liveavatar-photo-v1";
export const maxPhotoBytes = 4 * 1024 * 1024;

export const avatarViewSchema = z.object({
  name: z.string(),
  voice: coachVoiceSchema,
  status: z.enum(["processing", "ready", "failed", "unavailable", "needs-review", "deleting"]),
});
export type AvatarView = z.infer<typeof avatarViewSchema>;

export const liveConnectionSchema = z.object({
  lease: z.uuid(),
  url: z.string().min(1),
  token: z.string().min(1),
  expiresAt: z.number(),
});

export const liveStartSchema = z.object({ scenarioId: z.string().regex(/^[a-z0-9-]{1,40}$/) }).strict();
export const liveEndSchema = z.object({ lease: z.uuid() }).strict();
