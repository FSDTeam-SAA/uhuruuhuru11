import { driveJson } from "@/features/learn-ii-drive/server/http";
import { completeLesson } from "@/features/learn-ii-drive/server/orchestrator";
import { sessionRoute, type SessionRouteContext } from "@/features/learn-ii-drive/server/routes";

/** Completes the lesson (idempotent) and syncs progress; calling it again retries a failed sync. */
export function POST(request: Request, context: SessionRouteContext) {
  return sessionRoute(request, context, async (student, sessionId) => driveJson(await completeLesson(student, sessionId)));
}
