import { randomUUID } from "node:crypto";
import { z } from "zod";
import { coachAvailableIn } from "../lesson-machine";
import type { DriveStudent } from "./access";
import { liveAnnouncement, liveInstructions } from "./coach-engine";
import { issueAvatarToken } from "./anam";
import { aiModels, realtimeEnabled } from "./config";
import { DriveError } from "./http";
import { prepareImage } from "./images";
import { addMessageOnceStatement, applyEventStatement, applyWrites, snapshotOf } from "./lesson-store";
import { coachContext, limit, loadOrThrow } from "./orchestrator";
import { ProviderError } from "./openai";
import { createRealtimeCall, realtimeSession } from "./realtime";
import { query, queryOne } from "./store";
import { avatarIdOf, coachColumns, parseStoredCoach, voicesOf } from "./voice-coach";

/** A call is cut by the browser at this length; the lease expires with it, so credit use is bounded. */
export const liveCallSeconds = 600;
/** Finishing words may arrive just after the timer ends the call. */
const turnGraceMs = 30_000;
const hour = 3600_000;
/**
 * Caps one spoken reply. Audio counts toward this limit (about 30 tokens per second of speech), so a
 * low cap cuts the coach off mid-sentence; this allows roughly 40 seconds while still bounding cost.
 */
const maxOutputTokens = 1200;

const leaseRow = z.object({ callId: z.string().nullable() });

/** The lesson as the live coach should see it: one database round trip for the session, history and coach. */
async function liveSessionContext(student: DriveStudent, sessionId: string) {
  const { data, session, scenario } = await loadOrThrow(student, sessionId);
  if (!coachAvailableIn(session.state)) throw new DriveError(409, "The coach isn't available at this step.", "invalid-transition");
  return { data, session, scenario, context: coachContext(student, data, scenario) };
}

async function instructionsFor(student: DriveStudent, sessionId: string) {
  const { data, session, scenario, context } = await liveSessionContext(student, sessionId);
  return { instructions: liveInstructions(scenario, context.coachName, session.state, context.choice, context.history, context.extra), voice: voicesOf(data.coach).realtime };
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

/**
 * One call per student at a time: a new call takes over from an earlier one, so a tab the phone closed
 * never blocks the student. Limits come first, so a refused start leaves the earlier call alone.
 */
export async function startLiveCall(student: DriveStudent, sessionId: string, offer: string) {
  if (!realtimeEnabled()) throw new DriveError(503, "Live voice is not available right now. You can still use the microphone button or type.", "live-unavailable");
  const { instructions, voice } = await instructionsFor(student, sessionId);
  await limit("live-call", student.owner, 6, hour, "You've started several live calls. Please wait a while before the next one.");
  await limit("live-call", "all", 120, hour, "Live voice is busy. Please try again shortly or use the microphone button.");
  // Its own bucket: windows of different lengths in one bucket would clear each other's counts.
  await limit("live-call-day", "all", 200, 24 * hour, "Today's live calls are used up. You can still use the microphone button or type.");
  const lease = randomUUID();
  const expiresAt = Date.now() + liveCallSeconds * 1000;
  await query(`
    INSERT INTO lesson_live_calls (owner, session_id, lease, call_id, expires_at) VALUES ($1, $2, $3, NULL, $4)
    ON CONFLICT (owner) DO UPDATE SET session_id = EXCLUDED.session_id, lease = EXCLUDED.lease, call_id = NULL, expires_at = EXCLUDED.expires_at
  `, [student.owner, sessionId, lease, expiresAt]);
  try {
    const { answer, callId } = await createRealtimeCall(offer, realtimeSession({
      model: aiModels.realtime(),
      voice,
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

/**
 * A token for the lip-synced video of the coach in this call. Only the student who owns the open call
 * gets one, and only for their own coach. Every refusal here leaves the voice call running.
 */
export async function liveAvatar(student: DriveStudent, sessionId: string, lease: string) {
  await requireLease(student.owner, sessionId, lease);
  const own = await queryOne(`SELECT ${coachColumns} FROM drive_voice_coaches WHERE owner = $1`, [student.owner]);
  const avatarId = avatarIdOf(own ? parseStoredCoach(own) : null);
  if (!avatarId) throw new DriveError(409, "This coach has no animated version.", "avatar-unavailable");
  await limit("live-avatar", student.owner, 6, 24 * hour, "You've used today's animated calls. Your coach continues by voice.");
  await limit("live-avatar", "all", 80, 24 * hour, "Today's animated calls are used up. Your coach continues by voice.");
  try {
    return { sessionToken: await issueAvatarToken(avatarId) };
  } catch {
    throw new DriveError(502, "The animated coach isn't available right now. Your coach continues by voice.", "avatar-failed");
  }
}

/** Saves one finished spoken turn. Safe to retry: the same lease and item id are stored once. */
export async function saveLiveTurn(
  student: DriveStudent, sessionId: string, turn: { lease: string; itemId: string; role: "student" | "coach"; text: string },
) {
  await requireLease(student.owner, sessionId, turn.lease, turnGraceMs);
  await limit("live-turn", student.owner, 200, 10 * 60_000, "Too many live turns. Please slow down.");
  const text = turn.role === "student" ? turn.text.slice(0, 800) : turn.text;
  // Speaking to the coach counts as talking to it, exactly like a typed question. The event only moves the
  // lesson for a new student turn, so it rides along only when the message is new (see the guarded insert).
  const message = addMessageOnceStatement(student.owner, sessionId, turn.role, text, "live", `${turn.lease}:${turn.itemId}:${turn.role}`);
  const { writes, data } = await applyWrites(student.owner, sessionId, [message]);
  if (!data) throw new DriveError(404, "This lesson session was not found. Reopen the lesson to continue.", "session-not-found");
  if (writes[0].length > 0 && turn.role === "student") {
    const advanced = await applyWrites(student.owner, sessionId, [applyEventStatement(student.owner, sessionId, "COACH_MESSAGE")]);
    return { session: snapshotOf(advanced.data!) };
  }
  return { session: snapshotOf(data) };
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

/**
 * Fresh instructions after the lesson moves on (for example after the student decides mid-call), plus one
 * line for the coach to react to that change out loud.
 */
export async function liveContext(student: DriveStudent, sessionId: string, lease: string) {
  await requireLease(student.owner, sessionId, lease);
  const { session, scenario, context } = await liveSessionContext(student, sessionId);
  return {
    instructions: liveInstructions(scenario, context.coachName, session.state, context.choice, context.history, context.extra),
    announce: liveAnnouncement(session.state, context.choice, context.extra),
  };
}

/**
 * Ends the call by expiring its lease. The row stays briefly so turns already in flight when the
 * student hangs up are still saved during the grace period; a new call can start immediately.
 */
export async function endLiveCall(owner: string, lease: string) {
  await query("UPDATE lesson_live_calls SET expires_at = LEAST(expires_at, $3) WHERE owner = $1 AND lease = $2", [owner, lease, Date.now()]);
}
