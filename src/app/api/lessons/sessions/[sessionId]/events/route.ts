import { eventRequestSchema } from "@/features/learn-ii-drive/contracts";
import { driveJson } from "@/features/learn-ii-drive/server/http";
import { sendEvent } from "@/features/learn-ii-drive/server/orchestrator";
import { parseJson, sessionRoute, type SessionRouteContext } from "@/features/learn-ii-drive/server/routes";

export function POST(request: Request, context: SessionRouteContext) {
  return sessionRoute(request, context, async (student, sessionId) => {
    const { type } = await parseJson(request, eventRequestSchema);
    return driveJson(await sendEvent(student, sessionId, type));
  });
}
