"use client";

import Image from "next/image";
import { Pause, Play, RotateCcw, SkipForward, TriangleAlert } from "lucide-react";
import { useEffect, useEffectEvent, useReducer, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { beatDuration, type ScenarioMedia, type StoryBeat } from "../scenarios";

const tick = 100;

const emphasisTint: Record<StoryBeat["emphasis"], string> = {
  calm: "from-black/0",
  tension: "from-warning/20",
  danger: "from-danger/30",
  safe: "from-emerald/25",
};

type PlayerProps = {
  media: ScenarioMedia;
  /** Badge shown on the media, e.g. "Scenario" or "Safer response". */
  label: string;
  tone?: "scenario" | "safer";
  autoPlay?: boolean;
  allowSkip?: boolean;
  onFinished: () => void;
  /** Rendered over the final frame once playback ends (e.g. the decision prompt). */
  endOverlay?: ReactNode;
};

export function ScenarioPlayer(props: PlayerProps) {
  return props.media.kind === "video" ? <VideoPlayer {...props} media={props.media} /> : <StoryboardPlayer {...props} media={props.media} />;
}

function MediaFrame({ label, tone, children }: { label: string; tone: "scenario" | "safer"; children: ReactNode }) {
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-gold/40 bg-black shadow-2xl shadow-black/60">
      {children}
      <span className={cn(
        "pointer-events-none absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-semibold tracking-wide backdrop-blur-md",
        tone === "safer" ? "bg-emerald/20 text-emerald ring-1 ring-emerald/40" : "bg-black/50 text-gold ring-1 ring-gold/40",
      )}>{label}</span>
    </div>
  );
}

function LoadFailure({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="absolute inset-0 z-20 grid place-items-center bg-background/90 p-6 text-center">
      <div className="grid max-w-sm justify-items-center gap-3">
        <TriangleAlert aria-hidden="true" className="size-7 text-warning" />
        <p className="font-semibold">The scenario media couldn&apos;t load.</p>
        <p className="text-sm text-muted-foreground">Check your connection, then try again. Your progress is saved.</p>
        <Button onClick={onRetry} className="min-h-11"><RotateCcw aria-hidden="true" /> Retry</Button>
      </div>
    </div>
  );
}

type Playback = { index: number; elapsed: number; finished: boolean; playing: boolean };
type PlaybackAction = { type: "tick" | "restart" | "skip" | "play" | "pause" | "next" };

function advance(state: Playback, action: PlaybackAction, beats: StoryBeat[]): Playback {
  switch (action.type) {
    case "play":
      return { ...state, playing: !state.finished };
    case "pause":
      return { ...state, playing: false };
    case "restart":
      return { index: 0, elapsed: 0, finished: false, playing: true };
    case "skip":
      return { index: beats.length - 1, elapsed: beatDuration(beats.at(-1)!), finished: true, playing: false };
    case "next":
      // A tap moves on to the next moment (like a story); on the last one it finishes the scene.
      if (state.finished) return state;
      return state.index === beats.length - 1
        ? { ...state, elapsed: beatDuration(beats[state.index]), finished: true, playing: false }
        : { ...state, index: state.index + 1, elapsed: 0, playing: true };
    case "tick": {
      if (!state.playing || state.finished) return state;
      const elapsed = state.elapsed + tick;
      if (elapsed < beatDuration(beats[state.index])) return { ...state, elapsed };
      if (state.index === beats.length - 1) return { ...state, elapsed, finished: true, playing: false };
      return { ...state, index: state.index + 1, elapsed: 0 };
    }
  }
}

