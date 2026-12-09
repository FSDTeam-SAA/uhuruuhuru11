import { decisionRequestSchema } from "@/features/learn-ii-drive/contracts";
import { driveJson } from "@/features/learn-ii-drive/server/http";
import { decide } from "@/features/learn-ii-drive/server/orchestrator";
import { parseJson, sessionRoute, type SessionRouteContext } from "@/features/learn-ii-drive/server/routes";

export function POST(request: Request, context: SessionRouteContext) {
  return sessionRoute(request, context, async (student, sessionId) => {
    const { choiceId } = await parseJson(request, decisionRequestSchema);
    return driveJson(await decide(student, sessionId, choiceId));
  });
}
