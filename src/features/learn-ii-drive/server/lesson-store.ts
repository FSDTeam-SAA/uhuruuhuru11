import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import type { CoachMessage, SessionSnapshot, SyncStatus } from "../contracts";
import { coachMessageSchema, syncStatusSchema } from "../contracts";
import { nextState, persistedStates, sourcesFor, type LessonEvent } from "../lesson-machine";
import type { ScenarioChoice, ScenarioDefinition } from "../scenarios";
import { query, queryOne } from "./store";

const sessionRow = z.object({
  id: z.string(),
  owner: z.string(),
  scenarioId: z.string(),
  scenarioVersion: z.coerce.number(),
  attempt: z.coerce.number(),
  state: z.enum(persistedStates),
  createdAt: z.string(),
  updatedAt: z.string(),
  completedAt: z.string().nullable(),
  abandonedAt: z.string().nullable(),
  syncStatus: syncStatusSchema.nullable(),
  syncAttempts: z.coerce.number(),
  syncedAt: z.string().nullable(),
});
export type SessionRow = z.infer<typeof sessionRow>;

const decisionRow = z.object({
  choiceId: z.string(),
  outcome: z.enum(["safer", "risky"]),
  decidedAt: z.string(),
  explanation: z.string().nullable(),
  explanationSource: z.enum(["ai", "lesson"]).nullable(),
});
export type DecisionRow = z.infer<typeof decisionRow>;

const now = () => new Date().toISOString();
const liveSession = "completed_at IS NULL AND abandoned_at IS NULL";
const sessionOrNull = (row: Record<string, unknown> | null) => (row ? sessionRow.parse(row) : null);

export async function getSession(owner: string, id: string) {
  return sessionOrNull(await queryOne("SELECT * FROM lesson_sessions WHERE id = $1 AND owner = $2", [id, owner]));
}

export async function findActiveSession(owner: string, scenarioId: string) {
  return sessionOrNull(await queryOne(
    `SELECT * FROM lesson_sessions WHERE owner = $1 AND scenario_id = $2 AND ${liveSession}`,
    [owner, scenarioId],
  ));
}

/** The student's newest attempt that has not been set aside, finished or not. */
export async function latestSession(owner: string, scenarioId: string) {
  return sessionOrNull(await queryOne(`
    SELECT * FROM lesson_sessions WHERE owner = $1 AND scenario_id = $2 AND abandoned_at IS NULL
    ORDER BY created_at DESC LIMIT 1
  `, [owner, scenarioId]));
}

/**
 * Returns the student's in-progress session, creating one only if none exists. The partial unique
 * index allows one live session per lesson, so concurrent first visits still share a session.
 */
export async function openSession(owner: string, scenario: ScenarioDefinition) {
  const active = await findActiveSession(owner, scenario.id);
  if (active) return active;
  const created = await queryOne(`
    INSERT INTO lesson_sessions (id, owner, scenario_id, scenario_version, attempt, state, created_at, updated_at)
    SELECT $1::text, $2::text, $3::text, $4::int,
      (SELECT COUNT(*)::int + 1 FROM lesson_sessions WHERE owner = $2::text AND scenario_id = $3::text),
      'LESSON_INTRODUCTION', $5::text, $5::text
    ON CONFLICT DO NOTHING
    RETURNING *
  `, [randomUUID(), owner, scenario.id, scenario.version, now()]);
  return sessionOrNull(created) ?? (await findActiveSession(owner, scenario.id))!;
}

/** Ends an unfinished attempt so the student can start the lesson again from the introduction. */
export async function abandonSession(owner: string, id: string) {
  await query(`UPDATE lesson_sessions SET abandoned_at = $1, updated_at = $1 WHERE id = $2 AND owner = $3 AND ${liveSession}`, [now(), id, owner]);
}

/**
 * Applies an event only if the stored state allows it. The guard lives in SQL so two concurrent
 * requests (double clicks, retries, two tabs) cannot both advance the lesson.
 */
export async function applyEvent(owner: string, id: string, event: LessonEvent) {
  const sources = sourcesFor(event);
  const cases = sources.map((source) => `WHEN '${source}' THEN '${nextState(source, event)}'`).join(" ");
  const placeholders = sources.map((_, index) => `$${index + 4}`).join(", ");
  return sessionOrNull(await queryOne(`
    UPDATE lesson_sessions SET state = CASE state ${cases} END, updated_at = $1
    WHERE id = $2 AND owner = $3 AND ${liveSession} AND state IN (${placeholders})
    RETURNING *
  `, [now(), id, owner, ...sources]));
}

