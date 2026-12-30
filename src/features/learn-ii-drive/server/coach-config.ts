import { coachLibrary } from "../coach-library";
import type { CoachProfile } from "../contracts";
import { anamConfigured } from "./anam";
import { envValue } from "./config";

export type { CoachProfile };

const localPath = /^\/[\w\-/.]+\.(?:png|jpe?g|webp|avif|svg)$/i;

/**
 * The academy's coach, shown unless a student made their own (see voice-coach.ts). Until an approved
 * photo is configured, the first library coach stands in, which can also be animated.
 */
export function coachProfile(): CoachProfile {
  const configuredPhoto = envValue("COACH_PHOTO_PATH");
  const approvedPhoto = configuredPhoto && localPath.test(configuredPhoto) ? configuredPhoto : null;
  const standIn = approvedPhoto ? null : coachLibrary[0];
  const name = envValue("COACH_DISPLAY_NAME")?.slice(0, 40) ?? "Coach Jordan";
  return {
    name,
    title: "Your AI driving coach",
    photo: approvedPhoto ?? coachLibrary[0].photo,
    photoAlt: `Photo of ${name}, your driving coach`,
    placeholderPhoto: !approvedPhoto,
    custom: false,
    voice: null,
    preset: standIn?.id ?? null,
    avatar: { status: standIn && anamConfigured() ? "ready" : "off", startedAt: null, seconds: null, message: null },
  };
}

export const speechStyle = "Speak like a calm, warm, encouraging driving instructor. Clear, steady pace. Never sound rushed or judgmental.";

/** The academy coach's text-to-speech voice; voice names come from the provider's documented list. */
export function academySpeechVoice() {
  return envValue("OPENAI_TTS_VOICE") ?? "coral";
}
