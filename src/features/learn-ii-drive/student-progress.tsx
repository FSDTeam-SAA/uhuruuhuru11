type StudentProgressRow = {
  owner: string; name: string; email: string; attempts: number; completed: number; latest: string | null; pendingSync: number;
};

export function StudentProgress({ students, emptyMessage }: { students: StudentProgressRow[]; emptyMessage: string }) {
  if (!students.length) return <p className="mt-6 rounded-2xl border border-dashed border-border p-6 text-muted-foreground">{emptyMessage}</p>;
  return (
    <div className="mt-6 overflow-x-auto panel">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <caption className="sr-only">Students with lesson activity</caption>
        <thead className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
          <tr><th scope="col" className="px-5 py-3">Student</th><th scope="col" className="px-5 py-3">Attempts</th><th scope="col" className="px-5 py-3">Completed</th><th scope="col" className="px-5 py-3">Course sync</th><th scope="col" className="px-5 py-3">Last activity</th></tr>
        </thead>
        <tbody className="divide-y divide-border">
          {students.map((student) => (
            <tr key={student.owner}>
              <td className="px-5 py-4"><p className="font-semibold">{student.name}</p><p className="text-muted-foreground">{student.email}</p></td>
              <td className="px-5 py-4 tabular-nums">{student.attempts}</td>
              <td className="px-5 py-4 tabular-nums">{student.completed}</td>
              <td className="px-5 py-4">{student.pendingSync ? <span className="text-warning">{student.pendingSync} pending</span> : <span className="text-muted-foreground">Up to date</span>}</td>
              <td className="px-5 py-4 text-muted-foreground">{student.latest ? <time dateTime={student.latest}>{student.latest.slice(0, 10)}</time> : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
