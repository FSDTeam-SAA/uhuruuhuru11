"use client";

import Image from "next/image";
import { AudioLines, ImagePlus, ImageIcon, LoaderCircle, Maximize2, Mic, MicOff, PhoneOff, RotateCcw, Send, Square, Volume2, VolumeX, X } from "lucide-react";
import { forwardRef, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { coachTurnResponseSchema, lessonRequest, LessonRequestError, postJson, type SessionSnapshot } from "../contracts";
import { DocumentLink } from "../document-link";
import type { CoachProfile } from "../server/coach-config";
import type { useCoachAudio } from "./use-coach-audio";
import { useRealtimeCall } from "./use-realtime-call";
import { maxRecordingSeconds, useVoiceRecorder } from "./use-voice-recorder";

type Phase = "idle" | "processing";
type Attachment = { blob: Blob; url: string; name: string };

type CoachPanelProps = {
  /** "panel" sits beside a lesson; "page" fills the dedicated coach screen. */
  variant?: "panel" | "page";
  coach: CoachProfile;
  session: SessionSnapshot;
  coachEnabled: boolean;
  voiceEnabled: boolean;
  /** Live two-way voice call (OpenAI Realtime); tap-to-talk and typing work without it. */
  realtimeEnabled?: boolean;
  onSession: (session: SessionSnapshot) => void;
  onAuthError: (error: LessonRequestError) => void;
  /** Shared with the rest of the lesson so only one coach reply plays at a time. */
  audio: ReturnType<typeof useCoachAudio>;
};

/** Must match the server's marker for messages that came with a shared photo. */
const photoMarker = "[Photo] ";
const imageTypes = ["image/jpeg", "image/png", "image/webp"];

const suggestions: Record<string, string[]> = {
  LESSON_INTRODUCTION: ["What will I learn in this lesson?", "How does this work?"],
  SCENARIO_PLAYING: ["What should I watch for?"],
  AWAITING_STUDENT_DECISION: ["What's happening in this situation?", "Why does following distance matter?"],
  CONSEQUENCE_EXPLANATION: ["Why was my choice risky?", "What would you have done?"],
  AI_COACH_CONVERSATION: ["How do I stay calm when someone tailgates?", "What if they keep following me?"],
  SAFER_REPLAY_PLAYING: ["What should I notice in this replay?"],
  LEARNING_SUMMARY: ["Can you sum up the key lesson?"],
  COMPLETED: ["What should I practice next?"],
};

/** Shrinks big phone photos before upload; falls back to the original file if the browser can't decode it. */
async function shrinkImage(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return blob ?? file;
  } catch {
    return file;
  }
}

/** Opening questions for the full-page coach: one about the student's current step, then general ones. */
function starters(state: SessionSnapshot["state"]) {
  return [
    ...(suggestions[state] ?? []).slice(0, 1),
    "Why does road rage happen?",
    "How do I stay calm when someone tailgates me?",
    "What should I do if a driver keeps following me?",
  ].slice(0, 4);
}

function useAutoScroll(dependency: number) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [dependency]);
  return list;
}

