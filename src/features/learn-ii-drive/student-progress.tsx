import { Card } from "@/components/ui/card";

type StudentProgressRow = { owner: string; name: string; email: string; attempts: number; latest: string | null };

export function StudentProgress({ students, emptyMessage }: { students: StudentProgressRow[]; emptyMessage: string }) {
  return (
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
      ) : <p className="text-muted-foreground">{emptyMessage}</p>}
    </Card>
  );
}
