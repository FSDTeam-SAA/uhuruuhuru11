import type { CoachProfile } from "../contracts";
import { envValue } from "./config";

export type { CoachProfile };

const placeholderPhoto = "/coach/coach-placeholder.svg";
const localPath = /^\/[\w\-/.]+\.(?:png|jpe?g|webp|avif|svg)$/i;

/**
 * The academy's coach, shown unless a student made their own (see voice-coach.ts).
 * Replace the placeholder name and photo through environment variables once approved.
 */
export function coachProfile(): CoachProfile {
  const configuredPhoto = envValue("COACH_PHOTO_PATH");
  const photo = configuredPhoto && localPath.test(configuredPhoto) ? configuredPhoto : placeholderPhoto;
  const name = envValue("COACH_DISPLAY_NAME")?.slice(0, 40) ?? "Coach Jordan";
  return {
    name,
    title: "Your AI driving coach",
    photo,
    photoAlt: photo === placeholderPhoto ? "Coach photo placeholder" : `Photo of ${name}, your driving coach`,
    placeholderPhoto: photo === placeholderPhoto,
    custom: false,
    voice: null,
  };
}

export const speechStyle = "Speak like a calm, warm, encouraging driving instructor. Clear, steady pace. Never sound rushed or judgmental.";

/** The academy coach's text-to-speech voice; voice names come from the provider's documented list. */
export function academySpeechVoice() {
  return envValue("OPENAI_TTS_VOICE") ?? "coral";
}
