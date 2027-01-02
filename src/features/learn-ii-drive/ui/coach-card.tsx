"use client";

import Image from "next/image";
import { ImagePlus, MessageCircle, Video } from "lucide-react";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CoachProfile } from "../contracts";
import { DocumentLink } from "../document-link";
import { AvatarProgress } from "./avatar-progress";
import { CoachCustomizer } from "./coach-customizer";
import { useAvatarProgress } from "./use-avatar-progress";
import { useAutoVoice } from "./use-voice-preference";

function kindOf(coach: CoachProfile) {
  const look = !coach.custom ? "The academy's coach" : coach.preset ? "Ready-made coach" : "Made from your photo";
  return coach.voice ? `${look}, ${coach.voice} voice` : look;
}

/** The student's coach on their own page: who it is, how to change it, and how it speaks. */
export function CoachCard({ coach: initial, autoVoice, voiceEnabled }: { coach: CoachProfile; autoVoice: boolean | null; voiceEnabled: boolean }) {
  const [coach, setCoach] = useState(initial);
  const [speaks, toggleSpeaks] = useAutoVoice(autoVoice);
  useAvatarProgress(coach, setCoach);
  // Signed out or no longer enrolled: reloading shows the right screen for either.
  const reload = useCallback(() => window.location.reload(), []);
  return (
    <section aria-labelledby="my-coach" className="panel grid gap-5 p-5 sm:p-6">
      <h2 id="my-coach" className="text-xl font-bold">My coach</h2>
      <div className="flex items-center gap-4">
        <Image src={coach.photo} unoptimized={coach.custom} alt={coach.photoAlt} width={96} height={96} className="size-24 shrink-0 rounded-2xl object-cover ring-2 ring-gold/60" />
        <div className="min-w-0">
          <p className="text-lg font-semibold [overflow-wrap:anywhere]">{coach.name}</p>
          <p className="text-sm text-muted-foreground">{kindOf(coach)}</p>
          {coach.avatar.status === "ready" && <p className="mt-1 text-sm text-emerald">Appears on video in live calls</p>}
        </div>
      </div>
      <AvatarProgress coach={coach} />
      <div className="grid gap-2">
        <Button asChild className="min-h-12"><DocumentLink href="/learn/coach">{coach.avatar.status === "ready" ? <Video aria-hidden="true" /> : <MessageCircle aria-hidden="true" />} {coach.avatar.status === "ready" ? "Video call with" : "Talk to"} {coach.name}</DocumentLink></Button>
        <CoachCustomizer coach={coach} voiceEnabled={voiceEnabled} onChange={setCoach} onAuthError={reload}>
          <Button variant="outline" className="min-h-11"><ImagePlus aria-hidden="true" /> {coach.custom ? "Change photo, name or voice" : "Use my photo or pick a coach"}</Button>
        </CoachCustomizer>
      </div>
      {voiceEnabled && (
        <button type="button" role="switch" aria-checked={speaks} onClick={toggleSpeaks}
          className="flex min-h-11 cursor-pointer items-center justify-between gap-4 border-t border-border pt-4 text-left text-sm">
          <span><span className="block font-semibold">Coach speaks automatically</span><span className="text-muted-foreground">Reads each step of the lesson aloud</span></span>
          <span aria-hidden="true" className={cn("relative h-7 w-12 shrink-0 rounded-full border transition-colors duration-200", speaks ? "border-emerald bg-brand-green" : "border-muted-foreground bg-surface-2")}>
            <span className={cn("absolute left-0.5 top-0.5 size-[1.375rem] rounded-full bg-foreground transition-transform duration-200", speaks && "translate-x-5")} />
          </span>
        </button>
      )}
    </section>
  );
}
