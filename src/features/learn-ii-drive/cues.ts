import type { CoachMessage, SessionSnapshot } from "./contracts";
import { practiceRound, type ScenarioDefinition } from "./scenarios";

/** What the coach says at this moment. `id` changes whenever the line should be said (and spoken) again. */
export type CoachCue = { id: string; text: string };

const planPrefix = "My plan: ";

/**
 * The scripted line for the student's current step, or null when the step has its own coach moment (the
 * consequence explanation) or none. Pure and shared: the browser shows it, the server re-derives it before
 * synthesizing speech, so only approved lesson text is ever spoken for a cue.
 */
export function cueFor(scenario: ScenarioDefinition, session: SessionSnapshot, firstName: string | null): CoachCue | null {
  const id = cueIdFor(scenario, session);
  const text = id ? cueText(scenario, id, firstName) : null;
  return id && text ? { id, text } : null;
}

function cueIdFor(scenario: ScenarioDefinition, session: SessionSnapshot): string | null {
  switch (session.state) {
    case "LESSON_INTRODUCTION":
      return "welcome";
    case "AWAITING_STUDENT_DECISION":
      return "decision";
    case "SAFER_REPLAY_PLAYING":
      return session.decision?.outcome === "safer" ? "replay-safer" : "replay-risky";
    case "PRACTICE_CHECK": {
      const round = practiceRound(scenario, session);
      if (round === "done") return null;
      const challengeIds = new Set(scenario.challenge.choices.map((choice) => choice.id));
      const roundTries = session.practice.filter((attempt) => challengeIds.has(attempt.choiceId) === (round === "challenge")).length;
      return `${round}:${roundTries}`;
    }
    case "LEARNING_SUMMARY":
      return session.plan ? null : "plan";
    default:
      return null;
  }
}

/**
 * Lines the student is likely to hear next, so their audio can be fetched while they read the current step.
 * Only a guess: a wrong guess costs one cached clip, and the line is always spoken from the server on demand.
 */
export function likelyNextCueIds(scenario: ScenarioDefinition, session: SessionSnapshot): string[] {
  switch (session.state) {
    case "LESSON_INTRODUCTION":
    case "SCENARIO_PLAYING":
      return ["decision"];
    case "AWAITING_STUDENT_DECISION":
    case "CONSEQUENCE_EXPLANATION":
    case "AI_COACH_CONVERSATION":
      return session.decision ? [session.decision.outcome === "safer" ? "replay-safer" : "replay-risky"] : [];
    case "SAFER_REPLAY_PLAYING":
      return ["repeat:0"];
    case "PRACTICE_CHECK": {
      const id = cueIdFor(scenario, session);
      const [round, tries] = id?.split(":") ?? [];
      if (!round) return ["plan"];
      return [`${round}:${Number(tries) + 1}`, ...(round === "repeat" ? ["challenge:0"] : ["plan"])];
    }
    default:
      return [];
  }
}

/**
 * The approved text of any scripted line of the lesson, by id (null for an id the lesson does not have).
 * The browser can ask to hear (or prefetch) a line, but the words always come from the lesson content.
 */
export function cueText(scenario: ScenarioDefinition, id: string, firstName: string | null): string | null {
  const { coachCues: cues } = scenario;
  const fixed: Record<string, string> = {
    welcome: cues.welcome, decision: cues.decision, "replay-safer": cues.replayAfterSafer, "replay-risky": cues.replayAfterRisky, plan: cues.plan,
  };
  const round = /^(repeat|challenge):(\d{1,2})$/.exec(id);
  const text = round
    ? (round[1] === "challenge" ? (round[2] === "0" ? cues.challenge : cues.challengeRetry) : (round[2] === "0" ? cues.practice : cues.practiceRetry))
    : fixed[id];
  return text ? text.replaceAll("{name}", firstName ? ` ${firstName}` : "") : null;
}

/** Text saved in the transcript for a submitted plan; also how the plan's own message is found again. */
export function planMessageText(plan: string) {
  return `${planPrefix}${plan}`;
}

/** The coach's reply to the student's current plan, once there is one (found by the id stored with the plan). */
export function planReflection(session: SessionSnapshot): CoachMessage | null {
  const id = session.plan?.reflectionId;
  return (id && session.messages.find((message) => message.id === id && message.role === "coach")) || null;
}
