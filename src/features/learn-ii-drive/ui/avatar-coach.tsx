"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { avatarViewSchema, type AvatarView } from "../avatar-contracts";
import { lessonRequest } from "../contracts";
import { AvatarSetup } from "./avatar-setup";
import { LiveCoach } from "./live-coach";

const coachPath = "/api/drive/coach";
const pollMs = 10_000;

const statusText: Record<AvatarView["status"], string> = {
  processing: "Your coach is being prepared. This page updates by itself.",
  ready: "Your coach is ready.",
  failed: "The coach could not be created from this photo. Remove it and try another.",
  unavailable: "Coach status is temporarily unavailable.",
  "needs-review": "Coach creation could not be confirmed. Contact the academy.",
  deleting: "Coach removal is not confirmed yet. You can retry.",
};

type Props = { initial: AvatarView | null; scenarioId: string; canCreate: boolean; canTalk: boolean };

export function AvatarCoach({ initial, scenarioId, canCreate, canTalk }: Props) {
  const [coach, setCoach] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const polling = coach?.status === "processing" || coach?.status === "unavailable";

  useEffect(() => {
    if (!polling) return;
    const controller = new AbortController();
    const timer = window.setInterval(() => {
      lessonRequest(coachPath, avatarViewSchema.nullable(), { signal: controller.signal })
        .then((next) => { if (!controller.signal.aborted) setCoach(next); })
        .catch(() => undefined); // The next poll recovers a temporary failure.
    }, pollMs);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [polling]);

  async function create(form: FormData) {
    try {
      setCoach(await lessonRequest(coachPath, avatarViewSchema, { method: "POST", body: form }));
    } catch (failure) {
      // The provider may have accepted the photo even though the response failed.
      const existing = await lessonRequest(coachPath, avatarViewSchema.nullable()).catch(() => null);
      if (!existing) throw failure;
      setCoach(existing);
    }
  }

  async function remove() {
    setBusy(true);
    setError("");
    try {
      await lessonRequest(coachPath, z.null(), { method: "DELETE" });
      setCoach(null);
      setConfirming(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Removal could not be confirmed.");
    } finally {
      setBusy(false);
    }
  }

  if (!coach) {
    return canCreate ? <AvatarSetup onCreate={create} /> : <p role="status" className="panel p-5 text-muted-foreground">Coach creation is not available yet.</p>;
  }

  return (
    <div className="grid gap-4">
      <p role="status" className="text-sm text-muted-foreground">{coach.name}: {statusText[coach.status]}</p>
      {coach.status === "ready" && !confirming && (canTalk
        ? <LiveCoach name={coach.name} scenarioId={scenarioId} />
        : <p className="panel p-5 text-muted-foreground">Live conversation is not available yet.</p>)}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {confirming ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="destructive" className="min-h-11" disabled={busy} onClick={() => void remove()}>{busy ? "Removing…" : "Confirm removal"}</Button>
          <Button variant="ghost" className="min-h-11" disabled={busy} onClick={() => setConfirming(false)}>Cancel</Button>
        </div>
      ) : (
        <Button variant="outline" className="min-h-11 justify-self-start" onClick={() => setConfirming(true)}>Remove coach</Button>
      )}
    </div>
  );
}
