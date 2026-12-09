/**
 * example.env.local ships with `__REPLACE_...__` placeholders. Treat them, and empty values,
 * as "not configured" so a copied template never makes a feature look available.
 */
export function envValue(name: string) {
  const value = process.env[name]?.trim();
  if (!value || /^__REPLACE[\w-]*__$/.test(value)) return undefined;
  return value;
}

export function openAiConfigured() {
  return Boolean(envValue("OPENAI_API_KEY"));
}

/** Text coaching needs only the AI key. */
export function coachEnabled() {
  return openAiConfigured() && process.env.DRIVE_COACH_ENABLED !== "false";
}

/** Two-way voice (speech-to-text + text-to-speech) can be switched off independently. */
export function voiceEnabled() {
  return coachEnabled() && process.env.DRIVE_VOICE_ENABLED !== "false";
}

export const aiModels = {
  coach: () => envValue("OPENAI_COACH_MODEL") ?? "gpt-4o-mini",
  transcribe: () => envValue("OPENAI_TRANSCRIBE_MODEL") ?? "gpt-4o-mini-transcribe",
  speech: () => envValue("OPENAI_TTS_MODEL") ?? "gpt-4o-mini-tts",
};

/**
 * Demo mode: no sign-in. Each browser gets its own anonymous student through the `drive_guest`
 * cookie, so progress is kept per browser. Turn off before real students use the app.
 */
export function loginDisabled() {
  return process.env.DRIVE_LOGIN_DISABLED === "true";
}

export const guestCookie = "drive_guest";
export const guestIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
