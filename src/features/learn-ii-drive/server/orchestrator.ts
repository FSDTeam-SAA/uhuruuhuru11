import { photoMarker, type CoachMessage } from "../contracts";
import { coachAvailableIn, type ClientEvent } from "../lesson-machine";
import { getScenario, resolveChoice, type ScenarioDefinition } from "../scenarios";
import type { DriveStudent } from "./access";
import { speechStyle } from "./coach-config";
import { coachReply, explainDecision, type TurnImage } from "./coach-engine";
import { coachEnabled, voiceEnabled } from "./config";
import { DriveError } from "./http";
import { syncCompletion } from "./learnworlds";
import { coachFor, voicesFor } from "./voice-coach";
import {
  abandonSession, addMessage, applyEvent, completeSession, getDecision, getMessage, getSession,
  latestSession, listMessages, listPractice, openSession, recordDecision, recordPractice, recordSync, saveExplanation, toSnapshot, type SessionRow,
} from "./lesson-store";
import { ProviderError, synthesize, transcribe } from "./openai";
import { allowAction, rememberStudent } from "./store";

/** The orchestration layer: every lesson rule is enforced here, never in the browser. */

function scenarioOrThrow(id: string) {
  const scenario = getScenario(id);
  if (!scenario) throw new DriveError(404, "This lesson is not available.", "scenario-unavailable");
  return scenario;
}

export async function sessionOrThrow(student: DriveStudent, sessionId: string) {
  const session = await getSession(student.owner, sessionId);
  if (!session) throw new DriveError(404, "This lesson session was not found. Reopen the lesson to continue.", "session-not-found");
  if (session.abandonedAt) throw new DriveError(409, "This attempt was restarted. Reload the lesson to continue.", "session-restarted");
  return { session, scenario: scenarioOrThrow(session.scenarioId) };
}

export async function limit(bucket: string, owner: string, count: number, windowMs: number, message: string) {
  if (!(await allowAction(bucket, owner, count, windowMs))) throw new DriveError(429, message, "rate-limited");
}

export async function openLesson(student: DriveStudent, scenarioId: string) {
  const scenario = scenarioOrThrow(scenarioId);
  await rememberStudent(student.owner, student.name, student.email);
  return await toSnapshot(await openSession(student.owner, scenario));
}

/**
 * Session for the dedicated coach page: the newest attempt (even a finished one) so the chat
 * continues where the student left off; a fresh session only if they have never opened the lesson.
 */
export async function openCoachSession(student: DriveStudent, scenarioId: string) {
  scenarioOrThrow(scenarioId);
  const existing = await latestSession(student.owner, scenarioId);
  return existing ? await toSnapshot(existing) : await openLesson(student, scenarioId);
}

export async function readLesson(student: DriveStudent, sessionId: string) {
  return await toSnapshot((await sessionOrThrow(student, sessionId)).session);
}

export async function restartLesson(student: DriveStudent, sessionId: string) {
  const { session, scenario } = await sessionOrThrow(student, sessionId);
  if (!session.completedAt) await abandonSession(student.owner, session.id);
  return await toSnapshot(await openSession(student.owner, scenario));
}

export async function sendEvent(student: DriveStudent, sessionId: string, event: ClientEvent) {
  const { session } = await sessionOrThrow(student, sessionId);
  await limit("lesson-event", student.owner, 60, 60_000, "Slow down a little and try again.");
  if (event === "PRACTICE_FINISHED" && session.state === "PRACTICE_CHECK" && (await listPractice(session.id)).length === 0) {
    throw new DriveError(409, "Try the practice question first, then continue.", "practice-required");
  }
  const updated = await applyEvent(student.owner, session.id, event);
  // A repeated event (double click, retry after a timeout) returns the current state instead of failing.
  if (!updated) return await toSnapshot((await getSession(student.owner, session.id))!);
  return await toSnapshot(updated);
}

async function generateExplanation(student: DriveStudent, session: SessionRow, scenario: ScenarioDefinition) {
  const decision = await getDecision(session.id);
  const choice = decision && resolveChoice(scenario, decision.choiceId);
  if (!decision || !choice) return;
  if (!coachEnabled()) {
    await saveExplanation(student.owner, session.id, choice.consequence.summary, "lesson");
    return;
  }
  try {
    const text = await explainDecision(student.owner, scenario, choice, (await coachFor(student.owner)).name);
    await saveExplanation(student.owner, session.id, text, "ai");
    await addMessage(student.owner, session.id, "coach", text, "text");
  } catch {
    // The approved lesson text keeps the student moving; they can ask for a personalized retry.
    await saveExplanation(student.owner, session.id, choice.consequence.summary, "lesson");
  }
}

