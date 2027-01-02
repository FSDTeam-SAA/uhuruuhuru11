import { AsyncLocalStorage } from "node:async_hooks";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { envValue } from "./config";

/**
 * Postgres storage (Neon in production). Every server function shares the same database, so a
 * session created while rendering a page is visible to the API calls that follow.
 *
 * Queries go through one tiny function so tests can run the same SQL on an in-process Postgres.
 */
export type QueryRows = (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;

let testDatabase: QueryRows | undefined;
let neonSql: NeonQueryFunction<false, false> | undefined;
let neonQuery: QueryRows | undefined;
let schemaReady: Promise<void> | undefined;

function connectionString() {
  return envValue("DATABASE_URL") ?? envValue("POSTGRES_URL");
}

export function driveStoreConfigured() {
  return Boolean(testDatabase || connectionString());
}

/** Test hook: route all queries to another Postgres-compatible engine (e.g. PGlite). */
export function useTestDatabase(query: QueryRows | undefined) {
  testDatabase = query;
  schemaReady = undefined;
}

function rawQuery(): QueryRows {
  if (testDatabase) return testDatabase;
  const url = connectionString();
  if (!url) throw new Error("Lesson storage is unavailable.");
  if (!neonQuery) {
    const sql = neon(url);
    neonSql = sql;
    neonQuery = (text, params = []) => sql.query(text, params) as Promise<Record<string, unknown>[]>;
  }
  return neonQuery;
}

// Text timestamps (ISO 8601) keep values identical across drivers and sort correctly.
const schema = [
  `CREATE TABLE IF NOT EXISTS drive_students (
    owner TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL
  )`,
  // Whether the coach speaks its lines by itself; empty until the student chooses.
  `ALTER TABLE drive_students ADD COLUMN IF NOT EXISTS auto_voice BOOLEAN`,
  `CREATE TABLE IF NOT EXISTS drive_limits (
    bucket TEXT NOT NULL, actor TEXT NOT NULL, slot BIGINT NOT NULL, count INTEGER NOT NULL,
    PRIMARY KEY (bucket, actor, slot)
  )`,
  `CREATE TABLE IF NOT EXISTS lesson_sessions (
    id TEXT PRIMARY KEY, owner TEXT NOT NULL, scenario_id TEXT NOT NULL,
    scenario_version INTEGER NOT NULL, attempt INTEGER NOT NULL, state TEXT NOT NULL,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    completed_at TEXT, abandoned_at TEXT,
    sync_status TEXT, sync_attempts INTEGER NOT NULL DEFAULT 0, synced_at TEXT
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS lesson_sessions_active
    ON lesson_sessions (owner, scenario_id) WHERE completed_at IS NULL AND abandoned_at IS NULL`,
  `CREATE INDEX IF NOT EXISTS lesson_sessions_owner ON lesson_sessions (owner, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS lesson_decisions (
    session_id TEXT PRIMARY KEY REFERENCES lesson_sessions (id) ON DELETE CASCADE,
    owner TEXT NOT NULL, choice_id TEXT NOT NULL, outcome TEXT NOT NULL, decided_at TEXT NOT NULL,
    explanation TEXT, explanation_source TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS lesson_messages (
    id TEXT PRIMARY KEY, seq BIGINT GENERATED ALWAYS AS IDENTITY,
    session_id TEXT NOT NULL REFERENCES lesson_sessions (id) ON DELETE CASCADE,
    owner TEXT NOT NULL, role TEXT NOT NULL, text TEXT NOT NULL, via TEXT NOT NULL, created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS lesson_messages_session ON lesson_messages (session_id, seq)`,
  // Each try in the practice step; a lesson attempt may have several. Outcomes are copied from the scenario definition.
  `CREATE TABLE IF NOT EXISTS lesson_practice (
    seq BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES lesson_sessions (id) ON DELETE CASCADE,
    owner TEXT NOT NULL, choice_id TEXT NOT NULL, outcome TEXT NOT NULL, created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS lesson_practice_session ON lesson_practice (session_id, seq)`,
  // The student's own one-sentence plan from the summary step; one per attempt, replaced if they rewrite it.
  `CREATE TABLE IF NOT EXISTS lesson_plans (
    session_id TEXT PRIMARY KEY REFERENCES lesson_sessions (id) ON DELETE CASCADE,
    owner TEXT NOT NULL, text TEXT NOT NULL, reflection_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
  )`,
  // Databases that created the table before the reply was tracked by id get the column here.
  `ALTER TABLE lesson_plans ADD COLUMN IF NOT EXISTS reflection_id TEXT`,
  `CREATE TABLE IF NOT EXISTS launch_nonces (jti TEXT PRIMARY KEY, expires_at BIGINT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS lesson_live_calls (
    owner TEXT PRIMARY KEY, session_id TEXT NOT NULL, lease TEXT NOT NULL, call_id TEXT, expires_at BIGINT NOT NULL
  )`,
  // A student's own coach: a library coach (`preset`, no picture) or their photo. The picture is a small
  // JPEG (base64 text, identical across drivers), kept only to show the coach and deleted with it.
  `CREATE TABLE IF NOT EXISTS drive_voice_coaches (
    owner TEXT PRIMARY KEY, name TEXT NOT NULL, voice TEXT NOT NULL, photo TEXT NOT NULL,
    consent_version TEXT NOT NULL, consent_at TEXT NOT NULL, updated_at TEXT NOT NULL
  )`,
  // The live, lip-synced version of the coach. `avatar_job` is the random name used at the provider; it
  // also tells a finished creation whether the student has replaced the coach in the meantime.
  `ALTER TABLE drive_voice_coaches
    ADD COLUMN IF NOT EXISTS preset TEXT,
    ADD COLUMN IF NOT EXISTS avatar_id TEXT,
    ADD COLUMN IF NOT EXISTS avatar_state TEXT,
    ADD COLUMN IF NOT EXISTS avatar_error TEXT,
    ADD COLUMN IF NOT EXISTS avatar_job TEXT,
    ADD COLUMN IF NOT EXISTS avatar_started_at TEXT,
    ADD COLUMN IF NOT EXISTS avatar_seconds INTEGER`,
  // Likenesses that must still be erased at the provider; a row stays until the provider confirms.
  `CREATE TABLE IF NOT EXISTS drive_avatar_deletions (avatar_id TEXT PRIMARY KEY, requested_at TEXT NOT NULL)`,
];

/** Creates the tables once per server instance; idempotent, so concurrent cold starts are safe. */
function ensureSchema() {
  schemaReady ??= (async () => {
    const run = rawQuery();
    // On Neon all statements go in one HTTP round trip, so a cold server instance starts quickly.
    if (neonSql && !testDatabase) await neonSql.transaction(schema.map((statement) => neonSql!.query(statement)));
    else for (const statement of schema) await run(statement);
  })().catch((error: unknown) => {
    schemaReady = undefined;
    throw error;
  });
  return schemaReady;
}

const camel = (key: string) => key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
const camelRows = (rows: Record<string, unknown>[]) => rows.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [camel(key), value])));

