import { z } from "zod";
import { coachVoiceSchema } from "@/features/learn-ii-drive/avatar-contracts";
import { voiceEnabled } from "@/features/learn-ii-drive/server/config";
import { DriveError, driveRequest } from "@/features/learn-ii-drive/server/http";
import { parseJson } from "@/features/learn-ii-drive/server/routes";
import { voiceSample } from "@/features/learn-ii-drive/server/voice-coach";

/** A short spoken sample of a coach voice, so the student can hear it before choosing. */
export function POST(request: Request) {
  return driveRequest(request, { enrollment: true }, async ({ owner }) => {
    if (!voiceEnabled()) throw new DriveError(503, "Voice samples aren't available right now.", "voice-unavailable");
    const { voice } = await parseJson(request, z.object({ voice: coachVoiceSchema }).strict());
    return new Response(await voiceSample(owner, voice), { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, no-store" } });
  });
}
