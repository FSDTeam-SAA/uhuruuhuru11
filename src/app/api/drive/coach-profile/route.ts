import { after } from "next/server";
import { driveJson, driveRequest } from "@/features/learn-ii-drive/server/http";
import { coachStatus, removeVoiceCoach, saveVoiceCoach } from "@/features/learn-ii-drive/server/voice-coach";

/** Animating a photo continues after the response and can take a few minutes. */
export const maxDuration = 300;

/** The student's coach; polled while a photo is being animated. */
export function GET(request: Request) {
  return driveRequest(request, {}, async ({ owner }) => driveJson(await coachStatus(owner)));
}

/** Creates or updates the student's own coach (multipart: name, voice, and preset or photo + consent). */
export function PUT(request: Request) {
  return driveRequest(request, { enrollment: true }, async ({ owner }) => driveJson(await saveVoiceCoach(request, owner, after)));
}

/** Removes the student's coach and its picture. No enrollment check: a student can always delete their own picture. */
export function DELETE(request: Request) {
  return driveRequest(request, {}, async ({ owner }) => driveJson(await removeVoiceCoach(owner, after)));
}
