import { DriveError, driveRequest } from "@/features/learn-ii-drive/server/http";
import { coachPicture } from "@/features/learn-ii-drive/server/voice-coach";

/** The signed-in student's own coach picture; nobody else's can be requested. */
export function GET(request: Request) {
  return driveRequest(request, {}, async ({ owner }) => {
    const picture = await coachPicture(owner);
    if (!picture) throw new DriveError(404, "No coach picture.", "not-found");
    // The URL carries a version that changes on every save, so the browser may keep it (privately).
    return new Response(new Uint8Array(picture), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
    });
  });
}
