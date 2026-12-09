import { driveIdentity, sameOrigin, studentAccess, type DriveStudent } from "./access";
import { driveStoreConfigured } from "./store";

export class DriveError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

export function driveJson(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * Every lesson API call re-validates identity and course access, so a resumed session can never
 * bypass access checks. Mutations must come from this origin.
 */
export async function driveRequest(
  request: Request,
  options: { enrollment?: boolean },
  handler: (student: DriveStudent) => Promise<Response>,
) {
  try {
    if (request.method !== "GET" && !sameOrigin(request)) throw new DriveError(403, "Request origin was rejected.");
    const student = await driveIdentity();
    if (!student) throw new DriveError(401, "Your session has expired. Open the lesson again from your course.", "session-expired");
    if (!driveStoreConfigured()) throw new DriveError(503, "Lesson storage is currently unavailable.");
    if (options.enrollment) {
      const access = await studentAccess(student);
      if (access === "unavailable") throw new DriveError(503, "Your course access could not be verified. Try again in a moment.", "access-unavailable");
      if (access === "not-enrolled") throw new DriveError(403, "An active course enrollment is required for this lesson.", "not-enrolled");
    }
    return await handler(student);
  } catch (error) {
    if (error instanceof DriveError) return driveJson({ error: error.message, code: error.code }, error.status);
    return driveJson({ error: "This action is temporarily unavailable. Try again in a moment." }, 503);
  }
}
