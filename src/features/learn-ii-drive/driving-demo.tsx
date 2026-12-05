"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CircleCheck,
  Info,
  Route,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CoachSetup } from "./coach-setup";
import { roadRageSample, type RoadRageDecision } from "./road-rage-sample";

type Screen = "welcome" | "setup" | "practice" | "summary";

export function DrivingDemo({ portalReady }: { portalReady: boolean }) {
  const [screen, setScreen] = useState<Screen>("welcome");
  const [decision, setDecision] = useState<RoadRageDecision>();
  const [practiceReturn, setPracticeReturn] = useState<"welcome" | "setup">("welcome");
  const main = useRef<HTMLElement>(null);
  const previousScreen = useRef(screen);

  useEffect(() => {
    if (previousScreen.current === screen) return;
    previousScreen.current = screen;
    window.scrollTo(0, 0);
    main.current?.querySelector("h1")?.focus({ preventScroll: true });
  }, [screen]);

  function openPractice(from: "welcome" | "setup") {
    setDecision(undefined);
    setPracticeReturn(from);
    setScreen("practice");
  }

  function completeSample(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (decision) setScreen("summary");
  }

  const chosenAnswer = roadRageSample.decisions.find(({ id }) => id === decision);
  const choseSafeAnswer = decision === roadRageSample.safeDecision;

  function goBack() {
    if (screen === "practice") {
      setScreen(practiceReturn);
      return;
    }
    setScreen("welcome");
  }

  return (
    <div className="drive-theme min-h-svh bg-background text-foreground">
      <header className="border-b">
        <div className="mx-auto flex min-h-19 max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div>
            <p className="text-base font-bold leading-tight tracking-[.09em] sm:text-lg">
              LEARN <span className="text-primary">II</span> DRIVE
            </p>
            <p className="mt-1 text-xs font-medium tracking-wide text-muted-foreground">
              II LEARN ACADEMY
            </p>
          </div>
          {screen === "welcome" ? (
            <Button asChild variant="outline" className="min-h-11"><Link href="/learn">Student sign in</Link></Button>
          ) : (
            <Button variant="ghost" onClick={goBack} className="min-h-12 px-3">
              <ArrowLeft aria-hidden="true" />
              {screen === "practice" ? "Exit sample" : screen === "setup" ? "Back" : "Home"}
            </Button>
          )}
        </div>
      </header>

      <main ref={main} className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
        {screen === "welcome" && (
          <>
            <section className="relative isolate grid min-h-115 items-end overflow-hidden rounded-2xl border bg-card sm:min-h-120 lg:min-h-132 lg:items-center">
              <Image
                src="/images/learn-ii-drive-welcome.webp"
                alt=""
                fill
                preload
                sizes="(max-width: 1152px) 100vw, 1152px"
                className="-z-20 object-cover object-[65%_center] lg:object-center"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 -z-10 bg-linear-to-t from-background via-background/85 to-transparent lg:bg-linear-to-r lg:from-background lg:via-background/75 lg:to-background/5"
              />
              <div className="max-w-2xl p-5 pt-40 sm:p-10 sm:pt-36 lg:p-14">
                <h1 tabIndex={-1} className="text-[clamp(2.4rem,6.2vw,4.8rem)] leading-[1.07] font-bold tracking-tight">
                  Learn Smarter.<br />
                  <span className="text-primary">Drive Safer.</span>
                </h1>
                <p className="mt-5 max-w-sm text-base leading-relaxed text-foreground sm:text-lg">
                  Your personal AI coach. Real-world situations. Better decisions.
                </p>
                {portalReady ? (
                  <Button asChild className="mt-7 min-h-12 w-full px-5 sm:w-auto">
                    <Link href="/learn/coach">Create Your AI Coach <ArrowRight aria-hidden="true" /></Link>
                  </Button>
                ) : (
                  <Button onClick={() => setScreen("setup")} className="mt-7 min-h-12 w-full px-5 sm:w-auto">
                    Create Your AI Coach <ArrowRight aria-hidden="true" />
                  </Button>
                )}
              </div>
            </section>
            <Card className="mt-5 flex flex-col items-start gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div className="flex items-start gap-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl border bg-background text-primary">
                  <Route aria-hidden="true" className="size-5" />
                </span>
                <div>
                  <h2 className="text-lg font-semibold">Road Rage</h2>
                  <p className="mt-1 text-sm text-muted-foreground">{roadRageSample.subtitle}</p>
                </div>
              </div>
              <Button variant="outline" onClick={() => openPractice("welcome")} className="min-h-12 w-full border-input sm:w-auto">
                Try the sample <ArrowRight aria-hidden="true" />
              </Button>
            </Card>
          </>
        )}

        {screen === "setup" && <CoachSetup onPractice={() => openPractice("setup")} />}

        {screen === "practice" && (
          <>
            <h1 tabIndex={-1} className="text-3xl font-bold tracking-tight sm:text-4xl">
              {roadRageSample.title}
            </h1>
            <p className="mt-2 text-lg font-medium text-primary">{roadRageSample.subtitle}</p>
            <div className="mt-7 grid items-start gap-5 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)]">
              <Card className="gap-4 p-4 sm:p-6">
                <p className="text-sm font-medium text-muted-foreground">Sample scene</p>
                <div className="rounded-xl border bg-background p-4 sm:p-5">
                  <h2 className="text-xl font-semibold">{roadRageSample.scene}</h2>
                  <p className="mt-2 leading-relaxed text-muted-foreground">{roadRageSample.situation}</p>
                </div>
                <form onSubmit={completeSample} className="grid gap-5">
                  <fieldset>
                    <legend className="mb-3 text-base font-semibold">{roadRageSample.prompt}</legend>
                    <div className="grid gap-3">
                      {roadRageSample.decisions.map(({ id, label }) => (
                        <label key={id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-input bg-background px-4 py-3 text-sm leading-relaxed hover:bg-accent has-checked:border-primary has-checked:bg-accent">
                          <input
                            type="radio"
                            name="road-rage-decision"
                            checked={id === decision}
                            onChange={() => setDecision(id)}
                            className="size-4 shrink-0 accent-primary"
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <Button type="submit" disabled={!decision} className="min-h-12 sm:justify-self-start">
                    Review my decision <ArrowRight aria-hidden="true" />
                  </Button>
                </form>
              </Card>
              <Card className="gap-3 p-5 sm:p-6">
                <span className="flex items-center gap-2 text-base font-semibold">
                  <Info aria-hidden="true" className="size-5 text-primary" />
                  Live coaching unavailable
                </span>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Choose an answer to review your decision in this sample.
                </p>
              </Card>
            </div>
          </>
        )}

        {screen === "summary" && chosenAnswer && (
          <section className="mx-auto max-w-2xl">
            <h1 tabIndex={-1} className="text-3xl font-bold tracking-tight sm:text-4xl">
              Decision review
            </h1>
            <p className="mt-2 text-muted-foreground">{roadRageSample.title} · {roadRageSample.scene}</p>
            <Card className="mt-6 gap-5 p-5 sm:p-6">
              <div className="flex items-center gap-3">
                {choseSafeAnswer ? (
                  <CircleCheck aria-hidden="true" className="size-6 text-(--drive-success)" />
                ) : (
                  <Info aria-hidden="true" className="size-6 text-(--drive-warning)" />
                )}
                <h2 className="text-xl font-semibold">
                  {choseSafeAnswer ? "Safe decision" : "A safer response is available"}
                </h2>
              </div>
              <div className="rounded-xl border bg-background p-4">
                <p className="text-sm font-medium text-muted-foreground">Your choice</p>
                <p className="mt-1">{chosenAnswer.label}</p>
              </div>
              <div>
                <h3 className="font-semibold">Takeaway</h3>
                <p className="mt-2 leading-relaxed text-muted-foreground">{roadRageSample.takeaway}</p>
              </div>
              <Button onClick={() => openPractice(practiceReturn)} className="min-h-12 sm:self-start">
                Practice again <ArrowRight aria-hidden="true" />
              </Button>
            </Card>
          </section>
        )}
      </main>
    </div>
  );
}
