import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import type { CoachMessage, SessionSnapshot, SyncStatus } from "../contracts";
import { coachMessageSchema, syncStatusSchema } from "../contracts";
import { maxPracticeTries, nextState, persistedStates, sourcesFor, type LessonEvent } from "../lesson-machine";
import type { ScenarioChoice, ScenarioDefinition } from "../scenarios";
import { batch, query, queryOne, type Statement } from "./store";
import { coachColumns, parseStoredCoach, type StoredCoach } from "./voice-coach";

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

const practiceRow = z.object({ choiceId: z.string(), outcome: z.enum(["safer", "risky"]), at: z.string() });
const planRow = z.object({ text: z.string(), reflectionId: z.string().nullable() });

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
  const { data } = await openActive(owner, scenario);
  return data!.session;
}

/** Creates an attempt only if the student has no in-progress one (the statement is a no-op otherwise). */
export function ensureSessionStatement(owner: string, scenario: ScenarioDefinition): Statement {
  return {
    text: `
    INSERT INTO lesson_sessions (id, owner, scenario_id, scenario_version, attempt, state, created_at, updated_at)
    SELECT $1::text, $2::text, $3::text, $4::int,
      (SELECT COUNT(*)::int + 1 FROM lesson_sessions WHERE owner = $2::text AND scenario_id = $3::text),
      'LESSON_INTRODUCTION', $5::text, $5::text
    WHERE NOT EXISTS (SELECT 1 FROM lesson_sessions WHERE owner = $2::text AND scenario_id = $3::text AND ${liveSession})
    ON CONFLICT DO NOTHING
  `,
    params: [randomUUID(), owner, scenario.id, scenario.version, now()],
  };
}

/** Ends an unfinished attempt so the student can start the lesson again from the introduction. */
export function abandonStatement(owner: string, id: string): Statement {
  return { text: `UPDATE lesson_sessions SET abandoned_at = $1, updated_at = $1 WHERE id = $2 AND owner = $3 AND ${liveSession}`, params: [now(), id, owner] };
}

export async function abandonSession(owner: string, id: string) {
  const { text, params } = abandonStatement(owner, id);
  await query(text, params);
}

/**
 * Applies an event only if the stored state allows it. The guard lives in SQL so two concurrent
 * requests (double clicks, retries, two tabs) cannot both advance the lesson.
 */
export function applyEventStatement(owner: string, id: string, event: LessonEvent): Statement {
  const sources = sourcesFor(event);
  const cases = sources.map((source) => `WHEN '${source}' THEN '${nextState(source, event)}'`).join(" ");
  const placeholders = sources.map((_, index) => `$${index + 4}`).join(", ");
  return {
    text: `
    UPDATE lesson_sessions SET state = CASE state ${cases} END, updated_at = $1
    WHERE id = $2 AND owner = $3 AND ${liveSession} AND state IN (${placeholders})
    RETURNING *
  `,
    params: [now(), id, owner, ...sources],
  };
}

