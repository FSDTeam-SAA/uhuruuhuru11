"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import {
  liveContextResponseSchema, liveStartResponseSchema, liveTurnResponseSchema,
  lessonRequest, LessonRequestError, postJson, type SessionSnapshot,
} from "../contracts";

export type CallPhase = "idle" | "connecting" | "live";
export type CallActivity = "listening" | "thinking" | "speaking";
export type CallStatus = {
  phase: CallPhase;
  activity: CallActivity;
  muted: boolean;
  secondsLeft: number;
  /** Shown to the student when a call could not start or ended unexpectedly. */
  message: string | null;
  /** The browser refused to autoplay the coach's voice; a tap resumes it. */
  audioBlocked: boolean;
};

const idle: CallStatus = { phase: "idle", activity: "listening", muted: false, secondsLeft: 0, message: null, audioBlocked: false };
/** How long a coach reply waits for the student's own transcript so the conversation stays in order. */
const orderingWaitMs = 4000;
/** A brief network blip should not end the call. */
const disconnectGraceMs = 8000;
/** Networks that block WebRTC (some school and office firewalls) never connect; say so instead of spinning. */
const connectTimeoutMs = 15_000;

const transcriptEvent = z.object({ item_id: z.string(), transcript: z.string() });
const eventType = z.object({ type: z.string() }).loose();

type Call = {
  pc: RTCPeerConnection;
  channel: RTCDataChannel;
  microphone: MediaStream;
  audio: HTMLAudioElement;
  lease?: string;
  expiresAt?: number;
  timer?: number;
  disconnectTimer?: number;
  connectTimer?: number;
  /** Resolves when the student's latest spoken turn has been transcribed. */
  studentPending?: { promise: Promise<void>; resolve: () => void };
  saves: Promise<void>;
};

type Options = {
  sessionId: string;
  onSession: (session: SessionSnapshot) => void;
  /** Called for errors that mean the whole lesson session is no longer usable (signed out, restarted). */
  onAuthError: (error: LessonRequestError) => void;
};

function startMessage(error: unknown) {
  if (error instanceof DOMException && ["NotAllowedError", "SecurityError"].includes(error.name)) {
    return "Microphone access was blocked. Allow the microphone in your browser's site settings, then try again.";
  }
  if (error instanceof DOMException && ["NotFoundError", "NotReadableError", "OverconstrainedError"].includes(error.name)) {
    return "No microphone is available. Check your device, or use the microphone button or type instead.";
  }
  return error instanceof Error ? error.message : "We couldn't start the live call. Try again, or use the microphone button.";
}

/**
 * A live two-way voice call with the coach over WebRTC. The microphone is requested only when the
 * student starts a call; every track, connection and server lease is released when it ends, the
 * page is hidden or the component unmounts. Finished turns are saved through the server.
 */
