import { z } from "zod";
import { roadRageSample } from "@/features/learn-ii-drive/road-rage-sample";
import { readJson } from "@/features/learn-ii-drive/server/access";
import { DriveError, driveJson, driveRequest } from "@/features/learn-ii-drive/server/http";
import { allowAction, rememberStudent, saveResult } from "@/features/learn-ii-drive/server/store";

const input = z.object({ attempt: z.uuid(), lesson: z.literal(roadRageSample.id), decision: z.string().max(60) }).strict();

export function POST(request: Request) {
  return driveRequest(request, { enrollment: true }, async (student) => {
    const parsed = input.safeParse(await readJson(request).catch(() => undefined));
    const choice = roadRageSample.decisions.find(({ id }) => id === parsed.data?.decision);
    if (!parsed.success || !choice) throw new DriveError(400, "Select one of the listed decisions.");
    if (!allowAction("decision", student.owner, 30, 60_000)) throw new DriveError(429, "Wait a moment before trying again.");
    rememberStudent(student.owner, student.name, student.email);
    const saved = saveResult(student.owner, parsed.data.attempt, parsed.data.lesson, choice.id, choice.id === roadRageSample.safeDecision);
    if (saved.lessonId !== parsed.data.lesson || saved.decisionId !== choice.id) {
      throw new DriveError(409, "This attempt already has a saved decision.");
    }
    return driveJson({ safe: saved.safe, chosen: choice.label, takeaway: roadRageSample.takeaway });
  });
}
