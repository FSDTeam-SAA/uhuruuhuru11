import { createHmac } from "node:crypto";
import { z } from "zod";
import { aiModels, envValue } from "./config";
import { timed } from "./store";

const base = "https://api.openai.com/v1";

export class ProviderError extends Error {
  constructor(public kind: "not-configured" | "timeout" | "rejected" | "invalid-response", public status = 0) {
    super(`AI provider error: ${kind}`);
  }
}

const providerErrorBody = z.object({ error: z.object({ code: z.string().nullish(), type: z.string().nullish() }) });

/**
 * Students only ever see a friendly message, so operators need the real cause in the server log
 * (invalid key, no quota, unknown model). Only OpenAI's error code and type are logged: never the
 * key, the error message (it can echo part of the key) or any student content.
 */
export async function logProviderFailure(operation: string, failure: ProviderError, response?: Response) {
  let code: string | null | undefined;
  let type: string | null | undefined;
  if (response) {
    const parsed = providerErrorBody.safeParse(await response.json().catch(() => null));
    if (parsed.success) ({ code, type } = parsed.data.error);
  }
  console.error(JSON.stringify({ event: "ai_provider_failure", provider: "openai", operation, kind: failure.kind, status: failure.status, code: code ?? null, type: type ?? null }));
}

function key() {
  const value = envValue("OPENAI_API_KEY");
  if (!value) throw new ProviderError("not-configured");
  return value;
}

/** Times the wait for the provider's answer (for streamed bodies, until the first bytes) as `ai` or `tts`. */
function call(path: string, init: RequestInit, timeoutMs: number) {
  return timed(path === "/audio/speech" ? "tts" : "ai", () => callProvider(path, init, timeoutMs));
}

async function callProvider(path: string, init: RequestInit, timeoutMs: number) {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${key()}`);
  try {
    const response = await fetch(`${base}${path}`, {
      ...init, headers, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      const failure = new ProviderError("rejected", response.status);
      await logProviderFailure(path, failure, response);
      throw failure;
    }
    return response;
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    const failure = new ProviderError(error instanceof DOMException && error.name === "TimeoutError" ? "timeout" : "rejected");
    await logProviderFailure(path, failure);
    throw failure;
  }
}

async function invalidResponse(operation: string) {
  const failure = new ProviderError("invalid-response");
  await logProviderFailure(operation, failure);
  return failure;
}

/** A stable, non-reversible student identifier lets the provider apply abuse protections without PII. */
export function safetyIdentifier(owner: string) {
  return createHmac("sha256", process.env.NEXTAUTH_SECRET ?? "learn-ii-drive").update(owner).digest("hex");
}

export type ChatContent = string | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string; detail: "low" | "high" | "auto" } }>;
export type ChatMessage = { role: "system" | "user" | "assistant"; content: ChatContent };

const chatResponse = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1),
});

const chatChunk = z.object({ choices: z.array(z.object({ delta: z.object({ content: z.string().nullish() }) })) });

/** Reads a server-sent-events body, calling `onDelta` with each piece of text, and returns the whole text. */
async function readChatStream(body: ReadableStream<Uint8Array>, onDelta: (text: string) => void) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  let whole = "";
  const take = (line: string) => {
    if (!line.startsWith("data:")) return;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") return;
    const chunk = chatChunk.safeParse(JSON.parse(data));
    const piece = chunk.success ? chunk.data.choices[0]?.delta.content : null;
    if (piece) {
      whole += piece;
      onDelta(piece);
    }
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    pending += decoder.decode(value, { stream: true });
    const lines = pending.split("\n");
    pending = lines.pop() ?? "";
    lines.forEach(take);
  }
  take(pending);
  return whole;
}

/**
 * One chat completion. With `onDelta` the answer is streamed: each piece of text is passed on as it arrives, so
 * the student can start reading after the first words instead of after the whole reply.
 */
export async function chatComplete(messages: ChatMessage[], owner: string, maxTokens = 350, onDelta?: (text: string) => void) {
  const response = await call("/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: aiModels.coach(),
      messages,
      temperature: 0.6,
      max_completion_tokens: maxTokens,
      safety_identifier: safetyIdentifier(owner),
      ...(onDelta ? { stream: true } : {}),
    }),
  }, 25_000);
  if (onDelta && response.body) {
    let streamed: string;
    try {
      streamed = (await readChatStream(response.body, onDelta)).trim();
    } catch {
      throw await invalidResponse("/chat/completions");
    }
    if (!streamed) throw await invalidResponse("/chat/completions");
    return streamed;
  }
  const parsed = chatResponse.safeParse(await response.json().catch(() => null));
  const text = parsed.success ? parsed.data.choices[0].message.content?.trim() : undefined;
  if (!text) throw await invalidResponse("/chat/completions");
  return text;
}

export async function transcribe(audio: Blob, filename: string) {
  const form = new FormData();
  form.set("file", audio, filename);
  form.set("model", aiModels.transcribe());
  form.set("language", "en");
  form.set("response_format", "json");
  const response = await call("/audio/transcriptions", { method: "POST", body: form }, 30_000);
  const parsed = z.object({ text: z.string() }).safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw await invalidResponse("/audio/transcriptions");
  return parsed.data.text.trim();
}

export async function synthesize(text: string, voice: string, style: string) {
  const response = await call("/audio/speech", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: aiModels.speech(), input: text, voice, instructions: style, response_format: "mp3" }),
  }, 30_000);
  const type = response.headers.get("content-type") ?? "";
  if (!type.startsWith("audio/")) throw await invalidResponse("/audio/speech");
  return response;
}
