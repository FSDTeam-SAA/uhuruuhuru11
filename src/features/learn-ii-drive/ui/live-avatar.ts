import { liveAvatarResponseSchema, lessonRequest, LessonRequestError, postJson } from "../contracts";

/**
 * Shows the coach as lip-synced video during a live call. The voice still comes from the live call:
 * its audio is copied to Anam, which returns video and the same voice in sync. Everything here is an
 * extra on top of the call, so any failure only means the call carries on by voice.
 */
export type AvatarStatus = "off" | "connecting" | "live" | "busy" | "limit" | "ended" | "failed";

/** The synced voice is heard about this long after the original one (measured with a real call). */
export const avatarDelayMs = 1000;
/** Audio just before a reply is announced, so its first syllable is never lost. */
const leadChunks = 5;
/** The last words can still be in the network buffer when the reply is reported as finished. */
const tailMs = 300;
/** A reply whose voice hasn't reached the avatar by now never will: an iPhone can pause the audio path silently. */
const firstSoundMs = 1500;
/** How long after the last audio was sent the avatar can still be speaking. */
const speakingTailMs = 2500;

const busyCodes = new Set(["CLIENT_ERROR_CODE_MAX_CONCURRENT_SESSIONS_REACHED", "CLIENT_ERROR_CODE_SERVICE_BUSY"]);

export type LiveAvatar = {
  /** The coach can be heard through the video right now; otherwise a reply must use the direct voice. */
  ready: () => boolean;
  /** Restarts video and audio the phone paused (a phone call, the lock screen); rejects if it needs a tap. */
  resume: () => Promise<void>;
  /** A reply starts, ends normally, or is cut off by the student. */
  replyStarted: () => void;
  replyEnded: () => void;
  interrupt: () => void;
  close: () => void;
};

type Options = {
  sessionId: string;
  lease: string;
  /** Created and resumed inside the student's tap, as Safari requires. */
  context: AudioContext;
  video: HTMLVideoElement;
  /** The coach's voice from the live call. */
  voice: Promise<MediaStreamTrack>;
  onStatus: (status: AvatarStatus) => void;
};

export function connectAvatar({ sessionId, lease, context, video, voice, onStatus }: Options): LiveAvatar {
  let closed = false;
  let ready = false;
  let sending = false;
  let lastSent = 0;
  let tail: number | undefined;
  let soundCheck: number | undefined;
  let lead: ArrayBuffer[] = [];
  let disconnect = () => {};
  let input: { sendAudioChunk: (chunk: ArrayBuffer) => void; endSequence: () => void } | null = null;
  let interruptVideo = () => {};

  function finish(status: AvatarStatus) {
    if (closed) return;
    closed = true;
    ready = false;
    sending = false;
    window.clearTimeout(tail);
    window.clearTimeout(soundCheck);
    disconnect();
    video.srcObject = null;
    onStatus(status);
  }

  const audible = () => ready && context.state === "running" && !video.paused;

  function send(chunk: ArrayBuffer) {
    if (soundCheck !== undefined && new Int16Array(chunk).some((sample) => sample !== 0)) {
      window.clearTimeout(soundCheck);
      soundCheck = undefined;
    }
    lastSent = Date.now();
    input?.sendAudioChunk(chunk);
  }

  function endReply() {
    window.clearTimeout(tail);
    tail = undefined;
    window.clearTimeout(soundCheck);
    soundCheck = undefined;
    if (!sending) return;
    sending = false;
    input?.endSequence();
  }

  /** A lost connection can make the SDK throw; the call must not notice. */
  function safely(action: () => void) {
    try { action(); } catch { finish("ended"); }
  }

  async function connect() {
    const [{ sessionToken }, sdk, track] = await Promise.all([
      lessonRequest(`/api/lessons/sessions/${sessionId}/live/avatar`, liveAvatarResponseSchema, postJson({ lease })),
      import("@anam-ai/js-sdk"),
      voice,
      context.audioWorklet.addModule("/audio/pcm-worklet.js"),
    ]);
    if (closed) return;
    const client = sdk.createClient(sessionToken, { disableInputAudio: true, metrics: { disableClientMetrics: true } });
    const source = context.createMediaStreamSource(new MediaStream([track]));
    const converter = new AudioWorkletNode(context, "pcm");
    disconnect = () => {
      converter.port.onmessage = null;
      source.disconnect();
      converter.disconnect();
      void client.stopStreaming().catch(() => undefined);
    };
    source.connect(converter);
    // The converter outputs silence, but browsers only run it while it is connected to an output.
    converter.connect(context.destination);
    converter.port.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
      if (sending) safely(() => send(data));
      else lead = [...lead, data].slice(-leadChunks);
    };
    client.addListener(sdk.AnamEvent.CONNECTION_CLOSED, () => finish(ready ? "ended" : "failed"));
    client.addListener(sdk.AnamEvent.SESSION_READY, () => {
      if (closed) return;
      input = client.createAgentAudioInputStream({ encoding: "pcm_s16le", sampleRate: 24000, channels: 1 });
      interruptVideo = () => client.interruptPersona();
      ready = true;
      onStatus("live");
    });
    const [stream] = await client.stream();
    if (closed) {
      disconnect();
      return;
    }
    video.srcObject = stream;
    await video.play().catch((error: unknown) => {
      // Placing the video on the page interrupts this play and starts it again. A refusal is different:
      // the video would stay silent, so the call keeps its direct voice.
      if (error instanceof DOMException && error.name === "NotAllowedError") finish("failed");
    });
  }

  onStatus("connecting");
  connect().catch((error: unknown) => {
    const code = error instanceof Error && "code" in error ? String(error.code) : "";
    if (!(error instanceof LessonRequestError)) console.warn("Animated coach unavailable", code || (error instanceof Error ? error.name : "unknown"));
    finish(error instanceof LessonRequestError && error.status === 429 ? "limit" : busyCodes.has(code) ? "busy" : "failed");
  });

  return {
    ready: audible,
    async resume() {
      if (ready) await Promise.all([context.resume(), video.play()]);
    },
    replyStarted() {
      if (!audible()) return;
      safely(() => {
        endReply();
        sending = true;
        soundCheck = window.setTimeout(() => finish("failed"), firstSoundMs);
        lead.forEach(send);
        lead = [];
      });
    },
    replyEnded() {
      if (!sending) return;
      window.clearTimeout(tail);
      tail = window.setTimeout(() => safely(endReply), tailMs);
    },
    interrupt() {
      if (!ready || (!sending && Date.now() - lastSent > speakingTailMs)) return;
      lead = [];
      lastSent = 0;
      safely(() => {
        interruptVideo();
        // Also resets the audio numbering when the reply had already been sent in full.
        sending = true;
        endReply();
      });
    },
    close: () => finish("off"),
  };
}
