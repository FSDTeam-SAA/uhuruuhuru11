import { envValue } from "./config";
import { logProviderFailure, ProviderError, safetyIdentifier } from "./openai";

const callsUrl = "https://api.openai.com/v1/realtime/calls";
/** A browser offer is a few KB; anything much larger is not a WebRTC offer. */
export const maxOfferBytes = 16_384;

export type RealtimeSessionConfig = {
  model: string;
  voice: string;
  instructions: string;
  transcribeModel: string;
  maxOutputTokens: number;
};

/** Session settings are fixed on the server, so the browser can only choose to connect, not how. */
export function realtimeSession(config: RealtimeSessionConfig) {
  return {
    type: "realtime",
    model: config.model,
    instructions: config.instructions,
    output_modalities: ["audio"],
    max_output_tokens: config.maxOutputTokens,
    audio: {
      input: {
        noise_reduction: { type: "near_field" },
        transcription: { model: config.transcribeModel, language: "en" },
        turn_detection: { type: "semantic_vad", eagerness: "auto", create_response: true, interrupt_response: true },
      },
      output: { voice: config.voice },
    },
  };
}

/**
 * Relays the browser's WebRTC offer to OpenAI with the permanent key and returns the SDP answer.
 * The browser never receives a credential; it only gets the answer for this one call.
 */
export async function createRealtimeCall(offer: string, session: ReturnType<typeof realtimeSession>, owner: string) {
  const key = envValue("OPENAI_API_KEY");
  if (!key) throw new ProviderError("not-configured");
  const form = new FormData();
  form.set("sdp", offer);
  form.set("session", JSON.stringify(session));
  let response: Response;
  try {
    response = await fetch(callsUrl, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "OpenAI-Safety-Identifier": safetyIdentifier(owner) },
      body: form,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    const failure = new ProviderError(error instanceof DOMException && error.name === "TimeoutError" ? "timeout" : "rejected");
    await logProviderFailure("/realtime/calls", failure);
    throw failure;
  }
  if (!response.ok) {
    const failure = new ProviderError("rejected", response.status);
    await logProviderFailure("/realtime/calls", failure, response);
    throw failure;
  }
  const answer = await response.text();
  if (!answer.startsWith("v=0")) {
    const failure = new ProviderError("invalid-response", response.status);
    await logProviderFailure("/realtime/calls", failure);
    throw failure;
  }
  const callId = /\/(rtc_[\w-]+)$/.exec(response.headers.get("Location") ?? "")?.[1] ?? null;
  return { answer, callId };
}
