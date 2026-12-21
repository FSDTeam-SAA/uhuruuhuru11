"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** A 50 ms silent WAV, created in the click handler so iOS Safari allows later playback. */
function silentClip() {
  const samples = 400;
  const buffer = new ArrayBuffer(44 + samples);
  const view = new DataView(buffer);
  const text = (offset: number, value: string) => [...value].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)));
  text(0, "RIFF"); view.setUint32(4, 36 + samples, true); text(8, "WAVE"); text(12, "fmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true); view.setUint32(28, 8000, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true);
  text(36, "data"); view.setUint32(40, samples, true);
  for (let i = 0; i < samples; i += 1) view.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
}

/** `messageId` is the saved message's id, or the cue id for a scripted coach line. */
export type AudioStatus = { messageId: string; state: "loading" | "playing" | "failed" | "blocked" } | null;

/** A saved coach message (by id), or a scripted line (by cue id, with its text so a changed line gets a new URL). */
export type AudioTarget = string | { cueId: string; text: string };

/** A short stable fingerprint, only used to version a URL so a changed line or voice is never served from cache. */
function fingerprint(value: string) {
  let hash = 5381;
  for (const char of value) hash = ((hash << 5) + hash + char.charCodeAt(0)) | 0;
  return (hash >>> 0).toString(36);
}

/**
 * Plays coach replies through one reusable <audio> element whose source is the speech URL itself, so sound
 * starts with the first bytes instead of after the whole file, and the browser caches scripted lines.
 * Audio is made per message on the server, so a failed playback can always be retried without re-asking the AI.
 * `voiceKey` changes when the student's coach voice does, so cached lines are never in the wrong voice.
 */
export function useCoachAudio(sessionId: string, voiceKey = "") {
  const element = useRef<HTMLAudioElement | null>(null);
  const playing = useRef(false);
  const [status, setStatus] = useState<AudioStatus>(null);

  const speechUrl = useCallback((target: AudioTarget) => {
    const base = `/api/lessons/sessions/${sessionId}/speech`;
    return typeof target === "string"
      ? `${base}?messageId=${encodeURIComponent(target)}`
      : `${base}?cue=${encodeURIComponent(target.cueId)}&v=${fingerprint(`${voiceKey}|${target.text}`)}`;
  }, [sessionId, voiceKey]);

  useEffect(() => () => {
    element.current?.pause();
  }, []);

  const audio = useCallback(() => {
    element.current ??= new Audio();
    return element.current;
  }, []);

  /** Call synchronously inside a tap/click handler before any await. */
  const unlock = useCallback(() => {
    const player = audio();
    if (playing.current || !player.paused) return;
    const clip = silentClip();
    player.src = clip;
    void player.play().catch(() => undefined).finally(() => URL.revokeObjectURL(clip));
  }, [audio]);

  const stop = useCallback(() => {
    const player = audio();
    player.pause();
    playing.current = false;
    setStatus(null);
  }, [audio]);

  /** Warms the browser cache with a line the student is likely to hear next (a low-priority request). */
  const prefetch = useCallback((target: AudioTarget) => {
    void fetch(speechUrl(target), { priority: "low" } as RequestInit).catch(() => undefined);
  }, [speechUrl]);

  const play = useCallback(async (target: AudioTarget) => {
    const messageId = typeof target === "string" ? target : target.cueId;
    const player = audio();
    player.pause();
    playing.current = true;
    setStatus({ messageId, state: "loading" });
    player.onplaying = () => setStatus({ messageId, state: "playing" });
    player.onended = () => { playing.current = false; setStatus(null); };
    player.onerror = () => { playing.current = false; setStatus({ messageId, state: "failed" }); };
    player.src = speechUrl(target);
    try {
      await player.play();
    } catch (error) {
      // A pause or a newer request interrupts this one on purpose; only real failures are reported.
      if (error instanceof DOMException && error.name === "AbortError") return;
      playing.current = false;
      setStatus({ messageId, state: error instanceof DOMException && error.name === "NotAllowedError" ? "blocked" : "failed" });
    }
  }, [audio, speechUrl]);

  /** Resumes a reply the browser refused to autoplay; must be called from a tap. */
  const resume = useCallback(async () => {
    if (!status) return;
    try {
      await audio().play();
      setStatus({ messageId: status.messageId, state: "playing" });
    } catch {
      setStatus({ messageId: status.messageId, state: "failed" });
    }
  }, [audio, status]);

  return { status, play, stop, unlock, resume, prefetch };
}