export async function decide(student: DriveStudent, sessionId: string, choiceId: string) {
  const { session, scenario } = await sessionOrThrow(student, sessionId);
  const choice = resolveChoice(scenario, choiceId);
  if (!choice) throw new DriveError(400, "Select one of the listed responses.", "invalid-choice");
  await limit("lesson-decision", student.owner, 20, 60_000, "Wait a moment before trying again.");
  const result = await recordDecision(student.owner, session.id, choice);
  if (result.kind === "conflict") throw new DriveError(409, "A different decision was already saved for this attempt.", "decision-conflict");
  if (result.kind === "invalid-state") throw new DriveError(409, "This lesson isn't ready for a decision. Reload to continue.", "invalid-transition");
  if (!result.decision.explanation) await generateExplanation(student, result.session, scenario);
  return await toSnapshot((await getSession(student.owner, session.id))!);
}

/** One try at the practice question. The outcome is fixed by the scenario, so no AI is involved. */
export async function practice(student: DriveStudent, sessionId: string, choiceId: string) {
  const { session, scenario } = await sessionOrThrow(student, sessionId);
  const choice = resolveChoice(scenario, choiceId);
  if (!choice) throw new DriveError(400, "Select one of the listed responses.", "invalid-choice");
  if (session.state !== "PRACTICE_CHECK") throw new DriveError(409, "Practice isn't open at this step. Reload to continue.", "invalid-transition");
  await limit("lesson-practice", student.owner, 30, 60_000, "Wait a moment before trying again.");
  if (!(await recordPractice(student.owner, session.id, choice))) {
    throw new DriveError(409, "You've used all the practice tries for this attempt. Continue to the summary.", "practice-limit");
  }
  return await toSnapshot((await getSession(student.owner, session.id))!);
}

export async function retryExplanation(student: DriveStudent, sessionId: string) {
  const { session, scenario } = await sessionOrThrow(student, sessionId);
  const decision = await getDecision(session.id);
  if (!decision) throw new DriveError(409, "Make a decision first.", "invalid-transition");
  if (decision.explanationSource === "ai") return await toSnapshot(session);
  if (!coachEnabled()) throw new DriveError(503, "The AI coach is not available right now.", "coach-unavailable");
  await limit("lesson-explanation", student.owner, 6, 10 * 60_000, "Please wait a few minutes before asking again.");
  const choice = resolveChoice(scenario, decision.choiceId)!;
  try {
    const text = await explainDecision(student.owner, scenario, choice, (await coachFor(student.owner)).name);
    await saveExplanation(student.owner, session.id, text, "ai");
    await addMessage(student.owner, session.id, "coach", text, "text");
  } catch {
    throw new DriveError(502, "The coach couldn't respond right now. Please try again.", "ai-response-failed");
  }
  return await toSnapshot((await getSession(student.owner, session.id))!);
}

export async function transcribeTurn(student: DriveStudent, sessionId: string, audio: Blob, filename: string) {
  if (!voiceEnabled()) throw new DriveError(503, "Voice coaching is not available. You can type your question instead.", "voice-unavailable");
  const { session } = await sessionOrThrow(student, sessionId);
  if (!coachAvailableIn(session.state)) throw new DriveError(409, "The coach isn't available at this step.", "invalid-transition");
  await limit("lesson-voice", student.owner, 30, 10 * 60_000, "You've sent a lot of voice messages. Please wait a few minutes.");
  await limit("lesson-voice", "all", 1200, 3600_000, "Voice coaching is busy. Please type your question or try again shortly.");
  let text: string;
  try {
    text = await transcribe(audio, filename);
  } catch {
    throw new DriveError(502, "We couldn't process your voice message. Please try again.", "voice-processing-failed");
  }
  if (text.length < 2) throw new DriveError(422, "We couldn't hear anything. Hold the microphone closer and try again.", "empty-transcript");
  return text.slice(0, 800);
}


