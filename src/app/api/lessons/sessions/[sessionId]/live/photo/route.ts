import { liveLeaseSchema } from "@/features/learn-ii-drive/contracts";
import { readBody } from "@/features/learn-ii-drive/server/access";
import { DriveError, driveJson } from "@/features/learn-ii-drive/server/http";
import { maxImageBytes } from "@/features/learn-ii-drive/server/images";
import { liveCallPhoto } from "@/features/learn-ii-drive/server/live-call";
import { sessionRoute, type SessionRouteContext } from "@/features/learn-ii-drive/server/routes";

/** A photo shared during a live call (multipart `lease` + `image`): checked, cleaned and returned for the call. */
export function POST(request: Request, context: SessionRouteContext) {
  return sessionRoute(request, context, async (student, sessionId) => {
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.startsWith("multipart/form-data;")) throw new DriveError(400, "The request was not valid.", "invalid-request");
    let form: FormData;
    try {
      const body = await readBody(request, maxImageBytes + 4096);
      form = await new Response(new Uint8Array(body), { headers: { "Content-Type": contentType } }).formData();
    } catch {
      throw new DriveError(413, "That photo is too large. Try a smaller one or a screenshot.", "upload-too-large");
    }
    const lease = liveLeaseSchema.safeParse({ lease: form.get("lease") });
    const photo = form.get("image");
    if (!lease.success || !(photo instanceof File)) throw new DriveError(400, "The request was not valid.", "invalid-request");
    return driveJson(await liveCallPhoto(student, sessionId, lease.data.lease, photo));
  });
}
