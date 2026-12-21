import { z } from "zod";

/**
 * A scenario is configuration, not code: new lessons reuse the same player,
 * decision resolver and coach by adding a definition that satisfies this schema.
 */
const localAsset = z.string().regex(/^\/[\w\-/.]+$/, "Media must be a local, same-origin path.");

/** One captioned moment of a storyboard. Focus values position the camera on the still image. */
export const storyBeatSchema = z.object({
  id: z.string().min(1),
  caption: z.string().min(1),
  /** How long the moment stays on screen. Omit it to let the caption's length decide (see `beatDuration`). */
  durationMs: z.number().int().min(1500).max(20_000).optional(),
  image: localAsset.optional(),
  focus: z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100), zoom: z.number().min(1).max(3) }),
  emphasis: z.enum(["calm", "tension", "danger", "safe"]).default("calm"),
});

/**
 * Media can be a real video (preferred once the academy supplies licensed clips)
 * or a storyboard of captioned beats over approved stills.
 */
export const scenarioMediaSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("video"),
    src: localAsset,
    poster: localAsset,
    captionsSrc: localAsset.optional(),
    alt: z.string().min(1),
  }),
  z.object({
    kind: z.literal("storyboard"),
    poster: localAsset,
    alt: z.string().min(1),
    beats: z.array(storyBeatSchema).min(1),
  }),
]);

export const choiceSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  label: z.string().min(1),
  detail: z.string().min(1),
  outcome: z.enum(["safer", "risky"]),
  consequence: z.object({
    headline: z.string().min(1),
    summary: z.string().min(1),
    consequences: z.array(z.string().min(1)).min(1),
    risks: z.array(z.string().min(1)).min(1),
    escalation: z.string().min(1),
    saferResponse: z.string().min(1),
    /** Short "and then…" beats that show where a risky choice leads; the safer choice is covered by the replay. */
    sequence: z.array(storyBeatSchema).min(1).optional(),
  }),
});

/** Scripted, academy-approved lines the coach says at each moment of the lesson. `{name}` is replaced by the student's first name. */
export const coachCuesSchema = z.object({
  welcome: z.string().min(1),
  decision: z.string().min(1),
  replayAfterRisky: z.string().min(1),
  replayAfterSafer: z.string().min(1),
  practice: z.string().min(1),
  practiceRetry: z.string().min(1),
  challenge: z.string().min(1),
  challengeRetry: z.string().min(1),
  plan: z.string().min(1),
});

export const scenarioSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  version: z.number().int().positive(),
  /** Content must be approved by the academy before it is presented as final teaching material. */
  reviewStatus: z.enum(["draft", "approved"]),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  tagline: z.string().min(1),
  introduction: z.string().min(1),
  objectives: z.array(z.string().min(1)).min(1),
  estimatedMinutes: z.number().int().positive(),
  briefing: z.object({
    happening: z.string().min(1),
    trigger: z.string().min(1),
    feeling: z.string().min(1),
  }),
  media: scenarioMediaSchema,
  checkpoint: z.object({ prompt: z.string().min(1), helper: z.string().min(1) }),
  choices: z.array(choiceSchema).min(2),
  saferReplay: z.object({
    title: z.string().min(1),
    introduction: z.string().min(1),
    media: scenarioMediaSchema,
    keyDifference: z.string().min(1),
    behaviors: z.array(z.string().min(1)).min(1),
  }),
  /** A harder follow-up after the repeat question: the same driver, a twist the student has not seen. */
  challenge: z.object({
    situation: z.string().min(1),
    prompt: z.string().min(1),
    choices: z.array(choiceSchema).min(2),
  }),
  coachCues: coachCuesSchema,
  takeaway: z.string().min(1),
  coachGuidance: z.string().min(1),
}).superRefine((scenario, context) => {
  if (!scenario.choices.some((choice) => choice.outcome === "safer")) {
    context.addIssue({ code: "custom", message: "A scenario needs at least one safer choice." });
  }
  if (!scenario.challenge.choices.some((choice) => choice.outcome === "safer")) {
    context.addIssue({ code: "custom", message: "The harder version needs at least one safer choice." });
  }
  // Practice tries store only a choice id, so ids must identify one choice across both sets.
  const ids = [...scenario.choices, ...scenario.challenge.choices].map((choice) => choice.id);
  if (new Set(ids).size !== ids.length) {
    context.addIssue({ code: "custom", message: "Choice ids must be unique." });
  }
});

export type StoryBeat = z.infer<typeof storyBeatSchema>;
export type ScenarioMedia = z.infer<typeof scenarioMediaSchema>;
export type CoachCues = z.infer<typeof coachCuesSchema>;
export type ScenarioChoice = z.infer<typeof choiceSchema>;
export type ScenarioDefinition = z.infer<typeof scenarioSchema>;
