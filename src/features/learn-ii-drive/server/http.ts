import { driveIdentity, sameOrigin } from "./access";
import { checkEnrollment } from "./learnworlds";
import { driveStoreConfigured } from "./store";

export class DriveError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function driveJson(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export async function driveRequest(
  request: Request,
  options: { enrollment?: boolean },
  handler: (student: NonNullable<Awaited<ReturnType<typeof driveIdentity>>>) => Promise<Response>,
) {
  try {
    if (request.method !== "GET" && !sameOrigin(request)) throw new DriveError(403, "Request origin was rejected.");
    const student = await driveIdentity();
    if (!student) throw new DriveError(401, "Sign in to continue.");
    if (!driveStoreConfigured()) throw new DriveError(503, "Practice storage is currently unavailable.");
    if (options.enrollment && !student.review) {
      const enrollment = await checkEnrollment(student.email);
      if (enrollment === "unavailable") throw new DriveError(503, "Enrollment could not be verified. Try again later.");
      if (enrollment !== "enrolled") throw new DriveError(403, "An active academy enrollment is required.");
    }
    return await handler(student);
  } catch (error) {
    if (error instanceof DriveError) return driveJson({ error: error.message }, error.status);
    return driveJson({ error: "This action is temporarily unavailable. Try again later." }, 503);
  }
}
