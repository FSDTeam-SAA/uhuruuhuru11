import { z } from "zod";
import { readJson } from "@/features/learn-ii-drive/server/access";
import { DriveError, driveJson, driveRequest } from "@/features/learn-ii-drive/server/http";
import { beginLive, endLive } from "@/features/learn-ii-drive/server/live-session";
import { liveEnabled } from "@/features/learn-ii-drive/server/liveavatar";

export function POST(request: Request) {
  return driveRequest(request, { enrollment: true }, async ({ owner }) => {
    if (!liveEnabled()) throw new DriveError(503, "Live coaching is currently unavailable.");
    return driveJson(await beginLive(owner), 201);
  });
}

export function DELETE(request: Request) {
  return driveRequest(request, {}, async ({ owner }) => {
    const input = z.object({ lease: z.uuid() }).strict().safeParse(await readJson(request).catch(() => undefined));
    if (!input.success) throw new DriveError(400, "Invalid practice session.");
    await endLive(owner, input.data.lease);
    return driveJson(null);
  });
}
