import { redirect } from "next/navigation";
import { Practice } from "@/features/learn-ii-drive/practice";
import { learningAccess } from "@/features/learn-ii-drive/server/access";
import { coachView } from "@/features/learn-ii-drive/server/coach";
import { liveEnabled } from "@/features/learn-ii-drive/server/liveavatar";
import { driveStoreConfigured } from "@/features/learn-ii-drive/server/store";

export default async function PracticePage() {
  const { student, access } = await learningAccess();
  if (!student) redirect("/login?callbackUrl=%2Flearn%2Fpractice");
  if (!driveStoreConfigured() || (access !== "review" && access !== "enrolled")) redirect("/learn");
  const liveAvailable = liveEnabled();
  const coach = liveAvailable ? await coachView(student.owner) : null;
  return <Practice coach={coach} liveAvailable={liveAvailable} />;
}