export const CoachPanel = forwardRef<HTMLElement, CoachPanelProps>(function CoachPanel(
  { variant = "panel", coach, session, coachEnabled, voiceEnabled, realtimeEnabled = false, onSession, onAuthError, audio },
  ref,
) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<{ message: string; retry?: () => void } | null>(null);
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const textBox = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const list = useAutoScroll(session.messages.length + (phase === "processing" ? 1 : 0));
  const page = variant === "page";

  // Release the preview URL when the attachment is replaced, removed or the panel unmounts.
  useEffect(() => () => { if (attachment) URL.revokeObjectURL(attachment.url); }, [attachment]);

  function handleFailure(failure: unknown, retry?: () => void) {
    if (failure instanceof LessonRequestError && (failure.status === 401 || failure.code === "not-enrolled" || failure.code === "session-not-found" || failure.code === "session-restarted")) {
      onAuthError(failure);
      return;
    }
    setError({ message: failure instanceof Error ? failure.message : "Something went wrong. Try again.", retry });
  }

  async function sendTurn(init: RequestInit, retry: () => void) {
    setPhase("processing");
    setError(null);
    try {
      const result = await lessonRequest(`/api/lessons/sessions/${session.id}/coach`, coachTurnResponseSchema, init);
      setAttachment(null);
      onSession(result.session);
      if (result.coachError) setError({ message: result.coachError, retry: askAgain });
      else if (result.coachMessageId && voiceEnabled) void audio.play(result.coachMessageId);
    } catch (failure) {
      handleFailure(failure, retry);
    } finally {
      setPhase("idle");
    }
  }

  /** Re-asks the AI for the last saved question, without re-sending the student's message. */
  function askAgain() {
    void sendTurn(postJson({ retry: true }), askAgain);
  }

  function sendForm(form: FormData, restore?: () => void) {
    void sendTurn({ method: "POST", body: form }, () => { restore?.(); sendForm(form, restore); });
  }

  function sendAudio(recording: Blob) {
    if (recording.size < 1000) {
      setError({ message: "That was too short to hear. Tap the microphone, speak, then tap the square to send." });
      return;
    }
    const form = new FormData();
    form.set("audio", recording, "turn");
    if (attachment) form.set("image", attachment.blob, "photo.jpg");
    sendForm(form);
  }

  const recorder = useVoiceRecorder(sendAudio);
  const call = useRealtimeCall({ sessionId: session.id, onSession, onAuthError });
  const callActive = call.status.phase !== "idle";
  const callLive = call.status.phase === "live";
  const { refreshContext } = call;
  // When the lesson moves on during a call (for example after a decision), the coach is told.
  useEffect(() => { void refreshContext(); }, [session.state, refreshContext]);
  const listening = recorder.state === "recording";
  const speaking = audio.status?.state === "playing" || (callLive && call.status.activity === "speaking");
  const thinking = phase === "processing" || recorder.state === "requesting";
  const canSend = coachEnabled && !thinking && !listening && !callActive && (draft.trim().length > 0 || attachment !== null);

  function startLive() {
    audio.stop();
    recorder.cancel();
    setError(null);
    void call.start();
  }

  function toggleMic() {
    if (listening) {
      recorder.stop();
      return;
    }
    audio.unlock();
    audio.stop();
    setError(null);
    void recorder.start();
  }

  /** Sends a ready-made question (starter and suggestion chips). */
  function ask(text: string) {
    audio.unlock();
    const form = new FormData();
    form.set("text", text);
    sendForm(form);
  }

  function submitText(event?: FormEvent) {
    event?.preventDefault();
    if (!canSend) return;
    const text = draft.trim();
    audio.unlock();
    const form = new FormData();
    if (text) form.set("text", text);
    if (attachment) form.set("image", attachment.blob, "photo.jpg");
    setDraft("");
    sendForm(form, () => setDraft(text));
  }

  async function pickImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!imageTypes.includes(file.type)) {
      setError({ message: "Choose a JPEG, PNG or WebP photo." });
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError({ message: "That photo is too large. Choose one under 12 MB." });
      return;
    }
    setError(null);
    const blob = await shrinkImage(file);
    setAttachment({ blob, url: URL.createObjectURL(blob), name: file.name });
  }

  const micBlocked = recorder.state === "denied" || recorder.state === "unsupported";
  const status = !coachEnabled ? { label: "Coach offline", tone: "muted" as const }
    : call.status.phase === "connecting" ? { label: "Connecting live call…", tone: "muted" as const }
    : callLive ? { label: call.status.activity === "speaking" ? "Live · coach speaking" : call.status.activity === "thinking" ? "Live · coach thinking" : "Live · listening", tone: "emerald" as const }
    : listening ? { label: `Listening… ${recorder.seconds}s`, tone: "gold" as const }
    : thinking ? { label: recorder.state === "requesting" ? "Waiting for microphone…" : "Thinking…", tone: "muted" as const }
    : speaking ? { label: "Speaking", tone: "emerald" as const }
    : recorder.state === "denied" ? { label: "Microphone blocked", tone: "danger" as const }
    : recorder.state === "unsupported" ? { label: "Microphone unavailable", tone: "danger" as const }
    : error ? { label: "Needs attention", tone: "danger" as const }
    : { label: "Ready", tone: "muted" as const };

  return (
    <section ref={ref} tabIndex={-1} aria-labelledby="coach-heading" className={cn("panel flex min-w-0 flex-col overflow-hidden", page ? "h-[calc(100svh-12.5rem)] min-h-[26rem] lg:h-[calc(100svh-10rem)] lg:min-h-[32rem]" : "lg:max-h-[calc(100svh-7rem)]")}>
      <header className="flex items-center gap-4 border-b border-border p-4">
        {!page && <div className="relative shrink-0">
          {(speaking || listening) && (
            <span aria-hidden="true" className={cn("drive-pulse absolute inset-0 rounded-2xl", speaking ? "bg-emerald/40" : "bg-gold/40")} />
          )}
          <Image
            src={coach.photo}
            alt={coach.photoAlt}
            width={72}
            height={72}
            className={cn("relative size-16 rounded-2xl object-cover ring-2 sm:size-[72px]", speaking ? "ring-emerald" : listening ? "ring-gold" : "ring-border")}
          />
        </div>}
        <div className="min-w-0 flex-1">
          <h2 id="coach-heading" className="truncate text-lg font-bold">{page ? `Conversation with ${coach.name}` : `Chat with ${coach.name}`}</h2>
          {!page && <p className="text-sm text-muted-foreground">{coach.title} · voice, text or photo</p>}
          <p role="status" className={cn("mt-1 inline-flex items-center gap-1.5 text-xs font-semibold", {
            "text-gold": status.tone === "gold", "text-emerald": status.tone === "emerald",
            "text-danger": status.tone === "danger", "text-muted-foreground": status.tone === "muted",
          })}>
            <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />{status.label}
          </p>
        </div>
        {!page && (
          <Button asChild variant="ghost" size="icon" className="size-11 shrink-0 self-start" title="Open the full-screen coach">
            <DocumentLink href="/learn/coach" aria-label="Open the full-screen coach"><Maximize2 aria-hidden="true" /></DocumentLink>
          </Button>
        )}
      </header>

      <ol ref={list} aria-label="Conversation with your coach" aria-live="polite" className="grid min-h-40 flex-1 content-start gap-3 overflow-y-auto p-4 lg:min-h-0">
        {session.messages.length === 0 && page && coachEnabled && (
          <li className="grid gap-4">
            <div className="flex gap-3">
              <Image src={coach.photo} alt="" width={40} height={40} className="size-10 shrink-0 rounded-xl object-cover" />
              <p className="rounded-2xl rounded-tl-sm bg-surface-2 px-4 py-3 leading-relaxed">
                Hi, I&apos;m {coach.name}. I&apos;m here to help you understand tough moments on the road and stay calm behind the wheel. {voiceEnabled ? "Tap the microphone to talk, type, or share a photo — whatever's easiest." : "Type a question or share a photo to get started."}
              </p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Ways to start">
              {starters(session.state).map((text) => (
                <button key={text} type="button" onClick={() => ask(text)} disabled={thinking}
                  className="panel min-h-14 cursor-pointer px-4 py-3 text-left text-sm font-medium transition-colors hover:border-gold hover:bg-gold/10 disabled:opacity-50">
                  {text}
                </button>
              ))}
            </div>
          </li>
        )}
        {session.messages.length === 0 && !(page && coachEnabled) && (
          <li className="rounded-xl border border-dashed border-border p-4 text-sm leading-relaxed text-muted-foreground">
            {coachEnabled
              ? `Ask ${coach.name} anything about this lesson. Tap the microphone to speak, type a message, or share a photo of a road situation.`
              : "The AI coach isn't connected yet, so chat is switched off. Once an OpenAI key is added to the server settings, you'll be able to talk, type or share photos here."}
          </li>
        )}
        {session.messages.map((message) => {
          const mine = message.role === "student";
          const hasPhoto = message.text.startsWith(photoMarker);
          const text = hasPhoto ? message.text.slice(photoMarker.length) : message.text;
          const playback = audio.status?.messageId === message.id ? audio.status.state : null;
          return (
            <li key={message.id} className={cn("drive-rise grid max-w-[92%] gap-1.5", mine ? "justify-self-end" : "justify-self-start")}>
              <span className={cn("text-xs font-semibold", mine ? "text-right text-muted-foreground" : "text-gold")}>
                {mine ? <>You{message.via === "voice" && <Mic aria-label="(spoken)" className="ml-1 inline size-3" />}</> : coach.name}
              </span>
              <div className={cn("grid gap-2 rounded-2xl px-4 py-3 leading-relaxed [overflow-wrap:anywhere]", page ? "text-base" : "text-sm",
                mine ? "rounded-br-sm bg-gold/15" : "rounded-bl-sm bg-surface-2")}>
                {hasPhoto && <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gold"><ImageIcon aria-hidden="true" className="size-3.5" /> Photo shared</span>}
                <p className="whitespace-pre-wrap">{text}</p>
              </div>
              {!mine && voiceEnabled && message.via !== "live" && (
                <div className="flex flex-wrap items-center gap-2">
                  {playback === "playing" ? (
                    <Button variant="ghost" size="sm" className="min-h-9 text-emerald" onClick={audio.stop}><VolumeX aria-hidden="true" /> Stop</Button>
                  ) : playback === "loading" ? (
                    <span className="inline-flex min-h-9 items-center gap-1.5 px-2 text-xs text-muted-foreground"><LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" /> Preparing voice…</span>
                  ) : playback === "blocked" ? (
                    <Button variant="outline" size="sm" className="min-h-9" onClick={() => void audio.resume()}><Volume2 aria-hidden="true" /> Tap to hear reply</Button>
                  ) : (
                    <Button variant="ghost" size="sm" className={cn("min-h-9", playback === "failed" && "text-danger")} onClick={() => { audio.unlock(); void audio.play(message.id); }}>
                      {playback === "failed" ? <><RotateCcw aria-hidden="true" /> Audio failed — retry</> : <><Volume2 aria-hidden="true" /> Listen</>}
                    </Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
        {phase === "processing" && (
          <li className="justify-self-start rounded-2xl rounded-bl-sm bg-surface-2 px-4 py-3" aria-label={`${coach.name} is thinking`}>
            <span className="flex gap-1">{[0, 1, 2].map((dot) => <span key={dot} className="size-1.5 animate-bounce rounded-full bg-muted-foreground" style={{ animationDelay: `${dot * 120}ms` }} />)}</span>
          </li>
        )}
      </ol>

      <div className="grid gap-3 border-t border-border p-4">
        {error && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm">
            <span>{error.message}</span>
            {error.retry && <Button size="sm" variant="outline" className="min-h-9" onClick={error.retry}><RotateCcw aria-hidden="true" /> Retry</Button>}
          </div>
        )}
        {recorder.state === "denied" && (
          <div role="alert" className="grid justify-items-start gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm text-muted-foreground">
            <p>Microphone access is blocked. To talk to your coach, allow the microphone in your browser&apos;s site settings (the icon next to the address bar), then try again. You can type or share a photo in the meantime.</p>
            <Button variant="outline" size="sm" className="min-h-9" onClick={recorder.reset}><Mic aria-hidden="true" /> Try the microphone again</Button>
          </div>
        )}
        {recorder.state === "unsupported" && (
          <p role="status" className="rounded-xl bg-surface-2 px-3 py-2 text-sm text-muted-foreground">No microphone is available on this device or browser. You can type or share a photo instead.</p>
        )}
        {recorder.state === "error" && (
          <p role="alert" className="rounded-xl bg-surface-2 px-3 py-2 text-sm text-muted-foreground">The recording stopped unexpectedly. Tap the microphone to try again.</p>
        )}

        {attachment && (
          <div className="flex items-center gap-3 rounded-xl border border-border bg-background p-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
            <img src={attachment.url} alt="Photo you are about to share" className="size-14 rounded-lg object-cover" />
            <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{attachment.name}</p>
            <Button variant="ghost" size="icon" className="size-10" onClick={() => setAttachment(null)} aria-label="Remove photo" disabled={thinking}><X aria-hidden="true" /></Button>
          </div>
        )}

        {call.status.message && !callActive && (
          <div role="alert" className="grid justify-items-start gap-2 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm">
            <p>{call.status.message}</p>
          </div>
        )}
        {callActive ? (
          <div className="grid gap-3 rounded-xl border border-emerald/40 bg-emerald/10 p-3" role="group" aria-label="Live call with your coach">
            <div className="flex items-center gap-3">
              <span className="relative grid size-10 shrink-0 place-items-center">
                {callLive && <span aria-hidden="true" className="drive-pulse absolute inset-0 rounded-full bg-emerald/40" />}
                {callLive ? <AudioLines aria-hidden="true" className="relative size-5 text-emerald" /> : <LoaderCircle aria-hidden="true" className="size-5 animate-spin text-emerald" />}
              </span>
              <p className="min-w-0 flex-1 text-sm">
                <span className="font-semibold">
                  {!callLive ? "Connecting…" : call.status.muted ? "Microphone muted" : call.status.activity === "speaking" ? `${coach.name} is speaking` : call.status.activity === "thinking" ? `${coach.name} is thinking…` : "Listening — just talk"}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {callLive ? `${Math.floor(call.status.secondsLeft / 60)}:${String(call.status.secondsLeft % 60).padStart(2, "0")} left · interrupt any time` : "Allow the microphone if your browser asks"}
                </span>
              </p>
              {callLive && (
                <Button type="button" variant="outline" size="icon" className="size-11 shrink-0" onClick={call.toggleMute} aria-pressed={call.status.muted} aria-label={call.status.muted ? "Unmute microphone" : "Mute microphone"}>
                  {call.status.muted ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
                </Button>
              )}
              <Button type="button" variant="destructive" className="min-h-11 shrink-0" onClick={() => call.end()}>
                <PhoneOff aria-hidden="true" /> End call
              </Button>
            </div>
            {call.status.message && <p role="alert" className="text-sm text-danger">{call.status.message}</p>}
            {call.status.audioBlocked && <Button type="button" variant="outline" className="min-h-11 justify-self-start" onClick={() => void call.resumeAudio()}><Volume2 aria-hidden="true" /> Tap to hear {coach.name}</Button>}
          </div>
        ) : listening ? (
          <div className="flex items-center gap-3 rounded-xl border border-gold/40 bg-gold/10 p-3" role="group" aria-label="Recording">
            <span className="relative grid size-10 shrink-0 place-items-center">
              <span aria-hidden="true" className="drive-pulse absolute inset-0 rounded-full bg-danger/50" />
              <Mic aria-hidden="true" className="relative size-5 text-danger" />
            </span>
            <p className="flex-1 text-sm"><span className="font-semibold">Listening… {recorder.seconds}s</span><span className="block text-xs text-muted-foreground">Tap the square to send · max {maxRecordingSeconds}s</span></p>
            <Button variant="ghost" size="sm" className="min-h-11" onClick={recorder.cancel}>Cancel</Button>
            <button type="button" onClick={toggleMic} aria-label="Stop and send your voice message" className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-danger text-white">
              <Square aria-hidden="true" className="size-5 fill-current" />
            </button>
          </div>
        ) : (
          <form onSubmit={submitText} className="flex min-w-0 items-end gap-2">
            <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} onChange={(event) => void pickImage(event)} />
            <Button type="button" variant="outline" size="icon" className="size-12 shrink-0 rounded-xl" aria-label="Share a photo"
              disabled={!coachEnabled || thinking} onClick={() => fileInput.current?.click()}>
              <ImagePlus aria-hidden="true" />
            </Button>
            <label htmlFor="coach-text" className="sr-only">Message your coach</label>
            <textarea
              id="coach-text"
              ref={textBox}
              rows={1}
              maxLength={800}
              value={draft}
              disabled={!coachEnabled}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) submitText(event); }}
              placeholder={coachEnabled ? "Message…" : "Chat is off"}
              className="max-h-32 min-h-12 w-0 min-w-0 flex-1 resize-none rounded-xl border border-input bg-background px-3 py-3 text-base outline-none focus-visible:border-ring disabled:opacity-60 sm:text-sm"
            />
            {realtimeEnabled && !canSend && (
              <Button type="button" variant="outline" className="min-h-12 shrink-0 rounded-xl px-3" onClick={startLive}
                disabled={!coachEnabled || thinking} aria-label={`Start a live voice call with ${coach.name}`}>
                <AudioLines aria-hidden="true" /><span className="hidden sm:inline">Talk live</span>
              </Button>
            )}
            {canSend ? (
              <Button type="submit" size="icon" className="size-12 shrink-0 rounded-xl" aria-label="Send message"><Send aria-hidden="true" /></Button>
            ) : (
              <Button type="button" size="icon" className="size-12 shrink-0 rounded-xl" onClick={toggleMic}
                disabled={!coachEnabled || !voiceEnabled || thinking}
                aria-label={voiceEnabled ? "Speak to your coach" : "Voice chat is unavailable"}
                title={voiceEnabled ? undefined : "Voice chat needs the AI coach to be connected"}>
                {thinking ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : micBlocked ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
              </Button>
            )}
          </form>
        )}

        <div className="flex flex-wrap gap-1.5">
          {(session.messages.length === 0 && page) || callActive ? [] : (suggestions[session.state] ?? []).map((text) => (
            <button key={text} type="button" disabled={thinking || listening || !coachEnabled}
              onClick={() => ask(text)}
              className="min-h-9 cursor-pointer rounded-full border border-border px-3 text-xs text-muted-foreground transition-colors hover:border-gold/50 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50">
              {text}
            </button>
          ))}
        </div>
      </div>

      <p className="border-t border-border px-4 py-2.5 text-[0.7rem] leading-relaxed text-muted-foreground">
        AI coach · Replies are generated by AI from approved lesson content and may be imperfect. Voice messages and live calls are transcribed so the conversation can be saved as text; the audio itself is not stored, and photos are used for one reply only. Share only road or driving images.
        {coach.placeholderPhoto && " Coach photo pending academy approval."}
      </p>
    </section>
  );
});
