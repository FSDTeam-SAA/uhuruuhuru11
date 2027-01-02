import { z } from "zod";
import { syncStatusSchema, type CoachProfile } from "../contracts";
import { persistedStates, type PersistedState } from "../lesson-machine";
import { buildRecap, type Recap } from "../recap";
import { getScenario } from "../scenarios";
import { namedAccounts } from "@/features/auth/review";
import { batch, type Statement } from "./store";
import { coachColumns, parseStoredCoach, profileOf } from "./voice-coach";

/** Lesson results for the two dashboards, each read in one database round trip. Conversations are never loaded. */
export type Attempt = {
  id: string;
  scenarioId: string;
  number: number;
  state: PersistedState;
  startedAt: string;
  updatedAt: string;
  completedAt: string | null;
  /** Set aside by the student with "Restart". */
  restarted: boolean;
  sync: z.infer<typeof syncStatusSchema> | null;
  /** Null until the student has made a decision. */
  recap: Recap | null;
};

const attemptRow = z.object({
  id: z.string(), owner: z.string(), scenarioId: z.string(), attempt: z.coerce.number(), state: z.enum(persistedStates),
  createdAt: z.string(), updatedAt: z.string(), completedAt: z.string().nullable(), abandonedAt: z.string().nullable(),
  syncStatus: syncStatusSchema.nullable(), choiceId: z.string().nullable(),
});
const practiceRow = z.object({ sessionId: z.string(), choiceId: z.string(), outcome: z.enum(["safer", "risky"]) });

/** Attempts (newest first) and their practice tries, for the sessions `where` selects. */
function attemptStatements(where: string, params: unknown[]): Statement[] {
  return [
    {
      text: `SELECT s.id, s.owner, s.scenario_id, s.attempt, s.state, s.created_at, s.updated_at, s.completed_at, s.abandoned_at, s.sync_status, d.choice_id
        FROM lesson_sessions s LEFT JOIN lesson_decisions d ON d.session_id = s.id WHERE ${where} ORDER BY s.created_at DESC`,
      params,
    },
    {
      text: `SELECT p.session_id, p.choice_id, p.outcome FROM lesson_practice p JOIN lesson_sessions s ON s.id = p.session_id WHERE ${where} ORDER BY p.seq`,
      params,
    },
  ];
}

type Rows = Record<string, unknown>[];

function parseAttempts(sessions: Rows, tries: Rows) {
  const practice = Map.groupBy(z.array(practiceRow).parse(tries), (row) => row.sessionId);
  return z.array(attemptRow).parse(sessions).map((row): Attempt & { owner: string } => {
    const scenario = getScenario(row.scenarioId);
    return {
      id: row.id, owner: row.owner, scenarioId: row.scenarioId, number: row.attempt, state: row.state,
      startedAt: row.createdAt, updatedAt: row.updatedAt, completedAt: row.completedAt, restarted: row.abandonedAt !== null, sync: row.syncStatus,
      recap: scenario && buildRecap(scenario, { decision: row.choiceId ? { choiceId: row.choiceId } : null, practice: practice.get(row.id) ?? [] }),
    };
  });
}

export type LearnerProgress = {
  coach: CoachProfile;
  autoVoice: boolean | null;
  /** Newest first, without attempts the student restarted. */
  attempts: (Attempt & { plan: string | null })[];
};

/** Everything a student's own page shows. */
export async function learnerProgress(owner: string): Promise<LearnerProgress> {
  const mine = "s.owner = $1 AND s.abandoned_at IS NULL";
  const [sessions, tries, plans, coach, preferences] = await batch([
    ...attemptStatements(mine, [owner]),
    { text: `SELECT p.session_id, p.text FROM lesson_plans p JOIN lesson_sessions s ON s.id = p.session_id WHERE ${mine}`, params: [owner] },
    { text: `SELECT ${coachColumns} FROM drive_voice_coaches WHERE owner = $1`, params: [owner] },
    { text: "SELECT auto_voice FROM drive_students WHERE owner = $1", params: [owner] },
  ]);
  const plan = new Map(z.array(z.object({ sessionId: z.string(), text: z.string() })).parse(plans).map((row) => [row.sessionId, row.text]));
  return {
    coach: profileOf(coach[0] ? parseStoredCoach(coach[0]) : null),
    autoVoice: z.boolean().nullable().parse(preferences[0]?.autoVoice ?? null),
    attempts: parseAttempts(sessions, tries).map((attempt) => ({ ...attempt, plan: plan.get(attempt.id) ?? null })),
  };
}

