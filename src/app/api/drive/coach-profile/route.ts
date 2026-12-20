import { driveJson, driveRequest } from "@/features/learn-ii-drive/server/http";
import { removeVoiceCoach, saveVoiceCoach } from "@/features/learn-ii-drive/server/voice-coach";

/** Creates or updates the student's own coach (multipart: name, voice, and photo + consent). */
export function PUT(request: Request) {
  return driveRequest(request, { enrollment: true }, async ({ owner }) => driveJson(await saveVoiceCoach(request, owner)));
}

/** Removes the student's coach and its picture. No enrollment check: a student can always delete their own picture. */
export function DELETE(request: Request) {
  return driveRequest(request, {}, async ({ owner }) => driveJson(await removeVoiceCoach(owner)));
}
