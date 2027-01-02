import { ChevronDown, CircleCheck, CircleDashed, CirclePlay } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { methodology, methodologyStep } from "./lesson-machine";
import { practiceRounds } from "./recap";
import type { Attempt, DriverResult } from "./server/progress";
import { OutcomeBadge } from "./ui/lesson-panels";
import { LocalDate } from "./ui/local-date";

const statuses = {
  completed: { label: "Completed", icon: CircleCheck, tone: "text-emerald" },
  "in-progress": { label: "In progress", icon: CirclePlay, tone: "text-gold-light" },
  "not-started": { label: "Not started", icon: CircleDashed, tone: "text-muted-foreground" },
} as const;

/** Shared by the header and every row, so the columns line up. The completion date joins at xl; the status covers it below that. */
const columns = "lg:grid lg:grid-cols-[minmax(0,2fr)_7.5rem_9.5rem_minmax(0,1fr)_minmax(0,1fr)_6.5rem_1.25rem] lg:items-center lg:gap-4 xl:grid-cols-[minmax(0,1.5fr)_7.5rem_9.5rem_minmax(0,1fr)_minmax(0,1fr)_7rem_7rem_1.25rem]";
const headings = ["Driver", "Status", "First choice", "Practice", "Harder version", "Completed", "Last active"];

function Cell({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <span className={cn("flex min-w-0 items-baseline justify-between gap-4 text-sm lg:block", className)}>
      <span className="shrink-0 text-muted-foreground lg:sr-only">{label}</span>
      <span className="min-w-0 text-right lg:text-left">{children}</span>
    </span>
  );
}

const none = <span className="text-muted-foreground">–</span>;

function Status({ status }: { status: DriverResult["status"] }) {
  const { label, icon: Icon, tone } = statuses[status];
  return <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap font-semibold", tone)}><Icon aria-hidden="true" className="size-4" /> {label}</span>;
}

function AttemptLine({ attempt }: { attempt: Attempt }) {
  if (!attempt.recap) return null;
  const rounds = practiceRounds(attempt.recap);
  return (
    <li className="grid gap-3 py-4 first:pt-0 last:pb-0 md:grid-cols-[11rem_minmax(0,1fr)_minmax(0,1fr)] md:gap-6">
      <div>
        <p className="font-semibold">Attempt {attempt.number}</p>
        <p className="text-muted-foreground">
          {attempt.completedAt ? <>Completed <LocalDate value={attempt.completedAt} /></>
            : attempt.restarted ? <>Restarted <LocalDate value={attempt.updatedAt} /></>
            : <>At step {methodologyStep(attempt.state) + 1} of {methodology.length}: {methodology[methodologyStep(attempt.state)].label}</>}
        </p>
      </div>
      <div className="grid content-start justify-items-start gap-2">
        <OutcomeBadge outcome={attempt.recap.first.outcome} />
        <p>{attempt.recap.first.label}</p>
      </div>
      <dl className="grid content-start gap-1">
        <div className="flex gap-2"><dt className="text-muted-foreground">Practice:</dt><dd>{rounds.repeat}</dd></div>
        <div className="flex gap-2"><dt className="text-muted-foreground">Harder version:</dt><dd>{rounds.challenge}</dd></div>
      </dl>
    </li>
  );
}

function DriverSummary({ driver }: { driver: DriverResult }) {
  // Practice may come from a later attempt, so a skip is judged against the first choice this row shows.
  const rounds = driver.practice && practiceRounds({ ...driver.practice, first: driver.first ?? driver.practice.first });
  return (
    <>
      <span className="block min-w-0 pr-8 max-lg:mb-2 lg:pr-0">
        <span className="block truncate font-semibold">{driver.name}</span>
        <span title={driver.email} className="block truncate text-sm text-muted-foreground">{driver.email}</span>
        {driver.access === "ended" && <span className="block text-xs text-warning">Access ended</span>}
      </span>
      <Cell label="Status"><Status status={driver.status} /></Cell>
      <Cell label="First choice" className={cn(!driver.first && "max-lg:hidden")}>{driver.first ? <OutcomeBadge outcome={driver.first.outcome} /> : none}</Cell>
      <Cell label="Practice" className="max-lg:hidden">{rounds?.repeat ?? none}</Cell>
      <Cell label="Harder version" className="max-lg:hidden">{rounds?.challenge ?? none}</Cell>
      <Cell label="Completed" className="hidden lg:hidden xl:block">{driver.completedAt ? <LocalDate value={driver.completedAt} /> : none}</Cell>
      <Cell label="Last active" className={cn(!driver.lastActivity && "max-lg:hidden")}>{driver.lastActivity ? <LocalDate value={driver.lastActivity} /> : none}</Cell>
    </>
  );
}

/** Every driver's first-time results. A row opens to show each attempt; on phones it keeps only the essentials. */
export function ResultsList({ drivers }: { drivers: DriverResult[] }) {
  return (
    <div className="panel overflow-hidden">
      <div aria-hidden="true" className={cn("hidden border-b border-border px-5 py-3 text-xs font-semibold text-muted-foreground", columns)}>
        {headings.map((heading) => <span key={heading} className={cn(heading === "Completed" && "max-xl:hidden")}>{heading}</span>)}
      </div>
      <ul className="divide-y divide-border">
        {drivers.map((driver) => (
          <li key={driver.owner}>
            {driver.attempts.length ? (
              <details className="group">
                <summary className={cn("relative grid cursor-pointer list-none gap-1.5 px-5 py-4 transition-colors hover:bg-gold/5 focus-visible:-outline-offset-2 [&::-webkit-details-marker]:hidden", columns)}>
                  <DriverSummary driver={driver} />
                  <ChevronDown aria-hidden="true" className="size-5 text-gold transition-transform duration-200 group-open:rotate-180 max-lg:absolute max-lg:right-4 max-lg:top-4" />
                </summary>
                <ul aria-label={`Attempts by ${driver.name}`} className="divide-y divide-border border-t border-border bg-background/50 px-5 py-4 text-sm">
                  {driver.attempts.map((attempt) => <AttemptLine key={attempt.id} attempt={attempt} />)}
                </ul>
              </details>
            ) : <div className={cn("grid gap-1.5 px-5 py-4", columns)}><DriverSummary driver={driver} /></div>}
          </li>
        ))}
      </ul>
    </div>
  );
}
