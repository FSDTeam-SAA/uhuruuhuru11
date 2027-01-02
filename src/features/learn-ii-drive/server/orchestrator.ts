import { createHash } from "node:crypto";
import { z } from "zod";
import { photoMarker, type CoachMessage } from "../contracts";
import { cueFor, cueText, planMessageText } from "../cues";
import { coachAvailableIn, nextState, sourcesFor, type ClientEvent } from "../lesson-machine";
import { getScenario, resolveChoice, resolvePracticeChoice, type ScenarioDefinition } from "../scenarios";
import { firstName, type DriveStudent } from "./access";
import { speechStyle } from "./coach-config";
import { coachReply, explainDecision, reflectOnPlan, type CoachExtra, type TurnImage } from "./coach-engine";
import { coachEnabled, voiceEnabled } from "./config";
import { DriveError } from "./http";
import { syncCompletion } from "./learnworlds";
import { profileOf, voicesOf } from "./voice-coach";
import {
  abandonStatement, addMessageOnceStatement, addMessageStatement, aiExplanationStatement, applyEventStatement, applyWrites,
  completeSessionStatement, decisionResult, fallbackExplanationStatement, latestSession, loadLesson, openActive,
  recordDecisionStatement, recordPracticeStatement, recordSyncStatement, savePlanStatement, setPlanReflectionStatement, snapshotOf,
  type LessonData, type SessionRow,
} from "./lesson-store";
import { ProviderError, synthesize, transcribe } from "./openai";
import { cachedClip, rememberClip } from "./speech-cache";
import { allowAction, limitStatement, rememberStudentStatement, type Statement } from "./store";

/** The orchestration layer: every lesson rule is enforced here, never in the browser. */

function scenarioOrThrow(id: string) {
  const scenario = getScenario(id);
  if (!scenario) throw new DriveError(404, "This lesson is not available.", "scenario-unavailable");
  return scenario;
}

export async function limit(bucket: string, owner: string, count: number, windowMs: number, message: string) {
  if (!(await allowAction(bucket, owner, count, windowMs))) throw new DriveError(429, message, "rate-limited");
}

export type Limit = { bucket: string; actor: string; count: number; windowMs: number; message: string };

/**
 * Loads the student's lesson in ONE database round trip, together with the rate limits of the request.
 * `enforce()` throws the first exceeded limit; callers invoke it where the check used to happen, so
 * validation errors keep their priority over "slow down".
 */
export async function loadOrThrow(student: DriveStudent, sessionId: string, limits: Limit[] = []) {
  const { before, data } = await loadLesson(student.owner, sessionId, limits.map((spec) => limitStatement(spec.bucket, spec.actor, spec.count, spec.windowMs)));
  if (!data) throw new DriveError(404, "This lesson session was not found. Reopen the lesson to continue.", "session-not-found");
  if (data.session.abandonedAt) throw new DriveError(409, "This attempt was restarted. Reload the lesson to continue.", "session-restarted");
  const scenario = scenarioOrThrow(data.session.scenarioId);
  const enforce = () => {
    const exceeded = limits.find((_, index) => before[index].length === 0);
    if (exceeded) throw new DriveError(429, exceeded.message, "rate-limited");
  };
  return { data, session: data.session, scenario, enforce };
}

/** Kept for callers that only need the session and scenario. */
export async function sessionOrThrow(student: DriveStudent, sessionId: string) {
  const { session, scenario } = await loadOrThrow(student, sessionId);
  return { session, scenario };
}

/**
 * Everything the coach should know about this student right now, built the same way for typed replies,
 * the personalized explanation, the plan reflection and live calls so they never drift apart.
 * Works on lesson data a request has already loaded, so it costs no database round trip.
 */
export function coachContext(student: DriveStudent, data: LessonData, scenario: ScenarioDefinition) {
  const snapshot = snapshotOf(data);
  const choice = snapshot.decision ? resolveChoice(scenario, snapshot.decision.choiceId) : null;
  const name = firstName(student);
  const extra: CoachExtra = {
    studentName: name,
    practice: snapshot.practice.flatMap((attempt) => {
      const resolved = resolvePracticeChoice(scenario, attempt.choiceId);
      return resolved ? [{ label: resolved.choice.label, outcome: resolved.choice.outcome, round: resolved.round }] : [];
    }),
    plan: snapshot.plan?.text ?? null,
    cue: cueFor(scenario, snapshot, name)?.text ?? null,
  };
  return { snapshot, choice, extra, history: snapshot.messages.slice(-40), coachName: profileOf(data.coach).name };
}

