import { z } from "zod";
import { driveJson, driveRequest } from "@/features/learn-ii-drive/server/http";
import { openLesson } from "@/features/learn-ii-drive/server/orchestrator";
import { parseJson } from "@/features/learn-ii-drive/server/routes";

const input = z.object({ scenarioId: z.string().regex(/^[a-z0-9-]{1,40}$/) }).strict();

/** Initializes a learning session, or resumes the student's in-progress one. */
export function POST(request: Request) {
  return driveRequest(request, { enrollment: true }, async (student) => {
    const { scenarioId } = await parseJson(request, input);
    return driveJson(await openLesson(student, scenarioId), 201);
  });
}
