import { coachView, createCoach, removeCoach } from "@/features/learn-ii-drive/server/coach";
import { avatarCreationEnabled } from "@/features/learn-ii-drive/server/liveavatar";
import { DriveError, driveJson, driveRequest } from "@/features/learn-ii-drive/server/http";

export const runtime = "nodejs";

export function GET(request: Request) {
  return driveRequest(request, {}, async ({ owner }) => driveJson(await coachView(owner)));
}

export function POST(request: Request) {
  return driveRequest(request, { enrollment: true }, async ({ owner }) => {
    if (!avatarCreationEnabled()) throw new DriveError(503, "Live coach creation is currently unavailable.");
    return driveJson(await createCoach(request, owner), 201);
  });
}

export function DELETE(request: Request) {
  return driveRequest(request, {}, async ({ owner }) => {
    await removeCoach(owner);
    return driveJson(null);
  });
}
