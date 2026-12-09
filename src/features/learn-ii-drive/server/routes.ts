import { z } from "zod";
import type { DriveStudent } from "./access";
import { readJson } from "./access";
import { DriveError, driveRequest } from "./http";

export type SessionRouteContext = { params: Promise<{ sessionId: string }> };

/** Shared wrapper for session-scoped lesson endpoints: access, id format, then the handler. */
export function sessionRoute(
  request: Request,
  context: SessionRouteContext,
  handler: (student: DriveStudent, sessionId: string) => Promise<Response>,
) {
  return driveRequest(request, { enrollment: true }, async (student) => {
    const { sessionId } = await context.params;
    if (!z.uuid().safeParse(sessionId).success) throw new DriveError(404, "This lesson session was not found.", "session-not-found");
    return handler(student, sessionId);
  });
}

export async function parseJson<T>(request: Request, schema: z.ZodType<T>, limit = 4096): Promise<T> {
  const parsed = schema.safeParse(await readJson(request, limit).catch(() => undefined));
  if (!parsed.success) throw new DriveError(400, "The request was not valid.", "invalid-request");
  return parsed.data;
}
