"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import {
  liveContextResponseSchema, livePhotoResponseSchema, liveStartResponseSchema, liveTurnResponseSchema,
  lessonRequest, LessonRequestError, photoMarker, postJson, type SessionSnapshot,
} from "../contracts";
import { avatarDelayMs, connectAvatar, type AvatarStatus, type LiveAvatar } from "./live-avatar";

export type CallPhase = "idle" | "connecting" | "live";
/** "hearing" means the student is talking right now; "listening" means the coach is waiting for them. */
export type CallActivity = "listening" | "hearing" | "thinking" | "speaking";
export type CallStatus = {
  phase: CallPhase;
  activity: CallActivity;
  muted: boolean;
  secondsLeft: number;
  /** Shown to the student when a call could not start or ended unexpectedly. */
  message: string | null;
  /** The browser refused to autoplay the coach's voice; a tap resumes it. */
  audioBlocked: boolean;
  /** Whether the coach is shown as live video; anything but "live" means the still picture and the plain voice. */
  avatar: AvatarStatus;
  /** The coach's live video, for the page to place. Set only while it is live. */
  video: HTMLVideoElement | null;
};

/** A spoken turn shown as a live caption until the server has saved it into the conversation. */
export type LiveTurn = {
  id: string;
  role: "student" | "coach";
  text: string;
  /** Nothing to show yet: the student's words are being transcribed or the coach is about to speak. */
  pending: boolean;
};

const idle: CallStatus = { phase: "idle", activity: "listening", muted: false, secondsLeft: 0, message: null, audioBlocked: false, avatar: "off", video: null };
/** A student turn whose transcript never arrives must not hold back the rest of the conversation. */
const transcriptWaitMs = 8000;
/**
 * The coach's transcript arrives seconds before the voice finishes. Captions are revealed at about
 * the voice's speaking rate so the text follows what the student hears, as in a phone-style call.
 */
const captionCharsPerSecond = 17;
const captionTickMs = 150;
/** A brief network blip should not end the call. */
const disconnectGraceMs = 8000;
/** Networks that block WebRTC (some school and office firewalls) never connect; say so instead of spinning. */
const connectTimeoutMs = 15_000;
/** The server answers in a few seconds; without a limit a stalled request would show "Connecting" for good. */
const ticketTimeoutMs = 30_000;
/** After a phone call or Siri, how long the phone gets to hand the microphone back. */
const microphoneReturnMs = 4000;
/** How long the coach waits for its video before speaking first; after this it starts by voice. */
const avatarWaitMs = 8000;

const conversationItem = z.object({
  id: z.string(), type: z.string(), role: z.string().optional(),
  content: z.array(z.object({ type: z.string(), text: z.string().nullish() }).loose()).nullish(),
});
const itemAddedEvent = z.object({ item: conversationItem });
const responseItemEvent = z.object({ response_id: z.string(), item: conversationItem });
const deltaEvent = z.object({ item_id: z.string(), delta: z.string() });
const transcriptEvent = z.object({ item_id: z.string(), transcript: z.string() });
const itemEvent = z.object({ item_id: z.string() });
const audioBufferEvent = z.object({ response_id: z.string() });
const responseDoneEvent = z.object({ response: z.object({ id: z.string(), status: z.string() }) });
const errorEvent = z.object({ error: z.object({ code: z.string().nullish(), type: z.string().nullish(), message: z.string().nullish() }) });
const eventType = z.object({ type: z.string() }).loose();

/** Provider errors that only mean a cancel or truncate arrived late; the call carries on normally. */
const harmlessErrors = new Set(["response_cancel_not_active", "conversation_already_has_active_response"]);

