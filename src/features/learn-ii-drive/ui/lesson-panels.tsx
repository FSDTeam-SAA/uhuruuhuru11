"use client";

import Image from "next/image";
import {
  ArrowRight, Brain, CarFront, CircleCheck, Eye, Flame, LoaderCircle, MessageCircle, Mic, Play, RotateCcw,
  ShieldCheck, Sparkles, Target, TriangleAlert, Volume2,
} from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { SessionSnapshot } from "../contracts";
import type { ScenarioChoice, ScenarioDefinition } from "../scenarios";
import type { CoachProfile } from "../server/coach-config";

export function Eyebrow({ children, tone = "gold" }: { children: ReactNode; tone?: "gold" | "emerald" }) {
  return <p className={cn("eyebrow", tone === "emerald" && "text-emerald!")}>{children}</p>;
}

export function OutcomeBadge({ outcome }: { outcome: ScenarioChoice["outcome"] }) {
  return outcome === "safer" ? (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald/15 px-3 py-1 text-sm font-semibold text-emerald ring-1 ring-emerald/40">
      <ShieldCheck aria-hidden="true" className="size-4" /> Safer choice
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-danger/15 px-3 py-1 text-sm font-semibold text-danger ring-1 ring-danger/40">
      <TriangleAlert aria-hidden="true" className="size-4" /> Risky choice
    </span>
  );
}

function DraftNotice({ scenario }: { scenario: ScenarioDefinition }) {
  if (scenario.reviewStatus === "approved") return null;
  return <p className="text-xs text-muted-foreground">Draft lesson content · pending II Learn Academy review</p>;
}

/* ───────────────────────────── Introduction ───────────────────────────── */

const steps = [
  { icon: Eye, title: "See the situation", text: "Watch a realistic road moment unfold." },
  { icon: Brain, title: "Understand it", text: "Notice what's happening and how it feels." },
  { icon: Target, title: "Make a decision", text: "Choose what you would really do." },
  { icon: Flame, title: "Learn the consequences", text: "See where your choice could lead." },
  { icon: ShieldCheck, title: "Practice the safer response", text: "Talk with your coach and watch the safer replay." },
];

