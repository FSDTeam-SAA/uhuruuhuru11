import { mkdirSync } from "node:fs";
import { dirname, isAbsolute } from "node:path";
import { DatabaseSync } from "node:sqlite";

let database: DatabaseSync | undefined;

/**
 * Vercel's filesystem is read-only except /tmp, which is temporary and per instance. The fallback
 * keeps a demo deployment working, but real students need a persistent database.
 */
function databasePath() {
  const configured = process.env.DRIVE_DB_PATH;
  if (configured) return isAbsolute(configured) ? configured : undefined;
  return process.env.VERCEL ? "/tmp/learn-ii-drive.sqlite" : undefined;
}

export function driveStoreConfigured() {
  return Boolean(databasePath());
}

/**
 * One SQLite file on a private persistent volume. The schema is created idempotently; older
 * tables from the previous prototype are left untouched so existing databases keep working.
 */
export function driveDb() {
  if (database) return database;
  const path = databasePath();
  if (!path) throw new Error("Lesson storage is unavailable.");
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const connection = new DatabaseSync(path);
  try {
    connection.exec(`
      PRAGMA busy_timeout = 5000;
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS drive_students (
        owner TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS drive_limits (
        bucket TEXT NOT NULL, actor TEXT NOT NULL, slot INTEGER NOT NULL,
        count INTEGER NOT NULL, PRIMARY KEY (bucket, actor, slot)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS lesson_sessions (
        id TEXT PRIMARY KEY, owner TEXT NOT NULL, scenarioId TEXT NOT NULL,
        scenarioVersion INTEGER NOT NULL, attempt INTEGER NOT NULL, state TEXT NOT NULL,
        createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL,
        completedAt TEXT, abandonedAt TEXT,
        syncStatus TEXT, syncAttempts INTEGER NOT NULL DEFAULT 0, syncedAt TEXT
      ) STRICT;
      CREATE UNIQUE INDEX IF NOT EXISTS lesson_sessions_active
        ON lesson_sessions (owner, scenarioId) WHERE completedAt IS NULL AND abandonedAt IS NULL;
      CREATE INDEX IF NOT EXISTS lesson_sessions_owner ON lesson_sessions (owner, createdAt DESC);
      CREATE TABLE IF NOT EXISTS lesson_decisions (
        sessionId TEXT PRIMARY KEY REFERENCES lesson_sessions (id) ON DELETE CASCADE,
        owner TEXT NOT NULL, choiceId TEXT NOT NULL, outcome TEXT NOT NULL, decidedAt TEXT NOT NULL,
        explanation TEXT, explanationSource TEXT
      ) STRICT;
      CREATE TABLE IF NOT EXISTS lesson_messages (
        id TEXT PRIMARY KEY,
        sessionId TEXT NOT NULL REFERENCES lesson_sessions (id) ON DELETE CASCADE,
        owner TEXT NOT NULL, role TEXT NOT NULL, text TEXT NOT NULL, via TEXT NOT NULL,
        createdAt TEXT NOT NULL, seq INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS lesson_messages_session ON lesson_messages (sessionId, seq);
      CREATE TABLE IF NOT EXISTS launch_nonces (
        jti TEXT PRIMARY KEY, expiresAt INTEGER NOT NULL
      ) STRICT;
    `);
  } catch (error) {
    connection.close();
    throw error;
  }
  database = connection;
  return connection;
}

/** Fixed-window rate limit shared by every server instance using the same database. */
export function allowAction(bucket: string, actor: string, limit: number, windowMs: number) {
  const db = driveDb();
  const slot = Math.floor(Date.now() / windowMs);
  db.prepare("DELETE FROM drive_limits WHERE bucket = ? AND slot < ?").run(bucket, slot - 1);
  return Boolean(db.prepare(`
    INSERT INTO drive_limits VALUES (?, ?, ?, 1)
    ON CONFLICT(bucket, actor, slot) DO UPDATE SET count = count + 1 WHERE count < ?
    RETURNING count
  `).get(bucket, actor, slot, limit));
}

export function rememberStudent(owner: string, name: string, email: string) {
  driveDb().prepare(`
    INSERT INTO drive_students VALUES (?, ?, ?)
    ON CONFLICT(owner) DO UPDATE SET name = excluded.name, email = excluded.email
  `).run(owner, name, email);
}

/** Closes the cached connection; used by tests that point DRIVE_DB_PATH at a fresh file. */
export function closeDriveDb() {
  database?.close();
  database = undefined;
}
