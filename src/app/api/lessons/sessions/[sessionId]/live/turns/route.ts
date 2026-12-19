import { liveTurnSchema } from "@/features/learn-ii-drive/contracts";
import { driveJson } from "@/features/learn-ii-drive/server/http";
import { saveLiveTurn } from "@/features/learn-ii-drive/server/live-call";
import { parseJson, sessionRoute, type SessionRouteContext } from "@/features/learn-ii-drive/server/routes";

/** Stores one finished spoken turn of the live call in the lesson conversation. */
export function POST(request: Request, context: SessionRouteContext) {
  return sessionRoute(request, context, async (student, sessionId) => {
    return driveJson(await saveLiveTurn(student, sessionId, await parseJson(request, liveTurnSchema, 8192)));
  });
}
