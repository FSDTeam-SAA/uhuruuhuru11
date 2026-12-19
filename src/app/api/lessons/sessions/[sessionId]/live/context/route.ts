import { liveLeaseSchema } from "@/features/learn-ii-drive/contracts";
import { driveJson } from "@/features/learn-ii-drive/server/http";
import { liveContext } from "@/features/learn-ii-drive/server/live-call";
import { parseJson, sessionRoute, type SessionRouteContext } from "@/features/learn-ii-drive/server/routes";

/** Fresh coach instructions for an open call after the lesson step changes. */
export function POST(request: Request, context: SessionRouteContext) {
  return sessionRoute(request, context, async (student, sessionId) => {
    const { lease } = await parseJson(request, liveLeaseSchema);
    return driveJson(await liveContext(student, sessionId, lease));
  });
}
