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

export type AudioStatus = { messageId: string; state: "loading" | "playing" | "failed" | "blocked" } | null;

/**
 * Plays coach replies through one reusable <audio> element. Audio is fetched per message from the
 * server (text-to-speech), so a failed playback can always be retried without re-asking the AI.
 */
export function useCoachAudio(sessionId: string) {
  const element = useRef<HTMLAudioElement | null>(null);
  const objectUrl = useRef<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const [status, setStatus] = useState<AudioStatus>(null);

  const release = useCallback(() => {
    request.current?.abort();
    request.current = null;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
  }, []);

  useEffect(() => () => {
    element.current?.pause();
    release();
  }, [release]);

  const audio = useCallback(() => {
    element.current ??= new Audio();
    return element.current;
  }, []);

  /** Call synchronously inside a tap/click handler before any await. */
  const unlock = useCallback(() => {
    const player = audio();
    if (objectUrl.current || !player.paused) return;
    const clip = silentClip();
    player.src = clip;
    void player.play().catch(() => undefined).finally(() => URL.revokeObjectURL(clip));
  }, [audio]);

  const stop = useCallback(() => {
    audio().pause();
    release();
    setStatus(null);
  }, [audio, release]);

  const play = useCallback(async (messageId: string) => {
    const player = audio();
    player.pause();
    release();
    const controller = new AbortController();
    request.current = controller;
    setStatus({ messageId, state: "loading" });
    try {
      const response = await fetch(`/api/lessons/sessions/${sessionId}/speech`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId }), signal: controller.signal, cache: "no-store",
      });
      if (!response.ok || !(response.headers.get("content-type") ?? "").startsWith("audio/")) throw new Error("audio");
      const url = URL.createObjectURL(await response.blob());
      if (controller.signal.aborted) { URL.revokeObjectURL(url); return; }
      objectUrl.current = url;
      player.src = url;
      player.onended = () => setStatus(null);
      player.onerror = () => setStatus({ messageId, state: "failed" });
      try {
        await player.play();
        setStatus({ messageId, state: "playing" });
      } catch {
        setStatus({ messageId, state: "blocked" });
      }
    } catch {
      if (!controller.signal.aborted) setStatus({ messageId, state: "failed" });
    }
  }, [audio, release, sessionId]);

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

  return { status, play, stop, unlock, resume };
}
