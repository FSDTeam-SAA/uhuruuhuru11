import { speechRequestSchema } from "@/features/learn-ii-drive/contracts";
import { speakMessage } from "@/features/learn-ii-drive/server/orchestrator";
import { parseJson, sessionRoute, type SessionRouteContext } from "@/features/learn-ii-drive/server/routes";

/** Streams the coach's spoken reply for one saved coach message; retrying is always safe. */
export function POST(request: Request, context: SessionRouteContext) {
  return sessionRoute(request, context, async (student, sessionId) => {
    const { messageId } = await parseJson(request, speechRequestSchema);
    return speakMessage(student, sessionId, messageId);
  });
}
