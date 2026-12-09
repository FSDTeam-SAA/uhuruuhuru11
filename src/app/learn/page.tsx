import Image from "next/image";
import { redirect } from "next/navigation";
import { ArrowRight, CircleCheck, Clock, History, PlayCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DocumentLink } from "@/features/learn-ii-drive/document-link";
import { methodology, methodologyStep } from "@/features/learn-ii-drive/lesson-machine";
import { listScenarios } from "@/features/learn-ii-drive/scenarios";
import { learningAccess } from "@/features/learn-ii-drive/server/access";
import { findActiveSession, studentHistory } from "@/features/learn-ii-drive/server/lesson-store";
import { driveStoreConfigured } from "@/features/learn-ii-drive/server/store";
import { AccessProblem } from "@/features/learn-ii-drive/ui/access-problem";
import { OutcomeBadge } from "@/features/learn-ii-drive/ui/lesson-panels";
import { StatusScreen } from "@/features/learn-ii-drive/ui/status-screen";

export const metadata = { title: "My lessons | LEARN II DRIVE" };
const formatDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });

export default async function LearningHub() {
  const { student, access } = await learningAccess();
  if (!student) redirect("/login?callbackUrl=%2Flearn");
  if (access !== "review" && access !== "enrolled") return <AccessProblem access={access} />;
  if (!driveStoreConfigured()) {
    return <StatusScreen title="Lessons are temporarily unavailable"><p>Lesson storage isn&apos;t configured on this server. Please contact the academy.</p></StatusScreen>;
  }

  let lessons;
  try {
    lessons = await Promise.all(listScenarios().map(async (scenario) => ({
      scenario,
      active: await findActiveSession(student.owner, scenario.id),
      history: await studentHistory(student.owner, scenario.id),
    })));
  } catch {
    return <StatusScreen icon="refresh" title="Your lessons couldn't load" actions={<Button asChild className="min-h-12"><DocumentLink href="/learn">Try again</DocumentLink></Button>}><p>Please try again in a moment.</p></StatusScreen>;
  }

  return (
    <div className="grid gap-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">My lessons</p>
          <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">{student.guest ? "Your lessons" : <>Welcome back, {student.name.split(" ")[0]}</>}</h1>
          <p className="mt-2 text-muted-foreground">Pick up where you left off, or practice a lesson again.</p>
        </div>
        {student.review && <span className="rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-sm text-gold">Review access</span>}
      </div>

      {lessons.map(({ scenario, active, history }) => {
        const completed = history.filter((entry) => entry.completedAt);
        const step = active ? methodologyStep(active.state) : 0;
        return (
          <section key={scenario.id} aria-labelledby={`lesson-${scenario.id}`} className="grid gap-6">
            <article className="grid overflow-hidden panel md:grid-cols-[1.1fr_1fr]">
              <div className="relative aspect-video md:aspect-auto md:min-h-80">
                <Image src={scenario.media.poster} alt={scenario.media.alt} fill priority sizes="(min-width: 768px) 55vw, 100vw" className="object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-card/90 to-transparent md:bg-gradient-to-r md:from-transparent md:to-card/60" />
              </div>
              <div className="grid content-center gap-4 p-6 sm:p-8">
                <p className="flex items-center gap-2 text-sm text-muted-foreground"><Clock aria-hidden="true" className="size-4" /> {scenario.estimatedMinutes} min · Interactive lesson</p>
                <div>
                  <h2 id={`lesson-${scenario.id}`} className="text-3xl font-extrabold">{scenario.title}</h2>
                  <p className="mt-1 font-semibold text-gold">{scenario.subtitle}</p>
                </div>
                <p className="leading-relaxed text-muted-foreground">{scenario.tagline}</p>
                {active ? (
                  <div className="grid gap-2">
                    <p className="text-sm">In progress · <span className="font-semibold">Step {step + 1} of 5: {methodology[step].label}</span></p>
                    <div className="flex gap-1">{methodology.map((item, index) => <span key={item.key} className={`h-1.5 flex-1 rounded-full ${index < step ? "bg-emerald" : index === step ? "bg-gold" : "bg-white/10"}`} />)}</div>
                  </div>
                ) : completed.length > 0 ? (
                  <p className="flex items-center gap-2 text-sm text-emerald"><CircleCheck aria-hidden="true" className="size-4" /> Completed {completed.length} {completed.length === 1 ? "time" : "times"}</p>
                ) : null}
                <Button asChild className="min-h-12 px-6 text-base font-semibold sm:justify-self-start">
                  <DocumentLink href={`/learn/${scenario.id}`}>
                    {active ? <><PlayCircle aria-hidden="true" /> Continue lesson</> : completed.length ? <><RotateCcw aria-hidden="true" /> Practice again</> : <>Start lesson <ArrowRight aria-hidden="true" /></>}
                  </DocumentLink>
                </Button>
              </div>
            </article>

            <div className="grid gap-3">
              <h2 className="flex items-center gap-2 text-lg font-bold"><History aria-hidden="true" className="size-5 text-gold" /> Your attempts</h2>
              {history.length ? (
                <ul className="divide-y divide-border overflow-hidden panel">
                  {history.map((entry) => (
                    <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                      <div>
                        <p className="font-semibold">Attempt {entry.attempt}</p>
                        <p className="text-sm text-muted-foreground">
                          {entry.completedAt ? <>Completed <time dateTime={entry.completedAt}>{formatDate.format(new Date(entry.completedAt))}</time></> : `In progress · ${methodology[methodologyStep(entry.state)].label}`}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {entry.outcome && <OutcomeBadge outcome={entry.outcome} />}
                        {entry.completedAt && entry.syncStatus === "synced" && <span className="text-xs text-emerald">Synced to course</span>}
                        {entry.completedAt && (entry.syncStatus === "failed" || entry.syncStatus === "pending") && <span className="text-xs text-warning">Course sync pending</span>}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : <p className="rounded-2xl border border-dashed border-border p-5 text-sm text-muted-foreground">Your attempts will appear here after you start the lesson.</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
