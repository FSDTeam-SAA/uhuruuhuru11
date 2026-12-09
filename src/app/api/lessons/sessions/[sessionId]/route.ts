import { driveJson } from "@/features/learn-ii-drive/server/http";
import { readLesson } from "@/features/learn-ii-drive/server/orchestrator";
import { sessionRoute, type SessionRouteContext } from "@/features/learn-ii-drive/server/routes";

export function GET(request: Request, context: SessionRouteContext) {
  return sessionRoute(request, context, async (student, sessionId) => driveJson(await readLesson(student, sessionId)));
}
