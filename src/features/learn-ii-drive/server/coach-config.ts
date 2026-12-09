import { envValue } from "./config";

export type CoachProfile = {
  name: string;
  title: string;
  photo: string;
  photoAlt: string;
  /** True until the academy supplies an approved coach photograph. */
  placeholderPhoto: boolean;
};

const placeholderPhoto = "/coach/coach-placeholder.svg";
const localPath = /^\/[\w\-/.]+\.(?:png|jpe?g|webp|avif|svg)$/i;

/**
 * The designated coach is configured by the academy, not uploaded by students.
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
  };
}

/** Text-to-speech voice and delivery style; voice names come from the provider's documented list. */
export function coachVoice() {
  return {
    voice: envValue("OPENAI_TTS_VOICE") ?? "coral",
    style: "Speak like a calm, warm, encouraging driving instructor. Clear, steady pace. Never sound rushed or judgmental.",
  };
}
