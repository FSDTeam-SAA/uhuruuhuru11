import { z } from "zod";
import { readBody } from "@/features/learn-ii-drive/server/access";
import { DriveError, driveJson, driveStream, wantsStream } from "@/features/learn-ii-drive/server/http";
import { maxImageBytes, prepareImage } from "@/features/learn-ii-drive/server/images";
import { coachTurn, retryCoachTurn, transcribeTurn } from "@/features/learn-ii-drive/server/orchestrator";
import { parseJson, sessionRoute, type SessionRouteContext } from "@/features/learn-ii-drive/server/routes";

const maxAudioBytes = 4 * 1024 * 1024;
const audioTypes: Record<string, string> = {
  "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "mp4", "audio/mpeg": "mp3", "audio/wav": "wav", "audio/x-m4a": "m4a",
};
const textInput = z.union([
  z.object({ text: z.string().trim().min(1).max(800) }).strict(),
  z.object({ retry: z.literal(true) }).strict(),
]);

/**
 * One coach turn. JSON carries a typed message (or a retry). Multipart can carry any mix of
 * `text`, a recorded `audio` message (transcribed, then discarded) and an `image` (used for this
 * reply only). `imageContext=earlier` marks a photo the student already shared and is still asking
 * about; the browser keeps it, so follow-up questions can refer to it. Neither audio nor images are stored.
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
      const earlier = form.get("imageContext") === "earlier";
      if (!text && (!image || earlier)) throw new DriveError(400, "Type a message, record your voice, or share a photo.", "invalid-request");
      const turn = (onDelta?: (piece: string) => void) => coachTurn(student, sessionId, text, via, image ? { url: image, earlier } : undefined, onDelta);
      return wantsStream(request) ? driveStream(turn) : driveJson(await turn());
    }
    const input = await parseJson(request, textInput);
    if ("retry" in input) {
      return wantsStream(request) ? driveStream((onDelta) => retryCoachTurn(student, sessionId, onDelta)) : driveJson(await retryCoachTurn(student, sessionId));
    }
    return wantsStream(request)
      ? driveStream((onDelta) => coachTurn(student, sessionId, input.text, "text", undefined, onDelta))
      : driveJson(await coachTurn(student, sessionId, input.text, "text"));
  });
}
