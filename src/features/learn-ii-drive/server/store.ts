import { mkdirSync } from "node:fs";
import { dirname, isAbsolute } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";

const profileSchema = z.object({
  name: z.string(),
  voice: z.enum(["male", "female"]),
  avatarId: z.string().nullable(),
  consentVersion: z.string(),
  consentAt: z.string(),
  state: z.enum(["creating", "submitted", "delete_pending", "creation_unknown"]),
});

export type CoachProfile = z.infer<typeof profileSchema>;

const resultSchema = z.object({
  id: z.string(),
  lessonId: z.string(),
  decisionId: z.string(),
  safe: z.union([z.literal(0), z.literal(1)]).transform(Boolean),
  completedAt: z.string(),
});

let database: DatabaseSync | undefined;

export function driveStoreConfigured() {
  return Boolean(process.env.DRIVE_DB_PATH && isAbsolute(process.env.DRIVE_DB_PATH));
}

export function driveDb() {
  if (database) return database;
  const path = process.env.DRIVE_DB_PATH;
  if (!path || !isAbsolute(path)) throw new Error("Practice storage is unavailable.");
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const connection = new DatabaseSync(path);
  try {
    connection.exec(`
      PRAGMA busy_timeout = 5000;
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS drive_students (
        owner TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS drive_coaches (
        owner TEXT PRIMARY KEY, name TEXT NOT NULL, voice TEXT NOT NULL,
        avatarId TEXT, consentVersion TEXT NOT NULL, consentAt TEXT NOT NULL,
        state TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS drive_results (
        owner TEXT NOT NULL, id TEXT NOT NULL, lessonId TEXT NOT NULL,
        decisionId TEXT NOT NULL, safe INTEGER NOT NULL, completedAt TEXT NOT NULL,
        PRIMARY KEY (owner, id)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS drive_results_recent ON drive_results (owner, completedAt DESC);
      CREATE TABLE IF NOT EXISTS drive_live (
        owner TEXT PRIMARY KEY, lease TEXT NOT NULL, providerId TEXT,
        expiresAt INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS drive_limits (
        bucket TEXT NOT NULL, actor TEXT NOT NULL, slot INTEGER NOT NULL,
        count INTEGER NOT NULL, PRIMARY KEY (bucket, actor, slot)
      ) STRICT;
    `);
  } catch (error) {
    connection.close();
    throw error;
  }
  database = connection;
  return connection;
}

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

export function getCoach(owner: string) {
  const row = driveDb().prepare("SELECT * FROM drive_coaches WHERE owner = ?").get(owner);
  return row ? profileSchema.parse(row) : null;
}

export function getResults(owner: string) {
  return z.array(resultSchema).parse(driveDb().prepare(`
    SELECT id, lessonId, decisionId, safe, completedAt FROM drive_results
    WHERE owner = ? ORDER BY completedAt DESC, id DESC LIMIT 20
  `).all(owner));
}

export function saveResult(owner: string, id: string, lessonId: string, decisionId: string, safe: boolean) {
  const db = driveDb();
  db.prepare("INSERT OR IGNORE INTO drive_results VALUES (?, ?, ?, ?, ?, ?)")
    .run(owner, id, lessonId, decisionId, Number(safe), new Date().toISOString());
  return resultSchema.parse(db.prepare(`
    SELECT id, lessonId, decisionId, safe, completedAt FROM drive_results WHERE owner = ? AND id = ?
  `).get(owner, id));
}

export function listStudentProgress() {
  return z.array(z.object({
    owner: z.string(), name: z.string(), email: z.string(), attempts: z.number(),
    latest: z.string().nullable(),
  })).parse(driveDb().prepare(`
    SELECT s.owner, s.name, s.email, COUNT(r.id) AS attempts, MAX(r.completedAt) AS latest
    FROM drive_students s LEFT JOIN drive_results r ON r.owner = s.owner
    GROUP BY s.owner ORDER BY latest DESC, s.name LIMIT 100
  `).all());
}