type Turn = {
  itemId: string;
  role: "student" | "coach";
  text: string;
  /** The full transcript has arrived (student: or transcription failed). */
  textDone: boolean;
  addedAt: number;
  /** Coach only: which response produced it, so audio events can be matched to it. */
  responseId?: string;
  /** Coach only: whether the student has heard it, is hearing it, or it was cut off. */
  audio: "waiting" | "playing" | "ended" | "cut" | "silent";
  audioStartedAt?: number;
  /** Coach only: what the student actually heard before interrupting. */
  heard?: string;
  /** Handed to the save queue. */
  queued: boolean;
  /** Saved (now part of the session) or dropped; no longer shown as a caption. */
  settled: boolean;
};

type Call = {
  pc: RTCPeerConnection;
  channel: RTCDataChannel;
  microphone?: MediaStream;
  audio: HTMLAudioElement;
  /** Only when the coach can be animated. */
  stage?: { context: AudioContext; video: HTMLVideoElement };
  avatar?: LiveAvatar;
  /** Keeps the phone from locking itself during a hands-free conversation. */
  wakeLock?: WakeLockSentinel;
  /** Restarts whatever the phone paused while the page was in the background. */
  wake?: () => void;
  /** The server no longer knows this call, for example because another one replaced it. */
  lost?: () => void;
  /** The current reply is heard through the animated coach, not directly. */
  viaAvatar: boolean;
  lease?: string;
  expiresAt?: number;
  ended: boolean;
  timer?: number;
  captionTimer?: number;
  flushTimer?: number;
  disconnectTimer?: number;
  connectTimer?: number;
  microphoneTimer?: number;
  /** Turns in the provider's conversation order, which is the order they were spoken. */
  turns: Turn[];
  saves: Promise<void>;
};

type Options = {
  sessionId: string;
  /** The coach has an animated version to show during the call. */
  animated: boolean;
  onSession: (session: SessionSnapshot) => void;
  /** Called for errors that mean the whole lesson session is no longer usable (signed out, restarted). */
  onAuthError: (error: LessonRequestError) => void;
};

const fatalError = (failure: unknown): failure is LessonRequestError => failure instanceof LessonRequestError
  && (failure.status === 401 || ["not-enrolled", "session-not-found", "session-restarted"].includes(failure.code ?? ""));

function startMessage(error: unknown) {
  if (error instanceof DOMException && ["NotAllowedError", "SecurityError"].includes(error.name)) {
    return "Microphone access was blocked. Allow the microphone in your browser's site settings, then try again.";
  }
  if (error instanceof DOMException && ["NotFoundError", "NotReadableError", "OverconstrainedError"].includes(error.name)) {
    return "No microphone is available. Check your device, or use the microphone button or type instead.";
  }
  return error instanceof Error ? error.message : "We couldn't start the live call. Try again, or use the microphone button.";
}

/** Shortens text to whole words, so a cut-off caption never ends in half a word. */
function wholeWords(text: string, chars: number) {
  if (chars >= text.length) return text;
  const cut = text.slice(0, Math.max(0, Math.floor(chars)));
  const space = cut.lastIndexOf(" ");
  return (space > 0 ? cut.slice(0, space) : cut).trimEnd();
}

function spokenSoFar(turn: Turn, now: number) {
  return wholeWords(turn.text, ((now - (turn.audioStartedAt ?? now)) / 1000) * captionCharsPerSecond);
}

/** What the student has heard (coach) or said (student) up to now. */
function visibleText(turn: Turn, now: number) {
  if (turn.role === "student") return turn.text.trim();
  switch (turn.audio) {
    case "playing": return spokenSoFar(turn, now);
    case "ended": return turn.text.trim();
    case "cut": return turn.heard ? `${turn.heard}…` : "";
    default: return "";
  }
}

/** The student interrupted (or hung up): keep only the words they heard. */
function cutOff(turn: Turn, now: number) {
  turn.heard = spokenSoFar(turn, now);
  turn.audio = "cut";
}

function isFinal(turn: Turn, now: number) {
  if (turn.role === "student") return turn.textDone || now - turn.addedAt > transcriptWaitMs;
  return turn.audio === "cut" || turn.audio === "silent" || (turn.audio === "ended" && turn.textDone);
}