const lessonOpened = (student: DriveStudent): Statement => rememberStudentStatement(student.owner, student.name, student.email);

export async function openLesson(student: DriveStudent, scenarioId: string) {
  return (await openLessonWithCoach(student, scenarioId)).snapshot;
}

/** The lesson and the student's coach from one round trip, for the page that renders both. */
export async function openLessonWithCoach(student: DriveStudent, scenarioId: string) {
  const scenario = scenarioOrThrow(scenarioId);
  const { writes, data } = await openActive(student.owner, scenario, [lessonOpened(student)]);
  return { snapshot: snapshotOf(data!), coach: profileOf(data!.coach), autoVoice: z.boolean().nullable().parse(writes[0][0]?.autoVoice ?? null) };
}

/**
 * Session for the dedicated coach page: the newest attempt (even a finished one) so the chat
 * continues where the student left off; a fresh session only if they have never opened the lesson.
 */
export async function openCoachSession(student: DriveStudent, scenarioId: string) {
  scenarioOrThrow(scenarioId);
  const existing = await latestSession(student.owner, scenarioId);
  if (!existing) return await openLesson(student, scenarioId);
  const { data } = await loadLesson(student.owner, existing.id);
  return snapshotOf(data!);
}

export async function readLesson(student: DriveStudent, sessionId: string) {
  return snapshotOf((await loadOrThrow(student, sessionId)).data);
}

export async function restartLesson(student: DriveStudent, sessionId: string) {
  const { session, scenario } = await loadOrThrow(student, sessionId);
  const { data } = await openActive(student.owner, scenario, session.completedAt ? [] : [abandonStatement(student.owner, session.id)]);
  return snapshotOf(data!);
}

export async function sendEvent(student: DriveStudent, sessionId: string, event: ClientEvent) {
  const { data, session, enforce } = await loadOrThrow(student, sessionId, [
    { bucket: "lesson-event", actor: student.owner, count: 60, windowMs: 60_000, message: "Slow down a little and try again." },
  ]);
  enforce();
  if (event === "PRACTICE_FINISHED" && session.state === "PRACTICE_CHECK" && data.practice.length === 0) {
    throw new DriveError(409, "Try the practice question first, then continue.", "practice-required");
  }
  // A repeated event (double click, retry after a timeout) changes nothing and returns the current state.
  const after = await applyWrites(student.owner, session.id, [applyEventStatement(student.owner, session.id, event)]);
  return snapshotOf(after.data!);
}

export async function decide(student: DriveStudent, sessionId: string, choiceId: string) {
  const { session, scenario, enforce } = await loadOrThrow(student, sessionId, [
    { bucket: "lesson-decision", actor: student.owner, count: 20, windowMs: 60_000, message: "Wait a moment before trying again." },
  ]);
  const choice = resolveChoice(scenario, choiceId);
  if (!choice) throw new DriveError(400, "Select one of the listed responses.", "invalid-choice");
  enforce();
  // The approved wording is saved with the decision so the student sees the consequence without waiting on
  // the AI; the personalized explanation is requested separately (see retryExplanation) and replaces it.
  const { writes, data } = await applyWrites(student.owner, session.id, [
    recordDecisionStatement(student.owner, session.id, choice),
    fallbackExplanationStatement(student.owner, session.id, choice.id, choice.consequence.summary),
  ]);
  const result = decisionResult(writes[0].length > 0, data?.session ?? null, data?.decision ?? null, choice);
  if (result.kind === "conflict") throw new DriveError(409, "A different decision was already saved for this attempt.", "decision-conflict");
  if (result.kind === "invalid-state") throw new DriveError(409, "This lesson isn't ready for a decision. Reload to continue.", "invalid-transition");
  return snapshotOf(data!);
}

/** One try at the practice question. The outcome is fixed by the scenario, so no AI is involved. */
export async function practice(student: DriveStudent, sessionId: string, choiceId: string) {
  const { session, scenario, enforce } = await loadOrThrow(student, sessionId, [
    { bucket: "lesson-practice", actor: student.owner, count: 30, windowMs: 60_000, message: "Wait a moment before trying again." },
  ]);
  const resolved = resolvePracticeChoice(scenario, choiceId);
  if (!resolved) throw new DriveError(400, "Select one of the listed responses.", "invalid-choice");
  if (session.state !== "PRACTICE_CHECK") throw new DriveError(409, "Practice isn't open at this step. Reload to continue.", "invalid-transition");
  enforce();
  const { writes, data } = await applyWrites(student.owner, session.id, [recordPracticeStatement(student.owner, session.id, resolved.choice)]);
  if (writes[0].length === 0) {
    throw new DriveError(409, "You've used all the practice tries for this attempt. Continue to the summary.", "practice-limit");
  }
  return snapshotOf(data!);
}