export async function getDecision(sessionId: string) {
  const row = await queryOne(`
    SELECT choice_id, outcome, decided_at, explanation, explanation_source FROM lesson_decisions WHERE session_id = $1
  `, [sessionId]);
  return row ? decisionRow.parse(row) : null;
}

export type DecisionResult =
  | { kind: "recorded" | "already-recorded"; session: SessionRow; decision: DecisionRow }
  | { kind: "conflict" }
  | { kind: "invalid-state" };

/**
 * Records a decision exactly once per session, in one statement: the session advances and the
 * decision is inserted together, or neither happens. A retry with the same choice is a no-op.
 */
export async function recordDecision(owner: string, sessionId: string, choice: ScenarioChoice): Promise<DecisionResult> {
  const [from] = sourcesFor("DECIDE");
  const inserted = await queryOne(`
    WITH advanced AS (
      UPDATE lesson_sessions SET state = $6, updated_at = $5
      WHERE id = $1 AND owner = $2 AND state = $7 AND ${liveSession}
        AND NOT EXISTS (SELECT 1 FROM lesson_decisions WHERE session_id = $1)
      RETURNING id
    )
    INSERT INTO lesson_decisions (session_id, owner, choice_id, outcome, decided_at)
    SELECT id, $2::text, $3::text, $4::text, $5::text FROM advanced
    RETURNING session_id
  `, [sessionId, owner, choice.id, choice.outcome, now(), nextState(from, "DECIDE"), from]);
  const [session, decision] = await Promise.all([getSession(owner, sessionId), getDecision(sessionId)]);
  if (!session) return { kind: "invalid-state" };
  if (inserted && decision) return { kind: "recorded", session, decision };
  if (!decision) return { kind: "invalid-state" };
  return decision.choiceId === choice.id ? { kind: "already-recorded", session, decision } : { kind: "conflict" };
}

/** Most tries one attempt may record, so a stuck client cannot grow the table without bound. */
export const maxPracticeTries = 12;

const practiceRow = z.object({ choiceId: z.string(), outcome: z.enum(["safer", "risky"]), at: z.string() });

export async function listPractice(sessionId: string) {
  return z.array(practiceRow).parse(await query(`
    SELECT choice_id, outcome, created_at AS at FROM lesson_practice WHERE session_id = $1 ORDER BY seq ASC
  `, [sessionId]));
}

/**
 * Records one practice try, only while the attempt is in the practice step and under the cap.
 * The checks live in the insert itself so a stale tab or a retry cannot write outside the step.
 */
export async function recordPractice(owner: string, sessionId: string, choice: ScenarioChoice) {
  return Boolean(await queryOne(`
    INSERT INTO lesson_practice (session_id, owner, choice_id, outcome, created_at)
    SELECT id, $2::text, $3::text, $4::text, $5::text FROM lesson_sessions
    WHERE id = $1 AND owner = $2 AND state = 'PRACTICE_CHECK' AND ${liveSession}
      AND (SELECT COUNT(*) FROM lesson_practice WHERE session_id = $1) < $6
    RETURNING seq
  `, [sessionId, owner, choice.id, choice.outcome, now(), maxPracticeTries]));
}

export async function saveExplanation(owner: string, sessionId: string, text: string, source: "ai" | "lesson") {
  await query(`
    UPDATE lesson_decisions SET explanation = $1, explanation_source = $2 WHERE session_id = $3 AND owner = $4
  `, [text, source, sessionId, owner]);
}

export async function addMessage(owner: string, sessionId: string, role: CoachMessage["role"], text: string, via: CoachMessage["via"]) {
  const id = randomUUID();
  await query(`
    INSERT INTO lesson_messages (id, session_id, owner, role, text, via, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)
  `, [id, sessionId, owner, role, text, via, now()]);
  return id;
}

/**
 * Saves a message under an id derived from `key`, so retrying the same request never duplicates it.
 * Returns false when the message was already saved.
 */
export async function addMessageOnce(owner: string, sessionId: string, role: CoachMessage["role"], text: string, via: CoachMessage["via"], key: string) {
  const hex = createHash("sha256").update(key).digest("hex");
  // Shaped as a version-5 UUID so it passes the same id validation as generated ids.
  const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
  return Boolean(await queryOne(`
    INSERT INTO lesson_messages (id, session_id, owner, role, text, via, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)
    ON CONFLICT (id) DO NOTHING RETURNING id
  `, [id, sessionId, owner, role, text, via, now()]));
}

