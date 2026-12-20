"use client";

import Image from "next/image";
import { ArrowRight, AudioLines, ChevronUp, LoaderCircle, LogOut, RotateCcw, WifiOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  lessonRequest, LessonRequestError, postJson, sessionSnapshotSchema, type SessionSnapshot,
} from "../contracts";
import { methodologyStep, type ClientEvent } from "../lesson-machine";
import { resolveChoice, type ScenarioDefinition } from "../scenarios";
import type { CoachProfile } from "../server/coach-config";
import { CoachPanel } from "./coach-panel";
import {
  CompletionPanel, ConsequencePanel, DecisionPanel, Eyebrow, IntroPanel, PracticePanel, ReplayCompare, SummaryPanel,
} from "./lesson-panels";
import { buildRecap } from "../recap";
import { LessonStepper } from "./lesson-stepper";
import { ScenarioPlayer } from "./scenario-player";
import { StatusScreen } from "./status-screen";
import { DocumentLink } from "../document-link";
import { useCoachAudio } from "./use-coach-audio";
import { useSheetViewport } from "./use-sheet-viewport";
import { cn } from "@/lib/utils";

const desktopQuery = "(min-width: 1024px)";

const staleSession = (failure: LessonRequestError) => failure.code === "session-not-found" || failure.code === "session-restarted";

type Pending = "event" | "decide" | "practice" | "explanation" | "complete" | "restart" | null;

type Props = {
  scenario: ScenarioDefinition;
  coach: CoachProfile;
  initial: SessionSnapshot;
  coachEnabled: boolean;
  voiceEnabled: boolean;
  realtimeEnabled: boolean;
  courseUrl: string | null;
  relaunchUrl: string;
};

/**
 * Client view of one lesson session. It renders whatever state the server confirmed and only
 * *requests* transitions; it never decides on its own that a step (or the lesson) is complete.
 */
