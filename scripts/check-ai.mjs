// Checks the OpenAI configuration the coach needs, without starting the app or a voice call.
// Usage: npm run check:ai   (reads .env.local, then .env, then the process environment)
// It never prints the API key. Cost: one tiny text completion; the realtime check creates a
// short-lived client secret and opens no session.
import { existsSync, readFileSync } from "node:fs";

const fileEnv = {};
for (const file of [".env", ".env.local"]) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (match) fileEnv[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}
const env = (name) => {
  const value = (process.env[name] ?? fileEnv[name] ?? "").trim();
  return !value || /^__REPLACE[\w-]*__$/.test(value) ? undefined : value;
};

const config = {
  coach: env("OPENAI_COACH_MODEL") ?? "gpt-4o-mini",
  transcribe: env("OPENAI_TRANSCRIBE_MODEL") ?? "gpt-4o-mini-transcribe",
  speech: env("OPENAI_TTS_MODEL") ?? "gpt-4o-mini-tts",
  realtime: env("OPENAI_REALTIME_MODEL") ?? "gpt-realtime-2.1-mini",
  realtimeTranscribe: env("OPENAI_REALTIME_TRANSCRIBE_MODEL") ?? "gpt-4o-mini-transcribe",
  realtimeVoice: env("OPENAI_REALTIME_VOICE") ?? "marin",
};

let failed = false;
const ok = (text) => console.log(`  ✓ ${text}`);
const fail = (text) => { failed = true; console.log(`  ✗ ${text}`); };

const hints = {
  invalid_api_key: "The key was rejected. Create a new key in the OpenAI dashboard and paste it without quotes or spaces.",
  insufficient_quota: "The key works but the project has no credit. Add billing or credits to the OpenAI project.",
  model_not_found: "This model isn't available to the project. Pick another model or enable it for the project.",
};

async function openai(path, init = {}) {
  const response = await fetch(`https://api.openai.com/v1${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(20_000),
  });
  const body = await response.json().catch(() => null);
  const code = body?.error?.code ?? body?.error?.type ?? null;
  return { status: response.status, ok: response.ok, body, code };
}

function report(label, result) {
  if (result.ok) return true;
  fail(`${label}: HTTP ${result.status}${result.code ? ` (${result.code})` : ""}`);
  if (hints[result.code]) console.log(`    → ${hints[result.code]}`);
  return false;
}

const key = env("OPENAI_API_KEY");
console.log("OpenAI configuration");
if (!key) {
  fail("OPENAI_API_KEY is not set (or is still a __REPLACE__ placeholder).");
  process.exit(1);
}
ok(`OPENAI_API_KEY is set (${key.length} characters)`);

const models = await openai("/models");
if (!report("Key check (GET /v1/models)", models)) process.exit(1);
ok("Key accepted");

const available = new Set(models.body.data.map((model) => model.id));
for (const [setting, model] of Object.entries(config)) {
  if (setting === "realtimeVoice") continue;
  if (available.has(model)) ok(`${setting}: ${model}`);
  else fail(`${setting}: ${model} is not in this project's model list`);
}

const chat = await openai("/chat/completions", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ model: config.coach, messages: [{ role: "user", content: "Reply with OK." }], max_completion_tokens: 5 }),
});
if (report(`Text coach (${config.coach})`, chat)) ok("Text coach replied (billing works)");

const realtime = await openai("/realtime/client_secrets", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    expires_after: { anchor: "created_at", seconds: 10 },
    session: {
      type: "realtime",
      model: config.realtime,
      audio: {
        input: { transcription: { model: config.realtimeTranscribe } },
        output: { voice: config.realtimeVoice },
      },
    },
  }),
});
if (report(`Live voice session (${config.realtime}, voice ${config.realtimeVoice})`, realtime)) {
  ok("Live voice session settings accepted");
}

console.log(failed ? "\nSome checks failed; see above." : "\nAll checks passed.");
process.exit(failed ? 1 : 0);