function StoryboardPlayer({ media, label, tone = "scenario", autoPlay = false, allowSkip = false, onFinished, endOverlay }: PlayerProps & { media: Extract<ScenarioMedia, { kind: "storyboard" }> }) {
  const [{ index, elapsed, finished, playing }, dispatch] = useReducer(
    (state: Playback, action: PlaybackAction) => advance(state, action, media.beats),
    { index: 0, elapsed: 0, finished: false, playing: autoPlay },
  );
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const notifyFinished = useEffectEvent(onFinished);

  const beat = media.beats[index];

  useEffect(() => {
    if (!playing || failed) return;
    const timer = window.setInterval(() => dispatch({ type: "tick" }), tick);
    return () => window.clearInterval(timer);
  }, [playing, failed]);

  useEffect(() => {
    if (finished) notifyFinished();
  }, [finished]);

  const restart = () => dispatch({ type: "restart" });
  const skip = () => dispatch({ type: "skip" });
  const next = () => dispatch({ type: "next" });
  const setPlaying = (value: boolean) => dispatch({ type: value ? "play" : "pause" });

  const source = beat.image ?? media.poster;

  return (
    <div className="grid gap-3">
      <MediaFrame label={label} tone={tone}>
        <div
          className="drive-camera absolute inset-0"
          style={{ transform: `scale(${beat.focus.zoom})`, transformOrigin: `${beat.focus.x}% ${beat.focus.y}%` }}
        >
          <Image
            key={`${source}-${attempt}`}
            src={source}
            alt={media.alt}
            fill
            priority
            sizes="(min-width: 1024px) 66vw, 100vw"
            className="drive-rise object-cover"
            onError={() => setFailed(true)}
          />
        </div>
        <div className={cn("pointer-events-none absolute inset-0 bg-gradient-to-t to-transparent transition-colors duration-700", emphasisTint[beat.emphasis])} />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-4 pb-4 pt-16 sm:px-6 sm:pb-6">
          <p key={beat.id} aria-live="polite" className="drive-rise max-w-3xl text-base font-medium leading-snug text-white sm:text-xl">
            {beat.caption}
          </p>
        </div>
        <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-black/50 px-3 py-1 text-xs text-white/85 backdrop-blur-md">
          {index + 1} / {media.beats.length}
        </span>
        {!finished && !failed && (
          <button type="button" onClick={next} aria-label="Next moment"
            className="absolute inset-0 z-10 cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ring" />
        )}
        {!finished && !failed && index === 0 && (
          <span aria-hidden="true" className="pointer-events-none absolute right-3 top-12 z-10 animate-pulse rounded-full bg-black/60 px-3 py-1 text-xs text-white/90 backdrop-blur-md motion-reduce:animate-none">
            Tap to continue
          </span>
        )}
        {finished && endOverlay}
        {failed && <LoadFailure onRetry={() => { setFailed(false); setAttempt((value) => value + 1); }} />}
      </MediaFrame>

      <div className="flex items-center gap-2 sm:gap-3">
        {finished ? (
          <Button variant="outline" size="icon" className="size-11 shrink-0 rounded-full" onClick={restart} aria-label="Replay from the start">
            <RotateCcw aria-hidden="true" />
          </Button>
        ) : (
          <Button size="icon" className="size-11 shrink-0 rounded-full" onClick={() => setPlaying(!playing)} aria-label={playing ? "Pause" : "Play"}>
            {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" className="translate-x-px" />}
          </Button>
        )}
        <div className="flex flex-1 gap-1" role="progressbar" aria-label="Playback progress" aria-valuemin={0} aria-valuemax={media.beats.length} aria-valuenow={finished ? media.beats.length : index}>
          {media.beats.map((item, position) => {
            const fill = position < index || finished ? 100 : position === index ? Math.min(100, (elapsed / beatDuration(item)) * 100) : 0;
            return (
              <span key={item.id} className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                <span className={cn("block h-full rounded-full", tone === "safer" ? "bg-emerald" : "bg-gold")} style={{ width: `${fill}%` }} />
              </span>
            );
          })}
        </div>
        {!finished && !playing && index === 0 && elapsed === 0 ? null : !finished && (
          <Button variant="ghost" size="icon" className="size-11 shrink-0 rounded-full" onClick={restart} aria-label="Restart">
            <RotateCcw aria-hidden="true" />
          </Button>
        )}
        {allowSkip && !finished && (
          <Button variant="ghost" className="min-h-11 shrink-0" onClick={skip}>
            Skip <SkipForward aria-hidden="true" />
          </Button>
        )}
      </div>
    </div>
  );
}

function VideoPlayer({ media, label, tone = "scenario", autoPlay = false, onFinished, endOverlay }: PlayerProps & { media: Extract<ScenarioMedia, { kind: "video" }> }) {
  const [finished, setFinished] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  return (
    <MediaFrame label={label} tone={tone}>
      <video
        key={attempt}
        className="absolute inset-0 size-full object-cover"
        src={media.src}
        poster={media.poster}
        aria-label={media.alt}
        controls
        playsInline
        muted={autoPlay}
        autoPlay={autoPlay}
        onEnded={() => { setFinished(true); onFinished(); }}
        onPlay={() => setFinished(false)}
        onError={() => setFailed(true)}
      >
        {media.captionsSrc && <track kind="captions" src={media.captionsSrc} srcLang="en" label="English" default />}
      </video>
      {finished && endOverlay}
      {failed && <LoadFailure onRetry={() => { setFailed(false); setAttempt((value) => value + 1); }} />}
    </MediaFrame>
  );
}
