"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export const maxRecordingSeconds = 60;
const preferredTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

export type RecorderState = "idle" | "requesting" | "recording" | "unsupported" | "denied" | "error";

/**
 * Tap-to-talk recorder. The microphone is requested only when the student taps, and every track
 * is stopped as soon as recording ends or the component unmounts.
 */
export function useVoiceRecorder(onRecorded: (audio: Blob) => void) {
  const [state, setState] = useState<RecorderState>("idle");
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<number | null>(null);
  const cancelled = useRef(false);
  const deliver = useRef(onRecorded);
  useEffect(() => { deliver.current = onRecorded; }, [onRecorded]);

  const cleanup = useCallback(() => {
    if (timer.current) window.clearInterval(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    recorder.current = null;
  }, []);

  useEffect(() => () => {
    cancelled.current = true;
    if (recorder.current?.state === "recording") recorder.current.stop();
    cleanup();
  }, [cleanup]);

  const stop = useCallback(() => {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }, []);

  const cancel = useCallback(() => {
    cancelled.current = true;
    stop();
    cleanup();
    setState("idle");
  }, [cleanup, stop]);

  const start = useCallback(async () => {
    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setState("unsupported");
      return;
    }
    setState("requesting");
    cancelled.current = false;
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false });
      if (cancelled.current) { media.getTracks().forEach((track) => track.stop()); return; }
      stream.current = media;
      const mimeType = preferredTypes.find((type) => MediaRecorder.isTypeSupported(type));
      const active = new MediaRecorder(media, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      active.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      active.onstop = () => {
        const type = (active.mimeType || mimeType || "audio/webm").split(";")[0];
        cleanup();
        setSeconds(0);
        if (cancelled.current) return;
        setState("idle");
        deliver.current(new Blob(chunks, { type }));
      };
      active.onerror = () => { cleanup(); setState("error"); };
      recorder.current = active;
      active.start();
      setSeconds(0);
      setState("recording");
      let counted = 0;
      timer.current = window.setInterval(() => {
        counted += 1;
        setSeconds(counted);
        if (counted >= maxRecordingSeconds) stop();
      }, 1000);
    } catch (error) {
      cleanup();
      setState(error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError") ? "denied"
        : error instanceof DOMException && error.name === "NotFoundError" ? "unsupported" : "error");
    }
  }, [cleanup, stop]);

  const reset = useCallback(() => setState("idle"), []);

  return { state, seconds, start, stop, cancel, reset };
}
