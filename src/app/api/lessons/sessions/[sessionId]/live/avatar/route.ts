import { liveLeaseSchema } from "@/features/learn-ii-drive/contracts";
import { driveJson } from "@/features/learn-ii-drive/server/http";
import { liveAvatar } from "@/features/learn-ii-drive/server/live-call";
import { parseJson, sessionRoute, type SessionRouteContext } from "@/features/learn-ii-drive/server/routes";

/** A short-lived token to show the coach as live video during an open call. */
export function POST(request: Request, context: SessionRouteContext) {
  return sessionRoute(request, context, async (student, sessionId) => {
    const { lease } = await parseJson(request, liveLeaseSchema);
    return driveJson(await liveAvatar(student, sessionId, lease), 201);
  });
}