/**
 * How long one request spent waiting on each kind of slow thing. Lesson requests report this as a
 * `Server-Timing` header so a slow action can be traced to the database, the AI or speech.
 */
export type TimingKind = "db" | "ai" | "tts";
export type Timings = Record<TimingKind, { count: number; ms: number }>;

export const timingStore = new AsyncLocalStorage<Timings>();

export function newTimings(): Timings {
  return { db: { count: 0, ms: 0 }, ai: { count: 0, ms: 0 }, tts: { count: 0, ms: 0 } };
}

/** Measures one wait (a database round trip, an AI call, a speech call) against the current request. */
export async function timed<T>(kind: TimingKind, work: () => Promise<T>): Promise<T> {
  const entry = timingStore.getStore()?.[kind];
  const started = performance.now();
  try {
    return await work();
  } finally {
    if (entry) {
      entry.count += 1;
      entry.ms += performance.now() - started;
    }
  }
}

/** Runs one parameterized statement and returns rows with camelCase keys. */
export async function query(text: string, params: unknown[] = []) {
  await ensureSchema();
  return timed("db", async () => camelRows(await rawQuery()(text, params)));
}

export async function queryOne(text: string, params: unknown[] = []) {
  return (await query(text, params))[0] ?? null;
}

export type Statement = { text: string; params?: unknown[] };

/**
 * Runs several statements in order as ONE round trip to the database (a single HTTP request on Neon,
 * where a round trip costs far more than the statements themselves). Returns one row list per statement.
 * Statements never depend on each other's results, so callers put reads after the writes they must see.
 */
export async function batch(statements: Statement[]) {
  await ensureSchema();
  const run = rawQuery();
  return timed("db", async () => {
    const results: Record<string, unknown>[][] = neonSql && !testDatabase
      ? await neonSql.transaction(statements.map((statement) => neonSql!.query(statement.text, statement.params ?? []))) as Record<string, unknown>[][]
      : await statements.reduce<Promise<Record<string, unknown>[][]>>(
        async (done, statement) => [...(await done), await run(statement.text, statement.params ?? [])], Promise.resolve([]));
    return results.map(camelRows);
  });
}

/**
 * Fixed-window rate limit shared by every server instance, as one statement (the cleanup of old windows
 * rides along). Returns the statement; its result has one row if the action is allowed and none if not.
 */
export function limitStatement(bucket: string, actor: string, limit: number, windowMs: number): Statement {
  const slot = Math.floor(Date.now() / windowMs);
  return {
    text: `
      WITH cleaned AS (DELETE FROM drive_limits WHERE bucket = $1::text AND slot < $5::bigint RETURNING 1)
      INSERT INTO drive_limits (bucket, actor, slot, count) VALUES ($1::text, $2::text, $3::bigint, 1)
      ON CONFLICT (bucket, actor, slot) DO UPDATE SET count = drive_limits.count + 1
        WHERE drive_limits.count < $4::int
      RETURNING count
    `,
    params: [bucket, actor, slot, limit, slot - 1],
  };
}

/** Fixed-window rate limit shared by every server instance. */
export async function allowAction(bucket: string, actor: string, limit: number, windowMs: number) {
  const { text, params } = limitStatement(bucket, actor, limit, windowMs);
  return Boolean(await queryOne(text, params));
}

/** Returns the student's saved preferences, so a page that opens a lesson needs no separate lookup. */
export function rememberStudentStatement(owner: string, name: string, email: string): Statement {
  return {
    text: `
    INSERT INTO drive_students (owner, name, email) VALUES ($1, $2, $3)
    ON CONFLICT (owner) DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email
    RETURNING auto_voice
  `,
    params: [owner, name, email],
  };
}

export async function saveAutoVoice(student: { owner: string; name: string; email: string }, on: boolean) {
  await query(`
    INSERT INTO drive_students (owner, name, email, auto_voice) VALUES ($1, $2, $3, $4)
    ON CONFLICT (owner) DO UPDATE SET auto_voice = EXCLUDED.auto_voice
  `, [student.owner, student.name, student.email, on]);
}
