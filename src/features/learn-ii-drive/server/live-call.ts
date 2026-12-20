import { randomUUID } from "node:crypto";
import { z } from "zod";
import { coachAvailableIn } from "../lesson-machine";
import { resolveChoice } from "../scenarios";
import type { DriveStudent } from "./access";
import { liveInstructions } from "./coach-engine";
import { aiModels, realtimeEnabled } from "./config";
import { DriveError } from "./http";
import { prepareImage } from "./images";
import { addMessageOnce, applyEvent, getDecision, getSession, listMessages, toSnapshot } from "./lesson-store";
import { limit, sessionOrThrow } from "./orchestrator";
import { ProviderError } from "./openai";
import { createRealtimeCall, realtimeSession } from "./realtime";
import { query, queryOne } from "./store";
import { coachFor, voicesFor } from "./voice-coach";

/** A call is cut by the browser at this length; the lease expires with it, so credit use is bounded. */
export const liveCallSeconds = 300;
/** Finishing words may arrive just after the timer ends the call. */
const turnGraceMs = 30_000;
const hour = 3600_000;
/**
 * Caps one spoken reply. Audio counts toward this limit (about 30 tokens per second of speech), so a
 * low cap cuts the coach off mid-sentence; this allows roughly 40 seconds while still bounding cost.
 */
const maxOutputTokens = 1200;

const leaseRow = z.object({ callId: z.string().nullable() });

async function sessionContext(student: DriveStudent, sessionId: string) {
  const { session, scenario } = await sessionOrThrow(student, sessionId);
  const decision = await getDecision(session.id);
  const choice = decision ? resolveChoice(scenario, decision.choiceId) : null;
  return { session, scenario, choice };
}

async function instructionsFor(student: DriveStudent, sessionId: string) {
  const { session, scenario, choice } = await sessionContext(student, sessionId);
  if (!coachAvailableIn(session.state)) throw new DriveError(409, "The coach isn't available at this step.", "invalid-transition");
  return liveInstructions(scenario, (await coachFor(student.owner)).name, session.state, choice, await listMessages(session.id, 40));
}

/** The lease proves the call was started by this student for this session and has not ended. */
async function requireLease(owner: string, sessionId: string, lease: string, graceMs = 0) {
  const row = await queryOne(
    "SELECT call_id FROM lesson_live_calls WHERE owner = $1 AND session_id = $2 AND lease = $3 AND expires_at + $4 > $5",
    [owner, sessionId, lease, graceMs, Date.now()],
  );
  if (!row) throw new DriveError(409, "This live call has ended.", "live-call-ended");
  return leaseRow.parse(row);
}

/** One call per student at a time; a stale lease from a closed tab is taken over once it expires. */
export async function startLiveCall(student: DriveStudent, sessionId: string, offer: string) {
  if (!realtimeEnabled()) throw new DriveError(503, "Live voice is not available right now. You can still use the microphone button or type.", "live-unavailable");
  const instructions = await instructionsFor(student, sessionId);
  const lease = randomUUID();
  const now = Date.now();
  const expiresAt = now + liveCallSeconds * 1000;
  const reserved = await queryOne(`
    INSERT INTO lesson_live_calls (owner, session_id, lease, call_id, expires_at) VALUES ($1, $2, $3, NULL, $4)
    ON CONFLICT (owner) DO UPDATE SET session_id = EXCLUDED.session_id, lease = EXCLUDED.lease, call_id = NULL, expires_at = EXCLUDED.expires_at
      WHERE lesson_live_calls.expires_at <= $5
    RETURNING lease
  `, [student.owner, sessionId, lease, expiresAt, now]);
  if (!reserved) throw new DriveError(409, "A live call is already open. End it before starting another.", "live-call-active");
  try {
    await limit("live-call", student.owner, 6, hour, "You've started several live calls. Please wait a while before the next one.");
    await limit("live-call", "all", 120, hour, "Live voice is busy. Please try again shortly or use the microphone button.");
    const { answer, callId } = await createRealtimeCall(offer, realtimeSession({
      model: aiModels.realtime(),
      voice: (await voicesFor(student.owner)).realtime,
      transcribeModel: aiModels.realtimeTranscribe(),
      instructions,
      maxOutputTokens,
    }), student.owner);
    await query("UPDATE lesson_live_calls SET call_id = $1 WHERE owner = $2 AND lease = $3", [callId, student.owner, lease]);
    return { sdp: answer, lease, expiresAt };
  } catch (error) {
    await endLiveCall(student.owner, lease).catch(() => undefined);
    if (error instanceof DriveError) throw error;
    if (error instanceof ProviderError) {
      throw new DriveError(502, error.kind === "timeout"
        ? "The live coach took too long to connect. Try again."
        : "We couldn't start the live call. Try again, or use the microphone button.", "live-start-failed");
    }
    throw error;
  }
}

/** Saves one finished spoken turn. Safe to retry: the same lease and item id are stored once. */
export async function saveLiveTurn(
  student: DriveStudent, sessionId: string, turn: { lease: string; itemId: string; role: "student" | "coach"; text: string },
) {
  await requireLease(student.owner, sessionId, turn.lease, turnGraceMs);
  await limit("live-turn", student.owner, 200, 10 * 60_000, "Too many live turns. Please slow down.");
  const text = turn.role === "student" ? turn.text.slice(0, 800) : turn.text;
  const saved = await addMessageOnce(student.owner, sessionId, turn.role, text, "live", `${turn.lease}:${turn.itemId}:${turn.role}`);
  // Speaking to the coach counts as talking to it, exactly like a typed question.
  if (saved && turn.role === "student") await applyEvent(student.owner, sessionId, "COACH_MESSAGE");
  const session = await getSession(student.owner, sessionId);
  if (!session) throw new DriveError(404, "This lesson session was not found. Reopen the lesson to continue.", "session-not-found");
  return { session: await toSnapshot(session) };
}

/**
 * Checks and cleans a photo the student shares during the call (orientation, size, metadata
 * removed) and returns it for the browser to hand to the call. Nothing is stored.
 */
export async function liveCallPhoto(student: DriveStudent, sessionId: string, lease: string, photo: Blob) {
  await requireLease(student.owner, sessionId, lease);
  await limit("lesson-image", student.owner, 15, 10 * 60_000, "You've shared a lot of photos. Please wait a few minutes.");
  return { image: await prepareImage(photo) };
}

/** Fresh instructions after the lesson moves on (for example after the student decides mid-call). */
export async function liveContext(student: DriveStudent, sessionId: string, lease: string) {
  await requireLease(student.owner, sessionId, lease);
  return { instructions: await instructionsFor(student, sessionId) };
}

/**
 * Ends the call by expiring its lease. The row stays briefly so turns already in flight when the
 * student hangs up are still saved during the grace period; a new call can start immediately.
 */
export async function endLiveCall(owner: string, lease: string) {
  await query("UPDATE lesson_live_calls SET expires_at = LEAST(expires_at, $3) WHERE owner = $1 AND lease = $2", [owner, lease, Date.now()]);
}
