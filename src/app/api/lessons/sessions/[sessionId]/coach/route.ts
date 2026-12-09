import sharp from "sharp";
import { z } from "zod";
import { readBody } from "@/features/learn-ii-drive/server/access";
import { DriveError, driveJson } from "@/features/learn-ii-drive/server/http";
import { coachTurn, retryCoachTurn, transcribeTurn } from "@/features/learn-ii-drive/server/orchestrator";
import { parseJson, sessionRoute, type SessionRouteContext } from "@/features/learn-ii-drive/server/routes";

const maxAudioBytes = 4 * 1024 * 1024;
const maxImageBytes = 4 * 1024 * 1024;
const audioTypes: Record<string, string> = {
  "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "mp4", "audio/mpeg": "mp3", "audio/wav": "wav", "audio/x-m4a": "m4a",
};
const imageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const textInput = z.union([
  z.object({ text: z.string().trim().min(1).max(800) }).strict(),
  z.object({ retry: z.literal(true) }).strict(),
]);

/** Decodes, orients, downsizes and re-encodes the photo; metadata (e.g. GPS) is dropped. */
async function prepareImage(file: File) {
  const type = file.type.split(";")[0];
  if (!imageTypes.has(type) || file.size < 100 || file.size > maxImageBytes) {
    throw new DriveError(400, "Share a JPEG, PNG or WebP photo up to 4 MB.", "invalid-image");
  }
  try {
    const jpeg = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 36_000_000, failOn: "warning" })
      .autoOrient().resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" }).jpeg({ quality: 80 }).toBuffer();
    return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  } catch {
    throw new DriveError(400, "That photo couldn't be read. Try a different image.", "invalid-image");
  }
}

/**
 * One coach turn. JSON carries a typed message (or a retry). Multipart can carry any mix of
 * `text`, a recorded `audio` message (transcribed, then discarded) and a shared `image`
 * (used for this reply only). Neither raw audio nor images are stored.
 */
export function POST(request: Request, context: SessionRouteContext) {
  return sessionRoute(request, context, async (student, sessionId) => {
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.startsWith("multipart/form-data;")) {
      let form: FormData;
      try {
        const body = await readBody(request, maxAudioBytes + maxImageBytes + 16_384);
        form = await new Response(new Uint8Array(body), { headers: { "Content-Type": contentType } }).formData();
      } catch {
        throw new DriveError(413, "That upload is too large. Keep voice messages under a minute and photos under 4 MB.", "upload-too-large");
      }
      const audio = form.get("audio");
      const photo = form.get("image");
      const typed = z.string().trim().max(800).safeParse(form.get("text") ?? "");
      if (!typed.success) throw new DriveError(400, "Keep your message under 800 characters.", "invalid-request");

      let text = typed.data;
      let via: "voice" | "text" = "text";
      if (audio instanceof File) {
        const kind = audio.type.split(";")[0];
        if (audio.size < 1000 || audio.size > maxAudioBytes || !audioTypes[kind]) {
          throw new DriveError(400, "We couldn't read that recording. Please try again.", "invalid-audio");
        }
        text = (await transcribeTurn(student, sessionId, audio, `turn.${audioTypes[kind]}`)).slice(0, 800);
        via = "voice";
      }
      const image = photo instanceof File ? await prepareImage(photo) : undefined;
      if (!text && !image) throw new DriveError(400, "Type a message, record your voice, or share a photo.", "invalid-request");
      return driveJson(await coachTurn(student, sessionId, text, via, image));
    }
    const input = await parseJson(request, textInput);
    if ("retry" in input) return driveJson(await retryCoachTurn(student, sessionId));
    return driveJson(await coachTurn(student, sessionId, input.text, "text"));
  });
}