export function useRealtimeCall({ sessionId, onSession, onAuthError }: Options) {
  const [status, setStatus] = useState<CallStatus>(idle);
  const current = useRef<Call | null>(null);
  const latest = useRef({ onSession, onAuthError });
  useEffect(() => { latest.current = { onSession, onAuthError }; }, [onSession, onAuthError]);

  const release = useCallback((call: Call) => {
    window.clearInterval(call.timer);
    window.clearTimeout(call.disconnectTimer);
    window.clearTimeout(call.connectTimer);
    call.microphone.getTracks().forEach((track) => track.stop());
    call.channel.close();
    call.pc.close();
    call.audio.pause();
    call.audio.srcObject = null;
    call.studentPending?.resolve();
    if (call.lease) {
      // keepalive lets the request finish while the page is closing.
      void fetch(`/api/lessons/sessions/${sessionId}/live`, {
        method: "DELETE", keepalive: true, headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lease: call.lease }),
      }).catch(() => undefined);
    }
  }, [sessionId]);

  const end = useCallback((message: string | null = null) => {
    const call = current.current;
    current.current = null;
    if (call) release(call);
    setStatus({ ...idle, message });
  }, [release]);

  useEffect(() => {
    function exit() {
      const call = current.current;
      current.current = null;
      if (call) release(call);
    }
    window.addEventListener("pagehide", exit);
    return () => {
      window.removeEventListener("pagehide", exit);
      exit();
    };
  }, [release]);

  const saveTurn = useCallback((call: Call, role: "student" | "coach", itemId: string, text: string) => {
    const lease = call.lease;
    if (!lease || !text.trim()) return;
    // Saves run one at a time so the stored conversation keeps the order it was spoken in.
    call.saves = call.saves.then(async () => {
      if (role === "coach" && call.studentPending) {
        await Promise.race([call.studentPending.promise, new Promise((resolve) => window.setTimeout(resolve, orderingWaitMs))]);
      }
      try {
        const result = await lessonRequest(`/api/lessons/sessions/${sessionId}/live/turns`, liveTurnResponseSchema,
          postJson({ lease, itemId, role, text: text.trim() }));
        if (current.current === call || current.current === null) latest.current.onSession(result.session);
      } catch (failure) {
        if (failure instanceof LessonRequestError && (failure.status === 401 || failure.code === "not-enrolled" || failure.code === "session-not-found" || failure.code === "session-restarted")) {
          latest.current.onAuthError(failure);
        }
        // Other failures (a turn arriving after the call ended) only lose that one line of history.
      }
    });
  }, [sessionId]);

  const handleEvent = useCallback((call: Call, raw: string) => {
    let data: unknown;
    try { data = JSON.parse(raw); } catch { return; }
    const base = eventType.safeParse(data);
    if (!base.success) return;
    switch (base.data.type) {
      case "input_audio_buffer.speech_started":
        if (!call.studentPending) {
          let resolve = () => undefined as void;
          const promise = new Promise<void>((done) => { resolve = done; });
          call.studentPending = { promise, resolve };
        }
        setStatus((value) => ({ ...value, activity: "listening" }));
        break;
      case "response.created":
        setStatus((value) => ({ ...value, activity: "thinking" }));
        break;
      case "output_audio_buffer.started":
        setStatus((value) => ({ ...value, activity: "speaking" }));
        break;
      case "output_audio_buffer.stopped":
      case "output_audio_buffer.cleared":
        setStatus((value) => ({ ...value, activity: "listening" }));
        break;
      case "conversation.item.input_audio_transcription.completed": {
        const parsed = transcriptEvent.safeParse(data);
        call.studentPending?.resolve();
        call.studentPending = undefined;
        if (parsed.success) saveTurn(call, "student", parsed.data.item_id, parsed.data.transcript);
        break;
      }
      case "conversation.item.input_audio_transcription.failed":
        call.studentPending?.resolve();
        call.studentPending = undefined;
        break;
      case "response.output_audio_transcript.done": {
        const parsed = transcriptEvent.safeParse(data);
        if (parsed.success) saveTurn(call, "coach", parsed.data.item_id, parsed.data.transcript);
        break;
      }
      case "error":
        console.warn("Live coach error", z.object({ error: z.object({ code: z.string().nullish(), type: z.string().nullish() }) }).safeParse(data).data?.error ?? null);
        setStatus((value) => ({ ...value, message: "The coach had a problem. If it keeps happening, end the call and try again." }));
        break;
      default:
        break;
    }
  }, [saveTurn]);

  const start = useCallback(async () => {
    if (current.current) return;
    if (typeof RTCPeerConnection === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setStatus({ ...idle, message: "Live voice isn't supported in this browser. Use the microphone button or type instead." });
      return;
    }
    setStatus({ ...idle, phase: "connecting" });
    let call: Call | undefined;
    try {
      const microphone = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false,
      });
      const pc = new RTCPeerConnection();
      const audio = new Audio();
      audio.autoplay = true;
      const channel = pc.createDataChannel("oai-events");
      call = { pc, channel, microphone, audio, saves: Promise.resolve() };
      const active = call;
      current.current = active;
      active.connectTimer = window.setTimeout(() => {
        if (current.current === active && active.channel.readyState !== "open") {
          end("The live call couldn't connect. Your network may block live audio; use the microphone button or type instead.");
        }
      }, connectTimeoutMs);

      pc.ontrack = (event) => {
        audio.srcObject = event.streams[0];
        void audio.play().catch(() => setStatus((value) => ({ ...value, audioBlocked: true })));
      };
      microphone.getAudioTracks().forEach((track) => pc.addTrack(track, microphone));
      channel.onmessage = (event: MessageEvent<unknown>) => {
        if (typeof event.data === "string" && current.current === active) handleEvent(active, event.data);
      };
      pc.onconnectionstatechange = () => {
        if (current.current !== active) return;
        window.clearTimeout(active.disconnectTimer);
        if (pc.connectionState === "failed") end("The connection was lost. You can start the call again.");
        else if (pc.connectionState === "disconnected") {
          active.disconnectTimer = window.setTimeout(() => {
            if (current.current === active) end("The connection was lost. You can start the call again.");
          }, disconnectGraceMs);
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const ticket = await lessonRequest(`/api/lessons/sessions/${sessionId}/live`, liveStartResponseSchema, postJson({ sdp: offer.sdp }));
      active.lease = ticket.lease;
      active.expiresAt = ticket.expiresAt;
      if (current.current !== active) {
        release(active);
        return;
      }
      await pc.setRemoteDescription({ type: "answer", sdp: ticket.sdp });
      channel.onopen = () => {
        if (current.current !== active) return;
        window.clearTimeout(active.connectTimer);
        // Asks the coach to open the conversation, as the instructions describe.
        channel.send(JSON.stringify({ type: "response.create" }));
        setStatus((value) => ({ ...value, phase: "live", activity: "thinking" }));
      };
      active.timer = window.setInterval(() => {
        const left = Math.max(0, Math.round(((active.expiresAt ?? 0) - Date.now()) / 1000));
        setStatus((value) => ({ ...value, secondsLeft: left }));
        if (left <= 0) end("The live call time is up. You can start another call.");
      }, 1000);
      setStatus((value) => ({ ...value, secondsLeft: Math.round((ticket.expiresAt - Date.now()) / 1000) }));
    } catch (failure) {
      if (call && current.current === call) {
        current.current = null;
        release(call);
      } else if (call) {
        release(call);
      }
      if (failure instanceof LessonRequestError && (failure.status === 401 || failure.code === "not-enrolled" || failure.code === "session-not-found" || failure.code === "session-restarted")) {
        latest.current.onAuthError(failure);
      }
      setStatus({ ...idle, message: startMessage(failure) });
    }
  }, [end, handleEvent, release, sessionId]);

  const toggleMute = useCallback(() => {
    const call = current.current;
    if (!call) return;
    const track = call.microphone.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setStatus((value) => ({ ...value, muted: !track.enabled }));
  }, []);

  const resumeAudio = useCallback(async () => {
    try {
      await current.current?.audio.play();
      setStatus((value) => ({ ...value, audioBlocked: false }));
    } catch {
      setStatus((value) => ({ ...value, message: "Your browser blocked the coach's voice. Tap the button again." }));
    }
  }, []);

  /** Gives the open call fresh instructions after the lesson moves to another step. */
  const refreshContext = useCallback(async () => {
    const call = current.current;
    if (!call?.lease || call.channel.readyState !== "open") return;
    try {
      const { instructions } = await lessonRequest(`/api/lessons/sessions/${sessionId}/live/context`, liveContextResponseSchema, postJson({ lease: call.lease }));
      if (current.current === call && call.channel.readyState === "open") {
        call.channel.send(JSON.stringify({ type: "session.update", session: { type: "realtime", instructions } }));
      }
    } catch {
      // The call keeps its earlier instructions; they stay accurate for the approved lesson content.
    }
  }, [sessionId]);

  return { status, start, end, toggleMute, resumeAudio, refreshContext };
}
