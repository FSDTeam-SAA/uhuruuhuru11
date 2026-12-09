"use client";

import { signIn } from "next-auth/react";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { StatusScreen } from "./status-screen";

type Phase = "validating" | "invalid" | "disabled" | "failed";

export function LaunchHandoff({ enabled, courseUrl }: { enabled: boolean; courseUrl: string | null }) {
  const [phase, setPhase] = useState<Phase>(enabled ? "validating" : "disabled");

  useEffect(() => {
    if (!enabled) return;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const token = params.get("token");
    const lesson = /^[a-z0-9-]{1,40}$/.test(params.get("lesson") ?? "") ? params.get("lesson") : "road-rage";
    // Remove the single-use token from the address bar and history immediately.
    window.history.replaceState(null, "", window.location.pathname);
    if (!token) {
      queueMicrotask(() => setPhase("invalid"));
      return;
    }
    signIn("learnworlds-launch", { token, redirect: false })
      .then((result) => {
        if (result?.ok && !result.error) window.location.replace(`/learn/${lesson}`);
        else setPhase("invalid");
      })
      .catch(() => setPhase("failed"));
  }, [enabled]);

  const back = courseUrl && <Button asChild className="min-h-12"><a href={courseUrl}>Return to my course <ArrowRight aria-hidden="true" /></a></Button>;

  if (phase === "validating") {
    return (
      <section role="status" className="grid justify-items-center gap-4 py-20 text-center">
        <LoaderCircle aria-hidden="true" className="size-10 animate-spin text-gold" />
        <h1 className="text-2xl font-bold">Opening your lesson…</h1>
        <p className="text-muted-foreground">Checking your course access.</p>
      </section>
    );
  }
  if (phase === "disabled") {
    return (
      <StatusScreen icon="lock" title="Course launch isn't set up yet" actions={<Button asChild variant="outline" className="min-h-12"><a href="/login">Sign in instead</a></Button>}>
        <p>Opening lessons directly from the course hasn&apos;t been configured on this server.</p>
      </StatusScreen>
    );
  }
  return (
    <StatusScreen icon={phase === "failed" ? "offline" : "lock"} title={phase === "failed" ? "We couldn't reach the lesson server" : "This lesson link has expired"} actions={back || <Button asChild className="min-h-12"><a href="/login">Sign in</a></Button>}>
      <p>{phase === "failed" ? "Check your connection, then open the lesson again from your course." : "Lesson links work once and only for a few minutes. Open the lesson again from your course to get a fresh link."}</p>
    </StatusScreen>
  );
}
