import { decisionRequestSchema } from "@/features/learn-ii-drive/contracts";
import { driveJson } from "@/features/learn-ii-drive/server/http";
import { practice } from "@/features/learn-ii-drive/server/orchestrator";
import { parseJson, sessionRoute, type SessionRouteContext } from "@/features/learn-ii-drive/server/routes";

/** Records one try at the practice question (same body shape as a decision). */
export function POST(request: Request, context: SessionRouteContext) {
  return sessionRoute(request, context, async (student, sessionId) => {
    const { choiceId } = await parseJson(request, decisionRequestSchema);
    return driveJson(await practice(student, sessionId, choiceId));
  });
}