export async function applyEvent(owner: string, id: string, event: LessonEvent) {
  const { text, params } = applyEventStatement(owner, id, event);
  return sessionOrNull(await queryOne(text, params));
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
export function recordDecisionStatement(owner: string, sessionId: string, choice: ScenarioChoice): Statement {
  const [from] = sourcesFor("DECIDE");
  return {
    text: `
    WITH advanced AS (
      UPDATE lesson_sessions SET state = $6, updated_at = $5
      WHERE id = $1 AND owner = $2 AND state = $7 AND ${liveSession}
        AND NOT EXISTS (SELECT 1 FROM lesson_decisions WHERE session_id = $1)
      RETURNING id
    )
    INSERT INTO lesson_decisions (session_id, owner, choice_id, outcome, decided_at)
    SELECT id, $2::text, $3::text, $4::text, $5::text FROM advanced
    RETURNING session_id
  `,
    params: [sessionId, owner, choice.id, choice.outcome, now(), nextState(from, "DECIDE"), from],
  };
}

/** Turns the outcome of the decision statement plus the stored rows into the result callers act on. */
export function decisionResult(inserted: boolean, session: SessionRow | null, decision: DecisionRow | null, choice: ScenarioChoice): DecisionResult {
  if (!session) return { kind: "invalid-state" };
  if (inserted && decision) return { kind: "recorded", session, decision };
  if (!decision) return { kind: "invalid-state" };
  return decision.choiceId === choice.id ? { kind: "already-recorded", session, decision } : { kind: "conflict" };
}

export async function recordDecision(owner: string, sessionId: string, choice: ScenarioChoice): Promise<DecisionResult> {
  const { writes, data } = await applyWrites(owner, sessionId, [recordDecisionStatement(owner, sessionId, choice)]);
  return decisionResult(writes[0].length > 0, data?.session ?? null, data?.decision ?? null, choice);
}

export { maxPracticeTries };

export async function listPractice(sessionId: string) {
  return z.array(practiceRow).parse(await query(`
    SELECT choice_id, outcome, created_at AS at FROM lesson_practice WHERE session_id = $1 ORDER BY seq ASC
  `, [sessionId]));
}

/**
 * Records one practice try, only while the attempt is in the practice step and under the cap.
 * The checks live in the insert itself so a stale tab or a retry cannot write outside the step.
 */
export function recordPracticeStatement(owner: string, sessionId: string, choice: ScenarioChoice): Statement {
  return {
    text: `
    INSERT INTO lesson_practice (session_id, owner, choice_id, outcome, created_at)
    SELECT id, $2::text, $3::text, $4::text, $5::text FROM lesson_sessions
    WHERE id = $1 AND owner = $2 AND state = 'PRACTICE_CHECK' AND ${liveSession}
      AND (SELECT COUNT(*) FROM lesson_practice WHERE session_id = $1) < $6
    RETURNING seq
  `,
    params: [sessionId, owner, choice.id, choice.outcome, now(), maxPracticeTries],
  };
}

export async function recordPractice(owner: string, sessionId: string, choice: ScenarioChoice) {
  const { text, params } = recordPracticeStatement(owner, sessionId, choice);
  return Boolean(await queryOne(text, params));
}

/**
 * Saves the explanation shown for the decision. The personalized one is stored once: a second save (a retry,
 * a double request) changes nothing and returns no row, so callers add the coach message only when it did.
 */
export function saveExplanationStatement(owner: string, sessionId: string, text: string, source: "ai" | "lesson"): Statement {
  return {
    text: `
    UPDATE lesson_decisions SET explanation = $1, explanation_source = $2
    WHERE session_id = $3 AND owner = $4 AND ($2::text <> 'ai' OR explanation_source IS DISTINCT FROM 'ai')
    RETURNING session_id
  `,
    params: [text, source, sessionId, owner],
  };
}

export async function saveExplanation(owner: string, sessionId: string, text: string, source: "ai" | "lesson") {
  const { text: sql, params } = saveExplanationStatement(owner, sessionId, text, source);
  return Boolean(await queryOne(sql, params));
}

export async function getPlan(sessionId: string) {
  const row = await queryOne("SELECT text, reflection_id FROM lesson_plans WHERE session_id = $1", [sessionId]);
  return row ? planRow.parse(row) : null;
}

/**
 * Saves (or replaces) the student's plan, only while the attempt is on the summary step. A changed
 * text forgets the coach's earlier reply to it, so the new plan gets its own.
 */
export function savePlanStatement(owner: string, sessionId: string, text: string): Statement {
  return {
    text: `
    INSERT INTO lesson_plans (session_id, owner, text, created_at, updated_at)
    SELECT id, $2::text, $3::text, $4::text, $4::text FROM lesson_sessions
    WHERE id = $1 AND owner = $2 AND state = 'LEARNING_SUMMARY' AND ${liveSession}
    ON CONFLICT (session_id) DO UPDATE SET
      reflection_id = CASE WHEN lesson_plans.text = EXCLUDED.text THEN lesson_plans.reflection_id ELSE NULL END,
      text = EXCLUDED.text, updated_at = EXCLUDED.updated_at
    RETURNING session_id
  `,
    params: [sessionId, owner, text, now()],
  };
}

export async function savePlan(owner: string, sessionId: string, text: string) {
  const { text: sql, params } = savePlanStatement(owner, sessionId, text);
  return Boolean(await queryOne(sql, params));
}

/** Remembers which coach message answered the plan, so the answer is found by id rather than by position. */
export function setPlanReflectionStatement(owner: string, sessionId: string, messageId: string): Statement {
  return { text: "UPDATE lesson_plans SET reflection_id = $3 WHERE session_id = $1 AND owner = $2", params: [sessionId, owner, messageId] };
}

/** A new random id plus the statement that inserts the message under it, so one batch can reference it. */
export function addMessageStatement(owner: string, sessionId: string, role: CoachMessage["role"], text: string, via: CoachMessage["via"]) {
  const id = randomUUID();
  const statement: Statement = {
    text: "INSERT INTO lesson_messages (id, session_id, owner, role, text, via, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)",
    params: [id, sessionId, owner, role, text, via, now()],
  };
  return { id, statement };
}

export async function addMessage(owner: string, sessionId: string, role: CoachMessage["role"], text: string, via: CoachMessage["via"]) {
  const { id, statement } = addMessageStatement(owner, sessionId, role, text, via);
  await query(statement.text, statement.params);
  return id;
}

/**
 * Saves a message under an id derived from `key`, so retrying the same request never duplicates it.
 * The statement returns a row only when the message was new.
 */
export function addMessageOnceStatement(owner: string, sessionId: string, role: CoachMessage["role"], text: string, via: CoachMessage["via"], key: string): Statement {
  const hex = createHash("sha256").update(key).digest("hex");
  // Shaped as a version-5 UUID so it passes the same id validation as generated ids.
  const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
  return {
    text: `
    INSERT INTO lesson_messages (id, session_id, owner, role, text, via, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)
    ON CONFLICT (id) DO NOTHING RETURNING id
  `,
    params: [id, sessionId, owner, role, text, via, now()],
  };
}

export async function addMessageOnce(owner: string, sessionId: string, role: CoachMessage["role"], text: string, via: CoachMessage["via"], key: string) {
  const { text: sql, params } = addMessageOnceStatement(owner, sessionId, role, text, via, key);
  return Boolean(await queryOne(sql, params));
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

/** The approved wording, saved only if the decision has no explanation yet; never overwrites a personalized one. */
export function fallbackExplanationStatement(owner: string, sessionId: string, choiceId: string, text: string): Statement {
  return {
    // Matching the choice keeps a conflicting second choice from writing its wording onto the saved decision.
    text: "UPDATE lesson_decisions SET explanation = $1, explanation_source = 'lesson' WHERE session_id = $2 AND owner = $3 AND choice_id = $4 AND explanation IS NULL",
    params: [text, sessionId, owner, choiceId],
  };
}

export function recordSyncStatement(owner: string, sessionId: string, status: SyncStatus): Statement {
  return {
    text: `
    UPDATE lesson_sessions SET sync_status = $1, sync_attempts = sync_attempts + 1,
      synced_at = CASE WHEN $1 = 'synced' THEN $2 ELSE synced_at END, updated_at = $2
    WHERE id = $3 AND owner = $4 RETURNING *
  `,
    params: [status, now(), sessionId, owner],
  };
}

/**
 * Stores the personalized explanation and its coach message together, once: a repeat request changes nothing
 * and adds nothing. The statement returns a row (the message id) only for the request that stored it.
 */
export function aiExplanationStatement(owner: string, sessionId: string, text: string) {
  const id = randomUUID();
  const statement: Statement = {
    text: `
    WITH saved AS (
      UPDATE lesson_decisions SET explanation = $1, explanation_source = 'ai'
      WHERE session_id = $2 AND owner = $3 AND explanation_source IS DISTINCT FROM 'ai'
      RETURNING session_id
    )
    INSERT INTO lesson_messages (id, session_id, owner, role, text, via, created_at)
    SELECT $4::text, $2::text, $3::text, 'coach', $1::text, 'text', $5::text FROM saved
    RETURNING id
  `,
    params: [text, sessionId, owner, id, now()],
  };
  return { id, statement };
}

/** Marks the session completed exactly once; a repeat changes nothing. */
export function completeSessionStatement(owner: string, sessionId: string): Statement {
  const sources = sourcesFor("COMPLETE");
  const placeholders = sources.map((_, index) => `$${index + 4}`).join(", ");
  return {
    text: `
    UPDATE lesson_sessions SET state = 'COMPLETED', completed_at = $1, updated_at = $1, sync_status = 'pending'
    WHERE id = $2 AND owner = $3 AND ${liveSession} AND state IN (${placeholders})
    RETURNING *
  `,
    params: [now(), sessionId, owner, ...sources],
  };
}

/** Marks the session completed exactly once; repeated calls return the stored completion. */
export async function completeSession(owner: string, sessionId: string) {
  const { text, params } = completeSessionStatement(owner, sessionId);
  const completed = sessionOrNull(await queryOne(text, params));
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

/** Everything a request needs to know about one lesson attempt, read in a single round trip. */
export type LessonData = {
  session: SessionRow;
  decision: DecisionRow | null;
  messages: CoachMessage[];
  practice: z.infer<typeof practiceRow>[];
  plan: z.infer<typeof planRow> | null;
  /** The student's own coach (name, voice), so a request needs no separate lookup for it. */
  coach: StoredCoach | null;
};

const messageLimit = 200;

type Target = { sessionId: string } | { scenarioId: string };

/**
 * The reads that make up a lesson's state, for one session by id or for the student's in-progress attempt
 * of a lesson. Always run in one batch, after any writes they must see.
 */
function readStatements(owner: string, target: Target): Statement[] {
  const byId = "sessionId" in target;
  const session = byId ? "$1" : `(SELECT id FROM lesson_sessions WHERE owner = $1 AND scenario_id = $2 AND ${liveSession})`;
  const params = byId ? [target.sessionId] : [owner, target.scenarioId];
  const forSession = (text: string): Statement => ({ text: text.replaceAll("{session}", session), params });
  return [
    byId
      ? { text: "SELECT * FROM lesson_sessions WHERE id = $1 AND owner = $2", params: [target.sessionId, owner] }
      : { text: `SELECT * FROM lesson_sessions WHERE owner = $1 AND scenario_id = $2 AND ${liveSession}`, params },
    forSession("SELECT choice_id, outcome, decided_at, explanation, explanation_source FROM lesson_decisions WHERE session_id = {session}"),
    forSession(`SELECT id, role, text, via, created_at FROM (
      SELECT * FROM lesson_messages WHERE session_id = {session} ORDER BY seq DESC LIMIT ${messageLimit}
    ) recent ORDER BY seq ASC`),
    forSession("SELECT choice_id, outcome, created_at AS at FROM lesson_practice WHERE session_id = {session} ORDER BY seq ASC"),
    forSession("SELECT text, reflection_id FROM lesson_plans WHERE session_id = {session}"),
    { text: `SELECT ${coachColumns} FROM drive_voice_coaches WHERE owner = $1`, params: [owner] },
  ];
}

type Rows = Record<string, unknown>[];

/** Null when the session does not exist or belongs to someone else. */
function parseLessonData(results: Rows[]): LessonData | null {
  const session = sessionOrNull(results[0][0] ?? null);
  if (!session) return null;
  return {
    session,
    decision: results[1][0] ? decisionRow.parse(results[1][0]) : null,
    messages: z.array(coachMessageSchema).parse(results[2]),
    practice: z.array(practiceRow).parse(results[3]),
    plan: results[4][0] ? planRow.parse(results[4][0]) : null,
    coach: results[5][0] ? parseStoredCoach(results[5][0]) : null,
  };
}

/** One round trip: optional statements that run first (such as rate limits), then the whole lesson state. */
export async function loadLesson(owner: string, sessionId: string, before: Statement[] = []) {
  const results = await batch([...before, ...readStatements(owner, { sessionId })]);
  return { before: results.slice(0, before.length), data: parseLessonData(results.slice(before.length)) };
}

/**
 * The student's in-progress attempt of a lesson (created if they have none), after optional writes, in one
 * round trip. Used on page load and when an attempt is restarted.
 */
export async function openActive(owner: string, scenario: ScenarioDefinition, writes: Statement[] = []) {
  const results = await batch([...writes, ensureSessionStatement(owner, scenario), ...readStatements(owner, { scenarioId: scenario.id })]);
  return { writes: results.slice(0, writes.length), data: parseLessonData(results.slice(writes.length + 1)) };
}

/** One round trip: the writes, then the lesson state as it is after them. */
export async function applyWrites(owner: string, sessionId: string, writes: Statement[]) {
  const results = await batch([...writes, ...readStatements(owner, { sessionId })]);
  return { writes: results.slice(0, writes.length), data: parseLessonData(results.slice(writes.length)) };
}

export function snapshotOf(data: LessonData): SessionSnapshot {
  const { session, decision } = data;
  return {
    id: session.id,
    scenarioId: session.scenarioId,
    attempt: session.attempt,
    state: session.state,
    decision: decision ? { choiceId: decision.choiceId, outcome: decision.outcome, decidedAt: decision.decidedAt } : null,
    explanation: decision?.explanation && decision.explanationSource
      ? { text: decision.explanation, source: decision.explanationSource } : null,
    practice: data.practice,
    plan: data.plan ? { text: data.plan.text, reflectionId: data.plan.reflectionId } : null,
    messages: data.messages,
    completion: session.completedAt ? { completedAt: session.completedAt, sync: session.syncStatus ?? "pending" } : null,
  };
}

export async function toSnapshot(session: SessionRow): Promise<SessionSnapshot> {
  const { data } = await loadLesson(session.owner, session.id);
  if (!data) throw new Error("Lesson session disappeared while it was being read.");
  return snapshotOf(data);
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
