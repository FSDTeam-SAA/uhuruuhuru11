import { driveJson } from "@/features/learn-ii-drive/server/http";
import { restartLesson } from "@/features/learn-ii-drive/server/orchestrator";
import { sessionRoute, type SessionRouteContext } from "@/features/learn-ii-drive/server/routes";

/** Starts a fresh attempt so the student can practice a different decision. */
export function POST(request: Request, context: SessionRouteContext) {
  return sessionRoute(request, context, async (student, sessionId) => driveJson(await restartLesson(student, sessionId), 201));
}