/**
 * Writes the personalized explanation of the student's decision. Called by the lesson right after a decision
 * (and again by "Get a personalized explanation" after a failure). Safe to repeat: it is stored once.
 */
export async function retryExplanation(student: DriveStudent, sessionId: string, onDelta?: (text: string) => void) {
  const { data, session, scenario, enforce } = await loadOrThrow(student, sessionId, [
    { bucket: "lesson-explanation", actor: student.owner, count: 6, windowMs: 10 * 60_000, message: "Please wait a few minutes before asking again." },
  ]);
  if (!data.decision) throw new DriveError(409, "Make a decision first.", "invalid-transition");
  if (data.decision.explanationSource === "ai") return snapshotOf(data);
  if (!coachEnabled()) throw new DriveError(503, "The AI coach is not available right now.", "coach-unavailable");
  enforce();
  const { choice, extra, coachName } = coachContext(student, data, scenario);
  if (!choice) throw new DriveError(409, "Make a decision first.", "invalid-transition");
  let text: string;
  try {
    text = await explainDecision(student.owner, scenario, choice, coachName, extra, onDelta);
  } catch {
    throw new DriveError(502, "The coach couldn't respond right now. Please try again.", "ai-response-failed");
  }
  // Only the request that stores the explanation adds the coach message, so a double request cannot repeat it.
  const after = await applyWrites(student.owner, session.id, [aiExplanationStatement(student.owner, session.id, text).statement]);
  return snapshotOf(after.data!);
}

export async function transcribeTurn(student: DriveStudent, sessionId: string, audio: Blob, filename: string) {
  if (!voiceEnabled()) throw new DriveError(503, "Voice coaching is not available. You can type your question instead.", "voice-unavailable");
  const { session, enforce } = await loadOrThrow(student, sessionId, [
    { bucket: "lesson-voice", actor: student.owner, count: 30, windowMs: 10 * 60_000, message: "You've sent a lot of voice messages. Please wait a few minutes." },
    { bucket: "lesson-voice", actor: "all", count: 1200, windowMs: 3600_000, message: "Voice coaching is busy. Please type your question or try again shortly." },
  ]);
  if (!coachAvailableIn(session.state)) throw new DriveError(409, "The coach isn't available at this step.", "invalid-transition");
  enforce();
  let text: string;
  try {
    text = await transcribe(audio, filename);
  } catch {
    throw new DriveError(502, "We couldn't process your voice message. Please try again.", "voice-processing-failed");
  }
  if (text.length < 2) throw new DriveError(422, "We couldn't hear anything. Hold the microphone closer and try again.", "empty-transcript");
  return text.slice(0, 800);
}

/**
 * One typed or spoken question. The lesson is read and rate-limited in one round trip; after the AI answers,
 * the student's message, the lesson event and the coach's reply are saved together in a second one.
 */
export async function coachTurn(
  student: DriveStudent, sessionId: string, text: string, via: CoachMessage["via"], image?: TurnImage, onDelta?: (text: string) => void,
) {
  if (!coachEnabled()) throw new DriveError(503, "The AI coach is not available right now.", "coach-unavailable");
  const limits: Limit[] = [
    { bucket: "lesson-coach", actor: student.owner, count: 40, windowMs: 10 * 60_000, message: "You've asked a lot of questions. Please wait a few minutes." },
    { bucket: "lesson-coach", actor: "all", count: 2400, windowMs: 3600_000, message: "The coach is busy. Please try again shortly." },
    ...(image ? [{ bucket: "lesson-image", actor: student.owner, count: 15, windowMs: 10 * 60_000, message: "You've shared a lot of photos. Please wait a few minutes." }] : []),
  ];
  const { data, session, scenario, enforce } = await loadOrThrow(student, sessionId, limits);
  if (!coachAvailableIn(session.state)) throw new DriveError(409, "The coach isn't available at this step.", "invalid-transition");
  enforce();

  // Only a newly shared photo is marked in the transcript; a follow-up question is saved as asked.
  const saved = image && !image.earlier ? `${photoMarker}${text || "I'm sharing a photo."}` : text;
  const question = addMessageStatement(student.owner, session.id, "student", saved, via);
  const eventStatement = applyEventStatement(student.owner, session.id, "COACH_MESSAGE");
  // What the lesson will look like once the question is saved, so the AI sees the same thing the next read will.
  const advancedState = sourcesFor("COACH_MESSAGE").includes(session.state) ? nextState(session.state, "COACH_MESSAGE")! : session.state;
  const asked: CoachMessage = { id: question.id, role: "student", text: saved, via, createdAt: new Date().toISOString() };
  const ahead: LessonData = { ...data, session: { ...session, state: advancedState }, messages: [...data.messages, asked] };

  const writes: Statement[] = [question.statement, eventStatement];
  let coachMessageId: string | null = null;
  let coachError: string | null = null;
  try {
    const { choice, extra, history, coachName } = coachContext(student, ahead, scenario);
    const reply = await coachReply(student.owner, scenario, advancedState, choice, coachName, history, image, extra, onDelta);
    const answer = addMessageStatement(student.owner, session.id, "coach", reply, "text");
    coachMessageId = answer.id;
    writes.push(answer.statement);
  } catch (error) {
    coachError = error instanceof ProviderError && error.kind === "timeout"
      ? "The coach took too long to answer. Try asking again."
      : "The coach couldn't respond right now. Try asking again.";
  }
  const after = await applyWrites(student.owner, session.id, writes);
  return { session: snapshotOf(after.data!), studentMessageId: question.id, coachMessageId, coachError };
}

