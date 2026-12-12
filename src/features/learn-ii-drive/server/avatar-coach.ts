import sharp from "sharp";
import { z } from "zod";
import { coachConsentVersion, coachVoiceSchema, maxPhotoBytes, type AvatarView } from "../avatar-contracts";
import { readBody } from "./access";
import { DriveError } from "./http";
import { avatarStatus, AvatarServiceError, deleteAvatar, submitAvatar } from "./liveavatar";
import { allowAction, query, queryOne } from "./store";

const minShortSide = 1080;
const day = 24 * 3600_000;

const formSchema = z.object({
  name: z.string().trim().min(1).max(60).regex(/^[^\p{Cc}]+$/u),
  voice: coachVoiceSchema,
  consent: z.literal(coachConsentVersion),
});

const coachRow = z.object({
  name: z.string(),
  voice: coachVoiceSchema,
  avatarId: z.string().nullable(),
  consentAt: z.string(),
  state: z.enum(["creating", "submitted", "delete_pending", "creation_unknown"]),
});

export async function getAvatarCoach(owner: string) {
  const row = await queryOne("SELECT * FROM drive_coaches WHERE owner = $1", [owner]);
  return row ? coachRow.parse(row) : null;
}

export async function coachView(owner: string): Promise<AvatarView | null> {
  const coach = await getAvatarCoach(owner);
  if (!coach) return null;
  let status: AvatarView["status"] = "needs-review";
  if (coach.state === "delete_pending") status = "deleting";
  if (coach.state === "creating" && Date.now() - Date.parse(coach.consentAt) < 60_000) status = "processing";
  if (coach.state === "submitted" && coach.avatarId) {
    status = "unavailable";
    if (await allowAction("avatar-status", owner, 12, 60_000)) {
      try {
        status = await avatarStatus(coach.avatarId);
      } catch (error) {
        if (error instanceof AvatarServiceError && error.providerStatus === 404) status = "failed";
      }
    }
  }
  return { name: coach.name, voice: coach.voice, status };
}

/**
 * Phone photos are usually 4:3, but the provider only takes 16:9 or 9:16, so crop around the
 * subject. Never upscales: a photo too small after cropping is rejected.
 */
export async function prepareCoachPhoto(input: Buffer) {
  try {
    const photo = sharp(input, { limitInputPixels: 36_000_000, failOn: "warning" });
    const { format, autoOrient, pages } = await photo.metadata();
    if (!["jpeg", "png"].includes(format) || (pages ?? 1) !== 1) throw new Error("Unsupported photo format.");
    const portrait = autoOrient.height >= autoOrient.width;
    const long = Math.max(autoOrient.width, autoOrient.height);
    const short = Math.min(autoOrient.width, autoOrient.height);
    if (Math.min(short, (long * 9) / 16) < minShortSide) {
      throw new DriveError(400, "This photo is too small. Choose a sharp photo taken with your phone camera.");
    }
    return await photo
      .autoOrient()
      .resize(portrait ? 1080 : 1920, portrait ? 1920 : 1080, { fit: "cover", position: sharp.strategy.attention })
      .flatten({ background: "#111111" })
      .jpeg({ quality: 90 })
      .toBuffer();
  } catch (error) {
    if (error instanceof DriveError) throw error;
    throw new DriveError(400, "Choose a readable JPEG or PNG photo.");
  }
}

export async function createCoach(request: Request, owner: string) {
  if (await getAvatarCoach(owner)) throw new DriveError(409, "A coach already exists. Remove it first.");
  const contentType = request.headers.get("content-type");
  if (!contentType?.startsWith("multipart/form-data;")) throw new DriveError(400, "Upload a photo using the coach form.");
  let form: FormData;
  try {
    const body = await readBody(request, maxPhotoBytes + 16_384);
    form = await new Response(new Uint8Array(body), { headers: { "Content-Type": contentType } }).formData();
  } catch {
    throw new DriveError(400, "The photo could not be uploaded. Try another photo.");
  }
  const fields = formSchema.safeParse(Object.fromEntries(form));
  if (!fields.success) throw new DriveError(400, "Enter a coach name, choose a voice, and authorize the photo.");
  const file = form.get("photo");
  if (!(file instanceof Blob) || file.size === 0 || file.size > maxPhotoBytes) throw new DriveError(400, "Choose a JPEG or PNG photo.");
  const jpeg = await prepareCoachPhoto(Buffer.from(await file.arrayBuffer()));

  // Avatar creations cost money and are capped by the provider, so limit them before submitting.
  if (!(await allowAction("avatar-create", owner, 2, day)) || !(await allowAction("avatar-create", "all", 12, day))) {
    throw new DriveError(429, "The coach creation limit was reached. Try again later.");
  }
  const { name, voice, consent } = fields.data;
  const created = await queryOne(`
    INSERT INTO drive_coaches (owner, name, voice, avatar_id, consent_version, consent_at, state)
    VALUES ($1, $2, $3, NULL, $4, $5, 'creating') ON CONFLICT DO NOTHING RETURNING owner
  `, [owner, name, voice, consent, new Date().toISOString()]);
  if (!created) throw new DriveError(409, "A coach already exists. Remove it first.");

  try {
    const avatarId = await submitAvatar(new Blob([new Uint8Array(jpeg)], { type: "image/jpeg" }));
    await query("UPDATE drive_coaches SET state = 'submitted', avatar_id = $1 WHERE owner = $2", [avatarId, owner]);
    return { name, voice, status: "processing" } satisfies AvatarView;
  } catch (error) {
    if (error instanceof AvatarServiceError && error.providerStatus >= 400 && error.providerStatus < 500) {
      await query("DELETE FROM drive_coaches WHERE owner = $1", [owner]);
      throw new DriveError(422, "The avatar provider rejected the request. Check the photo or contact the academy.");
    }
    await query("UPDATE drive_coaches SET state = 'creation_unknown' WHERE owner = $1", [owner]);
    throw new DriveError(503, "Coach creation could not be confirmed. Contact the academy before trying again.");
  }
}

export async function removeCoach(owner: string) {
  const coach = await getAvatarCoach(owner);
  if (!coach) return;
  if (!coach.avatarId) throw new DriveError(409, "Coach creation must be resolved before removal. Contact the academy.");
  const locked = await queryOne(`
    UPDATE drive_coaches SET state = 'delete_pending' WHERE owner = $1
    AND NOT EXISTS (SELECT 1 FROM drive_live WHERE owner = $1 AND expires_at > $2) RETURNING owner
  `, [owner, Date.now()]);
  if (!locked) throw new DriveError(409, "End your live practice before removing the coach.");
  await deleteAvatar(coach.avatarId);
  await query("DELETE FROM drive_coaches WHERE owner = $1", [owner]);
}
