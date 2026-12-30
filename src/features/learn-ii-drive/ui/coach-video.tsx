"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * Places the live call's own video element on the page. The call creates and starts the element inside
 * the student's tap (Safari requires that), so the page only shows it.
 */
export function CoachVideo({ video, label, speaking }: { video: HTMLVideoElement; label: string; speaking: boolean }) {
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    frame.current?.append(video);
    // Moving a playing video pauses it in some browsers.
    void video.play().catch(() => undefined);
    return () => video.remove();
  }, [video]);
  return (
    <div ref={frame} role="img" aria-label={label}
      className={cn("mx-auto aspect-[3/2] w-full max-w-[min(28rem,42svh)] overflow-hidden rounded-xl bg-background ring-2 transition-colors", speaking ? "ring-emerald" : "ring-border")} />
  );
}