/** Re-answers the latest unanswered student message (used by "Retry" after an AI failure). */
export async function retryCoachTurn(student: DriveStudent, sessionId: string, onDelta?: (text: string) => void) {
  const { data, session, scenario, enforce } = await loadOrThrow(student, sessionId, [
    { bucket: "lesson-coach", actor: student.owner, count: 40, windowMs: 10 * 60_000, message: "You've asked a lot of questions. Please wait a few minutes." },
  ]);
  const context = coachContext(student, data, scenario);
  const last = context.history.at(-1);
  if (!last || last.role !== "student") throw new DriveError(409, "There is no unanswered question to retry.", "nothing-to-retry");
  if (!coachEnabled()) throw new DriveError(503, "The AI coach is not available right now.", "coach-unavailable");
  enforce();
  let reply: string;
  try {
    reply = await coachReply(student.owner, scenario, session.state, context.choice, context.coachName, context.history, undefined, context.extra, onDelta);
  } catch {
    throw new DriveError(502, "The coach couldn't respond right now. Please try again.", "ai-response-failed");
  }
  const answer = addMessageStatement(student.owner, session.id, "coach", reply, "text");
  const after = await applyWrites(student.owner, session.id, [answer.statement]);
  return { session: snapshotOf(after.data!), studentMessageId: last.id, coachMessageId: answer.id, coachError: null };
}

/** What the browser may ask to hear: a saved coach message, or one scripted line of the lesson by id. */
export type SpeechTarget = { messageId: string } | { cueId: string };

const speechDayMessage = "The coach's voice has reached today's limit. You can still read every line.";

const cacheControl = {
  // A scripted line never changes for a given text and voice (the URL carries a version of both).
  cue: "private, max-age=604800, immutable",
  message: "private, max-age=600",
};

/**
 * Speech for a saved coach message or a scripted line. Replies are streamed so playback can start with the
 * first bytes; scripted lines are also cached in memory, so replays and other students' identical lines skip
 * the speech provider entirely.
 */
