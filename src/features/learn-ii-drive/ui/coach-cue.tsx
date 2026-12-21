"use client";

import Image from "next/image";
import { LoaderCircle, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CoachCue } from "../cues";
import type { CoachProfile } from "../server/coach-config";
import type { AudioStatus } from "./use-coach-audio";
import { useState, type ReactNode } from "react";

/**
 * The coach's scripted line for the step the student is on, shown above the lesson. It is approved lesson
 * text, so it appears (and can be heard) even when the AI is off.
 */
export function CoachCueCard({ cue, coach, status, voiceEnabled, voiceOn, onToggleVoice, onListen, onStop, invite = false, children }: {
  cue: CoachCue; coach: CoachProfile; status: AudioStatus; voiceEnabled: boolean; voiceOn: boolean;
  onToggleVoice: () => void; onListen: () => void; onStop: () => void;
  /** Gently draws the eye to Listen until it is tapped (the first line cannot start by itself: browsers need a tap first). */
  invite?: boolean;
  /** An extra action under the line, e.g. changing the coach on the first screen. */
  children?: ReactNode;
}) {
  const mine = status?.messageId === cue.id ? status.state : null;
  const [tapped, setTapped] = useState(false);
  return (
    <section aria-label={`${coach.name} says`} className="flex items-start gap-3 rounded-2xl border border-gold/30 bg-surface-2/70 p-3 sm:p-4">
      <Image src={coach.photo} unoptimized={coach.custom} alt="" width={44} height={44} className="size-11 shrink-0 rounded-xl object-cover ring-1 ring-gold/40" />
      <div className="grid min-w-0 flex-1 gap-1.5">
        <p className="text-xs font-semibold text-gold">{coach.name}</p>
        <p className="leading-relaxed" aria-live="polite">{cue.text}</p>
        {mine === "failed" && <p role="status" className="text-xs text-warning">The voice couldn&apos;t play. You can still read the line above.</p>}
        {voiceEnabled && (
          <button type="button" onClick={onToggleVoice} aria-pressed={voiceOn}
            className="min-h-6 w-fit cursor-pointer text-left text-xs text-muted-foreground underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
            {voiceOn ? "Coach speaks automatically · turn off" : "Automatic voice is off · turn on"}
          </button>
        )}
        {children && <div className="pt-1">{children}</div>}
        {mine === "blocked" && <p role="status" className="text-xs text-muted-foreground">Your browser blocked the sound. Tap Listen to hear it.</p>}
      </div>
      {voiceEnabled && (
        <div className="flex shrink-0 items-center gap-1">
          {mine === "playing" || mine === "loading" ? (
            <Button variant="ghost" size="sm" className="min-h-10 text-emerald" onClick={onStop} aria-label="Stop the coach's voice">
              {mine === "loading" ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <VolumeX aria-hidden="true" />}
              <span className="max-sm:sr-only">Stop</span>
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => { setTapped(true); onListen(); }} aria-label="Listen to this line"
              className={cn("min-h-10", invite && !tapped && "animate-pulse text-gold ring-1 ring-gold/50 motion-reduce:animate-none")}>
              <Volume2 aria-hidden="true" /> <span className="max-sm:sr-only">Listen</span>
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
