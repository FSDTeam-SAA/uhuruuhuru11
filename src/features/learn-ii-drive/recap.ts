import type { SessionSnapshot } from "./contracts";
import { resolveChoice, type ScenarioChoice, type ScenarioDefinition } from "./scenarios";

/** How the student's practice compares with their first decision; fixed rules, no AI and no score. */
export type Reflection = "steady" | "wavered" | "improved" | "transferred" | "needs-practice" | "unpracticed";

/** Tries at one practice question: how many, and the 1-based number of the first one that chose the safer response. */
export type RoundSummary = { tries: number; saferOnTry: number | null };

export type Recap = {
  first: ScenarioChoice;
  /** Tries at the repeat of the first question. */
  tries: number;
  /** 1-based number of the first repeat try that chose the safer response, or null if none did. */
  saferOnTry: number | null;
  /** Tries at the harder version. */
  challenge: RoundSummary;
  reflection: Reflection;
};

/** All a recap needs, so results pages never have to load a conversation. */
export type RecapInput = {
  decision: { choiceId: string } | null;
  practice: readonly Pick<SessionSnapshot["practice"][number], "choiceId" | "outcome">[];
};

function summarize(attempts: RecapInput["practice"]): RoundSummary {
  const index = attempts.findIndex((attempt) => attempt.outcome === "safer");
  return { tries: attempts.length, saferOnTry: index === -1 ? null : index + 1 };
}

/** Builds the end-of-lesson recap from what the server stored; null until a decision exists. */
export function buildRecap(scenario: ScenarioDefinition, session: RecapInput): Recap | null {
  const first = session.decision && resolveChoice(scenario, session.decision.choiceId);
  if (!first) return null;
  const challengeIds = new Set(scenario.challenge.choices.map((choice) => choice.id));
  const repeat = summarize(session.practice.filter((attempt) => !challengeIds.has(attempt.choiceId)));
  const challenge = summarize(session.practice.filter((attempt) => challengeIds.has(attempt.choiceId)));
  const total = repeat.tries + challenge.tries;
  const reflection: Reflection =
    total === 0 ? "unpracticed"
    : challenge.saferOnTry !== null ? "transferred"
    : repeat.saferOnTry === null ? "needs-practice"
    : first.outcome === "risky" ? "improved"
    : repeat.saferOnTry === 1 ? "steady"
    : "wavered";
  return { first, tries: repeat.tries, saferOnTry: repeat.saferOnTry, challenge, reflection };
}

/** Questions the student asked the coach during this attempt (typed, spoken or live). */
export function questionsAsked(session: Pick<SessionSnapshot, "messages">) {
  return session.messages.filter((message) => message.role === "student").length;
}

export const reflectionText: Record<Reflection, string> = {
  steady: "You chose the safer response at the start and again in practice. Keep it automatic: space first, then patience.",
  wavered: "You started with the safer response, tried another in practice, then came back to it. Knowing why the others fail is what makes the safer one stick.",
  improved: "Your first instinct was the riskier one; in practice you chose the safer response. That shift is exactly what this lesson is for.",
  transferred: "You chose the safer response when the situation changed, not just when it repeated. That means you are applying the idea, not recognizing an answer.",
  "needs-practice": "You haven't chosen the safer response in practice yet. Watch the replay again or talk it through with your coach, then give it another try.",
  unpracticed: "You didn't try the practice question in this attempt. Practicing a decision once makes it easier to make in real traffic.",
};

const describe = (round: RoundSummary) => round.saferOnTry === null
  ? `${round.tries} ${round.tries === 1 ? "try" : "tries"}, not safer yet`
  : round.saferOnTry === 1 ? "safer on the first try" : `safer on try ${round.saferOnTry}`;

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Each practice question on its own, for results pages. */
export function practiceRounds(recap: Recap) {
  return {
    // The lesson skips the repeat when the first decision was already the safer one.
    repeat: recap.tries > 0 ? sentence(describe({ tries: recap.tries, saferOnTry: recap.saferOnTry }))
      : recap.first.outcome === "safer" ? "Skipped, safer first" : "Not tried",
    challenge: recap.challenge.tries > 0 ? sentence(describe(recap.challenge)) : "Not tried",
  };
}

/** Short description of the practice for the recap tiles. */
export function practiceSummary(recap: Recap) {
  const parts = [
    ...(recap.tries > 0 ? [describe({ tries: recap.tries, saferOnTry: recap.saferOnTry })] : []),
    ...(recap.challenge.tries > 0 ? [`harder version: ${describe(recap.challenge)}`] : []),
  ];
  if (parts.length === 0) return "Not tried";
  return sentence(parts.join(" · "));
}