export async function listMessages(sessionId: string, limit = 200) {
  return z.array(coachMessageSchema).parse(await query(`
    SELECT id, role, text, via, created_at FROM (
      SELECT * FROM lesson_messages WHERE session_id = $1 ORDER BY seq DESC LIMIT $2
    ) recent ORDER BY seq ASC
  `, [sessionId, limit]));
}

export async function getMessage(owner: string, sessionId: string, messageId: string) {
  const row = await queryOne(`
    SELECT id, role, text, via, created_at FROM lesson_messages WHERE id = $1 AND session_id = $2 AND owner = $3
  `, [messageId, sessionId, owner]);
  return row ? coachMessageSchema.parse(row) : null;
}

/** Marks the session completed exactly once; repeated calls return the stored completion. */
export async function completeSession(owner: string, sessionId: string) {
  const sources = sourcesFor("COMPLETE");
  const placeholders = sources.map((_, index) => `$${index + 4}`).join(", ");
  const completed = sessionOrNull(await queryOne(`
    UPDATE lesson_sessions SET state = 'COMPLETED', completed_at = $1, updated_at = $1, sync_status = 'pending'
    WHERE id = $2 AND owner = $3 AND ${liveSession} AND state IN (${placeholders})
    RETURNING *
  `, [now(), sessionId, owner, ...sources]));
  if (completed) return completed;
  const session = await getSession(owner, sessionId);
  return session?.completedAt ? session : null;
}

export async function recordSync(owner: string, sessionId: string, status: SyncStatus) {
  const stamp = now();
  return sessionRow.parse(await queryOne(`
    UPDATE lesson_sessions SET sync_status = $1, sync_attempts = sync_attempts + 1,
      synced_at = CASE WHEN $1 = 'synced' THEN $2 ELSE synced_at END, updated_at = $2
    WHERE id = $3 AND owner = $4 RETURNING *
  `, [status, stamp, sessionId, owner]));
}

export async function toSnapshot(session: SessionRow): Promise<SessionSnapshot> {
  const [decision, messages, practice] = await Promise.all([getDecision(session.id), listMessages(session.id), listPractice(session.id)]);
  return {
    id: session.id,
    scenarioId: session.scenarioId,
    attempt: session.attempt,
    state: session.state,
    decision: decision ? { choiceId: decision.choiceId, outcome: decision.outcome, decidedAt: decision.decidedAt } : null,
    explanation: decision?.explanation && decision.explanationSource
      ? { text: decision.explanation, source: decision.explanationSource } : null,
    practice,
    messages,
    completion: session.completedAt ? { completedAt: session.completedAt, sync: session.syncStatus ?? "pending" } : null,
  };
}

export async function studentHistory(owner: string, scenarioId: string) {
  return z.array(z.object({
    id: z.string(), attempt: z.coerce.number(), state: z.enum(persistedStates),
    completedAt: z.string().nullable(), outcome: z.enum(["safer", "risky"]).nullable(),
    syncStatus: syncStatusSchema.nullable(),
  })).parse(await query(`
    SELECT s.id, s.attempt, s.state, s.completed_at, d.outcome, s.sync_status
    FROM lesson_sessions s LEFT JOIN lesson_decisions d ON d.session_id = s.id
    WHERE s.owner = $1 AND s.scenario_id = $2 AND s.abandoned_at IS NULL
    ORDER BY s.created_at DESC LIMIT 20
  `, [owner, scenarioId]));
}

export async function listStudentProgress() {
  return z.array(z.object({
    owner: z.string(), name: z.string(), email: z.string(),
    attempts: z.coerce.number(), completed: z.coerce.number(), latest: z.string().nullable(), pendingSync: z.coerce.number(),
  })).parse(await query(`
    SELECT st.owner, st.name, st.email,
      COUNT(s.id)::int AS attempts,
      COUNT(s.completed_at)::int AS completed,
      MAX(s.updated_at) AS latest,
      COALESCE(SUM(CASE WHEN s.sync_status IN ('pending', 'failed') THEN 1 ELSE 0 END), 0)::int AS pending_sync
    FROM drive_students st LEFT JOIN lesson_sessions s ON s.owner = st.owner AND s.abandoned_at IS NULL
    GROUP BY st.owner ORDER BY latest DESC NULLS LAST, st.name LIMIT 200
  `));
}

/** Single-use launch identifiers prevent a captured launch link from being replayed. */
export async function consumeLaunchNonce(jti: string, expiresAt: number) {
  await query("DELETE FROM launch_nonces WHERE expires_at < $1", [Date.now()]);
  return Boolean(await queryOne("INSERT INTO launch_nonces (jti, expires_at) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING jti", [jti, expiresAt]));
}
