import { redirect } from "next/navigation";
import { Practice } from "@/features/learn-ii-drive/practice";
import { learningAccess } from "@/features/learn-ii-drive/server/access";
import { voiceEnabled } from "@/features/learn-ii-drive/voice-config";
import { driveStoreConfigured } from "@/features/learn-ii-drive/server/store";

export default async function PracticePage() {
  const { student, access } = await learningAccess();
  if (!student) redirect("/login?callbackUrl=%2Flearn%2Fpractice");
  if (!driveStoreConfigured() || (access !== "review" && access !== "enrolled")) redirect("/learn");
  return <Practice liveAvailable={voiceEnabled()} review={access === "review"} />;
}
