import { randomUUID } from "node:crypto";
import { z } from "zod";
import { DriveError } from "./http";
import { avatarStatus, connectLiveSession, issueLiveToken, liveDurationSeconds, stopLiveSession } from "./liveavatar";
import { allowAction, driveDb, getCoach } from "./store";
import { hangUpVoice } from "./openai-voice";

const liveLease = z.object({ providerId: z.union([z.uuid(), z.string().regex(/^openai:[\w-]{1,128}$/)]).nullable() });
const reservationMs = (liveDurationSeconds + 90) * 1000;

export async function beginLive(owner: string) {
  const coach = getCoach(owner);
  if (coach?.state !== "submitted" || !coach.avatarId) throw new DriveError(409, "Create a personalized coach before starting live practice.");
  const db = driveDb();
  const lease = randomUUID();
  const now = Date.now();
  const reserved = db.prepare(`
    INSERT INTO drive_live
      SELECT ?, ?, NULL, ? WHERE EXISTS (
        SELECT 1 FROM drive_coaches WHERE owner = ? AND avatarId = ? AND state = 'submitted'
      )
    ON CONFLICT(owner) DO UPDATE SET lease = excluded.lease, providerId = NULL, expiresAt = excluded.expiresAt
      WHERE drive_live.expiresAt <= ?
    RETURNING lease
  `).get(owner, lease, now + reservationMs, owner, coach.avatarId, now);
  if (!reserved) throw new DriveError(409, "A live practice session is already active, or the coach is being removed.");

  let providerId: string | undefined;
  let started = false;
  try {
    if (!allowAction("live-start", owner, 5, 3600_000) || !allowAction("live-start", "all", 36, 3600_000)) {
      throw new DriveError(429, "The live practice limit was reached. Try again later.");
    }
    if (await avatarStatus(coach.avatarId) !== "ready") throw new DriveError(409, "Your coach is not ready for live practice.");
    const providerSession = await issueLiveToken(coach.avatarId, coach.voice);
    providerId = providerSession.session_id;
    db.prepare("UPDATE drive_live SET providerId = ? WHERE owner = ? AND lease = ?").run(providerId, owner, lease);
    const connection = await connectLiveSession(providerSession);
    started = true;
    return { lease, ...connection };
  } finally {
    if (!started) {
      if (providerId) await endLive(owner, lease).catch(() => undefined);
      else db.prepare("DELETE FROM drive_live WHERE owner = ? AND lease = ?").run(owner, lease);
    }
  }
}

export async function endLive(owner: string, lease: string) {
  const db = driveDb();
  const row = db.prepare("SELECT providerId FROM drive_live WHERE owner = ? AND lease = ?").get(owner, lease);
  if (!row) return;
  const { providerId } = liveLease.parse(row);
  if (providerId?.startsWith("openai:")) await hangUpVoice(providerId.slice("openai:".length));
  else if (providerId) await stopLiveSession(providerId);
  db.prepare("DELETE FROM drive_live WHERE owner = ? AND lease = ?").run(owner, lease);
}