/**
 * A live two-way voice call with the coach over WebRTC. The microphone is requested only when the
 * student starts a call; every track, connection and server lease is released when it ends, the
 * page is hidden or the component unmounts. Each turn is shown as a live caption while it is
 * spoken and then saved through the server, strictly in the order it was spoken.
 */
export function useRealtimeCall({ sessionId, animated, onSession, onAuthError }: Options) {
  const [status, setStatus] = useState<CallStatus>(idle);
  const [turns, setTurns] = useState<LiveTurn[]>([]);
  const current = useRef<Call | null>(null);
  /** The call whose captions are on screen; an ended call keeps them until its last turn is saved. */
  const shown = useRef<Call | null>(null);
  const latest = useRef({ onSession, onAuthError });
  useEffect(() => { latest.current = { onSession, onAuthError }; }, [onSession, onAuthError]);

  const publish = useCallback((call: Call) => {
    if (shown.current !== call) return;
    const now = Date.now();
    setTurns(call.turns.filter((turn) => !turn.settled).map((turn) => {
      const text = visibleText(turn, now);
      return { id: turn.itemId, role: turn.role, text, pending: !text };
    }).filter((turn) => !(turn.pending && turn.role === "student" && call.ended)));
  }, []);

  const save = useCallback((call: Call, turn: Turn, text: string) => {
    const lease = call.lease;
    if (!lease) {
      turn.settled = true;
      return;
    }
    // Saves run one at a time so the stored conversation keeps the order it was spoken in.
    call.saves = call.saves.then(async () => {
      const body = postJson({ lease, itemId: turn.itemId, role: turn.role, text: text.slice(0, 2000) });
      const url = `/api/lessons/sessions/${sessionId}/live/turns`;
      let result: z.infer<typeof liveTurnResponseSchema> | null = null;
      for (let attempt = 0; attempt < 2 && !result; attempt += 1) {
        try {
          result = await lessonRequest(url, liveTurnResponseSchema, body);
        } catch (failure) {
          if (fatalError(failure)) {
            latest.current.onAuthError(failure);
            break;
          }
          if (failure instanceof LessonRequestError && failure.code === "live-call-ended") {
            call.lost?.();
            break;
          }
          // The server stores a turn once per lease and item, so one retry cannot duplicate it.
          if (attempt === 0) await new Promise((resolve) => window.setTimeout(resolve, 800));
        }
      }
      // Swap the caption for the saved message in the same render so the line never flickers.
      turn.settled = true;
      if (result && (current.current === call || current.current === null)) latest.current.onSession(result.session);
      publish(call);
    });
  }, [publish, sessionId]);

  /** Saves every finished turn at the front of the conversation; stops at the first unfinished one. */
  const flush = useCallback((call: Call) => {
    function run() {
      window.clearTimeout(call.flushTimer);
      const now = Date.now();
      for (const turn of call.turns) {
        if (turn.queued) continue;
        if (!isFinal(turn, now)) {
          // A student turn still being transcribed holds later turns back, but only for a while.
          if (turn.role === "student") call.flushTimer = window.setTimeout(run, transcriptWaitMs - (now - turn.addedAt) + 50);
          break;
        }
        turn.queued = true;
        const text = visibleText(turn, now);
        if (text) save(call, turn, text);
        else turn.settled = true;
      }
      publish(call);
    }
    run();
  }, [publish, save]);

  const release = useCallback((call: Call) => {
    window.clearInterval(call.timer);
    window.clearInterval(call.captionTimer);
    window.clearTimeout(call.flushTimer);
    window.clearTimeout(call.disconnectTimer);
    window.clearTimeout(call.connectTimer);
    window.clearTimeout(call.microphoneTimer);
    void call.wakeLock?.release().catch(() => undefined);
    call.microphone?.getTracks().forEach((track) => track.stop());
    call.channel.close();
    call.pc.close();
    call.audio.pause();
    call.audio.srcObject = null;
    call.avatar?.close();
    call.stage?.video.pause();
    void call.stage?.context.close().catch(() => undefined);
    if (call.lease) {
      // keepalive lets the request finish while the page is closing.
      void fetch(`/api/lessons/sessions/${sessionId}/live`, {
        method: "DELETE", keepalive: true, headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lease: call.lease }),
      }).catch(() => undefined);
    }
  }, [sessionId]);

  /** Stops the call and keeps what was said: a reply cut off by hanging up is saved as far as it was heard. */
  const finish = useCallback((call: Call) => {
    if (call.ended) return;
    call.ended = true;
    const now = Date.now();
    for (const turn of call.turns) {
      if (turn.role === "student") turn.textDone = true;
      else if (turn.audio === "playing") cutOff(turn, now);
      else if (turn.audio === "waiting") turn.audio = "silent";
      else if (turn.audio === "ended") turn.textDone = true;
    }
    flush(call);
    // A turn that could not be saved is not left on screen after the call.
    void call.saves.then(() => {
      call.turns.forEach((turn) => { turn.settled = true; });
      publish(call);
    });
    release(call);
  }, [flush, publish, release]);

  const end = useCallback((message: string | null = null) => {
    const call = current.current;
    current.current = null;
    if (call) finish(call);
    setStatus({ ...idle, message });
  }, [finish]);

  useEffect(() => {
    function exit() {
      const call = current.current;
      current.current = null;
      if (call) finish(call);
    }
    function visible() {
      if (document.visibilityState === "visible") current.current?.wake?.();
    }
    window.addEventListener("pagehide", exit);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("pagehide", exit);
      document.removeEventListener("visibilitychange", visible);
      exit();
    };
  }, [finish]);

  const handleEvent = useCallback((call: Call, raw: string) => {
    let data: unknown;
    try { data = JSON.parse(raw); } catch { return; }
    const base = eventType.safeParse(data);
    if (!base.success) return;
    const find = (itemId: string) => call.turns.find((turn) => turn.itemId === itemId);
    const forResponse = (responseId: string) => call.turns.filter((turn) => turn.responseId === responseId);
    const addTurn = (item: z.infer<typeof conversationItem>, responseId?: string) => {
      if (item.type !== "message" || (item.role !== "user" && item.role !== "assistant")) return;
      const existing = find(item.id);
      if (existing) {
        existing.responseId ??= responseId;
        return;
      }
      // A photo the student shared is a finished turn as soon as it is added; spoken turns wait for their transcript.
      const photo = item.content?.some((part) => part.type === "input_image") ?? false;
      const words = item.content?.find((part) => part.type === "input_text")?.text?.trim();
      call.turns.push({
        itemId: item.id, role: item.role === "user" ? "student" : "coach",
        text: photo ? `${photoMarker}${words || "I'm sharing a photo."}` : "", textDone: photo, addedAt: Date.now(),
        responseId, audio: item.role === "user" ? "ended" : "waiting", queued: false, settled: false,
      });
      publish(call);
    };

    switch (base.data.type) {
      case "input_audio_buffer.speech_started":
        // The animated coach runs slightly behind, so it can still be talking after the reply was fully sent.
        call.avatar?.interrupt();
        setStatus((value) => ({ ...value, activity: "hearing" }));
        break;
      case "input_audio_buffer.speech_stopped":
        setStatus((value) => ({ ...value, activity: "thinking" }));
        break;
      case "conversation.item.added": {
        const parsed = itemAddedEvent.safeParse(data);
        if (parsed.success) addTurn(parsed.data.item);
        break;
      }
      case "response.output_item.added": {
        const parsed = responseItemEvent.safeParse(data);
        if (!parsed.success) break;
        addTurn(parsed.data.item, parsed.data.response_id);
        // A reply can have a second part that arrives while the first is being spoken. Its audio follows on
        // without a "started" event of its own, so it is timed from where the first part should end.
        const added = find(parsed.data.item.id);
        const speaking = forResponse(parsed.data.response_id).filter((turn) => turn !== added && turn.audio === "playing").at(-1);
        if (added?.audio === "waiting" && speaking) {
          added.audio = "playing";
          added.audioStartedAt = Math.max(Date.now(), (speaking.audioStartedAt ?? 0) + (speaking.text.length / captionCharsPerSecond) * 1000);
        }
        break;
      }
      case "conversation.item.input_audio_transcription.delta":
      case "response.output_audio_transcript.delta": {
        const parsed = deltaEvent.safeParse(data);
        const turn = parsed.success ? find(parsed.data.item_id) : undefined;
        if (parsed.success && turn && !turn.textDone) {
          turn.text += parsed.data.delta;
          publish(call);
        }
        break;
      }
      case "conversation.item.input_audio_transcription.completed":
      case "response.output_audio_transcript.done": {
        const parsed = transcriptEvent.safeParse(data);
        const turn = parsed.success ? find(parsed.data.item_id) : undefined;
        if (parsed.success && turn) {
          turn.text = parsed.data.transcript;
          turn.textDone = true;
          flush(call);
        }
        break;
      }
      case "conversation.item.input_audio_transcription.failed": {
        const parsed = itemEvent.safeParse(data);
        const turn = parsed.success ? find(parsed.data.item_id) : undefined;
        if (turn) {
          turn.textDone = true;
          flush(call);
        }
        break;
      }
      case "response.created":
        setStatus((value) => ({ ...value, activity: "thinking", message: null }));
        break;
      case "output_audio_buffer.started": {
        const parsed = audioBufferEvent.safeParse(data);
        if (parsed.success) {
          for (const turn of forResponse(parsed.data.response_id)) {
            turn.audio = "playing";
            turn.audioStartedAt = Date.now() + (call.avatar?.ready() ? avatarDelayMs : 0);
          }
        }
        // Each reply is heard one way from start to end: through the animated coach if it is ready, else directly.
        call.viaAvatar = call.avatar?.ready() ?? false;
        call.audio.muted = call.viaAvatar;
        call.avatar?.replyStarted();
        setStatus((value) => ({ ...value, activity: "speaking" }));
        publish(call);
        break;
      }
      case "output_audio_buffer.stopped":
      case "output_audio_buffer.cleared": {
        const parsed = audioBufferEvent.safeParse(data);
        const interrupted = base.data.type === "output_audio_buffer.cleared";
        if (interrupted) call.avatar?.interrupt();
        else call.avatar?.replyEnded();
        if (parsed.success) {
          const now = Date.now();
          for (const turn of forResponse(parsed.data.response_id)) {
            if (turn.audio === "playing") {
              if (interrupted) cutOff(turn, now);
              else turn.audio = "ended";
            } else if (turn.audio === "waiting") {
              turn.audio = "silent";
            }
          }
        }
        // When the student barged in, speech_started has already switched the status to "hearing".
        setStatus((value) => ({ ...value, activity: value.activity === "speaking" ? "listening" : value.activity }));
        flush(call);
        break;
      }
      case "response.done": {
        const parsed = responseDoneEvent.safeParse(data);
        if (!parsed.success) break;
        const completed = parsed.data.response.status === "completed";
        for (const turn of forResponse(parsed.data.response.id)) {
          // No more transcript will arrive for this reply, whatever its delta stream held.
          turn.textDone = true;
          // Cancelled before any audio played: nothing was said, so nothing is saved.
          if (!completed && turn.audio === "waiting") turn.audio = "silent";
        }
        if (!completed) setStatus((value) => ({ ...value, activity: value.activity === "thinking" ? "listening" : value.activity }));
        flush(call);
        break;
      }
      case "error": {
        const error = errorEvent.safeParse(data).data?.error ?? null;
        if (error?.code && harmlessErrors.has(error.code)) break;
        console.warn("Live coach error", error ? { code: error.code, type: error.type } : null);
        setStatus((value) => ({ ...value, message: "The coach had a problem. If it keeps happening, end the call and try again." }));
        break;
      }
      default:
        break;
    }
  }, [flush, publish]);

  const start = useCallback(async () => {
    if (current.current) return;
    if (typeof RTCPeerConnection === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setStatus({ ...idle, message: "Live voice isn't supported in this browser. Use the microphone button or type instead." });
      return;
    }
    // Start playback inside the tap, before any await: Safari only lets an element play from a user
    // gesture. The coach's track is added to this stream once the connection delivers it.
    const remote = new MediaStream();
    const audio = new Audio();
    audio.autoplay = true;
    audio.srcObject = remote;
    void audio.play().catch(() => undefined);
    let stage: Call["stage"];
    if (animated && typeof AudioWorkletNode !== "undefined") {
      const video = document.createElement("video");
      video.autoplay = true;
      video.playsInline = true;
      video.className = "size-full object-cover";
      video.srcObject = new MediaStream();
      void video.play().catch(() => undefined);
      const context = new AudioContext();
      void context.resume().catch(() => undefined);
      stage = { context, video };
    }

    const pc = new RTCPeerConnection();
    const channel = pc.createDataChannel("oai-events");
    const call: Call = { pc, channel, audio, stage, viaAvatar: false, ended: false, turns: [], saves: Promise.resolve() };
    current.current = call;
    shown.current = call;
    setTurns([]);
    setStatus({ ...idle, phase: "connecting" });

    // Every handler is attached before connecting, so no early event can be missed.
    let voiceArrived: (track: MediaStreamTrack) => void = () => undefined;
    const voice = new Promise<MediaStreamTrack>((resolve) => { voiceArrived = resolve; });
    let avatarSettled: () => void = () => undefined;
    const avatarReady = new Promise<void>((resolve) => { avatarSettled = resolve; });
    if (!stage) avatarSettled();
    function onAvatar(avatar: AvatarStatus) {
      if (avatar !== "connecting") avatarSettled();
      if (current.current !== call) return;
      if (avatar !== "live" && avatar !== "connecting" && call.viaAvatar) {
        // The video stopped mid-reply: carry on with the direct voice.
        call.viaAvatar = false;
        call.audio.muted = false;
        audio.play().catch(() => setStatus((value) => ({ ...value, audioBlocked: true })));
      }
      setStatus((value) => ({ ...value, avatar, video: avatar === "live" ? stage?.video ?? null : null }));
    }
    pc.ontrack = (event) => {
      remote.addTrack(event.track);
      voiceArrived(event.track);
      audio.play().then(
        () => setStatus((value) => ({ ...value, audioBlocked: false })),
        () => setStatus((value) => ({ ...value, audioBlocked: true })),
      );
    };
    channel.onmessage = (event: MessageEvent<unknown>) => {
      if (typeof event.data === "string" && current.current === call) handleEvent(call, event.data);
    };
    channel.onopen = () => {
      if (current.current !== call) return;
      window.clearTimeout(call.connectTimer);
      const waited = new Promise<void>((resolve) => { window.setTimeout(resolve, avatarWaitMs); });
      void Promise.race([avatarReady, waited]).then(() => {
        if (current.current !== call || channel.readyState !== "open") return;
        // Asks the coach to open the conversation, as the instructions describe.
        channel.send(JSON.stringify({ type: "response.create" }));
        setStatus((value) => ({ ...value, phase: "live", activity: "thinking" }));
      });
    };
    channel.onclose = () => {
      if (current.current === call) end("The live call was disconnected. You can start it again.");
    };
    pc.onconnectionstatechange = () => {
      if (current.current !== call) return;
      window.clearTimeout(call.disconnectTimer);
      if (pc.connectionState === "failed") end("The connection was lost. You can start the call again.");
      else if (pc.connectionState === "disconnected") {
        call.disconnectTimer = window.setTimeout(() => {
          if (current.current === call) end("The connection was lost. You can start the call again.");
        }, disconnectGraceMs);
      }
    };
    call.lost = () => {
      if (current.current === call) end("This call ended because its time was up or another one was started. Your progress is saved.");
    };
    function holdScreen() {
      // Optional: older phones don't support it, and low-power mode refuses it.
      navigator.wakeLock?.request("screen").then((lock) => {
        if (current.current !== call) return void lock.release();
        // Two requests can overlap; only one lock may stay, or the phone never sleeps again.
        void call.wakeLock?.release().catch(() => undefined);
        call.wakeLock = lock;
      }).catch(() => undefined);
    }
    call.wake = () => {
      const track = call.microphone?.getAudioTracks()[0];
      if (!track) return;
      if (call.wakeLock?.released !== false) holdScreen();
      Promise.all([audio.play(), call.avatar?.resume()]).then(
        () => setStatus((value) => ({ ...value, audioBlocked: false })),
        () => { if (current.current === call) setStatus((value) => ({ ...value, audioBlocked: true })); },
      );
      window.clearTimeout(call.microphoneTimer);
      call.microphoneTimer = window.setTimeout(() => {
        if (current.current === call && (track.muted || track.readyState === "ended")) {
          end("Your phone is using the microphone for something else, so the call ended. Your progress is saved, and you can start another call.");
        }
      }, microphoneReturnMs);
    };
    // Reveals the coach's captions in step with the voice.
    call.captionTimer = window.setInterval(() => {
      if (call.turns.some((turn) => turn.audio === "playing" && !turn.settled)) publish(call);
    }, captionTickMs);

    try {
      const microphone = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false,
      });
      call.microphone = microphone;
      // Siri and phone calls take the microphone away and give it back.
      microphone.getAudioTracks()[0]?.addEventListener("unmute", () => { if (current.current === call) call.wake?.(); });
      microphone.getAudioTracks()[0]?.addEventListener("ended", () => {
        if (current.current === call) end("The microphone was disconnected, so the call ended. Your progress is saved, and you can start another call.");
      });
      if (current.current !== call) {
        release(call);
        return;
      }
      microphone.getAudioTracks().forEach((track) => pc.addTrack(track, microphone));
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const ticket = await lessonRequest(`/api/lessons/sessions/${sessionId}/live`, liveStartResponseSchema, {
        ...postJson({ sdp: offer.sdp }), signal: AbortSignal.timeout(ticketTimeoutMs),
      });
      call.lease = ticket.lease;
      call.expiresAt = ticket.expiresAt;
      if (current.current !== call) {
        release(call);
        return;
      }
      if (stage) call.avatar = connectAvatar({ sessionId, lease: ticket.lease, ...stage, voice, onStatus: onAvatar });
      // Started only now, so time spent on the microphone question doesn't count.
      call.connectTimer = window.setTimeout(() => {
        if (current.current === call && channel.readyState !== "open") {
          end("The live call couldn't connect. Your network may block live audio; use the microphone button or type instead.");
        }
      }, connectTimeoutMs);
      holdScreen();
      await pc.setRemoteDescription({ type: "answer", sdp: ticket.sdp });
      const tick = () => {
        const left = Math.max(0, Math.round((ticket.expiresAt - Date.now()) / 1000));
        setStatus((value) => ({ ...value, secondsLeft: left }));
        if (left <= 0) end("This call reached its 10-minute limit. Your progress is saved, and you can start another call.");
      };
      call.timer = window.setInterval(tick, 1000);
      tick();
    } catch (failure) {
      // A call the student already ended can still fail late; it must not touch the screen of the next one.
      const active = current.current === call;
      if (active) current.current = null;
      call.ended = true;
      release(call);
      if (fatalError(failure)) latest.current.onAuthError(failure);
      if (!active) return;
      setTurns([]);
      setStatus({ ...idle, message: startMessage(failure) });
    }
  }, [animated, end, handleEvent, publish, release, sessionId]);

  const toggleMute = useCallback(() => {
    const track = current.current?.microphone?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setStatus((value) => ({ ...value, muted: !track.enabled }));
  }, []);

  const resumeAudio = useCallback(async () => {
    try {
      // The video only has sound while the animated coach is live; waiting for it otherwise never finishes.
      await Promise.all([current.current?.audio.play(), current.current?.avatar?.resume()]);
      setStatus((value) => ({ ...value, audioBlocked: false }));
    } catch {
      setStatus((value) => ({ ...value, message: "Your browser blocked the coach's voice. Tap the button again." }));
    }
  }, []);

  /**
   * Shows the coach a photo during the call. The server checks and cleans it first; the coach stops
   * talking if needed and responds to the photo, so the student can keep talking about it.
   */
  const sharePhoto = useCallback(async (photo: Blob, note?: string) => {
    const call = current.current;
    if (!call?.lease || call.channel.readyState !== "open") throw new Error("The live call isn't connected.");
    const form = new FormData();
    form.set("lease", call.lease);
    form.set("image", photo, "photo.jpg");
    const { image } = await lessonRequest(`/api/lessons/sessions/${sessionId}/live/photo`, livePhotoResponseSchema, { method: "POST", body: form });
    if (current.current !== call || call.channel.readyState !== "open") throw new Error("The live call ended before the photo was shared.");
    const send = (event: unknown) => call.channel.send(JSON.stringify(event));
    // Interrupt a reply in progress, as if the student had started talking.
    if (call.turns.some((turn) => turn.role === "coach" && (turn.audio === "playing" || turn.audio === "waiting"))) {
      send({ type: "response.cancel" });
      send({ type: "output_audio_buffer.clear" });
    }
    send({
      type: "conversation.item.create",
      item: {
        type: "message", role: "user",
        content: [
          { type: "input_image", image_url: image },
          { type: "input_text", text: note?.trim() || "I'm sharing a photo of a road situation. Please look at it and help me with it." },
        ],
      },
    });
    send({ type: "response.create" });
  }, [sessionId]);

  // The latest activity, readable inside callbacks without making them change with every status update.
  const activity = useRef(status.activity);
  useEffect(() => {
    activity.current = status.activity;
  }, [status.activity]);

  /** Gives the open call fresh instructions after the lesson moves to another step, and lets the coach react out loud. */
  const refreshContext = useCallback(async () => {
    const call = current.current;
    if (!call?.lease || call.channel.readyState !== "open") return;
    try {
      const { instructions, announce } = await lessonRequest(`/api/lessons/sessions/${sessionId}/live/context`, liveContextResponseSchema, postJson({ lease: call.lease }));
      if (current.current === call && call.channel.readyState === "open") {
        call.channel.send(JSON.stringify({ type: "session.update", session: { type: "realtime", instructions } }));
        const quiet = activity.current === "listening" && !call.turns.some((turn) => turn.audio === "playing" || turn.audio === "waiting");
        if (announce && quiet) {
          // A system item plus a plain response: a per-response `instructions` value would replace the lesson
          // grounding just sent. System items are not student or coach turns, so nothing is saved for them.
          call.channel.send(JSON.stringify({
            type: "conversation.item.create",
            item: { type: "message", role: "system", content: [{ type: "input_text", text: announce }] },
          }));
          call.channel.send(JSON.stringify({ type: "response.create" }));
        }
      }
    } catch {
      // The call keeps its earlier instructions; they stay accurate for the approved lesson content.
    }
  }, [sessionId]);

  return { status, turns, start, end, toggleMute, resumeAudio, refreshContext, sharePhoto };
}