export type DriverResult = {
  owner: string;
  name: string;
  email: string;
  /** "ended" when their access code has expired or been removed; their results stay. */
  access: "active" | "ended";
  status: "not-started" | "in-progress" | "completed";
  /** The very first decision this driver ever made, even in an attempt they restarted. */
  first: Recap["first"] | null;
  /** The first attempt that reached practice. It can be later than the attempt `first` comes from. */
  practice: Recap | null;
  /** When they first completed the lesson. */
  completedAt: string | null;
  lastActivity: string | null;
  /** Attempts with a decision, newest first: only opening the lesson is not an attempt. */
  attempts: Attempt[];
};

const practiced = (recap: Recap) => recap.tries + recap.challenge.tries > 0;

/**
 * One row per driver: everyone with a login, started or not, plus anyone else with lesson activity. Guests,
 * admins and `viewer` are left out. Holds results only: no conversations, written plans, coaches or photos,
 * because students are told that only they can see those.
 */
export async function driverResults(viewer: string): Promise<DriverResult[]> {
  const known = "s.owner NOT LIKE 'guest:%'";
  const [students, sessions, tries] = await batch([
    { text: "SELECT s.owner, s.name, s.email FROM drive_students s WHERE s.owner NOT LIKE 'guest:%'" },
    ...attemptStatements(known, []),
  ]);
  const accounts = namedAccounts();
  // To end an admin's access, let their account expire instead of deleting it, or they'd be listed as a driver.
  const hidden = new Set([viewer, ...accounts.filter((account) => account.role === "ADMIN").map((account) => `review:${account.email}`)]);
  const people = new Map<string, Pick<DriverResult, "owner" | "name" | "email" | "access">>();
  for (const student of z.array(z.object({ owner: z.string(), name: z.string(), email: z.string() })).parse(students)) {
    // A named account missing from the list below has been removed; other sign-ins are managed elsewhere.
    people.set(student.owner, { ...student, access: student.owner.startsWith("review:") ? "ended" : "active" });
  }
  for (const { email, name, expiresAt } of accounts) {
    people.set(`review:${email}`, { owner: `review:${email}`, name, email, access: Date.parse(expiresAt) > Date.now() ? "active" : "ended" });
  }
  const byOwner = Map.groupBy(parseAttempts(sessions, tries), (attempt) => attempt.owner);
  return [...people.values()].filter(({ owner }) => !hidden.has(owner)).map((person): DriverResult => {
    const opened = byOwner.get(person.owner) ?? [];
    const attempts = opened.filter((attempt) => attempt.recap);
    const recaps = attempts.flatMap((attempt) => attempt.recap ?? []);
    const completions = attempts.flatMap((attempt) => attempt.completedAt ?? []).sort();
    return {
      ...person,
      status: completions.length ? "completed" : opened.some((attempt) => attempt.recap || attempt.state !== "LESSON_INTRODUCTION") ? "in-progress" : "not-started",
      first: recaps.at(-1)?.first ?? null,
      practice: recaps.findLast(practiced) ?? null,
      completedAt: completions[0] ?? null,
      lastActivity: opened.map((attempt) => attempt.updatedAt).sort().at(-1) ?? null,
      attempts,
    };
  }).sort((a, b) => (b.lastActivity ?? "").localeCompare(a.lastActivity ?? "") || a.name.localeCompare(b.name));
}
