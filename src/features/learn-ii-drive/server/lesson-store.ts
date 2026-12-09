import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { CoachMessage, SessionSnapshot, SyncStatus } from "../contracts";
import { coachMessageSchema, syncStatusSchema } from "../contracts";
import { persistedStates, sourcesFor, nextState, type LessonEvent } from "../lesson-machine";
import type { ScenarioChoice, ScenarioDefinition } from "../scenarios";
import { driveDb } from "./store";

const sessionRow = z.object({
  id: z.string(),
  owner: z.string(),
  scenarioId: z.string(),
  scenarioVersion: z.number(),
  attempt: z.number(),
  state: z.enum(persistedStates),
  createdAt: z.string(),
  updatedAt: z.string(),
  completedAt: z.string().nullable(),
  abandonedAt: z.string().nullable(),
  syncStatus: syncStatusSchema.nullable(),
  syncAttempts: z.number(),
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

function transaction<T>(work: () => T): T {
  const db = driveDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function getSession(owner: string, id: string) {
  const row = driveDb().prepare("SELECT * FROM lesson_sessions WHERE id = ? AND owner = ?").get(id, owner);
  return row ? sessionRow.parse(row) : null;
}

export function findActiveSession(owner: string, scenarioId: string) {
  const row = driveDb().prepare(`
    SELECT * FROM lesson_sessions
    WHERE owner = ? AND scenarioId = ? AND completedAt IS NULL AND abandonedAt IS NULL
  `).get(owner, scenarioId);
  return row ? sessionRow.parse(row) : null;
}

/** The student's newest attempt that has not been set aside, finished or not. */
export function latestSession(owner: string, scenarioId: string) {
  const row = driveDb().prepare(`
    SELECT * FROM lesson_sessions WHERE owner = ? AND scenarioId = ? AND abandonedAt IS NULL
    ORDER BY createdAt DESC LIMIT 1
  `).get(owner, scenarioId);
  return row ? sessionRow.parse(row) : null;
}

export function latestCompletedSession(owner: string, scenarioId: string) {
  const row = driveDb().prepare(`
    SELECT * FROM lesson_sessions WHERE owner = ? AND scenarioId = ? AND completedAt IS NOT NULL
    ORDER BY completedAt DESC LIMIT 1
  `).get(owner, scenarioId);
  return row ? sessionRow.parse(row) : null;
}

/** Returns the student's in-progress session, creating one only if none exists. */
export function openSession(owner: string, scenario: ScenarioDefinition) {
  return transaction(() => {
    const active = findActiveSession(owner, scenario.id);
    if (active) return active;
    const db = driveDb();
    const { attempts } = z.object({ attempts: z.number() }).parse(db.prepare(
      "SELECT COUNT(*) AS attempts FROM lesson_sessions WHERE owner = ? AND scenarioId = ?",
    ).get(owner, scenario.id));
    const stamp = now();
    return sessionRow.parse(db.prepare(`
      INSERT INTO lesson_sessions (id, owner, scenarioId, scenarioVersion, attempt, state, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, 'LESSON_INTRODUCTION', ?, ?) RETURNING *
    `).get(randomUUID(), owner, scenario.id, scenario.version, attempts + 1, stamp, stamp));
  });
}

/** Ends an unfinished attempt so the student can start the lesson again from the introduction. */
export function abandonSession(owner: string, id: string) {
  driveDb().prepare(`
    UPDATE lesson_sessions SET abandonedAt = ?, updatedAt = ?
    WHERE id = ? AND owner = ? AND completedAt IS NULL AND abandonedAt IS NULL
  `).run(now(), now(), id, owner);
}

/**
 * Applies an event only if the stored state allows it. The guard lives in SQL so two
 * concurrent requests (double clicks, retries, two tabs) cannot both advance the lesson.
 */
export function applyEvent(owner: string, id: string, event: LessonEvent) {
  const sources = sourcesFor(event);
  const cases = sources.map((source) => `WHEN '${source}' THEN '${nextState(source, event)}'`).join(" ");
  const row = driveDb().prepare(`
    UPDATE lesson_sessions SET state = CASE state ${cases} END, updatedAt = ?
    WHERE id = ? AND owner = ? AND completedAt IS NULL AND abandonedAt IS NULL
      AND state IN (${sources.map(() => "?").join(", ")})
    RETURNING *
  `).get(now(), id, owner, ...sources);
  return row ? sessionRow.parse(row) : null;
}

export function getDecision(sessionId: string) {
  const row = driveDb().prepare(`
    SELECT choiceId, outcome, decidedAt, explanation, explanationSource FROM lesson_decisions WHERE sessionId = ?
  `).get(sessionId);
  return row ? decisionRow.parse(row) : null;
}

export type DecisionResult =
  | { kind: "recorded" | "already-recorded"; session: SessionRow; decision: DecisionRow }
  | { kind: "conflict" }
  | { kind: "invalid-state" };

/** Records a decision exactly once per session; a retry with the same choice is a no-op. */
export function recordDecision(owner: string, sessionId: string, choice: ScenarioChoice): DecisionResult {
  return transaction(() => {
    const existing = getDecision(sessionId);
    const session = getSession(owner, sessionId);
    if (!session) return { kind: "invalid-state" };
    if (existing) {
      return existing.choiceId === choice.id ? { kind: "already-recorded", session, decision: existing } : { kind: "conflict" };
    }
    const advanced = applyEvent(owner, sessionId, "DECIDE");
    if (!advanced) return { kind: "invalid-state" };
    driveDb().prepare(`
      INSERT INTO lesson_decisions (sessionId, owner, choiceId, outcome, decidedAt) VALUES (?, ?, ?, ?, ?)
    `).run(sessionId, owner, choice.id, choice.outcome, now());
    return { kind: "recorded", session: advanced, decision: getDecision(sessionId)! };
  });
}

export function saveExplanation(owner: string, sessionId: string, text: string, source: "ai" | "lesson") {
  driveDb().prepare(`
    UPDATE lesson_decisions SET explanation = ?, explanationSource = ? WHERE sessionId = ? AND owner = ?
  `).run(text, source, sessionId, owner);
}

export function addMessage(owner: string, sessionId: string, role: CoachMessage["role"], text: string, via: CoachMessage["via"]) {
  const id = randomUUID();
  driveDb().prepare(`
    INSERT INTO lesson_messages (id, sessionId, owner, role, text, via, createdAt, seq)
    VALUES (?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(seq), 0) + 1 FROM lesson_messages WHERE sessionId = ?))
  `).run(id, sessionId, owner, role, text, via, now(), sessionId);
  return id;
}

export function listMessages(sessionId: string, limit = 200) {
  return z.array(coachMessageSchema).parse(driveDb().prepare(`
    SELECT id, role, text, via, createdAt FROM (
      SELECT * FROM lesson_messages WHERE sessionId = ? ORDER BY seq DESC LIMIT ?
    ) ORDER BY seq ASC
  `).all(sessionId, limit));
}

export function getMessage(owner: string, sessionId: string, messageId: string) {
  const row = driveDb().prepare(`
    SELECT id, role, text, via, createdAt FROM lesson_messages WHERE id = ? AND sessionId = ? AND owner = ?
  `).get(messageId, sessionId, owner);
  return row ? coachMessageSchema.parse(row) : null;
}

/** Marks the session completed exactly once; repeated calls return the stored completion. */
export function completeSession(owner: string, sessionId: string) {
  return transaction(() => {
    const session = getSession(owner, sessionId);
    if (session?.completedAt) return session;
    if (!applyEvent(owner, sessionId, "COMPLETE")) return null;
    const stamp = now();
    return sessionRow.parse(driveDb().prepare(`
      UPDATE lesson_sessions SET completedAt = ?, updatedAt = ?, syncStatus = 'pending'
      WHERE id = ? AND owner = ? RETURNING *
    `).get(stamp, stamp, sessionId, owner));
  });
}

export function recordSync(owner: string, sessionId: string, status: SyncStatus) {
  const stamp = now();
  return sessionRow.parse(driveDb().prepare(`
    UPDATE lesson_sessions SET syncStatus = ?, syncAttempts = syncAttempts + 1,
      syncedAt = CASE WHEN ? = 'synced' THEN ? ELSE syncedAt END, updatedAt = ?
    WHERE id = ? AND owner = ? RETURNING *
  `).get(status, status, stamp, stamp, sessionId, owner));
}

export function toSnapshot(session: SessionRow): SessionSnapshot {
  const decision = getDecision(session.id);
  return {
    id: session.id,
    scenarioId: session.scenarioId,
    attempt: session.attempt,
    state: session.state,
    decision: decision ? { choiceId: decision.choiceId, outcome: decision.outcome, decidedAt: decision.decidedAt } : null,
    explanation: decision?.explanation && decision.explanationSource
      ? { text: decision.explanation, source: decision.explanationSource } : null,
    messages: listMessages(session.id),
    completion: session.completedAt ? { completedAt: session.completedAt, sync: session.syncStatus ?? "pending" } : null,
  };
}

export function studentHistory(owner: string, scenarioId: string) {
  return z.array(z.object({
    id: z.string(), attempt: z.number(), state: z.enum(persistedStates),
    completedAt: z.string().nullable(), outcome: z.enum(["safer", "risky"]).nullable(),
    syncStatus: syncStatusSchema.nullable(),
  })).parse(driveDb().prepare(`
    SELECT s.id, s.attempt, s.state, s.completedAt, d.outcome, s.syncStatus
    FROM lesson_sessions s LEFT JOIN lesson_decisions d ON d.sessionId = s.id
    WHERE s.owner = ? AND s.scenarioId = ? AND s.abandonedAt IS NULL
    ORDER BY s.createdAt DESC LIMIT 20
  `).all(owner, scenarioId));
}

export function listStudentProgress() {
  return z.array(z.object({
    owner: z.string(), name: z.string(), email: z.string(),
    attempts: z.number(), completed: z.number(), latest: z.string().nullable(), pendingSync: z.number(),
  })).parse(driveDb().prepare(`
    SELECT st.owner, st.name, st.email,
      COUNT(s.id) AS attempts,
      COUNT(s.completedAt) AS completed,
      MAX(s.updatedAt) AS latest,
      SUM(CASE WHEN s.syncStatus IN ('pending', 'failed') THEN 1 ELSE 0 END) AS pendingSync
    FROM drive_students st LEFT JOIN lesson_sessions s ON s.owner = st.owner AND s.abandonedAt IS NULL
    GROUP BY st.owner ORDER BY latest DESC, st.name LIMIT 200
  `).all().map((row) => ({ ...row, pendingSync: Number((row as { pendingSync: unknown }).pendingSync ?? 0) })));
}

/** Single-use launch identifiers prevent a captured launch link from being replayed. */
export function consumeLaunchNonce(jti: string, expiresAt: number) {
  const db = driveDb();
  db.prepare("DELETE FROM launch_nonces WHERE expiresAt < ?").run(Date.now());
  return Boolean(db.prepare("INSERT OR IGNORE INTO launch_nonces VALUES (?, ?) RETURNING jti").get(jti, expiresAt));
}
