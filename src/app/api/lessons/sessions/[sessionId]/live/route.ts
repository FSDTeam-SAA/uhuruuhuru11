import { liveLeaseSchema, liveStartSchema } from "@/features/learn-ii-drive/contracts";
import { driveJson } from "@/features/learn-ii-drive/server/http";
import { endLiveCall, startLiveCall } from "@/features/learn-ii-drive/server/live-call";
import { maxOfferBytes } from "@/features/learn-ii-drive/server/realtime";
import { parseJson, sessionRoute, type SessionRouteContext } from "@/features/learn-ii-drive/server/routes";

/** Starts a live voice call: the browser's WebRTC offer in, the provider's answer out. */
export function POST(request: Request, context: SessionRouteContext) {
  return sessionRoute(request, context, async (student, sessionId) => {
    const { sdp } = await parseJson(request, liveStartSchema, maxOfferBytes + 512);
    return driveJson(await startLiveCall(student, sessionId, sdp), 201);
  });
}

/** Ends the call; repeating it is harmless, so the browser can send it on every exit path. */
export function DELETE(request: Request, context: SessionRouteContext) {
  return sessionRoute(request, context, async (student) => {
    const { lease } = await parseJson(request, liveLeaseSchema);
    await endLiveCall(student.owner, lease);
    return driveJson(null);
  });
}
