"use client";

import { useEffect } from "react";
import { coachProfileSchema, lessonRequest, type CoachProfile } from "../contracts";

const pollMs = 3000;

/** While a photo is being turned into an animated coach, checks until it is ready or has failed. */
export function useAvatarProgress(coach: CoachProfile, onChange: (coach: CoachProfile) => void) {
  const creating = coach.avatar.status === "creating";
  useEffect(() => {
    if (!creating) return;
    let stopped = false;
    let timer: number;
    async function check() {
      try {
        const latest = await lessonRequest("/api/drive/coach-profile", coachProfileSchema);
        if (stopped) return;
        onChange(latest);
        if (latest.avatar.status !== "creating") return;
      } catch {
        // Offline or signed out: creation carries on without us, so keep checking quietly.
      }
      if (!stopped) timer = window.setTimeout(check, pollMs);
    }
    timer = window.setTimeout(check, pollMs);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [creating, onChange]);
}
