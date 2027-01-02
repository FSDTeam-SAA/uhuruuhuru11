"use client";

import Image from "next/image";
import {
  ArrowRight, Brain, CarFront, CircleCheck, Eye, Flame, LoaderCircle, MessageCircle, Mic, Play, RotateCcw,
  ShieldCheck, Sparkles, Target, TriangleAlert, Volume2,
} from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { SessionSnapshot } from "../contracts";
import { planReflection } from "../cues";
import { buildRecap, practiceSummary, questionsAsked, reflectionText, type Recap } from "../recap";
import { practiceRound, resolvePracticeChoice, saferChoice, type ScenarioChoice, type ScenarioDefinition } from "../scenarios";
import type { CoachProfile } from "../server/coach-config";
import { ScenarioPlayer } from "./scenario-player";
import type { useCoachAudio } from "./use-coach-audio";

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
  { icon: ShieldCheck, title: "Practice the safer response", text: "Watch the safer replay, then try the decision again." },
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
                  <span className="text-muted-foreground max-sm:hidden">{text}</span></span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section aria-labelledby="coach-howto" className="panel-gold grid gap-1 p-5 sm:p-6">
        <h2 id="coach-howto" className="text-lg font-bold">{coach.name} is with you the whole way</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {coachEnabled
            ? <>Your coach speaks at each step. Ask a question at any time from the bar at the bottom of the screen (or the panel beside the lesson on larger screens): {voiceEnabled ? <>tap the <Mic aria-label="microphone" className="inline size-3.5" /> button to talk out loud (you&apos;ll be asked for microphone permission the first time), type a message, or share a photo of a road situation.</> : "type a message or share a photo of a road situation."}</>
            : "The AI coach isn't connected in this environment. You'll see the approved lesson explanations instead."}
        </p>
      </section>
    </div>
  );
}

/* ───────────────────────────── Decision ───────────────────────────── */

function ChoiceOption({ option, letter, name, selected, onSelect }: {
  option: ScenarioChoice; letter: string; name: string; selected: boolean; onSelect: () => void;
}) {
  return (
    <label className={cn(
      "flex min-h-16 cursor-pointer items-start gap-4 rounded-xl border p-4 transition-colors focus-within:outline-2 focus-within:outline-ring",
      selected ? "border-gold bg-gold/10" : "border-border bg-background hover:border-gold/50 hover:bg-surface-2",
    )}>
      <input type="radio" name={name} value={option.id} checked={selected} onChange={onSelect} className="sr-only" />
      <span aria-hidden="true" className={cn("grid size-8 shrink-0 place-items-center rounded-lg text-sm font-bold transition-colors", selected ? "bg-gold text-primary-foreground" : "bg-surface-2 text-muted-foreground")}>
        {letter}
      </span>
      <span className="grid gap-0.5">
        <span className="font-semibold leading-snug">{option.label}</span>
        <span className="text-sm text-muted-foreground">{option.detail}</span>
      </span>
    </label>
  );
}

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
          {scenario.choices.map((option, index) => (
            <ChoiceOption key={option.id} option={option} letter={String.fromCharCode(65 + index)} name="decision" selected={choice === option.id} onSelect={() => setChoice(option.id)} />
          ))}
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

