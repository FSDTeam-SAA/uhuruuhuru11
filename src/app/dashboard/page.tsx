import Link from "next/link";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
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
      {school && <Link className="mt-2 inline-flex min-h-11 items-center text-primary underline underline-offset-4" href={school}>Open LearnWorlds for student management</Link>}
      <Card className="mt-6 gap-2 p-5 sm:p-6">
        {students.length ? (
          <ul className="divide-y" aria-label="Students with saved practice">
            {students.map(({ owner, name, email, attempts, latest }) => (
              <li key={owner} className="flex flex-wrap justify-between gap-2 py-4 first:pt-0 last:pb-0">
                <div className="min-w-0 break-words"><p className="font-semibold">{name}</p><p className="text-sm text-muted-foreground">{email}</p></div>
                <div className="text-sm"><p>{attempts} {attempts === 1 ? "attempt" : "attempts"}</p>
                  {latest && <time dateTime={latest} className="text-muted-foreground">Latest {latest.slice(0, 10)}</time>}
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="text-muted-foreground">{driveStoreConfigured() ? "No student practice is recorded yet." : "Practice storage is unavailable."}</p>}
      </Card>
    </DriveShell>
  );
}
