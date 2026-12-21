import { roadRage } from "./road-rage";
import { scenarioSchema, type ScenarioChoice, type ScenarioDefinition, type StoryBeat } from "./schema";

// Validated once at module load so a malformed definition fails loudly in tests and builds.
const scenarios: ReadonlyMap<string, ScenarioDefinition> = new Map(
  [roadRage].map((definition) => {
    const parsed = scenarioSchema.parse(definition);
    return [parsed.id, parsed];
  }),
);

export function getScenario(id: string) {
  return scenarios.get(id) ?? null;
}

export function listScenarios() {
  return [...scenarios.values()];
}

/** Deterministic decision resolver: the outcome is fixed by configuration, never by the AI. */
export function resolveChoice(scenario: ScenarioDefinition, choiceId: string): ScenarioChoice | null {
  return scenario.choices.find((choice) => choice.id === choiceId) ?? null;
}

export function saferChoice(scenario: ScenarioDefinition) {
  return scenario.choices.find((choice) => choice.outcome === "safer")!;
}

/** Which question a practice try answered: the first decision again, or the harder follow-up. */
export type PracticeRound = "repeat" | "challenge";

/** Resolves a practice choice from either question; ids are unique across both (checked by the schema). */
export function resolvePracticeChoice(scenario: ScenarioDefinition, choiceId: string): { choice: ScenarioChoice; round: PracticeRound } | null {
  const repeat = resolveChoice(scenario, choiceId);
  if (repeat) return { choice: repeat, round: "repeat" };
  const challenge = scenario.challenge.choices.find((choice) => choice.id === choiceId);
  return challenge ? { choice: challenge, round: "challenge" } : null;
}

type Progress = { decision: { outcome: "safer" | "risky" } | null; practice: readonly { choiceId: string; outcome: "safer" | "risky" }[] };

/**
 * The practice question the student should see next, derived from what the server stored so it survives a
 * refresh. A student who chose the safer response first, or got it right on the repeat, moves on to the
 * harder version; a safer answer there finishes practice.
 */
export function practiceRound(scenario: ScenarioDefinition, progress: Progress): PracticeRound | "done" {
  const challengeIds = new Set(scenario.challenge.choices.map((choice) => choice.id));
  const tries = progress.practice.map((attempt) => ({ ...attempt, challenge: challengeIds.has(attempt.choiceId) }));
  if (tries.some((attempt) => attempt.challenge && attempt.outcome === "safer")) return "done";
  if (progress.decision?.outcome === "safer" || tries.some((attempt) => !attempt.challenge && attempt.outcome === "safer")) return "challenge";
  return "repeat";
}

export type { ScenarioChoice, ScenarioDefinition, ScenarioMedia, StoryBeat } from "./schema";

/**
 * How long a storyboard moment stays up before the next one. Unless the lesson sets it, it follows reading time
 * (a short base plus a little per character), so a short line does not hold the student for a fixed 4.5 s.
 */
export function beatDuration(beat: StoryBeat) {
  return beat.durationMs ?? Math.min(6000, Math.max(2500, 1200 + 55 * beat.caption.length));
}
