import { methodology, methodologyStep } from "./lesson-machine";
import { practiceRounds, practiceSummary, reflectionText } from "./recap";
import type { LearnerProgress } from "./server/progress";
import { OutcomeBadge } from "./ui/lesson-panels";
import { LocalDate } from "./ui/local-date";

/** A student's own result: the newest attempt in full, earlier ones as one line each. */
export function MyResults({ attempts }: { attempts: LearnerProgress["attempts"] }) {
  const decided = attempts.filter((attempt) => attempt.recap);
  const latest = decided[0];
  if (!latest?.recap) {
    return (
      <div className="panel p-5 sm:p-6">
        <h2 className="text-xl font-bold">My results</h2>
        <p className="mt-2 max-w-prose text-muted-foreground">After your first decision in the lesson, your choice, your practice and your plan for next time appear here.</p>
      </div>
    );
  }
  const rounds = practiceRounds(latest.recap);
  const when = (attempt: typeof latest) => attempt.completedAt ? <>Completed <LocalDate value={attempt.completedAt} /></> : `In progress, step ${methodologyStep(attempt.state) + 1} of ${methodology.length}`;
  return (
    <section aria-labelledby="my-results" className="panel overflow-hidden">
      <div className="grid gap-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="my-results" className="text-xl font-bold">My results</h2>
          <p className="text-sm text-muted-foreground">Attempt {latest.number}. {when(latest)}</p>
        </div>
        <dl className="grid gap-5 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <div className="grid content-start justify-items-start gap-2">
            <dt className="text-sm text-muted-foreground">First choice</dt>
            <dd className="grid justify-items-start gap-2"><OutcomeBadge outcome={latest.recap.first.outcome} /> {latest.recap.first.label}</dd>
          </div>
          <div className="grid content-start gap-2"><dt className="text-sm text-muted-foreground">Practice</dt><dd className="font-semibold">{rounds.repeat}</dd></div>
          <div className="grid content-start gap-2"><dt className="text-sm text-muted-foreground">Harder version</dt><dd className="font-semibold">{rounds.challenge}</dd></div>
        </dl>
        {latest.completedAt && <p className="max-w-prose leading-relaxed">{reflectionText[latest.recap.reflection]}</p>}
        {latest.plan && (
          <figure className="grid gap-1 rounded-xl bg-background/60 px-4 py-3">
            <figcaption className="text-sm text-muted-foreground">My plan for next time</figcaption>
            <blockquote className="leading-relaxed [overflow-wrap:anywhere]">{latest.plan}</blockquote>
          </figure>
        )}
      </div>
      {decided.length > 1 && (
        <div className="border-t border-border p-5 sm:p-6">
          <h3 className="text-base font-bold">Earlier attempts</h3>
          <ul className="mt-2 divide-y divide-border">
            {decided.slice(1, 11).map((attempt) => attempt.recap && (
              <li key={attempt.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 last:pb-0">
                <div className="min-w-0 text-sm">
                  <p className="font-semibold">Attempt {attempt.number}. {when(attempt)}</p>
                  <p className="text-muted-foreground">Practice: {practiceSummary(attempt.recap)}</p>
                </div>
                <OutcomeBadge outcome={attempt.recap.first.outcome} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
