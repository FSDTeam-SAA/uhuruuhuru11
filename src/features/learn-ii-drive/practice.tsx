"use client";

import Image from "next/image";
import { ArrowRight, CircleCheck, Info, RotateCcw, Route } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { decisionResponseSchema, requestDrive } from "./contracts";
import { DocumentLink } from "./document-link";
import { VoiceCoach } from "./voice-coach";
import { roadRageSample, type RoadRageDecision } from "./road-rage-sample";

type Result = ReturnType<typeof decisionResponseSchema.parse>;

function PracticeSteps({ current }: { current: number }) {
  return (
    <ol aria-label="Practice progress" className="mb-7 grid grid-cols-3 gap-2 text-sm">
      {["Briefing", "Decision", "Feedback"].map((label, index) => (
        <li key={label} aria-current={index === current ? "step" : undefined}
          className={`min-w-0 border-t-2 pt-2 ${index === current ? "border-primary font-semibold text-primary" : "border-border text-muted-foreground"}`}>
          {index < current && <CircleCheck aria-hidden="true" className="mr-1 inline size-4" />}
          {label}
        </li>
      ))}
    </ol>
  );
}

export function Practice({ liveAvailable, review }: { liveAvailable: boolean; review: boolean }) {
  const [started, setStarted] = useState(false);
  const [choice, setChoice] = useState<RoadRageDecision>();
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const attempt = useRef<string>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const interacted = useRef(false);

  useEffect(() => {
    if (interacted.current) heading.current?.focus();
  }, [started, result]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!choice || busy) return;
    attempt.current ??= crypto.randomUUID();
    setError("");
    setBusy(true);
    try {
      const assessment = await requestDrive("/api/drive/decision", decisionResponseSchema, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attempt: attempt.current, lesson: roadRageSample.id, decision: choice }),
      });
      interacted.current = true;
      setResult(assessment);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save your decision. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function restart() {
    attempt.current = null;
    setChoice(undefined);
    setResult(undefined);
  }

  if (!started) {
    return (
      <section className="mx-auto max-w-4xl">
        <PracticeSteps current={0} />
        <Card className="grid gap-0 overflow-hidden p-0 md:grid-cols-2">
          <div className="relative aspect-video bg-muted md:aspect-auto md:min-h-80">
            <Image src={roadRageSample.image} alt={roadRageSample.imageAlt} fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover object-right" preload />
          </div>
          <div className="grid content-center gap-4 p-5 sm:p-8">
            <p className="flex items-center gap-2 text-sm text-primary"><Route aria-hidden="true" className="size-5" /> One practice scene</p>
            <div>
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{roadRageSample.title}</h1>
              <p className="mt-2 text-primary">{roadRageSample.subtitle}</p>
            </div>
            <p className="leading-relaxed text-muted-foreground">Practice responding calmly when another driver follows too closely. Choose what you would do, then review the feedback.</p>
            <p className="text-sm leading-relaxed text-muted-foreground">Discuss the scene by message or voice when chat is available, then submit your own decision.</p>
            <div className="flex flex-wrap gap-2">
              <Button className="min-h-12" onClick={() => { interacted.current = true; setStarted(true); }}>Start practice <ArrowRight aria-hidden="true" /></Button>
              <Button asChild variant="ghost" className="min-h-12"><DocumentLink href="/learn">Back to learning</DocumentLink></Button>
            </div>
          </div>
        </Card>
      </section>
    );
  }

  if (result) {
    return (
      <section className="mx-auto max-w-2xl">
        <PracticeSteps current={2} />
        <h1 ref={heading} tabIndex={-1} className="text-3xl font-bold tracking-tight sm:text-4xl">Decision review</h1>
        <p className="mt-2 text-muted-foreground">Road Rage · {roadRageSample.scene}</p>
        <Card className="mt-6 gap-5 p-5 sm:p-7">
          <div className="flex items-center gap-3">
            {result.safe ? <CircleCheck aria-hidden="true" className="text-(--drive-success)" /> :
              <Info aria-hidden="true" className="text-(--drive-warning)" />}
            <h2 className="text-xl font-semibold">{result.safe ? "Safe decision" : "A safer response is available"}</h2>
          </div>
          <div className="rounded-lg border bg-background p-4"><p className="text-sm text-muted-foreground">Your choice</p><p className="mt-1">{result.chosen}</p></div>
          <div><h3 className="font-semibold">Takeaway</h3><p className="mt-2 leading-relaxed text-muted-foreground">{result.takeaway}</p></div>
          <p role="status" className="text-sm text-muted-foreground">Your result is saved in practice history.</p>
          <div className="flex flex-wrap gap-3">
            <Button asChild className="min-h-12"><DocumentLink href="/learn#progress">View practice history <ArrowRight aria-hidden="true" /></DocumentLink></Button>
            <Button variant="outline" className="min-h-12" onClick={restart}><RotateCcw aria-hidden="true" /> Practice again</Button>
          </div>
        </Card>
      </section>
    );
  }

  return (
    <section>
      <PracticeSteps current={1} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 ref={heading} tabIndex={-1} className="text-3xl font-bold tracking-tight sm:text-4xl">{roadRageSample.title}</h1>
          <p className="mt-2 text-primary">{roadRageSample.subtitle}</p>
        </div>
        <Button asChild variant="outline" className="min-h-11"><DocumentLink href="/learn">Exit practice</DocumentLink></Button>
      </div>
      <div className="mt-7 grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card className="gap-4 overflow-hidden p-0">
          <div className="relative aspect-video overflow-hidden bg-muted">
            <Image src={roadRageSample.image} alt={roadRageSample.imageAlt} fill sizes="(min-width: 1024px) 64vw, 100vw" className="object-cover" preload />
          </div>
          <div className="grid gap-2 px-5 pb-5 sm:px-6 sm:pb-6">
            <p className="text-sm font-medium text-primary">Review lesson · Scene 1 of 1</p>
            <h2 className="text-xl font-semibold">{roadRageSample.scene}</h2>
            <p className="leading-relaxed text-muted-foreground">{roadRageSample.situation}</p>
          </div>
        </Card>
        <div className="grid gap-5">
          <VoiceCoach available={liveAvailable} review={review} />
          <Card className="p-5 sm:p-6">
            <form className="grid gap-4" aria-busy={busy} onSubmit={submit}>
              <fieldset disabled={busy || Boolean(error)}>
                <legend className="mb-3 text-base font-semibold">{roadRageSample.prompt}</legend>
                <div className="grid gap-2">
                  {roadRageSample.decisions.map(({ id, label }) => (
                    <label key={id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-input bg-background px-3 py-2 text-sm leading-relaxed hover:bg-accent has-checked:border-primary has-checked:bg-accent focus-within:outline-2 focus-within:outline-ring">
                      <input type="radio" name="decision" checked={choice === id} onChange={() => setChoice(id)} className="size-4 shrink-0 accent-primary" />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <Button type="submit" className="min-h-12" disabled={busy || !choice}>{busy ? "Saving…" : error ? "Retry saving decision" : "Submit decision"} <ArrowRight aria-hidden="true" /></Button>
            </form>
          </Card>
        </div>
      </div>
    </section>
  );
}
