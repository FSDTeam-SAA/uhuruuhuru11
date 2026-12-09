import { z } from "zod";
import { voiceEnabled } from "@/features/learn-ii-drive/voice-config";
import { readJson } from "@/features/learn-ii-drive/server/access";
import { DriveError, driveJson, driveRequest } from "@/features/learn-ii-drive/server/http";
import { endLive } from "@/features/learn-ii-drive/server/live-session";
import { beginVoice } from "@/features/learn-ii-drive/server/openai-voice";

const offerSchema = z.object({
  offer: z.string().min(10).max(48_000).startsWith("v=0").refine((offer) => !/^m=video\b/m.test(offer)),
  voice: z.enum(["marin", "cedar"]),
  mode: z.enum(["message", "voice"]).default("voice"),
}).strict();

export function POST(request: Request) {
  return driveRequest(request, { enrollment: true }, async ({ owner }) => {
    if (!voiceEnabled()) throw new DriveError(503, "Voice coaching is unavailable.");
    const input = offerSchema.safeParse(await readJson(request, 65_536).catch(() => undefined));
    if (!input.success) throw new DriveError(400, "Invalid audio connection request.");
    return driveJson(await beginVoice(owner, input.data.offer, input.data.voice, input.data.mode), 201);
  });
}

export function DELETE(request: Request) {
  return driveRequest(request, {}, async ({ owner }) => {
    const input = z.object({ lease: z.uuid() }).strict().safeParse(await readJson(request).catch(() => undefined));
    if (!input.success) throw new DriveError(400, "Invalid coaching call.");
    await endLive(owner, input.data.lease);
    return driveJson(null);
  });
}