export function IntroPanel({ scenario, coach, busy, error, onStart, voiceEnabled, coachEnabled }: {
  scenario: ScenarioDefinition; coach: CoachProfile; busy: boolean; error: string | null; onStart: () => void; voiceEnabled: boolean; coachEnabled: boolean;
}) {
  return (
    <div className="grid gap-6">
      <div className="relative overflow-hidden rounded-2xl border border-border">
        <Image src={scenario.media.poster} alt="" fill priority sizes="(min-width: 1024px) 66vw, 100vw" className="object-cover opacity-40" />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/80 to-background/30" />
        <div className="relative grid gap-4 p-6 sm:p-10">
          <Eyebrow>Interactive lesson · {scenario.estimatedMinutes} min</Eyebrow>
          <h1 tabIndex={-1} className="text-4xl font-extrabold sm:text-5xl">{scenario.title}</h1>
          <p className="text-lg font-semibold text-gold">{scenario.subtitle}</p>
          <p className="max-w-2xl leading-relaxed text-muted-foreground">{scenario.introduction}</p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button onClick={onStart} disabled={busy} className="min-h-12 px-6 text-base font-semibold">
              {busy ? <><LoaderCircle aria-hidden="true" className="animate-spin" /> Loading scenario…</> : <><Play aria-hidden="true" /> Start lesson</>}
            </Button>
            <p className="text-sm italic text-muted-foreground">{scenario.tagline}</p>
          </div>
          {error && (
            <p role="alert" className="panel-danger flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
              {error}
              <Button size="sm" variant="outline" className="min-h-9" onClick={onStart}><RotateCcw aria-hidden="true" /> Try again</Button>
            </p>
          )}
          <DraftNotice scenario={scenario} />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section aria-labelledby="objectives" className="panel p-5 sm:p-6">
          <h2 id="objectives" className="flex items-center gap-2 text-lg font-bold"><Target aria-hidden="true" className="size-5 text-gold" /> What you&apos;ll learn</h2>
          <ul className="mt-4 grid gap-3">
            {scenario.objectives.map((objective) => (
              <li key={objective} className="flex gap-3 text-sm leading-relaxed text-muted-foreground">
                <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-emerald" />{objective}
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="experience" className="panel p-5 sm:p-6">
          <h2 id="experience" className="flex items-center gap-2 text-lg font-bold"><CarFront aria-hidden="true" className="size-5 text-gold" /> What you&apos;ll experience</h2>
          <ol className="mt-4 grid gap-3">
            {steps.map(({ icon: Icon, title, text }, index) => (
              <li key={title} className="flex gap-3 text-sm">
                <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-surface-2 text-xs font-bold text-gold">{index + 1}</span>
                <span><span className="flex items-center gap-1.5 font-semibold"><Icon aria-hidden="true" className="size-3.5 text-muted-foreground" />{title}</span>
                  <span className="text-muted-foreground">{text}</span></span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section aria-labelledby="coach-howto" className="flex flex-col gap-4 panel-gold p-5 sm:flex-row sm:items-center sm:p-6">
        <Image src={coach.photo} unoptimized={coach.custom} alt={coach.photoAlt} width={64} height={64} className="size-16 rounded-2xl object-cover ring-2 ring-gold/40" />
        <div className="grid gap-1">
          <h2 id="coach-howto" className="text-lg font-bold">Meet {coach.name}, your driving coach</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {coachEnabled
              ? <>Chat with your coach at any time, from the bar at the bottom of the screen (or the panel beside the lesson on larger screens): {voiceEnabled ? <>tap the <Mic aria-label="microphone" className="inline size-3.5" /> button to talk out loud (you&apos;ll be asked for microphone permission the first time), type a message, or share a photo of a road situation.</> : "type a message or share a photo of a road situation."} After you decide, your coach also explains your choice.</>
              : "The AI coach isn't connected in this environment. You'll see the approved lesson explanations instead."}
          </p>
        </div>
      </section>
    </div>
  );
}

/* ───────────────────────────── Decision ───────────────────────────── */

export function DecisionPanel({ scenario, busy, error, onDecide, onWatchAgain }: {
  scenario: ScenarioDefinition; busy: boolean; error: string | null;
  onDecide: (choiceId: string) => void; onWatchAgain: () => void;
}) {
  const [choice, setChoice] = useState<string>();
  function submit(event: FormEvent) {
    event.preventDefault();
    if (choice && !busy) onDecide(choice);
  }
  // The trigger is already the caption on the picture above this panel, so it is not repeated here.
  const briefing = [
    { label: "What's happening", text: scenario.briefing.happening },
    { label: "How you feel", text: scenario.briefing.feeling },
  ];
  return (
    <div className="grid gap-5">
      <div className="grid gap-3 sm:grid-cols-2">
        {briefing.map(({ label, text }) => (
          <div key={label} className="panel p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-gold">{label}</p>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{text}</p>
          </div>
        ))}
      </div>
      <form onSubmit={submit} aria-busy={busy} className="panel-gold grid gap-4 p-5 sm:p-6">
        <fieldset disabled={busy} className="grid gap-3">
          <legend className="mb-1">
            <Eyebrow>Decision point</Eyebrow>
            <span tabIndex={-1} className="mt-1 block font-display text-2xl font-bold sm:text-3xl">{scenario.checkpoint.prompt}</span>
            <span className="mt-1 block text-sm text-muted-foreground">{scenario.checkpoint.helper}</span>
          </legend>
          {scenario.choices.map((option, index) => {
            const selected = choice === option.id;
            return (
              <label key={option.id} className={cn(
                "flex min-h-16 cursor-pointer items-start gap-4 rounded-xl border p-4 transition-colors focus-within:outline-2 focus-within:outline-ring",
                selected ? "border-gold bg-gold/10" : "border-border bg-background hover:border-gold/50 hover:bg-surface-2",
              )}>
                <input type="radio" name="decision" value={option.id} checked={selected} onChange={() => setChoice(option.id)} className="sr-only" />
                <span aria-hidden="true" className={cn("grid size-8 shrink-0 place-items-center rounded-lg text-sm font-bold transition-colors", selected ? "bg-gold text-primary-foreground" : "bg-surface-2 text-muted-foreground")}>
                  {String.fromCharCode(65 + index)}
                </span>
                <span className="grid gap-0.5">
                  <span className="font-semibold leading-snug">{option.label}</span>
                  <span className="text-sm text-muted-foreground">{option.detail}</span>
                </span>
              </label>
            );
          })}
        </fieldset>
        {error && <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
        <div className="drive-cta flex items-center justify-between gap-2 sm:gap-3">
          <Button type="button" variant="ghost" className="min-h-12 shrink-0 max-lg:px-3" onClick={onWatchAgain} disabled={busy} title="Watch the situation again"><RotateCcw aria-hidden="true" /> <span className="max-lg:sr-only">Watch again</span></Button>
          <Button type="submit" className="min-h-12 flex-1 px-6 text-base font-semibold sm:flex-none" disabled={!choice || busy}>
            {busy ? <><LoaderCircle aria-hidden="true" className="animate-spin" /> Saving your decision…</> : error ? <>Retry <ArrowRight aria-hidden="true" /></> : <>Lock in my decision <ArrowRight aria-hidden="true" /></>}
          </Button>
        </div>
      </form>
    </div>
  );
}

/* ───────────────────────────── Consequence ───────────────────────────── */

export function ConsequencePanel({ scenario, choice, session, coach, coachEnabled, voiceEnabled, busy, error, onRetryExplanation, onTalk, onListen, onContinue }: {
  scenario: ScenarioDefinition; choice: ScenarioChoice; session: SessionSnapshot; coach: CoachProfile;
  coachEnabled: boolean; voiceEnabled: boolean; busy: boolean; error: string | null;
  onRetryExplanation: () => void; onTalk: () => void; onListen: (messageId: string) => void; onContinue: () => void;
}) {
  const { consequence } = choice;
  const explanation = session.explanation;
  const spoken = explanation?.source === "ai" ? session.messages.find((message) => message.role === "coach" && message.text === explanation.text) : undefined;
  return (
    <div className="grid gap-5">
      <div className={cn("grid gap-4 p-5 sm:p-6", choice.outcome === "safer" ? "panel-green" : "panel-danger")}>
        <div className="flex flex-wrap items-center gap-3"><OutcomeBadge outcome={choice.outcome} /><span className="text-sm text-muted-foreground">You chose: <span className="text-foreground">{choice.label}</span></span></div>
        <h1 tabIndex={-1} className="text-2xl font-bold sm:text-3xl">{consequence.headline}</h1>
        <div className="flex gap-3 rounded-xl bg-background/60 p-4">
          <Image src={coach.photo} unoptimized={coach.custom} alt="" width={40} height={40} className="size-10 shrink-0 rounded-xl object-cover" />
          <div className="grid min-w-0 gap-2">
            <p className="text-xs font-semibold text-gold">{explanation?.source === "ai" ? `${coach.name} explains` : "Lesson explanation"}</p>
            <p className="leading-relaxed">{explanation?.text ?? consequence.summary}</p>
            <div className="flex flex-wrap gap-2">
              {spoken && voiceEnabled && <Button variant="outline" size="sm" className="min-h-9" onClick={() => onListen(spoken.id)}><Volume2 aria-hidden="true" /> Listen</Button>}
              {explanation?.source !== "ai" && coachEnabled && (
                <Button variant="outline" size="sm" className="min-h-9" onClick={onRetryExplanation} disabled={busy}>
                  {busy ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Sparkles aria-hidden="true" />} Get a personalized explanation
                </Button>
              )}
            </div>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <InfoCard title="What could happen" items={consequence.consequences} />
        <InfoCard title="Risks to you and others" items={consequence.risks} />
        <InfoCard title="How it could escalate" text={consequence.escalation} />
        <InfoCard title="The safer response" text={consequence.saferResponse} tone="safe" />
      </div>

      <div className="drive-cta flex items-center justify-end gap-3 lg:justify-between">
        {/* On phones the coach bar at the bottom of the screen already does this. */}
        {coachEnabled ? <Button variant="outline" className="min-h-12 max-lg:hidden" onClick={onTalk}><MessageCircle aria-hidden="true" /> Talk it through with {coach.name}</Button> : <span />}
        <Button className="min-h-12 flex-1 px-6 text-base font-semibold lg:flex-none" onClick={onContinue} disabled={busy}>
          Watch the safer response <ArrowRight aria-hidden="true" />
        </Button>
      </div>
      <DraftNotice scenario={scenario} />
    </div>
  );
}

function InfoCard({ title, items, text, tone }: { title: string; items?: string[]; text?: string; tone?: "safe" }) {
  return (
    <section className={cn("p-4", tone === "safe" ? "panel-green" : "panel")}>
      <h2 className={cn("text-sm font-bold", tone === "safe" && "text-emerald")}>{title}</h2>
      {items ? (
        <ul className="mt-2 grid gap-2">
          {items.map((item) => <li key={item} className="flex gap-2 text-sm leading-relaxed text-muted-foreground"><span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-current" />{item}</li>)}
        </ul>
      ) : <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>}
    </section>
  );
}

/* ───────────────────────────── Safer replay ───────────────────────────── */

export function ReplayCompare({ scenario, choice }: { scenario: ScenarioDefinition; choice: ScenarioChoice }) {
  const safer = scenario.choices.find((option) => option.outcome === "safer")!;
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className={cn("p-4", choice.outcome === "safer" ? "panel-green" : "panel-danger")}>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Your decision</p>
          <p className="mt-1.5 font-semibold">{choice.label}</p>
          <div className="mt-2"><OutcomeBadge outcome={choice.outcome} /></div>
        </div>
        <div className="panel-green p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald">Safer response</p>
          <p className="mt-1.5 font-semibold">{safer.label}</p>
        </div>
      </div>
      <div className="panel-gold p-4">
        <p className="eyebrow">The key difference</p>
        <p className="mt-1.5 leading-relaxed">{scenario.saferReplay.keyDifference}</p>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {scenario.saferReplay.behaviors.map((behavior) => (
          <li key={behavior} className="flex items-center gap-2 rounded-lg bg-card px-3 py-2.5 text-sm"><CircleCheck aria-hidden="true" className="size-4 shrink-0 text-emerald" />{behavior}</li>
        ))}
      </ul>
    </div>
  );
}

/* ───────────────────────────── Summary ───────────────────────────── */

export function SummaryPanel({ scenario, choice, busy, error, onReplay, onFinish }: {
  scenario: ScenarioDefinition; choice: ScenarioChoice; busy: boolean; error: string | null;
  onReplay: () => void; onFinish: () => void;
}) {
  const safer = scenario.choices.find((option) => option.outcome === "safer")!;
  const rows = [
    { label: "The situation", body: <>{scenario.briefing.happening} {scenario.briefing.trigger}</> },
    { label: "Your decision", body: <span className="flex flex-wrap items-center gap-2">{choice.label} <OutcomeBadge outcome={choice.outcome} /></span> },
    { label: "The learning outcome", body: choice.consequence.headline },
    { label: "The safer alternative", body: safer.label },
  ];
  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <Eyebrow>Master it</Eyebrow>
        <h1 tabIndex={-1} className="text-3xl font-bold sm:text-4xl">Lesson summary</h1>
      </div>
      <dl className="divide-y divide-border overflow-hidden panel">
        {rows.map(({ label, body }) => (
          <div key={label} className="grid gap-1 p-4 sm:grid-cols-[12rem_1fr] sm:gap-4 sm:p-5">
            <dt className="text-sm font-semibold text-muted-foreground">{label}</dt>
            <dd className="leading-relaxed">{body}</dd>
          </div>
        ))}
      </dl>
      <div className="panel-gold p-5 sm:p-6">
        <p className="eyebrow flex items-center gap-2"><Sparkles aria-hidden="true" className="size-4" /> Key takeaway</p>
        <p className="mt-2 font-display text-xl font-semibold leading-snug sm:text-2xl">{scenario.takeaway}</p>
      </div>
      {error && <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
      <div className="drive-cta flex items-center justify-between gap-2 sm:gap-3">
        <Button variant="outline" className="min-h-12 shrink-0 max-lg:px-3" onClick={onReplay} disabled={busy} title="Watch the safer response again"><RotateCcw aria-hidden="true" /> <span className="max-lg:sr-only">Watch the safer response again</span></Button>
        <Button className="min-h-12 flex-1 px-6 text-base font-semibold lg:flex-none" onClick={onFinish} disabled={busy}>
          {busy ? <><LoaderCircle aria-hidden="true" className="animate-spin" /> Saving your progress…</> : <>Finish lesson <CircleCheck aria-hidden="true" /></>}
        </Button>
      </div>
    </div>
  );
}

/* ───────────────────────────── Completion ───────────────────────────── */

const syncCopy = {
  synced: { tone: "text-emerald", text: "Your progress has been sent to your course." },
  not_configured: { tone: "text-muted-foreground", text: "Your completion is saved. Course progress sync isn't connected yet in this environment." },
  pending: { tone: "text-warning", text: "Your completion is saved. We're still updating your course." },
  failed: { tone: "text-warning", text: "Your completion is saved, but we couldn't update your course yet." },
} as const;

export function CompletionPanel({ scenario, session, courseUrl, busy, onRetrySync, onRestart }: {
  scenario: ScenarioDefinition; session: SessionSnapshot; courseUrl: string | null; busy: boolean;
  onRetrySync: () => void; onRestart: () => void;
}) {
  const completion = session.completion!;
  const sync = syncCopy[completion.sync];
  return (
    <div className="grid justify-items-center gap-6 panel-green px-5 py-10 text-center sm:px-10">
      <span className="grid size-20 place-items-center rounded-full bg-emerald/15 ring-1 ring-emerald/40">
        <CircleCheck aria-hidden="true" className="size-10 text-emerald" />
      </span>
      <div className="grid gap-2">
        <Eyebrow tone="emerald">Lesson complete</Eyebrow>
        <h1 tabIndex={-1} className="text-3xl font-extrabold sm:text-4xl">Well done — you&apos;ve finished {scenario.title}</h1>
        <p className="text-muted-foreground">
          Attempt {session.attempt} · {new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(completion.completedAt))}
        </p>
      </div>
      <p className="max-w-xl font-display text-lg leading-snug">&ldquo;{scenario.takeaway}&rdquo;</p>
      <div role="status" className={cn("flex flex-wrap items-center justify-center gap-3 text-sm", sync.tone)}>
        {sync.text}
        {(completion.sync === "failed" || completion.sync === "pending") && (
          <Button size="sm" variant="outline" className="min-h-9" onClick={onRetrySync} disabled={busy}>
            {busy ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <RotateCcw aria-hidden="true" />} Retry sync
          </Button>
        )}
      </div>
      <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
        <Button asChild className="min-h-12 px-6 text-base font-semibold">
          <a href={courseUrl ?? "/learn"}>{courseUrl ? "Return to course" : "Back to my lessons"} <ArrowRight aria-hidden="true" /></a>
        </Button>
        <Button variant="outline" className="min-h-12" onClick={onRestart} disabled={busy}><RotateCcw aria-hidden="true" /> Practice a different decision</Button>
      </div>
    </div>
  );
}
