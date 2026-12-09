import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { StudentProgress } from "@/features/learn-ii-drive/student-progress";
import { SignOutButton } from "@/features/auth/sign-out-button";
import { DriveShell } from "@/features/learn-ii-drive/drive-shell";
import { driveIdentity } from "@/features/learn-ii-drive/server/access";
import { academyLinks } from "@/features/learn-ii-drive/server/learnworlds";
import { driveStoreConfigured, listStudentProgress } from "@/features/learn-ii-drive/server/store";

export default async function Dashboard() {
  const student = await driveIdentity();
  if (!student) redirect("/login?callbackUrl=%2Fdashboard");
  if (student.review || student.role.toUpperCase() !== "ADMIN") redirect("/learn");
  const students = driveStoreConfigured() ? listStudentProgress() : [];
  const { school } = academyLinks();
  return (
    <DriveShell links={<SignOutButton />}>
      <h1 className="text-3xl font-bold tracking-tight">Student practice progress</h1>
      {school ? <Link className="mt-2 inline-flex min-h-11 items-center text-primary underline underline-offset-4" href={school}>Open LearnWorlds for student management</Link> :
        <Button variant="outline" disabled className="mt-4 min-h-11">Open LearnWorlds for student management</Button>}
      <StudentProgress students={students} emptyMessage={driveStoreConfigured() ? "No student practice is recorded yet." : "Practice storage is unavailable."} />
    </DriveShell>
  );
}
