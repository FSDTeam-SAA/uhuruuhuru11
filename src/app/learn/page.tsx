import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, BookOpen, History, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DocumentLink } from "@/features/learn-ii-drive/document-link";
import { roadRageSample } from "@/features/learn-ii-drive/road-rage-sample";
import { learningAccess } from "@/features/learn-ii-drive/server/access";
import { academyLinks } from "@/features/learn-ii-drive/server/learnworlds";
import { avatarCreationEnabled } from "@/features/learn-ii-drive/server/liveavatar";
import { voiceEnabled } from "@/features/learn-ii-drive/voice-config";
import { driveStoreConfigured, getCoach, getResults } from "@/features/learn-ii-drive/server/store";

const formatDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

export default async function LearningPage() {
  const { student, access } = await learningAccess();
  if (!student) redirect("/login");
  const { checkout, course, school } = academyLinks();
  if (access !== "review" && access !== "enrolled") {
    return (
      <section className="grid max-w-xl gap-5">
        <h1 className="text-3xl font-bold tracking-tight">Course access</h1>
        <Card className="gap-4 p-5 sm:p-7">
          <p className="leading-relaxed text-muted-foreground">{access === "not-enrolled"
            ? "An active LEARN II DRIVE enrollment is required. Use the same email at the academy checkout."
            : "Your enrollment could not be verified. Try again or contact the academy."}</p>
          <div className="flex flex-wrap gap-3">
            {access === "not-enrolled" && checkout ? <Button asChild className="min-h-12"><Link href={checkout}>Go to academy checkout <ArrowRight aria-hidden="true" /></Link></Button> :
              <Button disabled className="min-h-12">Go to academy checkout</Button>}
            {school ? <Button asChild variant="outline" className="min-h-12"><Link href={school}>Visit the academy</Link></Button> :
              <Button variant="outline" disabled className="min-h-12">Visit the academy</Button>}
          </div>
        </Card>
      </section>
    );
  }
  if (!driveStoreConfigured()) return <h1 className="text-2xl font-bold">Practice storage is unavailable</h1>;

  let coach;
  let results;
  try {
    coach = getCoach(student.owner);
    results = getResults(student.owner);
  } catch {
    return <h1 className="text-2xl font-bold">Practice history is temporarily unavailable</h1>;
  }
  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Your learning</h1>
          <p className="mt-2 break-words text-muted-foreground">Welcome, {student.name}.</p>
        </div>
        {access === "review" && <span className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-sm text-primary">Private review access</span>}
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card className="gap-0 overflow-hidden p-0">
          <div className="relative aspect-video overflow-hidden bg-muted">
            <Image src={roadRageSample.image} alt={roadRageSample.imageAlt} fill sizes="(min-width: 1024px) 60vw, 100vw" className="object-cover" />
          </div>
          <div className="grid gap-3 p-5 sm:p-6">
            <div><h2 className="text-2xl font-semibold">Road Rage</h2><p className="mt-1 font-medium text-primary">{roadRageSample.subtitle}</p></div>
            <p className="leading-relaxed text-muted-foreground">{roadRageSample.tagline} Practice responding calmly when a driver follows too closely.</p>
            <Button asChild className="mt-2 min-h-12 sm:justify-self-start">
              <DocumentLink href="/learn/practice">Open practice <ArrowRight aria-hidden="true" /></DocumentLink>
            </Button>
          </div>
        </Card>
        <div className="grid gap-5">
          <Card className="gap-3 p-5 sm:p-6">
            <h2 className="text-xl font-semibold">Coach chat</h2>
            <p className="text-muted-foreground">{voiceEnabled() ? "Discuss your decision by message, image, or voice." : "Message, image, and voice controls are visible in practice. Live replies require a connection."}</p>
            <Button asChild variant="outline" className="min-h-11 self-start"><DocumentLink href="/learn/practice">Open coach chat</DocumentLink></Button>
          </Card>
          <Card className="gap-4 p-5 sm:p-6">
            <h2 className="flex items-center gap-3 text-xl font-semibold"><UserRound aria-hidden="true" className="size-5 text-primary" /> My coach</h2>
            <p className="break-words leading-relaxed text-muted-foreground">{coach ? coach.name : avatarCreationEnabled() ? "Use an authorized photo and choose a name and voice for your coach." : "Coach creation is unavailable in this environment. Practice is available now."}</p>
            <Button asChild variant="outline" className="min-h-12 self-start">
              <Link href="/learn/coach">{coach ? "View my coach" : avatarCreationEnabled() ? "Create my coach" : "Preview coach setup"} <ArrowRight aria-hidden="true" /></Link>
            </Button>
          </Card>
          <Card className="gap-3 p-5 sm:p-6">
            <h2 className="text-xl font-semibold">Your progress</h2>
            <p className="text-muted-foreground">{results.length ? `Latest decision: ${results[0].safe ? "Safe decision" : "Review recommended"}` : "Complete a practice decision to start your history."}</p>
            <a href="#progress" className="inline-flex min-h-11 w-fit items-center text-primary underline underline-offset-4">View practice history</a>
          </Card>
          <Card className="gap-4 p-5 sm:p-6">
              <h2 className="flex items-center gap-3 text-xl font-semibold"><BookOpen aria-hidden="true" className="size-5 text-primary" /> Academy course</h2>
              {course && access === "enrolled" ? <Button asChild variant="outline" className="min-h-12 self-start"><Link href={course}>Open course in LearnWorlds</Link></Button> :
                <Button variant="outline" disabled className="min-h-12 self-start">Open course in LearnWorlds</Button>}
              {access === "review" && <>
                <Button variant="outline" disabled className="min-h-11 self-start">Go to academy checkout</Button>
                <p className="text-sm text-muted-foreground">Course access and checkout are disabled for review accounts.</p>
                <Link href="/learn/review" className="inline-flex min-h-11 w-fit items-center text-primary underline underline-offset-4">Preview student management</Link>
              </>}
          </Card>
        </div>
      </div>
      <section id="progress" className="scroll-mt-6">
        <h2 className="mb-4 flex items-center gap-3 text-xl font-semibold"><History aria-hidden="true" className="size-5 text-primary" /> Practice history</h2>
        <Card className="p-5 sm:p-6">
          {results.length ? (
            <ul className="divide-y" aria-label="Most recent practice decisions">
              {results.map(({ id, completedAt, safe }) => (
                <li key={id} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
                  <div>
                    <p className="font-medium">Road Rage</p>
                    <time className="text-sm text-muted-foreground" dateTime={completedAt}>{formatDate.format(new Date(completedAt))}</time>
                  </div>
                  <span className={safe ? "text-(--drive-success)" : "text-(--drive-warning)"}>{safe ? "Safe decision" : "Review recommended"}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-muted-foreground">Your completed practice decisions will appear here.</p>}
        </Card>
      </section>
    </div>
  );
}
