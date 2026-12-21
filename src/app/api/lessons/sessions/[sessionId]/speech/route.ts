import { speechRequestSchema } from "@/features/learn-ii-drive/contracts";
import { sameSiteFetch } from "@/features/learn-ii-drive/server/access";
import { DriveError } from "@/features/learn-ii-drive/server/http";
import { speakMessage } from "@/features/learn-ii-drive/server/orchestrator";
import { parseJson, sessionRoute, type SessionRouteContext } from "@/features/learn-ii-drive/server/routes";

/** Streams the coach's voice for one saved coach message or a scripted line of the lesson; retrying is always safe. */
export function POST(request: Request, context: SessionRouteContext) {
  return sessionRoute(request, context, async (student, sessionId) => {
    return speakMessage(student, sessionId, await parseJson(request, speechRequestSchema));
  });
}

/**
 * The same audio as a plain URL (`?messageId=…` or `?cue=…&v=…`), so an audio element can start playing while
 * the bytes arrive and the browser can cache scripted lines. `v` only versions the URL (text and voice);
 * the server never reads it. Another site cannot trigger this request.
 */
export function GET(request: Request, context: SessionRouteContext) {
  return sessionRoute(request, context, async (student, sessionId) => {
    if (!sameSiteFetch(request)) throw new DriveError(403, "Request origin was rejected.");
    const params = new URL(request.url).searchParams;
    const parsed = speechRequestSchema.safeParse(params.has("cue") ? { cueId: params.get("cue") } : { messageId: params.get("messageId") });
    if (!parsed.success) throw new DriveError(400, "The request was not valid.", "invalid-request");
    return speakMessage(student, sessionId, parsed.data);
  });
}
