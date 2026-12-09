export function voiceEnabled() {
  return process.env.DRIVE_VOICE_ENABLED === "true" && Boolean(process.env.OPENAI_API_KEY);
}
