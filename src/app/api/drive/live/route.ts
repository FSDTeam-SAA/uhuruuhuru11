import { liveEndSchema, liveStartSchema } from "@/features/learn-ii-drive/avatar-contracts";
import { getScenario } from "@/features/learn-ii-drive/scenarios";
import { DriveError, driveJson, driveRequest } from "@/features/learn-ii-drive/server/http";
import { beginLive, endLive } from "@/features/learn-ii-drive/server/live-session";
import { liveEnabled } from "@/features/learn-ii-drive/server/liveavatar";
import { parseJson } from "@/features/learn-ii-drive/server/routes";

export function POST(request: Request) {
  return driveRequest(request, { enrollment: true }, async ({ owner }) => {
    const { scenarioId } = await parseJson(request, liveStartSchema);
    if (!getScenario(scenarioId) || !liveEnabled(scenarioId)) throw new DriveError(503, "Live coaching is currently unavailable.");
    return driveJson(await beginLive(owner, scenarioId), 201);
  });
}

export function DELETE(request: Request) {
  return driveRequest(request, {}, async ({ owner }) => {
    const { lease } = await parseJson(request, liveEndSchema);
    await endLive(owner, lease);
    return driveJson(null);
  });
}
