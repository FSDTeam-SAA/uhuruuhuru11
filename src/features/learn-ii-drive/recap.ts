import type { SessionSnapshot } from "./contracts";
import { resolveChoice, type ScenarioChoice, type ScenarioDefinition } from "./scenarios";

/** How the student's practice compares with their first decision; fixed rules, no AI and no score. */
export type Reflection = "steady" | "wavered" | "improved" | "needs-practice" | "unpracticed";

export type Recap = {
  first: ScenarioChoice;
  tries: number;
  /** 1-based number of the first practice try that chose the safer response, or null if none did. */
  saferOnTry: number | null;
  /** Questions the student asked the coach during this attempt (typed, spoken or live). */
  coachQuestions: number;
  reflection: Reflection;
};

/** Builds the end-of-lesson recap from what the server stored; null until a decision exists. */
export function buildRecap(scenario: ScenarioDefinition, session: SessionSnapshot): Recap | null {
  const first = session.decision && resolveChoice(scenario, session.decision.choiceId);
  if (!first) return null;
  const index = session.practice.findIndex((attempt) => attempt.outcome === "safer");
  const saferOnTry = index === -1 ? null : index + 1;
  const tries = session.practice.length;
  const reflection: Reflection =
    tries === 0 ? "unpracticed"
    : saferOnTry === null ? "needs-practice"
    : first.outcome === "risky" ? "improved"
    : saferOnTry === 1 ? "steady"
    : "wavered";
  return {
    first, tries, saferOnTry, reflection,
    coachQuestions: session.messages.filter((message) => message.role === "student").length,
  };
}

export const reflectionText: Record<Reflection, string> = {
  steady: "You chose the safer response at the start and again in practice. Keep it automatic: space first, then patience.",
  wavered: "You started with the safer response, tried another in practice, then came back to it. Knowing why the others fail is what makes the safer one stick.",
  improved: "Your first instinct was the riskier one; in practice you chose the safer response. That shift is exactly what this lesson is for.",
  "needs-practice": "You haven't chosen the safer response in practice yet. Watch the replay again or talk it through with your coach, then give it another try.",
  unpracticed: "You didn't try the practice question in this attempt. Practicing a decision once makes it easier to make in real traffic.",
};

/** Short description of the practice for the recap tiles. */
export function practiceSummary(recap: Recap) {
  if (recap.tries === 0) return "Not tried";
  if (recap.saferOnTry === null) return `${recap.tries} ${recap.tries === 1 ? "try" : "tries"}, not safer yet`;
  return recap.saferOnTry === 1 ? "Safer on the first try" : `Safer on try ${recap.saferOnTry}`;
}