export function ConsequencePanel({ scenario, choice, session, coach, coachEnabled, voiceEnabled, busy, personalizing, error, onRetryExplanation, onTalk, onListen, onContinue }: {
  scenario: ScenarioDefinition; choice: ScenarioChoice; session: SessionSnapshot; coach: CoachProfile;
  coachEnabled: boolean; voiceEnabled: boolean; busy: boolean; personalizing: boolean; error: string | null;
  onRetryExplanation: () => void; onTalk: () => void; onListen: (messageId: string) => void; onContinue: () => void;
}) {
  const { consequence } = choice;
  const explanation = session.explanation;
  const spoken = explanation?.source === "ai" ? session.messages.find((message) => message.role === "coach" && message.text === explanation.text) : undefined;
  // "And then…" beats over the scenario's own picture: where this choice could lead, before the explanation of why.
  const sequence = consequence.sequence
    ? ({ kind: "storyboard", poster: scenario.media.poster, alt: scenario.media.alt, beats: consequence.sequence } as const) : null;
  return (
    <div className="grid gap-5">
      <div className={cn("grid gap-4 p-5 sm:p-6", choice.outcome === "safer" ? "panel-green" : "panel-danger")}>
        <div className="flex flex-wrap items-center gap-3"><OutcomeBadge outcome={choice.outcome} /><span className="text-sm text-muted-foreground">You chose: <span className="text-foreground">{choice.label}</span></span></div>
        <h1 tabIndex={-1} className="text-2xl font-bold sm:text-3xl">{consequence.headline}</h1>
        {sequence && <ScenarioPlayer media={sequence} label="What could happen next" autoPlay allowSkip onFinished={() => undefined} />}
        <div className="flex gap-3 rounded-xl bg-background/60 p-4">
          <Image src={coach.photo} unoptimized={coach.custom} alt="" width={40} height={40} className="size-10 shrink-0 rounded-xl object-cover" />
          <div className="grid min-w-0 gap-2">
            <p className="text-xs font-semibold text-gold">{explanation?.source === "ai" ? `${coach.name} explains` : "Lesson explanation"}</p>
            <p className="leading-relaxed">{explanation?.text ?? consequence.summary}</p>
            {personalizing && (
              <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> {coach.name} is putting this in your words…
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {spoken && voiceEnabled && <Button variant="outline" size="sm" className="min-h-9" onClick={() => onListen(spoken.id)}><Volume2 aria-hidden="true" /> Listen</Button>}
              {explanation?.source !== "ai" && coachEnabled && !personalizing && (
                <Button variant="outline" size="sm" className="min-h-9" onClick={onRetryExplanation} disabled={busy}>
                  <Sparkles aria-hidden="true" /> Get a personalized explanation
                </Button>
              )}
            </div>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          </div>
        </div>
      </div>

      <InfoCard title="The safer response" text={consequence.saferResponse} tone="safe" />
      <details className="group panel p-4">
        <summary className="min-h-9 cursor-pointer text-sm font-bold focus-visible:outline-2 focus-visible:outline-ring">See the full breakdown</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <InfoCard title="What could happen" items={consequence.consequences} />
          <InfoCard title="Risks to you and others" items={consequence.risks} />
          <InfoCard title="How it could escalate" text={consequence.escalation} />
        </div>
      </details>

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
  const safer = saferChoice(scenario);
  return (
    <div className="grid gap-4">
      {choice.outcome === "safer" ? (
        // Showing the same answer twice ("your decision" and "safer response") would be empty, so say it once.
        <div className="panel-green p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald">You chose the safer response</p>
          <p className="mt-1.5 font-semibold">{safer.label}</p>
          <p className="mt-1 text-sm text-muted-foreground">Here is what it looks like done well.</p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="panel-danger p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Your decision</p>
            <p className="mt-1.5 font-semibold">{choice.label}</p>
            <div className="mt-2"><OutcomeBadge outcome={choice.outcome} /></div>
          </div>
          <div className="panel-green p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald">Safer response</p>
            <p className="mt-1.5 font-semibold">{safer.label}</p>
          </div>
        </div>
      )}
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

/* ───────────────────────────── Practice ───────────────────────────── */

/**
 * "Your turn": the student chooses again after the replay, then faces a harder version of the situation.
 * Which question comes next is derived from what the server stored (`practiceRound`), so it survives a
 * refresh. Feedback is the scenario's own approved wording; no AI is involved and nothing is scored.
 */
export function PracticePanel({ scenario, session, busy, error, onTry, onContinue }: {
  scenario: ScenarioDefinition; session: SessionSnapshot; busy: boolean; error: string | null;
  onTry: (choiceId: string) => Promise<boolean>; onContinue: () => void;
}) {
  const [choice, setChoice] = useState<string>();
  const [reviewing, setReviewing] = useState(false);
  const tries = session.practice.length;
  // A try that was shown ahead of the server and then rejected disappears; its feedback must too.
  const reviewedAt = useRef(0);
  useEffect(() => {
    if (reviewing && tries < reviewedAt.current) setReviewing(false);
  }, [reviewing, tries]);
  const round = practiceRound(scenario, session);
  // After a safer harder-version answer the student may still try it again, so "done" shows the harder question.
  const active = round === "done" ? "challenge" : round;
  const lastTry = tries > 0 ? session.practice[tries - 1] : null;
  const last = lastTry ? resolvePracticeChoice(scenario, lastTry.choiceId) : null;
  const choices = active === "challenge" ? scenario.challenge.choices : scenario.choices;
  const roundTries = session.practice.filter((attempt) => choices.some((option) => option.id === attempt.choiceId)).length;
  // Rotating the order (also away from the order the decision step used) keeps the student reading the
  // options instead of remembering a letter.
  const offset = (roundTries + 1) % choices.length;
  const options = [...choices.slice(offset), ...choices.slice(0, offset)];

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!choice || busy) return;
    reviewedAt.current = tries + 1;
    if (await onTry(choice)) setReviewing(true);
  }
  function tryAgain() {
    setChoice(undefined);
    setReviewing(false);
  }

  if (reviewing && last) {
    const good = last.choice.outcome === "safer";
    const saferOfRound = (last.round === "challenge" ? scenario.challenge.choices : scenario.choices).find((option) => option.outcome === "safer")!;
    // A safer repeat answer opens the harder version; a safer harder answer finishes practice.
    const harderNext = good && last.round === "repeat" && round === "challenge";
    return (
      <div className="grid gap-5">
        <div className="grid gap-1">
          <Eyebrow tone="emerald">Practice it</Eyebrow>
          <h1 tabIndex={-1} className="text-2xl font-bold sm:text-3xl">{good ? "That's the safer response." : "Not quite — here's what could happen."}</h1>
        </div>
        <div className={cn("grid gap-3 p-5 sm:p-6", good ? "panel-green" : "panel-danger")} role="status">
          <div className="flex flex-wrap items-center gap-3"><OutcomeBadge outcome={last.choice.outcome} /><span className="text-sm text-muted-foreground">You chose: <span className="text-foreground">{last.choice.label}</span></span></div>
          <p className="font-display text-xl font-semibold leading-snug">{last.choice.consequence.headline}</p>
          <p className="leading-relaxed text-muted-foreground">{last.choice.consequence.summary}</p>
          {!good && (
            <div className="rounded-xl bg-background/60 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald">The safer response</p>
              <p className="mt-1 font-semibold">{saferOfRound.label}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{saferOfRound.consequence.saferResponse}</p>
            </div>
          )}
        </div>
        {error && <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
        <div className="drive-cta flex items-center justify-end gap-2 sm:gap-3">
          {harderNext ? (
            <>
              <Button variant="ghost" className="min-h-12 shrink-0" onClick={onContinue} disabled={busy}>Skip to summary</Button>
              <Button className="min-h-12 flex-1 px-6 text-base font-semibold sm:flex-none" onClick={tryAgain} disabled={busy}>Try a harder version <ArrowRight aria-hidden="true" /></Button>
            </>
          ) : good ? (
            <>
              <Button variant="ghost" className="min-h-12 shrink-0" onClick={tryAgain} disabled={busy}><RotateCcw aria-hidden="true" /> Try again</Button>
              <Button className="min-h-12 flex-1 px-6 text-base font-semibold sm:flex-none" onClick={onContinue} disabled={busy}>
                {busy ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null} Continue to summary <ArrowRight aria-hidden="true" />
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" className="min-h-12 shrink-0" onClick={onContinue} disabled={busy}>Continue anyway</Button>
              <Button className="min-h-12 flex-1 px-6 text-base font-semibold sm:flex-none" onClick={tryAgain} disabled={busy}><RotateCcw aria-hidden="true" /> Try again</Button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} aria-busy={busy} className="grid gap-5">
      <div className="grid gap-1">
        <Eyebrow tone="emerald">Practice it</Eyebrow>
        <h1 tabIndex={-1} className="text-2xl font-bold sm:text-3xl">{active === "challenge" ? "A harder version" : "Your turn"}</h1>
        <p className="text-muted-foreground">
          {active === "challenge"
            ? scenario.challenge.situation
            : <>Same situation: {scenario.briefing.trigger} Now that you&apos;ve seen the safer response, what would you do?</>}
        </p>
      </div>
      <fieldset disabled={busy} className="grid gap-3">
        <legend className="sr-only">{active === "challenge" ? scenario.challenge.prompt : scenario.checkpoint.prompt}</legend>
        {active === "challenge" && <p className="font-display text-xl font-bold" aria-hidden="true">{scenario.challenge.prompt}</p>}
        {options.map((option, index) => (
          <ChoiceOption key={`${active}-${option.id}`} option={option} letter={String.fromCharCode(65 + index)} name="practice" selected={choice === option.id} onSelect={() => setChoice(option.id)} />
        ))}
      </fieldset>
      {error && <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
      <div className="drive-cta flex items-center justify-between gap-2 sm:gap-3">
        {tries > 0 ? <Button type="button" variant="ghost" className="min-h-12 shrink-0" onClick={onContinue} disabled={busy}>Skip to summary</Button> : <span />}
        <Button type="submit" className="min-h-12 flex-1 px-6 text-base font-semibold sm:flex-none" disabled={!choice || busy}>
          {busy ? <><LoaderCircle aria-hidden="true" className="animate-spin" /> Checking…</> : <>Check my answer <ArrowRight aria-hidden="true" /></>}
        </Button>
      </div>
    </form>
  );
}

/* ───────────────────────────── Summary ───────────────────────────── */

type PlanResult = { coachError: string | null } | null;

/**
 * The student's own words: one sentence on what they will do next time and why. The coach reflects it
 * back against the approved safer response; nothing grades it, and finishing the lesson does not require it.
 */
function PlanCard({ session, coach, coachEnabled, voiceEnabled, audio, busy, onSubmit }: {
  session: SessionSnapshot; coach: CoachProfile; coachEnabled: boolean; voiceEnabled: boolean;
  audio: ReturnType<typeof useCoachAudio>; busy: boolean; onSubmit: (text: string) => Promise<PlanResult>;
}) {
  const fieldId = useId();
  const [draft, setDraft] = useState(session.plan?.text ?? "");
  const [editing, setEditing] = useState(!session.plan);
  const [coachError, setCoachError] = useState<string | null>(null);
  const reflection = planReflection(session);
  const text = draft.trim();

  async function send() {
    if (text.length < 3 || busy) return;
    const result = await onSubmit(text);
    if (!result) return;
    setCoachError(result.coachError);
    setEditing(false);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    void send();
  }

  if (session.plan && !editing) {
    return (
      <section aria-labelledby={fieldId} className="panel-gold grid gap-3 p-5 sm:p-6">
        <h2 id={fieldId} className="text-lg font-bold">Your plan</h2>
        <blockquote className="border-l-2 border-gold pl-3 font-display text-lg leading-snug">{session.plan.text}</blockquote>
        {reflection && (
          <div className="grid gap-2 rounded-xl bg-background/60 p-4">
            <p className="text-xs font-semibold text-gold">{coach.name}</p>
            <p className="leading-relaxed">{reflection.text}</p>
            {voiceEnabled && (
              <div>
                <Button variant="outline" size="sm" className="min-h-9" onClick={() => { audio.unlock(); void audio.play(reflection.id); }}><Volume2 aria-hidden="true" /> Listen</Button>
              </div>
            )}
          </div>
        )}
        {!reflection && coachEnabled && (
          <div className="flex flex-wrap items-center gap-3">
            <p role="alert" className="text-sm text-warning">{coachError ?? `${coach.name} hasn't answered yet.`}</p>
            <Button variant="outline" size="sm" className="min-h-9" disabled={busy} onClick={() => void send()}>
              {busy ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <RotateCcw aria-hidden="true" />} Ask {coach.name} again
            </Button>
          </div>
        )}
        <div>
          <Button variant="ghost" size="sm" className="min-h-9" onClick={() => setEditing(true)} disabled={busy}>Change my plan</Button>
        </div>
      </section>
    );
  }

  return (
    <form onSubmit={submit} aria-busy={busy} className="panel-gold grid gap-3 p-5 sm:p-6">
      <div className="grid gap-1">
        <h2 className="text-lg font-bold"><label htmlFor={fieldId}>Your plan for next time</label></h2>
        <p className="text-sm text-muted-foreground">One sentence: what will you do when someone tailgates you, and why? {coachEnabled ? `${coach.name} will respond.` : ""}</p>
      </div>
      <textarea id={fieldId} rows={3} maxLength={400} value={draft} disabled={busy} onChange={(event) => setDraft(event.target.value)}
        placeholder="Next time, I will… because…"
        className="min-h-24 w-full resize-y rounded-xl border border-border bg-background p-3 text-base leading-relaxed focus-visible:outline-2 focus-visible:outline-ring" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{draft.length}/400</span>
        <div className="flex items-center gap-2">
          {session.plan && <Button type="button" variant="ghost" className="min-h-11" onClick={() => { setDraft(session.plan!.text); setEditing(false); }} disabled={busy}>Cancel</Button>}
          <Button type="submit" className="min-h-11" disabled={text.length < 3 || busy}>
            {busy ? <><LoaderCircle aria-hidden="true" className="animate-spin" /> Saving…</> : coachEnabled ? <>Share with {coach.name} <ArrowRight aria-hidden="true" /></> : "Save my plan"}
          </Button>
        </div>
      </div>
    </form>
  );
}

export function SummaryPanel({ scenario, choice, session, coach, coachEnabled, voiceEnabled, audio, recap, busy, error, onSubmitPlan, onReplay, onFinish }: {
  scenario: ScenarioDefinition; choice: ScenarioChoice; session: SessionSnapshot; coach: CoachProfile; coachEnabled: boolean; voiceEnabled: boolean;
  audio: ReturnType<typeof useCoachAudio>; recap: Recap | null; busy: boolean; error: string | null;
  onSubmitPlan: (text: string) => Promise<PlanResult>; onReplay: () => void; onFinish: () => void;
}) {
  const safer = saferChoice(scenario);
  const rows = [
    { label: "The situation", body: <>{scenario.briefing.happening} {scenario.briefing.trigger}</> },
    { label: "Your first decision", body: <span className="flex flex-wrap items-center gap-2">{choice.label} <OutcomeBadge outcome={choice.outcome} /></span> },
    { label: "The learning outcome", body: choice.consequence.headline },
    ...(recap ? [{ label: "Your practice", body: practiceSummary(recap) }] : []),
    { label: "The safer alternative", body: safer.label },
  ];
  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <Eyebrow>Master it</Eyebrow>
        <h1 tabIndex={-1} className="text-3xl font-bold sm:text-4xl">Lesson summary</h1>
      </div>
      <PlanCard session={session} coach={coach} coachEnabled={coachEnabled} voiceEnabled={voiceEnabled} audio={audio} busy={busy} onSubmit={onSubmitPlan} />
      <dl className="divide-y divide-border overflow-hidden panel">
        {rows.map(({ label, body }) => (
          <div key={label} className="grid gap-1 p-4 sm:grid-cols-[12rem_1fr] sm:gap-4 sm:p-5">
            <dt className="text-sm font-semibold text-muted-foreground">{label}</dt>
            <dd className="leading-relaxed">{body}</dd>
          </div>
        ))}
      </dl>
      {recap && (
        <div className="panel p-5 sm:p-6">
          <p className="eyebrow">What this shows</p>
          <p className="mt-2 leading-relaxed">{reflectionText[recap.reflection]}</p>
        </div>
      )}
      <section aria-labelledby="remember" className="panel p-5 sm:p-6">
        <h2 id="remember" className="text-lg font-bold">Remember in real traffic</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {scenario.saferReplay.behaviors.map((behavior) => (
            <li key={behavior} className="flex items-center gap-2 text-sm"><CircleCheck aria-hidden="true" className="size-4 shrink-0 text-emerald" />{behavior}</li>
          ))}
        </ul>
      </section>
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
  not_configured: { tone: "text-muted-foreground", text: "Your completion is saved." },
  pending: { tone: "text-warning", text: "Your completion is saved. We're still updating your course." },
  failed: { tone: "text-warning", text: "Your completion is saved, but we couldn't update your course yet." },
} as const;

function RecapTile({ label, value, tone }: { label: string; value: string; tone?: "safer" | "risky" }) {
  return (
    <div className="rounded-xl bg-background/50 p-3 sm:p-4">
      <dt className="text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground sm:text-xs">{label}</dt>
      <dd className={cn("mt-1 text-sm font-semibold sm:text-base", tone === "safer" && "text-emerald", tone === "risky" && "text-danger")}>{value}</dd>
    </div>
  );
}

export function CompletionPanel({ scenario, session, coachName, coachEnabled, courseUrl, busy, onRetrySync, onRestart, onTalk }: {
  scenario: ScenarioDefinition; session: SessionSnapshot; coachName: string; coachEnabled: boolean; courseUrl: string | null; busy: boolean;
  onRetrySync: () => void; onRestart: () => void; onTalk: () => void;
}) {
  const completion = session.completion!;
  // Without an automatic connection to the course, the quiz there is what records the completion.
  const viaQuiz = completion.sync === "not_configured" && courseUrl !== null;
  const sync = viaQuiz
    ? { tone: "text-gold-light", text: "Lesson saved. Return to your course and take the short quiz to record your completion." }
    : syncCopy[completion.sync];
  const recap = buildRecap(scenario, session);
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
      {session.plan && (
        <figure className="grid max-w-xl gap-1 rounded-xl bg-background/50 px-5 py-4 text-left">
          <figcaption className="text-xs font-semibold uppercase tracking-wider text-emerald">Your plan for next time</figcaption>
          <blockquote className="leading-relaxed [overflow-wrap:anywhere]">{session.plan.text}</blockquote>
        </figure>
      )}
      {recap && (
        <section aria-label="Your lesson at a glance" className="grid w-full max-w-2xl gap-3 text-left">
          <dl className="grid grid-cols-3 gap-2 sm:gap-3">
            <RecapTile label="Your first instinct" value={recap.first.outcome === "safer" ? "Safer choice" : "Risky choice"} tone={recap.first.outcome} />
            <RecapTile label="Practice" value={practiceSummary(recap)} tone={recap.saferOnTry || recap.challenge.saferOnTry ? "safer" : undefined} />
            <RecapTile label="Coach questions" value={questionsAsked(session) === 0 ? "None asked" : String(questionsAsked(session))} />
          </dl>
          <p className="rounded-xl bg-background/50 p-4 text-sm leading-relaxed">{reflectionText[recap.reflection]}</p>
        </section>
      )}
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
      {coachEnabled && (
        <Button variant="ghost" className="min-h-11" onClick={onTalk}><MessageCircle aria-hidden="true" /> Still unsure? Ask {coachName}</Button>
      )}
    </div>
  );
}
