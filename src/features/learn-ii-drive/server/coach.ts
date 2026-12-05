import sharp from "sharp";
import { z } from "zod";
import { coachConsentVersion, coachVoiceSchema, type CoachView } from "../contracts";
import { maxPreviewBytes } from "../photo-preview";
import { readBody } from "./access";
import { DriveError } from "./http";
import { avatarStatus, AvatarServiceError, deleteAvatar, submitAvatar } from "./liveavatar";
import { allowAction, driveDb, getCoach } from "./store";

const formSchema = z.object({
  name: z.string().trim().min(1).max(60).regex(/^[^\p{Cc}]+$/u),
  voice: coachVoiceSchema,
  consent: z.literal(coachConsentVersion),
});

export async function coachView(owner: string): Promise<CoachView | null> {
  const coach = getCoach(owner);
  if (!coach) return null;
  let status: CoachView["status"] = "needs-review";
  if (coach.state === "delete_pending") status = "deleting";
  if (coach.state === "creating" && Date.now() - Date.parse(coach.consentAt) < 60_000) status = "processing";
  if (coach.state === "submitted" && coach.avatarId) {
    status = "unavailable";
    if (allowAction("avatar-status", owner, 12, 60_000)) {
      try {
        status = await avatarStatus(coach.avatarId);
      } catch (error) {
        if (error instanceof AvatarServiceError && error.providerStatus === 404) status = "failed";
      }
    }
  }
  return { name: coach.name, voice: coach.voice, status };
}

export async function createCoach(request: Request, owner: string) {
  if (getCoach(owner)) throw new DriveError(409, "A coach already exists for this account.");
  const contentType = request.headers.get("content-type");
  if (!contentType?.startsWith("multipart/form-data;")) throw new DriveError(400, "Upload a photo using the coach form.");
  let form: FormData;
  try {
    const body = await readBody(request, maxPreviewBytes + 16_384);
    form = await new Response(new Uint8Array(body), { headers: { "Content-Type": contentType } }).formData();
  } catch {
    throw new DriveError(400, "The photo could not be uploaded. Choose a JPEG or PNG up to 8 MB.");
  }
  const fields = formSchema.safeParse(Object.fromEntries(form));
  const file = form.get("photo");
  if (!fields.success) throw new DriveError(400, "Enter a coach name, choose a voice, and authorize the photo.");
  if (!(file instanceof File) || file.size === 0 || file.size > maxPreviewBytes) {
    throw new DriveError(400, "Choose a JPEG or PNG up to 8 MB.");
  }
  let jpeg: Buffer;
  try {
    const photo = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 36_000_000, failOn: "warning" });
    const { format, autoOrient, pages } = await photo.metadata();
    if (!["jpeg", "png"].includes(format) || (pages ?? 1) !== 1) throw new Error("Unsupported photo format.");
    const short = Math.min(autoOrient.width, autoOrient.height);
    const long = Math.max(autoOrient.width, autoOrient.height);
    if (short < 1080 || short * 16 !== long * 9) {
      throw new DriveError(400, "Choose a 16:9 or 9:16 photo with a short side of at least 1080 pixels.");
    }
    jpeg = await photo.autoOrient().resize({ width: autoOrient.width > autoOrient.height ? 1920 : 1080 })
      .flatten({ background: "#111111" }).jpeg({ quality: 90 }).toBuffer();
  } catch (error) {
    if (error instanceof DriveError) throw error;
    throw new DriveError(400, "Choose a readable JPEG or PNG photo.");
  }

  const db = driveDb();
  const { name, voice, consent } = fields.data;
  const now = new Date().toISOString();
  if (!allowAction("avatar-create", owner, 2, 24 * 3600_000) || !allowAction("avatar-create", "all", 12, 24 * 3600_000)) {
    throw new DriveError(429, "The coach creation limit was reached. Try again later.");
  }
  const record = db.prepare(`
    INSERT OR IGNORE INTO drive_coaches VALUES (?, ?, ?, NULL, ?, ?, 'creating') RETURNING owner
  `).get(owner, name, voice, consent, now);
  if (!record) throw new DriveError(409, "A coach already exists for this account.");

  try {
    const avatarId = await submitAvatar(new Blob([new Uint8Array(jpeg)], { type: "image/jpeg" }));
    db.prepare("UPDATE drive_coaches SET state = 'submitted', avatarId = ? WHERE owner = ?").run(avatarId, owner);
    return { name, voice, status: "processing" } satisfies CoachView;
  } catch (error) {
    if (error instanceof AvatarServiceError && error.providerStatus >= 400 && error.providerStatus < 500) {
      db.prepare("DELETE FROM drive_coaches WHERE owner = ?").run(owner);
      throw new DriveError(422, "The avatar provider rejected the request. Check the photo or contact the academy.");
    }
    db.prepare("UPDATE drive_coaches SET state = 'creation_unknown' WHERE owner = ?").run(owner);
    throw new DriveError(503, "Coach creation could not be confirmed. Contact the academy before trying again.");
  }
}

export async function removeCoach(owner: string) {
  const coach = getCoach(owner);
  if (!coach) return;
  if (!coach.avatarId) throw new DriveError(409, "Coach creation must be resolved before removal. Contact the academy.");
  const db = driveDb();
  const row = db.prepare(`
    UPDATE drive_coaches SET state = 'delete_pending' WHERE owner = ? AND avatarId = ?
    AND NOT EXISTS (SELECT 1 FROM drive_live WHERE owner = ? AND expiresAt > ?) RETURNING owner
  `).get(owner, coach.avatarId, owner, Date.now());
  if (!row) throw new DriveError(409, "End your live practice before removing the coach.");
  await deleteAvatar(coach.avatarId);
  db.prepare("DELETE FROM drive_coaches WHERE owner = ? AND avatarId = ?").run(owner, coach.avatarId);
}
