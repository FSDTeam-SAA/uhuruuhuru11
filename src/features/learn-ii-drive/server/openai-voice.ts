import { createHmac, randomUUID } from "node:crypto";
import { roadRageSample } from "../road-rage-sample";
import { DriveError } from "./http";
import { allowAction, driveDb } from "./store";

const calls = "https://api.openai.com/v1/realtime/calls";
const callIdPattern = /^[\w-]{1,128}$/;
export const voiceDurationMs = 180_000;

function authorization() {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new DriveError(503, "Voice coaching is unavailable.");
  return { Authorization: `Bearer ${key}` };
}

export async function hangUpVoice(id: string) {
  if (!callIdPattern.test(id)) throw new Error("Invalid call identifier.");
  const response = await fetch(`${calls}/${id}/hangup`, {
    method: "POST", headers: authorization(), redirect: "error", signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok && response.status !== 404) throw new Error("Could not confirm call cleanup.");
}

export async function beginVoice(owner: string, offer: string, voice: "marin" | "cedar", mode: "message" | "voice") {
  const db = driveDb();
  const lease = randomUUID();
  const now = Date.now();
  const row = db.prepare(`
    INSERT INTO drive_live VALUES (?, ?, NULL, ?)
    ON CONFLICT(owner) DO UPDATE SET lease = excluded.lease, providerId = NULL, expiresAt = excluded.expiresAt
    WHERE drive_live.expiresAt <= ? RETURNING lease
  `).get(owner, lease, now + voiceDurationMs + 30_000, now);
  if (!row) throw new DriveError(409, "A coaching call is already active. End it or try again shortly.");
  let id: string | undefined;
  try {
    if (!allowAction("live-start", owner, 5, 3600_000) || !allowAction("live-start", "all", 36, 3600_000)) {
      throw new DriveError(429, "The coaching limit was reached. Try again later.");
    }
    const lesson = roadRageSample;
    const form = new FormData();
    form.set("sdp", offer);
    form.set("session", JSON.stringify({
      type: "realtime", model: "gpt-realtime",
      output_modalities: [mode === "voice" ? "audio" : "text"],
      instructions: `You are the LEARN II DRIVE voice coach for one Road Rage practice scene. Scene: ${lesson.situation} Ask the student what they would do and why. Listen, then give short, conversational feedback using this guidance: ${lesson.takeaway} Ask a clarifying question when needed. Stay on this scene. Do not invent driving laws, advance the lesson, or grade the student. Ask them to select and submit their own decision in the app.`,
      ...(mode === "voice" ? {
        audio: { input: { turn_detection: { type: "server_vad", create_response: true, interrupt_response: true } }, output: { voice } },
      } : {}),
    }));
    const response = await fetch(calls, {
      method: "POST", body: form, redirect: "error", signal: AbortSignal.timeout(20_000),
      headers: { ...authorization(), "OpenAI-Safety-Identifier": createHmac("sha256", process.env.NEXTAUTH_SECRET!).update(owner).digest("hex") },
    });
    if (!response.ok) throw new DriveError(502, "The voice service could not start. Try again shortly.");
    const location = response.headers.get("Location");
    const call = location ? new URL(location, calls) : null;
    const candidate = call?.pathname.match(/^\/(?:v1\/)?realtime\/calls\/([\w-]{1,128})$/)?.[1];
    if (call?.origin === "https://api.openai.com") id = candidate;
    const answer = await response.text();
    if (!id || !answer.startsWith("v=0") || answer.length > 65_536) throw new DriveError(502, "The voice service returned an invalid connection.");
    db.prepare("UPDATE drive_live SET providerId = ? WHERE owner = ? AND lease = ?").run(`openai:${id}`, owner, lease);
    return { lease, answer };
  } catch (error) {
    if (id) await hangUpVoice(id).catch(() => undefined);
    db.prepare("DELETE FROM drive_live WHERE owner = ? AND lease = ?").run(owner, lease);
    throw error;
  }
}
