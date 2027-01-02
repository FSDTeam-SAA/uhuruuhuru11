"use client";

import Image from "next/image";
import { ArrowRight, ImagePlus, Mic, PlayCircle, RotateCcw, Type, UserPen } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { LessonRequestError, SessionSnapshot } from "../contracts";
import { methodology, methodologyStep } from "../lesson-machine";
import { getScenario, practiceRound } from "../scenarios";
import type { CoachProfile } from "../server/coach-config";
import { DocumentLink } from "../document-link";
import { AvatarProgress } from "./avatar-progress";
import { CoachCustomizer } from "./coach-customizer";
import { CoachPanel } from "./coach-panel";
import { StatusScreen } from "./status-screen";
import { useAvatarProgress } from "./use-avatar-progress";
import { useCoachAudio } from "./use-coach-audio";

type Props = {
  coach: CoachProfile;
  initial: SessionSnapshot;
  lesson: { id: string; title: string };
  coachEnabled: boolean;
  voiceEnabled: boolean;
  realtimeEnabled: boolean;
};

const abilities = [
  { icon: Mic, label: "Talk out loud", text: "Start a live call, or tap the mic to record a question." },
  { icon: Type, label: "Type a question", text: "Prefer quiet? Write it instead." },
  { icon: ImagePlus, label: "Share a photo", text: "Show a road situation you want explained." },
] as const;

/** Full-page version of the coach chat; it shares the conversation with the in-lesson panel. */
export function CoachPage({ coach: initialCoach, initial, lesson, coachEnabled, voiceEnabled, realtimeEnabled }: Props) {
  const [session, setSession] = useState(initial);
  const [coach, setCoach] = useState(initialCoach);
  const [fatal, setFatal] = useState<LessonRequestError | null>(null);
  const audio = useCoachAudio(session.id);
  useAvatarProgress(coach, setCoach);
  const panel = useRef<HTMLElement>(null);
  const step = methodologyStep(session.state);
  const finished = session.state === "COMPLETED";
  const notStarted = session.state === "LESSON_INTRODUCTION";

  if (fatal && (fatal.code === "session-not-found" || fatal.code === "session-restarted")) {
    return (
      <StatusScreen icon="refresh" title="This chat is out of date" actions={
        <Button className="min-h-12" onClick={() => window.location.reload()}><RotateCcw aria-hidden="true" /> Reload the coach</Button>
      }>
        <p>Your lesson was updated or restarted since this page was opened. Reload to continue the conversation.</p>
      </StatusScreen>
    );
  }

  if (fatal) {
    const expired = fatal.status === 401;
    return (
      <StatusScreen icon="lock" title={expired ? "Your session has expired" : "Course access required"} actions={
        <Button asChild className="min-h-12"><DocumentLink href={expired ? "/login?callbackUrl=%2Flearn%2Fcoach" : "/learn"}>{expired ? "Sign in again" : "Back to my lessons"}</DocumentLink></Button>
      }>
        <p>{fatal.message}</p>
      </StatusScreen>
    );
  }

  const lessonLink = (
    <DocumentLink href={`/learn/${lesson.id}`}>
      {finished ? <><RotateCcw aria-hidden="true" /> Practice again</> : notStarted ? <><PlayCircle aria-hidden="true" /> Start the lesson</> : <>Continue<span className="max-lg:sr-only"> the lesson</span> <ArrowRight aria-hidden="true" /></>}
    </DocumentLink>
  );
  const stepLabel = finished ? "Completed" : `Step ${step + 1} of ${methodology.length}`;

  const scenario = getScenario(session.scenarioId);
  const practiceStage = scenario ? practiceRound(scenario, session) : null;
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-6">
      <h1 className="sr-only">Chat with {coach.name}, your AI driving coach</h1>

      {/* Phones: one slim strip so the conversation and message box stay on screen. */}
      <div className="grid grid-cols-1 gap-2 lg:hidden">
      <div className="panel-gold flex items-center gap-3 p-3">
        <Image src={coach.photo} unoptimized={coach.custom} alt={coach.photoAlt} width={44} height={44} priority className="size-11 shrink-0 rounded-xl object-cover ring-1 ring-gold/60" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-base font-bold leading-tight">{coach.name}</p>
          <p className="truncate text-xs text-muted-foreground">{finished ? lesson.title : methodology[step].label} · {stepLabel}</p>
        </div>
        <Button asChild size="sm" variant={notStarted ? "default" : "outline"} className="min-h-11 shrink-0">{lessonLink}</Button>
      </div>
      <AvatarProgress coach={coach} />
      </div>

      <aside aria-label="Coach and lesson context" className="hidden content-start gap-4 lg:grid">
        <section className="panel-gold grid justify-items-center gap-3 p-6 text-center">
          <Image src={coach.photo} unoptimized={coach.custom} alt={coach.photoAlt} width={128} height={128} priority className="size-32 rounded-2xl object-cover ring-2 ring-gold/60" />
          <div>
            <p className="eyebrow">{coach.title}</p>
            <h2 className="mt-1 text-3xl font-extrabold">{coach.name}</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Ask anything about road rage, staying calm behind the wheel, or the decision you made in the lesson.
            </p>
            {coach.voice && <p className="mt-2 text-xs font-semibold text-gold-light">{coach.voice === "male" ? "Male" : "Female"} voice</p>}
          </div>
          <CoachCustomizer coach={coach} voiceEnabled={voiceEnabled} onChange={setCoach} onAuthError={setFatal}>
            <Button variant="outline" className="min-h-11 w-full"><UserPen aria-hidden="true" /> {coach.custom ? "Edit your coach" : "Create your own coach"}</Button>
          </CoachCustomizer>
          <AvatarProgress coach={coach} />
          <ul className="grid w-full gap-2 text-left">
            {abilities.map(({ icon: Icon, label, text }) => (
              <li key={label} className="flex gap-3 rounded-xl bg-background/50 p-3">
                <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-gold" />
                <span className="text-sm"><span className="block font-semibold">{label}</span><span className="text-muted-foreground">{text}</span></span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="where" className="panel grid gap-3 p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 id="where" className="text-lg font-bold">Where you are</h2>
            <span className="rounded-full bg-gold/15 px-3 py-1 text-xs font-semibold text-gold-light">{stepLabel}</span>
          </div>
          <div className="flex gap-1" role="progressbar" aria-label="Lesson progress" aria-valuemin={0} aria-valuemax={methodology.length} aria-valuenow={finished ? methodology.length : step}>
            {methodology.map((item, index) => (
              <span key={item.key} className={`h-1.5 flex-1 rounded-full ${finished || index < step ? "bg-emerald" : index === step ? "bg-gold" : "bg-white/10"}`} />
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            {lesson.title} · <span className="font-semibold text-foreground">{finished ? "Lesson complete" : methodology[step].label}</span>. Your coach knows this, so you can ask about it directly.
          </p>
          <Button asChild variant={notStarted ? "default" : "outline"} className="min-h-11">{lessonLink}</Button>
        </section>
      </aside>

      <CoachPanel ref={panel} variant="page" coach={coach} session={session} coachEnabled={coachEnabled} voiceEnabled={voiceEnabled} realtimeEnabled={realtimeEnabled}
        audio={audio} practiceStage={practiceStage} onSession={setSession} onAuthError={setFatal} onCoachChange={setCoach} />
    </div>
  );
}
