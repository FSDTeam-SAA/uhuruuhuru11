import { coachView, createCoach, removeCoach } from "@/features/learn-ii-drive/server/avatar-coach";
import { DriveError, driveJson, driveRequest } from "@/features/learn-ii-drive/server/http";
import { avatarCreationEnabled } from "@/features/learn-ii-drive/server/liveavatar";

export function GET(request: Request) {
  return driveRequest(request, { enrollment: true }, async ({ owner }) => driveJson(await coachView(owner)));
}

export function POST(request: Request) {
  return driveRequest(request, { enrollment: true }, async ({ owner }) => {
    if (!avatarCreationEnabled()) throw new DriveError(503, "Coach creation is currently unavailable.");
    return driveJson(await createCoach(request, owner), 201);
  });
}

export function DELETE(request: Request) {
  // No enrollment check: a student can always remove their own photo avatar.
  return driveRequest(request, {}, async ({ owner }) => {
    await removeCoach(owner);
    return driveJson(null);
  });
}
