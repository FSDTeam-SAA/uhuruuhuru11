import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { DocumentLink } from "@/features/learn-ii-drive/document-link";
import { driveIdentity } from "@/features/learn-ii-drive/server/access";
import { StudentProgress } from "@/features/learn-ii-drive/student-progress";

const sampleStudents = [
  { owner: "sample-1", name: "Sample student A", email: "student-a@example.test", attempts: 2, latest: "2026-12-05" },
  { owner: "sample-2", name: "Sample student B", email: "student-b@example.test", attempts: 1, latest: "2026-12-04" },
];

export default async function StudentManagementPreview() {
  const student = await driveIdentity();
  if (!student?.review) redirect("/learn");
  return (
    <section>
      <Button asChild variant="ghost" className="mb-4 min-h-11"><DocumentLink href="/learn">Back to learning</DocumentLink></Button>
      <h1 className="text-3xl font-bold tracking-tight">Student practice progress</h1>
      <p className="mt-2 text-sm text-primary">UI preview · Sample student records</p>
      <Button variant="outline" disabled className="mt-4 min-h-11">Open LearnWorlds for student management</Button>
      <StudentProgress students={sampleStudents} emptyMessage="No sample students." />
    </section>
  );
}
