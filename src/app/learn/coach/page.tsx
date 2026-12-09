import { redirect } from "next/navigation";
import { StudentCoach } from "@/features/learn-ii-drive/student-coach";
import { learningAccess } from "@/features/learn-ii-drive/server/access";
import { coachView } from "@/features/learn-ii-drive/server/coach";
import { avatarCreationEnabled } from "@/features/learn-ii-drive/server/liveavatar";
import { driveStoreConfigured, getCoach } from "@/features/learn-ii-drive/server/store";

export default async function CoachPage() {
  const { student, access } = await learningAccess();
  if (!student) redirect("/login?callbackUrl=%2Flearn%2Fcoach");
  if (!driveStoreConfigured()) redirect("/learn");
  const canCreate = access === "review" || access === "enrolled";
  if (!canCreate && !getCoach(student.owner)) redirect("/learn");
  return <StudentCoach initial={await coachView(student.owner)} enabled={canCreate && avatarCreationEnabled()} review={access === "review"} />;
}
