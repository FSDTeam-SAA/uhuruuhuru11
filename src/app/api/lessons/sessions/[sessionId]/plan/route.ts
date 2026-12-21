import { planRequestSchema } from "@/features/learn-ii-drive/contracts";
import { driveJson } from "@/features/learn-ii-drive/server/http";
import { submitPlan } from "@/features/learn-ii-drive/server/orchestrator";
import { parseJson, sessionRoute, type SessionRouteContext } from "@/features/learn-ii-drive/server/routes";

/** Saves the student's own one-sentence plan on the summary step and returns the coach's reflection. */
export function POST(request: Request, context: SessionRouteContext) {
  return sessionRoute(request, context, async (student, sessionId) => {
    const { text } = await parseJson(request, planRequestSchema);
    return driveJson(await submitPlan(student, sessionId, text));
  });
}
