"use client";

import { CircleCheck, LoaderCircle, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import type { CoachProfile } from "../contracts";

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

function Elapsed({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  // Hidden from screen readers, which would otherwise announce every second.
  return <span aria-hidden="true" className="tabular-nums">{clock(Math.max(0, Math.round((now - Date.parse(since)) / 1000)))}</span>;
}

/**
 * Where a student's photo is on its way to becoming an animated coach. "Ready" is news only to someone who
 * waited for it, so it is shown if this page saw the work in progress. Library coaches need no setup.
 */
export function AvatarProgress({ coach }: { coach: CoachProfile }) {
  const { status, startedAt, seconds, message } = coach.avatar;
  const [waited, setWaited] = useState(status === "creating");
  if (status === "creating" && !waited) setWaited(true);
  if (status === "creating") {
    return (
      <p role="status" className="flex items-start gap-2 rounded-lg border border-gold/40 bg-gold/10 px-3 py-2 text-left text-sm">
        <LoaderCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 animate-spin text-gold" />
        <span>Bringing {coach.name} to life… {startedAt && <Elapsed since={startedAt} />} <span className="block text-xs text-muted-foreground">This can take a few minutes. You can carry on; {coach.name} already talks with you by voice.</span></span>
      </p>
    );
  }
  if (status === "ready" && seconds !== null && waited) {
    return (
      <p role="status" className="flex items-center gap-2 rounded-lg border border-emerald/40 bg-emerald/10 px-3 py-2 text-left text-sm">
        <CircleCheck aria-hidden="true" className="size-4 shrink-0 text-emerald" />
        <span>{coach.name} is ready for live video calls. It took {clock(seconds)}.</span>
      </p>
    );
  }
  if (status === "failed") {
    return (
      <p role="alert" className="flex items-start gap-2 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-left text-sm">
        <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-danger" /> <span>{message}</span>
      </p>
    );
  }
  return null;
}
