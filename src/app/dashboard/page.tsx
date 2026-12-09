import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { SignOutButton } from "@/features/auth/sign-out-button";
import { DriveShell } from "@/features/learn-ii-drive/drive-shell";
import { driveIdentity } from "@/features/learn-ii-drive/server/access";
import { academyLinks } from "@/features/learn-ii-drive/server/learnworlds";
import { listStudentProgress } from "@/features/learn-ii-drive/server/lesson-store";
import { driveStoreConfigured } from "@/features/learn-ii-drive/server/store";
import { StudentProgress } from "@/features/learn-ii-drive/student-progress";

export const metadata = { title: "Student progress | LEARN II DRIVE" };

/** Lightweight admin view of lesson activity; student management itself stays in LearnWorlds. */
export default async function Dashboard() {
  const student = await driveIdentity();
  if (!student) redirect("/login?callbackUrl=%2Fdashboard");
  if (student.review || student.launch || student.role.toUpperCase() !== "ADMIN") redirect("/learn");
  const students = driveStoreConfigured() ? await listStudentProgress() : [];
  const { school } = academyLinks();
  return (
    <DriveShell wide links={<SignOutButton />}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Academy admin</p>
          <h1 className="mt-2 text-3xl font-extrabold">Student lesson progress</h1>
        </div>
        {school && <Button asChild variant="outline" className="min-h-11"><a href={school}>Manage students in LearnWorlds</a></Button>}
      </div>
      <StudentProgress students={students} emptyMessage={driveStoreConfigured() ? "No lesson activity is recorded yet." : "Lesson storage is unavailable."} />
    </DriveShell>
  );
}
