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
  `CREATE TABLE IF NOT EXISTS launch_nonces (jti TEXT PRIMARY KEY, expires_at BIGINT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS drive_coaches (
    owner TEXT PRIMARY KEY, name TEXT NOT NULL, voice TEXT NOT NULL, avatar_id TEXT,
    consent_version TEXT NOT NULL, consent_at TEXT NOT NULL, state TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS lesson_live_calls (
    owner TEXT PRIMARY KEY, session_id TEXT NOT NULL, lease TEXT NOT NULL, call_id TEXT, expires_at BIGINT NOT NULL
  )`,
  // A student's own voice coach. The picture is a small JPEG (base64 text, identical across drivers),
  // kept only to show the coach and deleted with it; it is never sent to an AI provider.
  `CREATE TABLE IF NOT EXISTS drive_voice_coaches (
    owner TEXT PRIMARY KEY, name TEXT NOT NULL, voice TEXT NOT NULL, photo TEXT NOT NULL,
    consent_version TEXT NOT NULL, consent_at TEXT NOT NULL, updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS drive_live (
    owner TEXT PRIMARY KEY, lease TEXT NOT NULL, provider_id TEXT, expires_at BIGINT NOT NULL
  )`,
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

/** Runs one parameterized statement and returns rows with camelCase keys. */
export async function query(text: string, params: unknown[] = []) {
  await ensureSchema();
  const rows = await rawQuery()(text, params);
  return rows.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [camel(key), value])));
}

export async function queryOne(text: string, params: unknown[] = []) {
  return (await query(text, params))[0] ?? null;
}

/** Fixed-window rate limit shared by every server instance. */
export async function allowAction(bucket: string, actor: string, limit: number, windowMs: number) {
  const slot = Math.floor(Date.now() / windowMs);
  await query("DELETE FROM drive_limits WHERE bucket = $1 AND slot < $2", [bucket, slot - 1]);
  return Boolean(await queryOne(`
    INSERT INTO drive_limits (bucket, actor, slot, count) VALUES ($1, $2, $3, 1)
    ON CONFLICT (bucket, actor, slot) DO UPDATE SET count = drive_limits.count + 1
      WHERE drive_limits.count < $4
    RETURNING count
  `, [bucket, actor, slot, limit]));
}

export async function rememberStudent(owner: string, name: string, email: string) {
  await query(`
    INSERT INTO drive_students (owner, name, email) VALUES ($1, $2, $3)
    ON CONFLICT (owner) DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email
  `, [owner, name, email]);
}
