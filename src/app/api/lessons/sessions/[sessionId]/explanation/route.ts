import { driveJson } from "@/features/learn-ii-drive/server/http";
import { retryExplanation } from "@/features/learn-ii-drive/server/orchestrator";
import { sessionRoute, type SessionRouteContext } from "@/features/learn-ii-drive/server/routes";

/** Requests the personalized explanation again after the AI was unavailable. */
export function POST(request: Request, context: SessionRouteContext) {
  return sessionRoute(request, context, async (student, sessionId) => driveJson(await retryExplanation(student, sessionId)));
}
