import { roadRage } from "./road-rage";
import { scenarioSchema, type ScenarioChoice, type ScenarioDefinition } from "./schema";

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

export type { ScenarioChoice, ScenarioDefinition, ScenarioMedia, StoryBeat } from "./schema";