export async function speakMessage(student: DriveStudent, sessionId: string, target: SpeechTarget) {
  if (!voiceEnabled()) throw new DriveError(503, "Spoken replies are not available.", "voice-unavailable");
  const { data, scenario, enforce } = await loadOrThrow(student, sessionId, [
    { bucket: "lesson-speech", actor: student.owner, count: 100, windowMs: 10 * 60_000, message: "Please wait a moment before replaying audio." },
    { bucket: "lesson-speech-student-day", actor: student.owner, count: 1000, windowMs: 24 * 3600_000, message: speechDayMessage },
  ]);
  let text: string;
  if ("messageId" in target) {
    const message = data.messages.find((candidate) => candidate.id === target.messageId);
    if (!message || message.role !== "coach") throw new DriveError(404, "That coach message was not found.", "message-not-found");
    text = message.text;
  } else {
    // Only approved lesson text is ever synthesized for a cue, never text the browser sends.
    const line = cueText(scenario, target.cueId, firstName(student));
    if (!line) throw new DriveError(404, "That coach line was not found.", "cue-not-found");
    text = line;
  }
  enforce();
  // The student's chosen coach voice (or the academy's), the same one their live calls use.
  const { speech: voice } = voicesOf(data.coach);
  const isCue = "cueId" in target;
  const headers = { "Cache-Control": isCue ? cacheControl.cue : cacheControl.message };
  const key = createHash("sha256").update(`${voice}\n${speechStyle}\n${text}`).digest("hex");
  const known = isCue ? cachedClip(key) : null;
  if (known) return new Response(known.bytes, { headers: { ...headers, "Content-Type": known.type } });
  // Counted only when speech is really made, so refused or repeated requests can't use up everyone's day.
  await limit("lesson-speech-day", "all", 6000, 24 * 3600_000, speechDayMessage);
  try {
    const audio = await synthesize(text, voice, speechStyle);
    const type = audio.headers.get("content-type") ?? "audio/mpeg";
    if (!isCue || !audio.body) return new Response(audio.body, { headers: { ...headers, "Content-Type": type } });
    // One copy plays while the other fills the cache.
    const [playing, saving] = audio.body.tee();
    void new Response(saving).arrayBuffer().then((bytes) => rememberClip(key, { bytes, type })).catch(() => undefined);
    return new Response(playing, { headers: { ...headers, "Content-Type": type } });
  } catch {
    throw new DriveError(502, "The coach's voice couldn't be played. Try again.", "audio-failed");
  }
}

/**
 * Saves the student's own plan and has the coach reflect on it. The plan is kept even if the AI fails
 * (the student can retry); repeating the same plan never duplicates it or its reply.
 */
export async function submitPlan(student: DriveStudent, sessionId: string, text: string) {
  const { data, session, scenario, enforce } = await loadOrThrow(student, sessionId, [
    { bucket: "lesson-plan", actor: student.owner, count: 10, windowMs: 10 * 60_000, message: "Please wait a few minutes before changing your plan again." },
  ]);
  if (session.state !== "LEARNING_SUMMARY") throw new DriveError(409, "You can write your plan on the lesson summary.", "invalid-transition");
  enforce();
  const writes: Statement[] = [
    savePlanStatement(student.owner, session.id, text),
    addMessageOnceStatement(student.owner, session.id, "student", planMessageText(text), "text", `plan:${session.id}:${text}`),
  ];
  // The same plan already has the coach's answer (found by id, not by position in the chat).
  const answered = data.plan?.text === text ? data.plan.reflectionId : null;
  let coachMessageId = answered && data.messages.some((message) => message.id === answered) ? answered : null;
  let coachError: string | null = null;
  const context = coachContext(student, data, scenario);
  if (!coachMessageId && coachEnabled() && context.choice) {
    try {
      const reply = await reflectOnPlan(student.owner, scenario, context.choice, context.coachName, text, context.extra);
      const answer = addMessageStatement(student.owner, session.id, "coach", reply, "text");
      coachMessageId = answer.id;
      writes.push(answer.statement, setPlanReflectionStatement(student.owner, session.id, answer.id));
    } catch {
      coachError = "The coach couldn't respond right now. Your plan is saved; try again.";
    }
  }
  const after = await applyWrites(student.owner, session.id, writes);
  if (after.writes[0].length === 0) throw new DriveError(409, "You can write your plan on the lesson summary.", "invalid-transition");
  return { session: snapshotOf(after.data!), coachMessageId, coachError };
}

async function deliverCompletion(student: DriveStudent, session: SessionRow, outcome: "safer" | "risky" | null) {
  const status = await syncCompletion({
    sessionId: session.id,
    scenarioId: session.scenarioId,
    student: { reference: student.owner, email: student.email, name: student.name },
    outcome,
    completedAt: session.completedAt!,
  });
  return await applyWrites(student.owner, session.id, [recordSyncStatement(student.owner, session.id, status)]);
}

/** Completion is saved locally first; a failed course sync never loses the completion and can be retried. */
export async function completeLesson(student: DriveStudent, sessionId: string) {
  const { session, enforce } = await loadOrThrow(student, sessionId, [
    { bucket: "lesson-complete", actor: student.owner, count: 20, windowMs: 60_000, message: "Wait a moment before trying again." },
  ]);
  enforce();
  const { data } = await applyWrites(student.owner, session.id, [completeSessionStatement(student.owner, session.id)]);
  if (!data?.session.completedAt) throw new DriveError(409, "Finish the lesson summary before completing.", "invalid-transition");
  if (data.session.syncStatus === "synced") return snapshotOf(data);
  return snapshotOf((await deliverCompletion(student, data.session, data.decision?.outcome ?? null)).data!);
}
