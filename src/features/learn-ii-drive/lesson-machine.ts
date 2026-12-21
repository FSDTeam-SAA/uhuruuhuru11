/**
 * Lesson state machine shared by the server (authority) and the client (rendering).
 * Only persisted states are stored; loading and error states are transient phases
 * the client shows while it waits for, or recovers from, a server response.
 */
export const persistedStates = [
  "LESSON_INTRODUCTION",
  "SCENARIO_PLAYING",
  "AWAITING_STUDENT_DECISION",
  "CONSEQUENCE_EXPLANATION",
  "AI_COACH_CONVERSATION",
  "SAFER_REPLAY_PLAYING",
  /** The student chooses again after the replay; the choices are scored by configuration, never by the AI. */
  "PRACTICE_CHECK",
  "LEARNING_SUMMARY",
  "COMPLETED",
] as const;

export const transientStates = [
  "NOT_STARTED",
  "INITIALIZING",
  "ACCESS_VALIDATION",
  "SCENARIO_LOADING",
  "DECISION_PROCESSING",
  "SAFER_REPLAY_LOADING",
  "COMPLETING",
] as const;

export const errorStates = [
  "ACCESS_FAILED",
  "SCENARIO_LOAD_FAILED",
  "VOICE_PERMISSION_DENIED",
  "VOICE_PROCESSING_FAILED",
  "AI_RESPONSE_FAILED",
  "REPLAY_LOAD_FAILED",
  "PROGRESS_SYNC_FAILED",
] as const;

export type PersistedState = (typeof persistedStates)[number];
export type LessonState = PersistedState | (typeof transientStates)[number] | (typeof errorStates)[number];

/** Events the browser may request through the generic events endpoint. */
export const clientEvents = [
  "START_LESSON",
  "REACHED_CHECKPOINT",
  "WATCH_AGAIN",
  "CONTINUE_TO_REPLAY",
  "REPLAY_FINISHED",
  "PRACTICE_FINISHED",
  "REPLAY_AGAIN",
] as const;
export type ClientEvent = (typeof clientEvents)[number];

/** Events only the server raises, after validating a decision, a coach turn or completion. */
export type ServerEvent = "DECIDE" | "COACH_MESSAGE" | "COMPLETE";
export type LessonEvent = ClientEvent | ServerEvent;

const transitions: Record<LessonEvent, Partial<Record<PersistedState, PersistedState>>> = {
  START_LESSON: { LESSON_INTRODUCTION: "SCENARIO_PLAYING" },
  REACHED_CHECKPOINT: { SCENARIO_PLAYING: "AWAITING_STUDENT_DECISION" },
  WATCH_AGAIN: { AWAITING_STUDENT_DECISION: "SCENARIO_PLAYING" },
  DECIDE: { AWAITING_STUDENT_DECISION: "CONSEQUENCE_EXPLANATION" },
  COACH_MESSAGE: {
    // The student can talk to the coach at any point; only these two steps change state.
    LESSON_INTRODUCTION: "LESSON_INTRODUCTION",
    SCENARIO_PLAYING: "SCENARIO_PLAYING",
    AWAITING_STUDENT_DECISION: "AWAITING_STUDENT_DECISION",
    CONSEQUENCE_EXPLANATION: "AI_COACH_CONVERSATION",
    AI_COACH_CONVERSATION: "AI_COACH_CONVERSATION",
    SAFER_REPLAY_PLAYING: "SAFER_REPLAY_PLAYING",
    PRACTICE_CHECK: "PRACTICE_CHECK",
    LEARNING_SUMMARY: "LEARNING_SUMMARY",
    COMPLETED: "COMPLETED",
  },
  CONTINUE_TO_REPLAY: { CONSEQUENCE_EXPLANATION: "SAFER_REPLAY_PLAYING", AI_COACH_CONVERSATION: "SAFER_REPLAY_PLAYING" },
  REPLAY_FINISHED: { SAFER_REPLAY_PLAYING: "PRACTICE_CHECK" },
  // The server also requires at least one recorded practice attempt before allowing this.
  PRACTICE_FINISHED: { PRACTICE_CHECK: "LEARNING_SUMMARY" },
  REPLAY_AGAIN: { LEARNING_SUMMARY: "SAFER_REPLAY_PLAYING" },
  COMPLETE: { LEARNING_SUMMARY: "COMPLETED" },
};

export function nextState(state: PersistedState, event: LessonEvent): PersistedState | null {
  return transitions[event][state] ?? null;
}

/** States from which an event is allowed; used to build guarded, race-safe SQL updates. */
export function sourcesFor(event: LessonEvent): PersistedState[] {
  return Object.keys(transitions[event]) as PersistedState[];
}

/** The coach is available at every step of the lesson. */
export function coachAvailableIn(state: PersistedState) {
  return nextState(state, "COACH_MESSAGE") !== null;
}

export const methodology = [
  { key: "see", brand: "II See", label: "Watch" },
  { key: "experience", brand: "II Experience", label: "Decide" },
  { key: "learn", brand: "II Learn", label: "Understand" },
  { key: "practice", brand: "II Practice", label: "Practice" },
  { key: "master", brand: "II Master", label: "Master" },
] as const;

export function methodologyStep(state: PersistedState) {
  switch (state) {
    case "LESSON_INTRODUCTION":
    case "SCENARIO_PLAYING":
      return 0;
    case "AWAITING_STUDENT_DECISION":
      return 1;
    case "CONSEQUENCE_EXPLANATION":
    case "AI_COACH_CONVERSATION":
      return 2;
    case "SAFER_REPLAY_PLAYING":
    case "PRACTICE_CHECK":
      return 3;
    case "LEARNING_SUMMARY":
    case "COMPLETED":
      return 4;
  }
}

/** Most practice tries one attempt may record, so a stuck client cannot grow the table without bound. */
export const maxPracticeTries = 12;