export async function coachTurn(student: DriveStudent, sessionId: string, text: string, via: CoachMessage["via"], image?: TurnImage) {
  if (!coachEnabled()) throw new DriveError(503, "The AI coach is not available right now.", "coach-unavailable");
  const { session, scenario } = await sessionOrThrow(student, sessionId);
  if (!coachAvailableIn(session.state)) throw new DriveError(409, "The coach isn't available at this step.", "invalid-transition");
  await limit("lesson-coach", student.owner, 40, 10 * 60_000, "You've asked a lot of questions. Please wait a few minutes.");
  await limit("lesson-coach", "all", 2400, 3600_000, "The coach is busy. Please try again shortly.");

  if (image) await limit("lesson-image", student.owner, 15, 10 * 60_000, "You've shared a lot of photos. Please wait a few minutes.");
  // Only a newly shared photo is marked in the transcript; a follow-up question is saved as asked.
  const saved = image && !image.earlier ? `${photoMarker}${text || "I'm sharing a photo."}` : text;
  const studentMessageId = await addMessage(student.owner, session.id, "student", saved, via);
  const advanced = (await applyEvent(student.owner, session.id, "COACH_MESSAGE")) ?? session;
  const decision = await getDecision(session.id);
  const choice = decision ? resolveChoice(scenario, decision.choiceId) : null;
  let coachMessageId: string | null = null;
  let coachError: string | null = null;
  try {
    const reply = await coachReply(student.owner, scenario, advanced.state, choice, (await coachFor(student.owner)).name, await listMessages(session.id, 40), image);
    coachMessageId = await addMessage(student.owner, session.id, "coach", reply, "text");
  } catch (error) {
    coachError = error instanceof ProviderError && error.kind === "timeout"
      ? "The coach took too long to answer. Try asking again."
      : "The coach couldn't respond right now. Try asking again.";
  }
  return { session: await toSnapshot((await getSession(student.owner, session.id))!), studentMessageId, coachMessageId, coachError };
}

/** Re-answers the latest unanswered student message (used by "Retry" after an AI failure). */
export async function retryCoachTurn(student: DriveStudent, sessionId: string) {
  const { session } = await sessionOrThrow(student, sessionId);
  const messages = await listMessages(session.id, 40);
  const last = messages.at(-1);
  if (!last || last.role !== "student") throw new DriveError(409, "There is no unanswered question to retry.", "nothing-to-retry");
  if (!coachEnabled()) throw new DriveError(503, "The AI coach is not available right now.", "coach-unavailable");
  await limit("lesson-coach", student.owner, 40, 10 * 60_000, "You've asked a lot of questions. Please wait a few minutes.");
  const scenario = scenarioOrThrow(session.scenarioId);
  const decision = await getDecision(session.id);
  const choice = decision ? resolveChoice(scenario, decision.choiceId) : null;
  try {
    const reply = await coachReply(student.owner, scenario, session.state, choice, (await coachFor(student.owner)).name, messages);
    const coachMessageId = await addMessage(student.owner, session.id, "coach", reply, "text");
    return { session: await toSnapshot((await getSession(student.owner, session.id))!), studentMessageId: last.id, coachMessageId, coachError: null };
  } catch {
    throw new DriveError(502, "The coach couldn't respond right now. Please try again.", "ai-response-failed");
  }
}

export async function speakMessage(student: DriveStudent, sessionId: string, messageId: string) {
  if (!voiceEnabled()) throw new DriveError(503, "Spoken replies are not available.", "voice-unavailable");
  const { session } = await sessionOrThrow(student, sessionId);
  const message = await getMessage(student.owner, session.id, messageId);
  if (!message || message.role !== "coach") throw new DriveError(404, "That coach message was not found.", "message-not-found");
  await limit("lesson-speech", student.owner, 60, 10 * 60_000, "Please wait a moment before replaying audio.");
  // The student's chosen coach voice (or the academy's), the same one their live calls use.
  const { speech: voice } = await voicesFor(student.owner);
  const style = speechStyle;
  try {
    const audio = await synthesize(message.text, voice, style);
    return new Response(audio.body, {
      headers: { "Content-Type": audio.headers.get("content-type") ?? "audio/mpeg", "Cache-Control": "private, no-store" },
    });
  } catch {
    throw new DriveError(502, "The coach's voice couldn't be played. Try again.", "audio-failed");
  }
}

async function deliverCompletion(student: DriveStudent, session: SessionRow) {
  const decision = await getDecision(session.id);
  const status = await syncCompletion({
    sessionId: session.id,
    scenarioId: session.scenarioId,
    student: { reference: student.owner, email: student.email, name: student.name },
    outcome: decision?.outcome ?? null,
    completedAt: session.completedAt!,
  });
  return await recordSync(student.owner, session.id, status);
}

/** Completion is saved locally first; a failed course sync never loses the completion and can be retried. */
export async function completeLesson(student: DriveStudent, sessionId: string) {
  const { session } = await sessionOrThrow(student, sessionId);
  await limit("lesson-complete", student.owner, 20, 60_000, "Wait a moment before trying again.");
  const completed = await completeSession(student.owner, session.id);
  if (!completed) throw new DriveError(409, "Finish the lesson summary before completing.", "invalid-transition");
  if (completed.syncStatus === "synced") return await toSnapshot(completed);
  return await toSnapshot(await deliverCompletion(student, completed));
}
