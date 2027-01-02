import { preferencesSchema } from "@/features/learn-ii-drive/contracts";
import { driveJson, driveRequest } from "@/features/learn-ii-drive/server/http";
import { parseJson } from "@/features/learn-ii-drive/server/routes";
import { saveAutoVoice } from "@/features/learn-ii-drive/server/store";

/** Saves the student's own settings with their account, so they are the same on every device. */
export function PUT(request: Request) {
  return driveRequest(request, {}, async (student) => {
    const preferences = await parseJson(request, preferencesSchema);
    await saveAutoVoice(student, preferences.autoVoice);
    return driveJson(preferences);
  });
}