export function LessonExperience({ scenario, coach: initialCoach, initial, coachEnabled, voiceEnabled, realtimeEnabled, courseUrl, relaunchUrl }: Props) {
  const [session, setSession] = useState(initial);
  const [coach, setCoach] = useState(initialCoach);
  const [pending, setPending] = useState<Pending>(null);
  const [error, setError] = useState<string | null>(null);
  const [fatal, setFatal] = useState<LessonRequestError | null>(null);
  const [offline, setOffline] = useState(false);
  const [watchedOnce, setWatchedOnce] = useState(initial.state !== "LESSON_INTRODUCTION" && initial.state !== "SCENARIO_PLAYING");
  const [replayDone, setReplayDone] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const coachPanel = useRef<HTMLElement>(null);
  // The coach's explanation and the chat that follows it are one lesson step ("Understand"): a student's first
  // question must not look like a step change (it would scroll to the top and cut off the spoken reply).
  const stageKey = session.state === "AI_COACH_CONVERSATION" ? "CONSEQUENCE_EXPLANATION" : session.state;
  const previousStage = useRef(stageKey);
  const [onCall, setOnCall] = useState(false);
  // Phones show the coach as a bottom sheet over the lesson instead of a panel far below it.
  const [sheetOpen, setSheetOpen] = useState(false);
  const [seenMessages, setSeenMessages] = useState(initial.messages.length);
  const dock = useRef<HTMLButtonElement>(null);
  const sheetBox = useSheetViewport(sheetOpen);
  const audio = useCoachAudio(session.id);
  const { stop: stopAudio } = audio;
  const base = `/api/lessons/sessions/${session.id}`;

  const fail = useCallback((failure: unknown) => {
    // Expired login, no enrollment, or a session this server no longer has (e.g. a tab left open
    // across a redeploy): retrying cannot help, so show a screen with the one action that can.
    if (failure instanceof LessonRequestError && (failure.status === 401 || failure.code === "not-enrolled" || staleSession(failure))) {
      setFatal(failure);
      return;
    }
    if (failure instanceof LessonRequestError && failure.code === "network") setOffline(true);
    setError(failure instanceof Error ? failure.message : "Something went wrong. Please try again.");
  }, []);

  const run = useCallback(async (kind: Exclude<Pending, null>, path: string, body?: unknown) => {
    setPending(kind);
    setError(null);
    try {
      const next = await lessonRequest(path, sessionSnapshotSchema, postJson(body ?? {}));
      setSession(next);
      setOffline(false);
      return next;
    } catch (failure) {
      fail(failure);
      return null;
    } finally {
      setPending(null);
    }
  }, [fail]);

  const sendEvent = useCallback((type: ClientEvent) => run("event", `${base}/events`, { type }), [base, run]);

  // Recover the authoritative state after a network interruption (e.g. tunnel, Wi-Fi drop).
  useEffect(() => {
    async function refresh() {
      try {
        setSession(await lessonRequest(base, sessionSnapshotSchema));
        setOffline(false);
        setError(null);
      } catch (failure) {
        fail(failure);
      }
    }
    const goOffline = () => setOffline(true);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", goOffline);
    };
  }, [base, fail]);

  // Move focus and scroll to the new step so keyboard and screen-reader users follow the lesson.
  useEffect(() => {
    if (previousStage.current === stageKey) return;
    previousStage.current = stageKey;
    stopAudio();
    window.scrollTo({ top: 0, behavior: "smooth" });
    stage.current?.querySelector<HTMLElement>("h1[tabindex='-1'], legend [tabindex='-1']")?.focus({ preventScroll: true });
  }, [stageKey, stopAudio]);

  const messageCount = session.messages.length;
  const closeSheet = useCallback(() => {
    setSheetOpen(false);
    setSeenMessages(messageCount); // anything said while the sheet was open has been seen
  }, [messageCount]);
  const sheetWasOpen = useRef(false);
  // Hand focus back to the bar that opened the sheet once it is on screen again.
  useEffect(() => {
    if (!sheetOpen && sheetWasOpen.current) dock.current?.focus({ preventScroll: true });
    sheetWasOpen.current = sheetOpen;
  }, [sheetOpen]);

  useEffect(() => {
    if (!sheetOpen) return;
    coachPanel.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") closeSheet(); };
    // The lesson underneath must not scroll while the sheet is being used.
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      root.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [sheetOpen, closeSheet]);

  // Growing past the desktop breakpoint (rotation, resizing) shows the panel beside the lesson, so drop the sheet state.
  useEffect(() => {
    const query = window.matchMedia(desktopQuery);
    const onChange = () => { if (query.matches) setSheetOpen(false); };
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  function talkToCoach() {
    if (!window.matchMedia(desktopQuery).matches) {
      setSheetOpen(true);
      return;
    }
    coachPanel.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    coachPanel.current?.focus({ preventScroll: true });
  }

  if (fatal && staleSession(fatal)) {
    return (
      <StatusScreen icon="refresh" title="This lesson page is out of date" actions={
        <Button className="min-h-12" onClick={() => window.location.reload()}><RotateCcw aria-hidden="true" /> Reload the lesson</Button>
      }>
        <p>The lesson was updated or restarted since this page was opened. Reload to continue from your latest saved step.</p>
      </StatusScreen>
    );
  }

  if (fatal) {
    const expired = fatal.status === 401;
    return (
      <StatusScreen icon="lock" title={expired ? "Your session has expired" : "Course access required"} actions={
        <Button asChild className="min-h-12"><a href={expired ? relaunchUrl : courseUrl ?? "/learn"}>{expired ? "Sign in again" : "Go to the course"} <ArrowRight aria-hidden="true" /></a></Button>
      }>
        <p>{fatal.message}</p>
        <p>Your decisions and conversation so far are saved and will be here when you return.</p>
      </StatusScreen>
    );
  }

  const choice = session.decision ? resolveChoice(scenario, session.decision.choiceId) : null;
  const step = methodologyStep(session.state);

  let content: ReactNode;
  switch (session.state) {
    case "LESSON_INTRODUCTION":
      content = <IntroPanel scenario={scenario} coach={coach} busy={pending === "event"} error={pending === null ? error : null} coachEnabled={coachEnabled} voiceEnabled={voiceEnabled} onStart={() => void sendEvent("START_LESSON")} />;
      break;
    case "SCENARIO_PLAYING":
      content = (
        <div className="grid gap-4">
          <div className="grid gap-1">
            <Eyebrow>See it</Eyebrow>
            <h1 tabIndex={-1} className="text-2xl font-bold sm:text-3xl">Watch the situation</h1>
            <p className="text-muted-foreground">Pay attention to what&apos;s happening and how it makes you feel. You&apos;ll decide what to do at the end.</p>
          </div>
          <ScenarioPlayer
            media={scenario.media}
            label="Scenario"
            autoPlay
            allowSkip={watchedOnce}
            onFinished={() => { setWatchedOnce(true); void sendEvent("REACHED_CHECKPOINT"); }}
            endOverlay={
              <div className="absolute inset-0 grid place-items-center bg-black/60 backdrop-blur-[2px]">
                <p className="flex items-center gap-2 rounded-full bg-gold px-4 py-2 font-semibold text-primary-foreground">
                  {pending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null} Decision point
                </p>
              </div>
            }
          />
        </div>
      );
      break;
    case "AWAITING_STUDENT_DECISION":
      content = (
        <div className="grid gap-4">
          <div className="relative aspect-[21/9] overflow-hidden rounded-2xl border border-gold/30">
            <Image src={scenario.media.poster} alt={scenario.media.alt} fill sizes="(min-width: 1024px) 66vw, 100vw" className="object-cover object-[80%_30%]" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
            <p className="absolute bottom-3 left-4 right-4 text-sm font-medium text-white sm:text-base">{scenario.briefing.trigger}</p>
          </div>
          <DecisionPanel scenario={scenario} busy={pending === "decide"} error={error}
            onDecide={(choiceId) => void run("decide", `${base}/decision`, { choiceId })}
            onWatchAgain={() => void sendEvent("WATCH_AGAIN")} />
        </div>
      );
      break;
    case "CONSEQUENCE_EXPLANATION":
    case "AI_COACH_CONVERSATION":
      content = choice && (
        <ConsequencePanel scenario={scenario} choice={choice} session={session} coach={coach}
          coachEnabled={coachEnabled} voiceEnabled={voiceEnabled}
          busy={pending !== null} error={pending === null ? error : null}
          onRetryExplanation={() => void run("explanation", `${base}/explanation`)}
          onTalk={talkToCoach}
          onListen={(messageId) => { audio.unlock(); void audio.play(messageId); }}
          onContinue={() => { setReplayDone(false); void sendEvent("CONTINUE_TO_REPLAY"); }} />
      );
      break;
    case "SAFER_REPLAY_PLAYING":
      content = choice && (
        <div className="grid gap-5">
          <div className="grid gap-1">
            <Eyebrow tone="emerald">Practice it</Eyebrow>
            <h1 tabIndex={-1} className="text-2xl font-bold sm:text-3xl">{scenario.saferReplay.title}</h1>
            <p className="text-muted-foreground">{scenario.saferReplay.introduction}</p>
          </div>
          <ScenarioPlayer media={scenario.saferReplay.media} label="Safer response" tone="safer" autoPlay allowSkip onFinished={() => setReplayDone(true)} />
          <ReplayCompare scenario={scenario} choice={choice} />
          {error && <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
          <div className="drive-cta flex justify-end">
            <Button className="min-h-12 flex-1 px-6 text-base font-semibold lg:flex-none" onClick={() => void sendEvent("REPLAY_FINISHED")} disabled={pending !== null}>
              {pending ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
              {replayDone ? "Your turn to practice" : "Skip to practice"} <ArrowRight aria-hidden="true" />
            </Button>
          </div>
        </div>
      );
      break;
    case "PRACTICE_CHECK":
      content = (
        <PracticePanel scenario={scenario} session={session} busy={pending !== null} error={error}
          onTry={async (choiceId) => (await run("practice", `${base}/practice`, { choiceId })) !== null}
          onContinue={() => void sendEvent("PRACTICE_FINISHED")} />
      );
      break;
    case "LEARNING_SUMMARY":
      content = choice && (
        <SummaryPanel scenario={scenario} choice={choice} recap={buildRecap(scenario, session)} busy={pending !== null} error={error}
          onReplay={() => { setReplayDone(false); void sendEvent("REPLAY_AGAIN"); }}
          onFinish={() => void run("complete", `${base}/complete`)} />
      );
      break;
    case "COMPLETED":
      content = (
        <CompletionPanel scenario={scenario} session={session} coachName={coach.name} coachEnabled={coachEnabled} courseUrl={courseUrl} busy={pending !== null}
          onTalk={talkToCoach}
          onRetrySync={() => void run("complete", `${base}/complete`)}
          onRestart={() => void run("restart", `${base}/restart`).then((next) => { if (next) { setWatchedOnce(false); setReplayDone(false); } })} />
      );
      break;
  }

  // A decision-dependent state without a stored decision means the data is inconsistent; offer a clean restart.
  if (!content) {
    content = (
      <StatusScreen title="We couldn't load this step" actions={<Button className="min-h-12" onClick={() => void run("restart", `${base}/restart`)}><RotateCcw aria-hidden="true" /> Restart the lesson</Button>}>
        <p>Something in this attempt is incomplete. Restarting begins a fresh attempt from the introduction.</p>
      </StatusScreen>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 pb-[calc(var(--drive-dock)+1rem)] sm:gap-6 lg:pb-0">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Lesson · Attempt {session.attempt}</p>
          <p className="truncate font-display text-lg font-bold">{scenario.title}: <span className="text-gold">{scenario.subtitle}</span></p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {session.state !== "LESSON_INTRODUCTION" && session.state !== "COMPLETED" && (
            <Button variant="ghost" size="sm" className="min-h-10 min-w-10" disabled={pending !== null}
              onClick={() => { if (window.confirm("Restart this lesson from the beginning? Your current attempt will be set aside.")) void run("restart", `${base}/restart`).then((next) => { if (next) setWatchedOnce(false); }); }}>
              <RotateCcw aria-hidden="true" /> <span className="sr-only sm:not-sr-only">Restart</span>
            </Button>
          )}
          <Button asChild variant="ghost" size="sm" className="min-h-10 min-w-10"><DocumentLink href="/learn" title="Exit — your progress is saved"><LogOut aria-hidden="true" /> <span className="sr-only sm:not-sr-only">Exit</span></DocumentLink></Button>
        </div>
      </div>
      <LessonStepper current={step} completed={session.state === "COMPLETED"} />
      {offline && (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
          <WifiOff aria-hidden="true" className="size-4 shrink-0 text-warning" /> You&apos;re offline. Your progress is saved — we&apos;ll reconnect automatically.
        </p>
      )}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_23rem] xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div ref={stage} key={stageKey} className="drive-rise min-w-0">{content}</div>
        <div
          style={sheetBox ? ({ "--sheet-h": `${sheetBox.height}px`, "--sheet-bottom": `${sheetBox.bottom}px` } as CSSProperties) : undefined}
          className={cn(
            "lg:sticky lg:top-20",
            "max-lg:fixed max-lg:inset-x-0 max-lg:bottom-(--sheet-bottom,0px) max-lg:z-50 max-lg:h-(--sheet-h,88svh) max-lg:transition-[transform,visibility] max-lg:duration-300 motion-reduce:transition-none",
            sheetOpen ? "max-lg:translate-y-0" : "max-lg:invisible max-lg:translate-y-full",
          )}>
          <CoachPanel ref={coachPanel} coach={coach} session={session} coachEnabled={coachEnabled} voiceEnabled={voiceEnabled} realtimeEnabled={realtimeEnabled}
            audio={audio} onSession={setSession} onAuthError={setFatal} onCoachChange={setCoach} onCallActive={setOnCall} onClose={closeSheet} />
        </div>
      </div>
      {sheetOpen && <div aria-hidden="true" onClick={closeSheet} className="fixed inset-0 z-[45] bg-black/60 lg:hidden" />}
      {!sheetOpen && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-gold/30 bg-background/95 px-3 pt-2 backdrop-blur-md lg:hidden"
          style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}>
          <button ref={dock} type="button" onClick={talkToCoach} aria-haspopup="dialog"
            className={cn("flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-2xl border px-3 text-left transition-colors",
              onCall ? "border-emerald/60 bg-emerald/15" : "border-gold/40 bg-surface-2")}>
            <Image src={coach.photo} unoptimized={coach.custom} alt="" width={36} height={36} className="size-9 shrink-0 rounded-xl object-cover" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{onCall ? `On a call with ${coach.name}` : `Ask ${coach.name}`}</span>
              <span className="block truncate text-xs text-muted-foreground">{onCall ? "Tap to open the call" : coachEnabled ? "Talk, type or share a photo" : "Chat is off in this environment"}</span>
            </span>
            {!onCall && session.messages.length > seenMessages && <span className="rounded-full bg-gold px-2 py-0.5 text-xs font-bold text-primary-foreground">New</span>}
            {onCall ? <AudioLines aria-hidden="true" className="size-5 shrink-0 text-emerald" /> : <ChevronUp aria-hidden="true" className="size-5 shrink-0 text-gold" />}
          </button>
        </div>
      )}
    </div>
  );
}
