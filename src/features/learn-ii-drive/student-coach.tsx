"use client";

import { useEffect, useState } from "react";
import { ArrowRight, UserRound } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CoachSetup } from "./coach-setup";
import { DocumentLink } from "./document-link";
import { coachViewSchema, requestDrive, type CoachView } from "./contracts";

const coachDescriptions: Record<CoachView["status"], string> = {
  processing: "LiveAvatar is preparing your coach. You can return to this page later.",
  ready: "Your personalized coach is ready.",
  failed: "LiveAvatar could not finish creating this coach. Remove it before trying a different photo.",
  unavailable: "Coach status is temporarily unavailable.",
  "needs-review": "Coach creation could not be confirmed. Contact the academy for help.",
  deleting: "Coach removal has not yet been confirmed. You can retry.",
};

const sampleStatuses = { processing: "Preparing", ready: "Ready", failed: "Creation failed" } as const;
type SampleStatus = keyof typeof sampleStatuses;

export function StudentCoach({ initial, enabled, review }: { initial: CoachView | null; enabled: boolean; review: boolean }) {
  const [coach, setCoach] = useState(initial);
  const [error, setError] = useState("");
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sampleStatus, setSampleStatus] = useState<SampleStatus>("ready");
  const status = coach?.status;

  useEffect(() => {
    if (status !== "processing") return;
    const controller = new AbortController();
    async function refresh() {
      try {
        const result = await requestDrive("/api/drive/coach", coachViewSchema.nullable(), { signal: controller.signal });
        if (!controller.signal.aborted) setCoach(result);
      } catch {
        // Another poll can still recover a temporary network failure.
      }
    }
    const timer = window.setInterval(() => void refresh(), 10_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [status]);

  async function create(form: FormData) {
    try {
      setCoach(await requestDrive("/api/drive/coach", coachViewSchema, { method: "POST", body: form }));
    } catch (failure) {
      const result = await requestDrive("/api/drive/coach", coachViewSchema.nullable()).catch(() => null);
      if (result) setCoach(result);
      else throw failure;
    }
  }

  async function remove() {
    setBusy(true);
    setError("");
    try {
      await requestDrive("/api/drive/coach", z.null(), { method: "DELETE" });
      setCoach(null);
      setConfirmRemoval(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Removal could not be confirmed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!coach) return (
    <section>
      <div className="mb-5 flex flex-wrap gap-2">
        <Button asChild variant="ghost" className="min-h-11"><DocumentLink href="/learn">Back to learning</DocumentLink></Button>
        <Button asChild variant={enabled ? "outline" : "default"} className="min-h-11"><DocumentLink href="/learn/practice">Continue to practice <ArrowRight aria-hidden="true" /></DocumentLink></Button>
      </div>
      <CoachSetup onCreate={enabled ? create : undefined} />
      {review && !enabled && <Card className="mt-6 max-w-xl gap-4 p-5 sm:p-6">
        <h2 className="text-xl font-semibold">Coach profile preview</h2>
        <p className="text-sm text-muted-foreground">Sample profile for inspecting creation states.</p>
        <label htmlFor="coach-preview-status" className="text-sm font-medium">Sample coach status</label>
        <select id="coach-preview-status" value={sampleStatus} onChange={(event) => {
          const selected = event.target.value;
          if (selected === "processing" || selected === "ready" || selected === "failed") setSampleStatus(selected);
        }} className="min-h-11 rounded-lg border border-input bg-background px-3">
          {Object.entries(sampleStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <div className="flex items-center gap-3 rounded-lg border bg-background p-4">
          <UserRound aria-hidden="true" className="size-6 shrink-0 text-primary" />
          <div>
            <p className="font-semibold">Sample coach</p>
            <p role="status" className="mt-1 text-sm text-muted-foreground">{coachDescriptions[sampleStatus]}</p>
          </div>
        </div>
        <Button variant="outline" disabled className="min-h-11 self-start">Remove coach</Button>
      </Card>}
    </section>
  );
  return (
    <section className="max-w-xl">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Your AI coach</h1>
      <Card className="mt-6 gap-5 p-5 sm:p-7">
        <div className="flex items-center gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl border bg-background text-primary"><UserRound aria-hidden="true" /></span>
          <div className="min-w-0">
            <h2 className="break-words text-xl font-semibold">{coach.name}</h2>
            <p className="mt-1 text-sm capitalize text-muted-foreground">{coach.voice} voice</p>
          </div>
        </div>
        <p role="status" className="text-sm leading-relaxed text-muted-foreground">{coachDescriptions[coach.status]}</p>
        <div className="flex flex-wrap gap-3">
          <Button asChild className="min-h-12"><DocumentLink href="/learn/practice">Continue to practice <ArrowRight aria-hidden="true" /></DocumentLink></Button>
          {coach.status === "unavailable" && <Button variant="outline" className="min-h-12" onClick={() => window.location.reload()}>Refresh status</Button>}
          {["ready", "failed", "unavailable", "deleting", "processing"].includes(coach.status) && !confirmRemoval &&
            <Button variant="outline" className="min-h-12" onClick={() => setConfirmRemoval(true)}>Remove coach</Button>}
        </div>
        {confirmRemoval && (
          <div className="grid gap-3 rounded-lg border p-4">
            <p className="text-sm">Remove your personalized coach and request removal of its avatar in LiveAvatar?</p>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex flex-wrap gap-2">
              <Button variant="destructive" className="min-h-11" disabled={busy} onClick={() => void remove()}>{busy ? "Removing…" : "Confirm removal"}</Button>
              <Button variant="ghost" className="min-h-11" disabled={busy} onClick={() => setConfirmRemoval(false)}>Cancel</Button>
            </div>
          </div>
        )}
      </Card>
    </section>
  );
}
