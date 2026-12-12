import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getAvatarCoach } from "./avatar-coach";
import { DriveError } from "./http";
import { avatarStatus, connectLiveSession, issueLiveToken, liveDurationSeconds, stopLiveSession } from "./liveavatar";
import { allowAction, query, queryOne } from "./store";

const leaseRow = z.object({ providerId: z.uuid().nullable() });
const reservationMs = (liveDurationSeconds + 90) * 1000;
const hour = 3600_000;

/** One live session per student at a time; the lease stops parallel tabs from spending credits. */
export async function beginLive(owner: string, scenarioId: string) {
  const coach = await getAvatarCoach(owner);
  if (coach?.state !== "submitted" || !coach.avatarId) throw new DriveError(409, "Create your coach before starting live practice.");
  const lease = randomUUID();
  const now = Date.now();
  const reserved = await queryOne(`
    INSERT INTO drive_live (owner, lease, provider_id, expires_at) VALUES ($1, $2, NULL, $3)
    ON CONFLICT (owner) DO UPDATE SET lease = EXCLUDED.lease, provider_id = NULL, expires_at = EXCLUDED.expires_at
      WHERE drive_live.expires_at <= $4
    RETURNING lease
  `, [owner, lease, now + reservationMs, now]);
  if (!reserved) throw new DriveError(409, "A live practice session is already active.");

  let providerId: string | undefined;
  let started = false;
  try {
    if (!(await allowAction("live-start", owner, 5, hour)) || !(await allowAction("live-start", "all", 36, hour))) {
      throw new DriveError(429, "The live practice limit was reached. Try again later.");
    }
    if (await avatarStatus(coach.avatarId) !== "ready") throw new DriveError(409, "Your coach is not ready yet.");
    const providerSession = await issueLiveToken(coach.avatarId, coach.voice, scenarioId);
    providerId = providerSession.session_id;
    await query("UPDATE drive_live SET provider_id = $1 WHERE owner = $2 AND lease = $3", [providerId, owner, lease]);
    const connection = await connectLiveSession(providerSession);
    started = true;
    return { lease, ...connection };
  } finally {
    if (!started) {
      if (providerId) await endLive(owner, lease).catch(() => undefined);
      else await query("DELETE FROM drive_live WHERE owner = $1 AND lease = $2", [owner, lease]);
    }
  }
}

export async function endLive(owner: string, lease: string) {
  const row = await queryOne("SELECT provider_id FROM drive_live WHERE owner = $1 AND lease = $2", [owner, lease]);
  if (!row) return;
  const { providerId } = leaseRow.parse(row);
  if (providerId) await stopLiveSession(providerId);
  await query("DELETE FROM drive_live WHERE owner = $1 AND lease = $2", [owner, lease]);
}
