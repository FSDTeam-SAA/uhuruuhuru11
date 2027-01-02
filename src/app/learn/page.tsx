import Image from "next/image";
import { redirect } from "next/navigation";
import { ArrowRight, CircleCheck, PlayCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DocumentLink } from "@/features/learn-ii-drive/document-link";
import { methodology, methodologyStep } from "@/features/learn-ii-drive/lesson-machine";
import { MyResults } from "@/features/learn-ii-drive/my-results";
import { listScenarios } from "@/features/learn-ii-drive/scenarios";
import { learningAccess } from "@/features/learn-ii-drive/server/access";
import { voiceEnabled } from "@/features/learn-ii-drive/server/config";
import { learnerProgress } from "@/features/learn-ii-drive/server/progress";
import { driveStoreConfigured } from "@/features/learn-ii-drive/server/store";
import { AccessProblem } from "@/features/learn-ii-drive/ui/access-problem";
import { CoachCard } from "@/features/learn-ii-drive/ui/coach-card";
import { StatusScreen } from "@/features/learn-ii-drive/ui/status-screen";

export const metadata = { title: "My progress | LEARN II DRIVE" };

export default async function LearningHub() {
  const { student, access } = await learningAccess();
  if (!student) redirect("/login?callbackUrl=%2Flearn");
  if (access !== "review" && access !== "enrolled") return <AccessProblem access={access} />;
  if (!driveStoreConfigured()) {
    return <StatusScreen title="Lessons are temporarily unavailable"><p>Lesson storage isn&apos;t configured on this server. Please contact the academy.</p></StatusScreen>;
  }

  let progress;
  try {
    progress = await learnerProgress(student.owner);
  } catch (error) {
    console.error("Progress could not load", { name: error instanceof Error ? error.name : "unknown" });
    return <StatusScreen icon="refresh" title="Your progress couldn't load" actions={<Button asChild className="min-h-12"><DocumentLink href="/learn">Try again</DocumentLink></Button>}><p>Your results are safe. Please try again in a moment.</p></StatusScreen>;
  }
  const { coach, autoVoice, attempts } = progress;
  const lessons = listScenarios().map((scenario) => {
    const mine = attempts.filter((attempt) => attempt.scenarioId === scenario.id);
    return {
      scenario,
      attempts: mine,
      // Opening the lesson or the coach creates an attempt; it counts as started once the student has begun.
      active: mine.find((attempt) => !attempt.completedAt && attempt.state !== "LESSON_INTRODUCTION"),
      completed: mine.filter((attempt) => attempt.completedAt).length,
    };
  });

  return (
    <div className="grid gap-6">
      <h1 className="text-3xl font-extrabold">{student.guest ? "My progress" : <>Welcome back, {student.name.split(" ")[0]}</>}</h1>
      {/* Phones: lesson, coach, results. Wide screens: the coach stands beside both. */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 gap-6">
          {lessons.map(({ scenario, active, completed }) => {
            const step = active ? methodologyStep(active.state) : 0;
            return (
              <article key={scenario.id} aria-labelledby={`lesson-${scenario.id}`} className="panel grid overflow-hidden sm:grid-cols-[2fr_3fr]">
                <div className="relative aspect-[2/1] sm:aspect-auto sm:min-h-64">
                  <Image src={scenario.media.poster} alt={scenario.media.alt} fill priority sizes="(min-width: 1024px) 24rem, (min-width: 640px) 40vw, 100vw" className="object-cover" />
                </div>
                <div className="grid content-center gap-4 p-5 sm:p-6">
                  <div>
                    <h2 id={`lesson-${scenario.id}`} className="text-2xl font-extrabold">{scenario.title}</h2>
                    <p className="mt-1 font-semibold text-gold">{scenario.subtitle}</p>
                  </div>
                  {active ? (
                    <div className="grid gap-2">
                      <p className="text-sm">Step {step + 1} of {methodology.length}: <span className="font-semibold">{methodology[step].label}</span></p>
                      <div aria-hidden="true" className="flex gap-1">{methodology.map((item, index) => <span key={item.key} className={`h-1.5 flex-1 rounded-full ${index < step ? "bg-emerald" : index === step ? "bg-gold" : "bg-white/10"}`} />)}</div>
                    </div>
                  ) : completed ? (
                    <p className="flex items-center gap-2 text-sm font-semibold text-emerald"><CircleCheck aria-hidden="true" className="size-4" /> Completed {completed === 1 ? "once" : `${completed} times`}</p>
                  ) : <p className="text-sm text-muted-foreground">Not started. Takes about {scenario.estimatedMinutes} minutes.</p>}
                  <Button asChild className="min-h-12 px-6 text-base sm:justify-self-start">
                    <DocumentLink href={`/learn/${scenario.id}`}>
                      {active ? <><PlayCircle aria-hidden="true" /> Continue lesson</> : completed ? <><RotateCcw aria-hidden="true" /> Practice again</> : <>Start lesson <ArrowRight aria-hidden="true" /></>}
                    </DocumentLink>
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1"><CoachCard coach={coach} autoVoice={autoVoice} voiceEnabled={voiceEnabled()} /></div>
        <div className="grid min-w-0 gap-6">{lessons.map(({ scenario, attempts: mine }) => <MyResults key={scenario.id} attempts={mine} />)}</div>
      </div>
    </div>
  );
}
