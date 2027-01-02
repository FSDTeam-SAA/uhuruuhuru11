"use client";

import Image from "next/image";
import {
  AudioLines,
  ChevronDown,
  ImagePlus,
  UserPen,
  ImageIcon,
  LoaderCircle,
  Maximize2,
  Mic,
  MicOff,
  PhoneOff,
  RotateCcw,
  Send,
  Square,
  Video,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  coachTurnResponseSchema,
  lessonStream,
  LessonRequestError,
  photoMarker,
  postJson,
  type SessionSnapshot,
} from "../contracts";
import { DocumentLink } from "../document-link";
import type { CoachProfile } from "../server/coach-config";
import { CoachCustomizer } from "./coach-customizer";
import { CoachVideo } from "./coach-video";
import { imageFrom, normalizePhoto, PhotoError } from "./prepare-photo";
import type { useCoachAudio } from "./use-coach-audio";
import { useRealtimeCall, type CallStatus } from "./use-realtime-call";
import { maxRecordingSeconds, useVoiceRecorder } from "./use-voice-recorder";

type Phase = "idle" | "processing";
type Attachment = { blob: Blob; url: string; name: string };
/** A photo the coach has already seen; follow-up questions send it again so the coach can keep looking. */
/** A question on its way to the coach: shown in the chat at once, before the server has saved it. */
type Sending = { text: string; via: "text" | "voice"; photo?: string };
type PhotoInView = { blob: Blob; url: string; followUps: number };
type Photo =
  | { kind: "new"; attachment: Attachment }
  | { kind: "earlier" }
  | { kind: "none" };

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
  /** Lets the student make their own coach (picture, name, voice); left out, the coach can't be changed here. */
  onCoachChange?: (coach: CoachProfile) => void;
  /** Reports whether a live call is in progress, so the lesson can keep a way back to it on screen. */
  onCallActive?: (active: boolean) => void;
  /** Phones show the panel as a bottom sheet; this closes it. Left out, no close button is shown. */
  onClose?: () => void;
  /** Shared with the rest of the lesson so only one coach reply plays at a time. */
  audio: ReturnType<typeof useCoachAudio>;
  /** Which practice question the student is on, so quick questions fit it; unknown outside the lesson page. */
  practiceStage?: PracticeStage | null;
};

/** After this many follow-up questions the photo is set aside, bounding repeated image cost. */
const maxPhotoFollowUps = 8;

type PracticeStage = "repeat" | "challenge" | "done";

/**
 * Quick questions for the student's current step. They follow what the student actually did: someone who
 * chose the safer response is not offered "Why was my choice risky?".
 */
function suggestionsFor(state: SessionSnapshot["state"], outcome: "safer" | "risky" | null, round: PracticeStage | null): string[] {
  switch (state) {
    case "LESSON_INTRODUCTION":
      return ["What will I learn in this lesson?", "How does this work?"];
    case "SCENARIO_PLAYING":
      return ["What should I watch for?"];
    case "AWAITING_STUDENT_DECISION":
      return ["What's happening in this situation?", "Why does following distance matter?"];
    case "CONSEQUENCE_EXPLANATION":
      return outcome === "safer"
        ? ["What made that the right call?", "What if they keep following me?"]
        : ["Why was my choice risky?", "What would you have done?"];
    case "AI_COACH_CONVERSATION":
      return outcome === "safer"
        ? ["What if they keep following me?", "How do I stay calm when someone tailgates?"]
        : ["How do I stay calm when someone tailgates?", "What if they keep following me?"];
    case "SAFER_REPLAY_PLAYING":
      return ["What should I notice in this replay?"];
    case "PRACTICE_CHECK":
      return round === "challenge" || round === "done" ? ["Help me think about the harder version"] : ["Can you help me think it through?"];
    case "LEARNING_SUMMARY":
      return ["Can you help me write my plan?", "Can you sum up the key lesson?"];
    case "COMPLETED":
      return ["What should I practice next?"];
  }
}

/** Opening questions for the full-page coach: one about the student's current step, then general ones. */
function starters(state: SessionSnapshot["state"], outcome: "safer" | "risky" | null, round: PracticeStage | null) {
  return [
    ...suggestionsFor(state, outcome, round).slice(0, 1),
    "Why does road rage happen?",
    "How do I stay calm when someone tailgates me?",
    "What should I do if a driver keeps following me?",
  ].slice(0, 4);
}

function useAutoScroll(dependency: string) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    list.current?.scrollTo({
      top: list.current.scrollHeight,
      behavior: "smooth",
    });
  }, [dependency]);
  return list;
}

function Dots() {
  return (
    <span className="flex gap-1 py-1.5">
      {[0, 1, 2].map((dot) => (
        <span
          key={dot}
          className="size-1.5 animate-bounce rounded-full bg-muted-foreground"
          style={{ animationDelay: `${dot * 120}ms` }}
        />
      ))}
    </span>
  );
}

/** Bouncing bars that show who is talking on the call. */
function VoiceWave({
  active,
  tone,
}: {
  active: boolean;
  tone: "emerald" | "gold";
}) {
  return (
    <span
      aria-hidden="true"
      data-active={active}
      className="drive-wave flex h-6 items-center gap-[3px]"
    >
      {[0, 1, 2, 3, 4].map((bar) => (
        <span
          key={bar}
          className={cn(
            "h-full w-1 rounded-full",
            tone === "emerald" ? "bg-emerald" : "bg-gold",
          )}
          style={{ animationDelay: `${[0, 180, 360, 120, 300][bar]}ms` }}
        />
      ))}
    </span>
  );
}

/** A local photo preview; formats this browser can't display (the server converts them) show an icon instead. */
function Thumb({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className: string;
}) {
  // Remembers which photo failed, so replacing the photo tries again.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (failedSrc === src)
    return (
      <span
        role="img"
        aria-label={alt}
        className={cn(
          "grid min-h-10 min-w-10 place-items-center bg-surface-2 text-muted-foreground",
          className,
        )}
      >
        <ImageIcon aria-hidden="true" className="size-5" />
      </span>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element -- local blob preview
    <img
      src={src}
      alt={alt}
      className={className}
      onError={() => setFailedSrc(src)}
    />
  );
}

/** The "photo shared" label, with the picture itself while this page still has it (photos are never stored). */
function SharedPhoto({ url }: { url?: string }) {
  return (
    <>
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gold">
        <ImageIcon aria-hidden="true" className="size-3.5" /> Photo shared
      </span>
      {url && (
        <Thumb
          src={url}
          alt="The photo you shared"
          className="max-h-56 w-auto max-w-full justify-self-start rounded-lg object-contain"
        />
      )}
    </>
  );
}

/** Why the coach is a still picture during this call, or null when that needs no explanation. */
function avatarNotice(status: CallStatus, coachName: string) {
  switch (status.avatar) {
    case "busy":
      return `All animated coaches are in use right now, so ${coachName} is talking by voice. The lesson works the same.`;
    case "limit":
      return `Today's video calls are used up, so ${coachName} is talking by voice. Video is back tomorrow.`;
    case "ended":
      return `The video part of this call has ended. ${coachName} is still here by voice.`;
    case "failed":
      return `The animated coach couldn't start, so ${coachName} is talking by voice.`;
    default:
      return null;
  }
}

function callHeadline(status: CallStatus, coachName: string) {
  if (status.phase === "connecting") return "Connecting…";
  if (status.muted) return "You're muted";
  switch (status.activity) {
    case "hearing":
      return "Hearing you…";
    case "thinking":
      return `${coachName} is thinking…`;
    case "speaking":
      return `${coachName} is speaking`;
    default:
      return "Your turn — just talk";
  }
}

export const CoachPanel = forwardRef<HTMLElement, CoachPanelProps>(
  function CoachPanel(
    {
      variant = "panel",
      coach,
      session,
      coachEnabled,
      voiceEnabled,
      realtimeEnabled = false,
      onSession,
      onAuthError,
      onCoachChange,
      onCallActive,
      practiceStage = null,
      onClose,
      audio,
    },
    ref,
  ) {
    const [phase, setPhase] = useState<Phase>("idle");
    const [error, setError] = useState<{
      message: string;
      retry?: () => void;
    } | null>(null);
    const [draft, setDraft] = useState("");
    const [attachment, setAttachment] = useState<Attachment | null>(null);
    const [inView, setInView] = useState<PhotoInView | null>(null);
    const [preparing, setPreparing] = useState(false);
    const [dragging, setDragging] = useState(false);
    /** Thumbnails for photos shared on this page; photos are never stored, so a reload shows only the label. */
    const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
    // The student's question is on screen the moment it is sent, and the coach's words appear as they are written.
    const [sending, setSending] = useState<Sending | null>(null);
    const [writing, setWriting] = useState("");
    const textBox = useRef<HTMLTextAreaElement>(null);
    const fileInput = useRef<HTMLInputElement>(null);
    const objectUrls = useRef(new Set<string>());
    const page = variant === "page";

    // Preview URLs are shared by the attachment, the photo in view and thumbnails; release them all on unmount.
    useEffect(() => {
      const urls = objectUrls.current;
      return () => urls.forEach((url) => URL.revokeObjectURL(url));
    }, []);

    function previewUrl(blob: Blob) {
      const url = URL.createObjectURL(blob);
      objectUrls.current.add(url);
      return url;
    }

    function discardAttachment() {
      if (attachment) {
        URL.revokeObjectURL(attachment.url);
        objectUrls.current.delete(attachment.url);
      }
      setAttachment(null);
    }

    function handleFailure(failure: unknown, retry?: () => void) {
      if (
        failure instanceof LessonRequestError &&
        (failure.status === 401 ||
          failure.code === "not-enrolled" ||
          failure.code === "session-not-found" ||
          failure.code === "session-restarted")
      ) {
        onAuthError(failure);
        return;
      }
      setError({
        message:
          failure instanceof Error
            ? failure.message
            : "Something went wrong. Try again.",
        retry,
      });
    }

    /** Adds the new photo, or the photo still in view, to a message the student is sending. */
    function withPhoto(form: FormData): Photo {
      if (attachment) {
        form.set("image", attachment.blob, "photo.jpg");
        return { kind: "new", attachment };
      }
      if (inView) {
        form.set("image", inView.blob, "photo.jpg");
        form.set("imageContext", "earlier");
        return { kind: "earlier" };
      }
      return { kind: "none" };
    }

    async function sendTurn(
      init: RequestInit,
      retry: () => void,
      photo: Photo = { kind: "none" },
      question: Sending | null = null,
    ) {
      setPhase("processing");
      setError(null);
      setSending(question && photo.kind === "new" ? { ...question, photo: photo.attachment.url } : question);
      setWriting("");
      try {
        const result = await lessonStream(
          `/api/lessons/sessions/${session.id}/coach`,
          coachTurnResponseSchema,
          init,
          (piece) => setWriting((text) => text + piece),
        );
        if (photo.kind === "new") {
          // The coach has seen it now; keep it in view for follow-up questions and show it in the chat.
          setAttachment(null);
          setInView({
            blob: photo.attachment.blob,
            url: photo.attachment.url,
            followUps: 0,
          });
          setThumbnails((value) => ({
            ...value,
            [result.studentMessageId]: photo.attachment.url,
          }));
        } else if (photo.kind === "earlier") {
          setInView(
            (value) =>
              value &&
              (value.followUps + 1 >= maxPhotoFollowUps
                ? null
                : { ...value, followUps: value.followUps + 1 }),
          );
        }
        onSession(result.session);
        if (result.coachError)
          setError({ message: result.coachError, retry: askAgain });
        else if (result.coachMessageId && voiceEnabled)
          void audio.play(result.coachMessageId);
      } catch (failure) {
        handleFailure(failure, retry);
      } finally {
        setPhase("idle");
        setSending(null);
        setWriting("");
      }
    }

    /** Re-asks the AI for the last saved question, without re-sending the student's message. */
    function askAgain() {
      void sendTurn(postJson({ retry: true }), askAgain);
    }

    function sendForm(form: FormData, restore?: () => void, photo?: Photo, question?: Sending) {
      void sendTurn(
        { method: "POST", body: form },
        () => {
          restore?.();
          sendForm(form, restore, photo, question);
        },
        photo,
        question,
      );
    }

    function sendAudio(recording: Blob) {
      if (recording.size < 1000) {
        setError({
          message:
            "That was too short to hear. Tap the microphone, speak, then tap the square to send.",
        });
        return;
      }
      const form = new FormData();
      form.set("audio", recording, "turn");
      sendForm(form, undefined, withPhoto(form), { text: "", via: "voice" });
    }

    const recorder = useVoiceRecorder(sendAudio);
    const call = useRealtimeCall({
      sessionId: session.id,
      animated: coach.avatar.status === "ready",
      onSession,
      onAuthError,
    });
    const callActive = call.status.phase !== "idle";
    const callLive = call.status.phase === "live";
    useEffect(() => {
      onCallActive?.(callActive);
    }, [callActive, onCallActive]);
    const captions = call.turns;
    const conversationEmpty =
      session.messages.length === 0 && captions.length === 0 && !callActive;
    const lastCaption = captions.at(-1);
    const list = useAutoScroll(
      `${session.messages.length}:${phase}:${sending ? 1 : 0}:${writing.length}:${captions.length}:${lastCaption?.text.length ?? 0}`,
    );
    const { refreshContext } = call;
    // When the lesson moves on during a call (for example after a decision), the coach is told.
    const stepKey = `${session.state}:${session.practice.length}:${session.plan ? "plan" : ""}`;
    useEffect(() => {
      void refreshContext();
    }, [stepKey, refreshContext]);
    const listening = recorder.state === "recording";
    const speaking =
      audio.status?.state === "playing" ||
      (callLive && call.status.activity === "speaking");
    const thinking = phase === "processing" || recorder.state === "requesting";
    const canSend =
      coachEnabled &&
      !thinking &&
      !listening &&
      !callActive &&
      !preparing &&
      (draft.trim().length > 0 || attachment !== null);

    const hasVideo = coach.avatar.status === "ready";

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
      sendForm(form, undefined, undefined, { text, via: "text" });
    }

    function submitText(event?: FormEvent) {
      event?.preventDefault();
      if (!canSend) return;
      const text = draft.trim();
      audio.unlock();
      const form = new FormData();
      if (text) form.set("text", text);
      const photo = withPhoto(form);
      setDraft("");
      sendForm(form, () => setDraft(text), photo, { text, via: "text" });
    }

    /**
     * Accepts a photo from the picker, a paste or a drop, in any common format (iPhone HEIC included),
     * and converts it to a small JPEG on the device. During a live call it goes straight to the coach.
     */
    async function attachPhoto(file: File) {
      if (!coachEnabled || preparing) return;
      setPreparing(true);
      setError(null);
      try {
        const { blob } = await normalizePhoto(file);
        const url = previewUrl(blob);
        if (callLive) {
          await call.sharePhoto(blob);
          discardAttachment();
          setInView({ blob, url, followUps: 0 });
        } else {
          discardAttachment();
          setAttachment({ blob, url, name: file.name || "Photo" });
          textBox.current?.focus();
        }
      } catch (failure) {
        if (failure instanceof LessonRequestError) handleFailure(failure);
        else
          setError({
            message:
              failure instanceof PhotoError || failure instanceof Error
                ? failure.message
                : "We couldn't use that photo. Try another one.",
          });
      } finally {
        setPreparing(false);
      }
    }

    function pickImage(event: ChangeEvent<HTMLInputElement>) {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = "";
      if (file) void attachPhoto(file);
    }

    function pastePhoto(event: ClipboardEvent<HTMLTextAreaElement>) {
      const file = imageFrom(event.clipboardData);
      if (!file) return;
      event.preventDefault();
      void attachPhoto(file);
    }

    const canTakePhoto =
      coachEnabled &&
      !preparing &&
      (callActive ? callLive : !thinking && !listening);

    function dragOver(event: DragEvent<HTMLElement>) {
      if (!canTakePhoto || !event.dataTransfer.types.includes("Files")) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
      setDragging(true);
    }

    function dropPhoto(event: DragEvent<HTMLElement>) {
      setDragging(false);
      const file = imageFrom(event.dataTransfer);
      if (!file || !canTakePhoto) return;
      event.preventDefault();
      void attachPhoto(file);
    }

    const micBlocked =
      recorder.state === "denied" || recorder.state === "unsupported";
    const status = !coachEnabled
      ? { label: "Coach offline", tone: "muted" as const }
      : call.status.phase === "connecting"
        ? { label: "Connecting live call…", tone: "muted" as const }
        : callLive
          ? {
              label: call.status.muted
                ? "Live · muted"
                : call.status.activity === "speaking"
                  ? "Live · coach speaking"
                  : call.status.activity === "thinking"
                    ? "Live · coach thinking"
                    : call.status.activity === "hearing"
                      ? "Live · hearing you"
                      : "Live · listening",
              tone: "emerald" as const,
            }
          : preparing
            ? {
                label: callLive ? "Sharing photo…" : "Preparing photo…",
                tone: "muted" as const,
              }
            : listening
              ? {
                  label: `Listening… ${recorder.seconds}s`,
                  tone: "gold" as const,
                }
              : thinking
                ? {
                    label:
                      recorder.state === "requesting"
                        ? "Waiting for microphone…"
                        : "Thinking…",
                    tone: "muted" as const,
                  }
                : speaking
                  ? { label: "Speaking", tone: "emerald" as const }
                  : recorder.state === "denied"
                    ? { label: "Microphone blocked", tone: "danger" as const }
                    : recorder.state === "unsupported"
                      ? {
                          label: "Microphone unavailable",
                          tone: "danger" as const,
                        }
                      : error
                        ? { label: "Needs attention", tone: "danger" as const }
                        : { label: "Ready", tone: "muted" as const };

    return (
      <section
        ref={ref}
        tabIndex={-1}
        aria-labelledby="coach-heading"
        onDragOver={dragOver}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null))
            setDragging(false);
        }}
        onDrop={dropPhoto}
        className={cn(
          "panel relative flex min-w-0 flex-col overflow-hidden",
          page
            ? "h-[calc(100svh-12.5rem)] min-h-[26rem] lg:h-[calc(100svh-10rem)] lg:min-h-[32rem]"
            : "max-lg:h-full max-lg:rounded-b-none max-lg:rounded-t-3xl lg:max-h-[calc(100svh-7rem)]",
        )}
      >
        {onClose && (
          <span
            aria-hidden="true"
            className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-white/20 lg:hidden"
          />
        )}
        <header
          className={cn(
            "flex items-center border-b border-border",
            page ? "gap-4 p-4" : "gap-3 p-3 lg:gap-4 lg:p-4",
          )}
        >
          {!page && (
            <div className="relative shrink-0">
              {(speaking || listening) && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "drive-pulse absolute inset-0 rounded-2xl",
                    speaking ? "bg-emerald/40" : "bg-gold/40",
                  )}
                />
              )}
              <Image
                src={coach.photo}
                unoptimized={coach.custom}
                alt={coach.photoAlt}
                width={72}
                height={72}
                className={cn(
                  "relative size-12 rounded-2xl object-cover ring-2 lg:size-[72px]",
                  speaking
                    ? "ring-emerald"
                    : listening
                      ? "ring-gold"
                      : "ring-border",
                )}
              />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h2 id="coach-heading" className="truncate text-base font-bold lg:text-lg">
              {page
                ? `Conversation with ${coach.name}`
                : `Chat with ${coach.name}`}
            </h2>
            {!page && (
              <p className="text-sm text-muted-foreground max-lg:hidden">
                {coach.title} · voice, text or photo
              </p>
            )}
            <p
              role="status"
              className={cn(
                "mt-1 inline-flex items-center gap-1.5 text-xs font-semibold",
                {
                  "text-gold": status.tone === "gold",
                  "text-emerald": status.tone === "emerald",
                  "text-danger": status.tone === "danger",
                  "text-muted-foreground": status.tone === "muted",
                },
              )}
            >
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-current"
              />
              {status.label}
            </p>
          </div>
          {onCoachChange && (
            <CoachCustomizer
              coach={coach}
              voiceEnabled={voiceEnabled}
              onChange={onCoachChange}
              onAuthError={onAuthError}
            >
              {/* A call keeps the voice it started with, so the coach is changed between calls. */}
              <Button
                variant="ghost"
                size={page ? "sm" : "icon"}
                className={cn(
                  "shrink-0 self-start",
                  page ? "min-h-11" : "size-11",
                )}
                disabled={callActive}
                title={
                  callActive
                    ? "End the call to change your coach"
                    : "Change your coach's picture, name or voice"
                }
                aria-label={
                  coach.custom ? "Edit your coach" : "Create your own coach"
                }
              >
                <UserPen aria-hidden="true" />
                {page && (
                  <span className="hidden sm:inline">
                    {coach.custom ? "Edit coach" : "Make it yours"}
                  </span>
                )}
              </Button>
            </CoachCustomizer>
          )}
          {onClose && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11 shrink-0 self-start lg:hidden"
              onClick={onClose}
              aria-label="Close the coach chat"
              title="Back to the lesson"
            >
              <ChevronDown aria-hidden="true" />
            </Button>
          )}
          {!page && (
            <Button
              asChild
              variant="ghost"
              size="icon"
              className="size-11 shrink-0 self-start max-lg:hidden"
              title="Open the full-screen coach"
            >
              <DocumentLink
                href="/learn/coach"
                aria-label="Open the full-screen coach"
              >
                <Maximize2 aria-hidden="true" />
              </DocumentLink>
            </Button>
          )}
        </header>

        <ol
          ref={list}
          aria-label="Conversation with your coach"
          aria-live="polite"
          className="grid min-h-40 flex-1 content-start gap-3 overflow-y-auto p-4 lg:min-h-0"
        >
          {conversationEmpty && page && coachEnabled && (
            <li className="grid gap-4">
              <div className="flex gap-3">
                <Image
                  src={coach.photo}
                  unoptimized={coach.custom}
                  alt=""
                  width={40}
                  height={40}
                  className="size-10 shrink-0 rounded-xl object-cover"
                />
                <p className="rounded-2xl rounded-tl-sm bg-surface-2 px-4 py-3 leading-relaxed">
                  Hi, I&apos;m {coach.name}. I&apos;m here to help you
                  understand tough moments on the road and stay calm behind the
                  wheel.{" "}
                  {voiceEnabled
                    ? "Tap the microphone to talk, type, or share a photo — whatever's easiest."
                    : "Type a question or share a photo to get started."}
                </p>
              </div>
              <div
                className="grid gap-2 sm:grid-cols-2"
                role="group"
                aria-label="Ways to start"
              >
                {starters(session.state, session.decision?.outcome ?? null, practiceStage).map((text) => (
                  <button
                    key={text}
                    type="button"
                    onClick={() => ask(text)}
                    disabled={thinking}
                    className="panel min-h-14 cursor-pointer px-4 py-3 text-left text-sm font-medium transition-colors hover:border-gold hover:bg-gold/10 disabled:opacity-50"
                  >
                    {text}
                  </button>
                ))}
              </div>
            </li>
          )}
          {conversationEmpty && !(page && coachEnabled) && (
            <li className="rounded-xl border border-dashed border-border p-4 text-sm leading-relaxed text-muted-foreground">
              {coachEnabled
                ? `Ask ${coach.name} anything about this lesson. Tap the microphone to speak, type a message, or share a photo of a road situation.`
                : "The AI coach isn't connected yet, so chat is switched off. Once an OpenAI key is added to the server settings, you'll be able to talk, type or share photos here."}
            </li>
          )}
          {session.messages.map((message) => {
            const mine = message.role === "student";
            const hasPhoto = message.text.startsWith(photoMarker);
            const text = hasPhoto
              ? message.text.slice(photoMarker.length)
              : message.text;
            const playback =
              audio.status?.messageId === message.id
                ? audio.status.state
                : null;
            // Inside a lesson the same explanation is already shown in full next to the decision, so keep the chat short.
            const explained =
              !page &&
              !mine &&
              session.explanation?.source === "ai" &&
              message.text === session.explanation.text;
            return (
              <li
                key={message.id}
                className={cn(
                  "drive-rise grid max-w-[92%] gap-1.5",
                  mine ? "justify-self-end" : "justify-self-start",
                )}
              >
                <span
                  className={cn(
                    "text-xs font-semibold",
                    mine ? "text-right text-muted-foreground" : "text-gold",
                  )}
                >
                  {mine ? (
                    <>
                      You
                      {message.via === "voice" && (
                        <Mic
                          aria-label="(spoken)"
                          className="ml-1 inline size-3"
                        />
                      )}
                      {message.via === "live" && (
                        <AudioLines
                          aria-label="(live call)"
                          className="ml-1 inline size-3"
                        />
                      )}
                    </>
                  ) : (
                    coach.name
                  )}
                </span>
                <div
                  className={cn(
                    "grid gap-2 rounded-2xl px-4 py-3 leading-relaxed [overflow-wrap:anywhere]",
                    page ? "text-base" : "text-sm",
                    mine
                      ? "rounded-br-sm bg-gold/15"
                      : "rounded-bl-sm bg-surface-2",
                  )}
                >
                  {hasPhoto && <SharedPhoto url={thumbnails[message.id]} />}
                  <p className="whitespace-pre-wrap">
                    {explained
                      ? "I explained your decision in the lesson. Ask me anything about it — why it mattered, or what you could do differently."
                      : text}
                  </p>
                </div>
                {!mine && voiceEnabled && message.via !== "live" && (
                  <div className="flex flex-wrap items-center gap-2">
                    {playback === "playing" ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="min-h-9 text-emerald"
                        onClick={audio.stop}
                      >
                        <VolumeX aria-hidden="true" /> Stop
                      </Button>
                    ) : playback === "loading" ? (
                      <span className="inline-flex min-h-9 items-center gap-1.5 px-2 text-xs text-muted-foreground">
                        <LoaderCircle
                          aria-hidden="true"
                          className="size-3.5 animate-spin"
                        />{" "}
                        Preparing voice…
                      </span>
                    ) : playback === "blocked" ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="min-h-9"
                        onClick={() => void audio.resume()}
                      >
                        <Volume2 aria-hidden="true" /> Tap to hear reply
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        className={cn(
                          "min-h-9",
                          playback === "failed" && "text-danger",
                        )}
                        onClick={() => {
                          audio.unlock();
                          void audio.play(message.id);
                        }}
                      >
                        {playback === "failed" ? (
                          <>
                            <RotateCcw aria-hidden="true" /> Audio failed —
                            retry
                          </>
                        ) : (
                          <>
                            <Volume2 aria-hidden="true" /> Listen
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
          {/* The call's turns, captioned as they are spoken; each becomes a saved message when it is finished. */}
          {captions.map((turn) => {
            const mine = turn.role === "student";
            const photo = turn.text.startsWith(photoMarker);
            return (
              <li
                key={turn.id}
                aria-busy={turn.pending}
                className={cn(
                  "drive-rise grid max-w-[92%] gap-1.5",
                  mine ? "justify-self-end" : "justify-self-start",
                )}
              >
                <span
                  className={cn(
                    "text-xs font-semibold",
                    mine ? "text-right text-muted-foreground" : "text-gold",
                  )}
                >
                  {mine ? (
                    <>
                      You
                      <AudioLines
                        aria-label="(live call)"
                        className="ml-1 inline size-3"
                      />
                    </>
                  ) : (
                    coach.name
                  )}
                </span>
                <div
                  className={cn(
                    "rounded-2xl px-4 py-3 leading-relaxed [overflow-wrap:anywhere]",
                    page ? "text-base" : "text-sm",
                    mine
                      ? "rounded-br-sm bg-gold/15"
                      : "rounded-bl-sm bg-surface-2",
                  )}
                >
                  {turn.pending ? (
                    <Dots />
                  ) : photo ? (
                    <div className="grid gap-2">
                      <SharedPhoto />
                      <p className="whitespace-pre-wrap">
                        {turn.text.slice(photoMarker.length)}
                      </p>
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap">{turn.text}</p>
                  )}
                </div>
              </li>
            );
          })}
          {sending && (
            <li className="drive-rise grid max-w-[92%] justify-self-end gap-1.5" aria-busy="true">
              <span className="text-right text-xs font-semibold text-muted-foreground">
                You
                {sending.via === "voice" && <Mic aria-label="(spoken)" className="ml-1 inline size-3" />}
              </span>
              <div className={cn("grid gap-2 rounded-2xl rounded-br-sm bg-gold/15 px-4 py-3 leading-relaxed [overflow-wrap:anywhere]", page ? "text-base" : "text-sm")}>
                {sending.photo && <SharedPhoto url={sending.photo} />}
                <p className="whitespace-pre-wrap">{sending.text || "Transcribing…"}</p>
              </div>
            </li>
          )}
          {phase === "processing" && (
            <li
              className="justify-self-start rounded-2xl rounded-bl-sm bg-surface-2 px-4 py-3"
              aria-label={`${coach.name} is ${writing ? "answering" : "thinking"}`}
            >
              {writing ? <p className={cn("whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere]", page ? "text-base" : "text-sm")}>{writing}</p> : <Dots />}
            </li>
          )}
        </ol>

        <div className="grid gap-3 border-t border-border p-4">
          {error && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm"
            >
              <span>{error.message}</span>
              {error.retry && (
                <Button
                  size="sm"
                  variant="outline"
                  className="min-h-9"
                  onClick={error.retry}
                >
                  <RotateCcw aria-hidden="true" /> Retry
                </Button>
              )}
            </div>
          )}
          {recorder.state === "denied" && (
            <div
              role="alert"
              className="grid justify-items-start gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm text-muted-foreground"
            >
              <p>
                Microphone access is blocked. To talk to your coach, allow the
                microphone in your browser&apos;s site settings (the icon next
                to the address bar), then try again. You can type or share a
                photo in the meantime.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="min-h-9"
                onClick={recorder.reset}
              >
                <Mic aria-hidden="true" /> Try the microphone again
              </Button>
            </div>
          )}
          {recorder.state === "unsupported" && (
            <p
              role="status"
              className="rounded-xl bg-surface-2 px-3 py-2 text-sm text-muted-foreground"
            >
              No microphone is available on this device or browser. You can type
              or share a photo instead.
            </p>
          )}
          {recorder.state === "error" && (
            <p
              role="alert"
              className="rounded-xl bg-surface-2 px-3 py-2 text-sm text-muted-foreground"
            >
              The recording stopped unexpectedly. Tap the microphone to try
              again.
            </p>
          )}

          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={pickImage}
          />
          {preparing && (
            <p
              role="status"
              className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-muted-foreground"
            >
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin"
              />{" "}
              {callLive
                ? `Sharing your photo with ${coach.name}…`
                : "Preparing your photo…"}
            </p>
          )}
          {attachment ? (
            <div className="flex items-center gap-3 rounded-xl border border-gold/40 bg-background p-2">
              <Thumb
                src={attachment.url}
                alt="Photo you are about to share"
                className="size-14 rounded-lg object-cover"
              />
              <p className="min-w-0 flex-1 text-sm">
                <span className="block truncate font-medium">
                  {attachment.name}
                </span>
                <span className="block text-xs text-muted-foreground">
                  Ask about it, type, or tap the mic and talk
                </span>
              </p>
              <Button
                variant="ghost"
                size="icon"
                className="size-10"
                onClick={discardAttachment}
                aria-label="Remove photo"
                disabled={thinking}
              >
                <X aria-hidden="true" />
              </Button>
            </div>
          ) : (
            inView && (
              <div className="flex items-center gap-3 rounded-xl border border-border bg-background p-2">
                <Thumb
                  src={inView.url}
                  alt="Photo your coach is looking at"
                  className="size-10 rounded-lg object-cover"
                />
                <p className="min-w-0 flex-1 text-xs text-muted-foreground">
                  <span className="block font-semibold text-foreground">
                    {coach.name} can see this photo
                  </span>
                  Ask follow-up questions about it
                  {callActive ? " during the call" : ""}.
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  className="min-h-9"
                  onClick={() => setInView(null)}
                  aria-label="Stop sharing this photo with the coach"
                  disabled={thinking}
                >
                  <X aria-hidden="true" /> Done
                </Button>
              </div>
            )
          )}

          {call.status.message && !callActive && (
            <div
              role="alert"
              className="grid justify-items-start gap-2 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm"
            >
              <p>{call.status.message}</p>
            </div>
          )}
          {callActive ? (
            <div
              className="@container rounded-xl border border-emerald/40 bg-emerald/10 p-3"
              role="group"
              aria-label="Live call with your coach"
            >
              {/* On a wide card the video sits beside the controls, so the conversation above stays readable. */}
              <div className={cn("grid gap-3", call.status.video && "@xl:grid-cols-[17rem_minmax(0,1fr)] @xl:items-center")}>
              {call.status.video && (
                <CoachVideo
                  video={call.status.video}
                  label={`Live video of ${coach.name}, your AI coach`}
                  speaking={call.status.activity === "speaking"}
                />
              )}
              <div className="grid min-w-0 gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className={cn("relative shrink-0", call.status.video && "hidden")}>
                  {callLive && call.status.activity === "speaking" && (
                    <span
                      aria-hidden="true"
                      className="drive-pulse absolute inset-0 rounded-full bg-emerald/40"
                    />
                  )}
                  <Image
                    src={coach.photo}
                    unoptimized={coach.custom}
                    alt=""
                    width={44}
                    height={44}
                    className={cn(
                      "relative size-11 rounded-full object-cover ring-2 transition-colors",
                      callLive && call.status.activity === "speaking"
                        ? "ring-emerald"
                        : call.status.activity === "hearing"
                          ? "ring-gold"
                          : "ring-border",
                    )}
                  />
                </span>
                <p className="min-w-0 flex-1 text-sm" aria-live="polite">
                  <span className="flex min-w-0 items-center gap-2 font-semibold">
                    {!callLive ? (
                      <LoaderCircle
                        aria-hidden="true"
                        className="size-4 shrink-0 animate-spin text-emerald"
                      />
                    ) : (
                      <VoiceWave
                        active={
                          !call.status.muted &&
                          (call.status.activity === "speaking" ||
                            call.status.activity === "hearing")
                        }
                        tone={
                          call.status.activity === "hearing"
                            ? "gold"
                            : "emerald"
                        }
                      />
                    )}
                    <span className="truncate">
                      {callHeadline(call.status, coach.name)}
                    </span>
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {callLive
                      ? `${Math.floor(call.status.secondsLeft / 60)}:${String(call.status.secondsLeft % 60).padStart(2, "0")} left · ${call.status.activity === "speaking" ? "talk any time to interrupt" : "speak naturally, then pause"}`
                      : call.status.avatar === "connecting"
                        ? `Getting ${coach.name} on video…`
                        : "Allow the microphone if your browser asks"}
                  </span>
                </p>
              </div>
              {callLive && call.status.secondsLeft <= 60 && (
                <p role="status" className="text-sm font-semibold text-gold-light">
                  Less than a minute left on this call. Your progress is saved.
                </p>
              )}
              {avatarNotice(call.status, coach.name) && (
                <p role="status" className="text-sm text-muted-foreground">
                  {avatarNotice(call.status, coach.name)}
                </p>
              )}
              {/* Actions get their own row of equal, labelled buttons so none can be pushed out of a narrow panel. */}
              <div
                className={cn(
                  "grid gap-2",
                  callLive ? "grid-cols-3" : "grid-cols-1",
                )}
              >
                {callLive && (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-auto min-h-14 min-w-0 flex-col gap-1 px-1 py-2 text-xs"
                    onClick={() => fileInput.current?.click()}
                    disabled={!canTakePhoto}
                    aria-label={`Show ${coach.name} a photo`}
                    title="Show a photo"
                  >
                    {preparing ? (
                      <LoaderCircle
                        aria-hidden="true"
                        className="animate-spin"
                      />
                    ) : (
                      <ImagePlus aria-hidden="true" />
                    )}
                    <span className="truncate">Photo</span>
                  </Button>
                )}
                {callLive && (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-auto min-h-14 min-w-0 flex-col gap-1 px-1 py-2 text-xs"
                    onClick={call.toggleMute}
                    aria-pressed={call.status.muted}
                    aria-label={
                      call.status.muted
                        ? "Unmute microphone"
                        : "Mute microphone"
                    }
                  >
                    {call.status.muted ? (
                      <MicOff aria-hidden="true" />
                    ) : (
                      <Mic aria-hidden="true" />
                    )}
                    <span className="truncate">
                      {call.status.muted ? "Unmute" : "Mute"}
                    </span>
                  </Button>
                )}
                <Button
                  type="button"
                  variant="destructive"
                  className="h-auto min-h-14 min-w-0 flex-col gap-1 px-1 py-2 text-xs"
                  onClick={() => call.end()}
                >
                  <PhoneOff aria-hidden="true" />
                  <span className="truncate">End call</span>
                </Button>
              </div>
              {call.status.message && (
                <p role="alert" className="text-sm text-danger">
                  {call.status.message}
                </p>
              )}
              {call.status.audioBlocked && (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 justify-self-start"
                  onClick={() => void call.resumeAudio()}
                >
                  <Volume2 aria-hidden="true" /> Tap to hear {coach.name}
                </Button>
              )}
              </div>
              </div>
            </div>
          ) : listening ? (
            <div
              className="grid gap-3 rounded-xl border border-gold/40 bg-gold/10 p-3"
              role="group"
              aria-label="Recording"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="relative grid size-10 shrink-0 place-items-center">
                  <span
                    aria-hidden="true"
                    className="drive-pulse absolute inset-0 rounded-full bg-danger/50"
                  />
                  <Mic
                    aria-hidden="true"
                    className="relative size-5 text-danger"
                  />
                </span>
                <p className="min-w-0 flex-1 text-sm">
                  <span className="font-semibold">
                    Listening… {recorder.seconds}s
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    Speak, then tap Send · max {maxRecordingSeconds}s
                  </span>
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 min-w-0"
                  onClick={recorder.cancel}
                >
                  <X aria-hidden="true" /> Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  className="min-h-11 min-w-0"
                  onClick={toggleMic}
                  aria-label="Stop and send your voice message"
                >
                  <Square aria-hidden="true" className="fill-current" /> Send
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid min-w-0 gap-2">
            {realtimeEnabled && (
              // The full coach page introduces the call where the live video will appear; the lesson panel has room for the button only.
              <div className={cn("grid min-w-0 gap-3", variant === "page" && "grid-cols-[auto_minmax(0,1fr)] items-center rounded-xl border border-gold/40 bg-gold/10 p-3 sm:gap-x-4")}>
                {variant === "page" && (
                  <>
                    <Image
                      src={coach.photo}
                      unoptimized={coach.custom}
                      alt=""
                      width={176}
                      height={118}
                      className="size-14 rounded-xl object-cover ring-2 ring-gold/60 sm:row-span-2 sm:h-[7.375rem] sm:w-44"
                    />
                    <div className="min-w-0 sm:self-end">
                      <p className="font-semibold [overflow-wrap:anywhere]">
                        {hasVideo ? `See and talk to ${coach.name}` : `Talk to ${coach.name}`}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {hasVideo ? "Live video that speaks with you. Uses your microphone." : "A live voice call. Uses your microphone."}
                      </p>
                    </div>
                  </>
                )}
                <Button
                  type="button"
                  className={cn("min-h-11 w-full min-w-0 rounded-xl", variant === "page" && "col-span-2 sm:col-span-1 sm:w-fit sm:self-start sm:px-6")}
                  onClick={startLive}
                  disabled={!coachEnabled || thinking}
                >
                  {hasVideo ? <Video aria-hidden="true" /> : <AudioLines aria-hidden="true" />}
                  <span className="truncate">{hasVideo ? "Start video call" : "Start voice call"}{variant === "page" ? "" : ` with ${coach.name}`}</span>
                </Button>
              </div>
            )}
            <form
              onSubmit={submitText}
              className="flex min-w-0 items-end gap-2"
            >
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-11 shrink-0 rounded-xl"
                aria-label="Share a photo"
                title="Share a photo (you can also paste or drop one)"
                disabled={!canTakePhoto}
                onClick={() => fileInput.current?.click()}
              >
                {preparing ? (
                  <LoaderCircle aria-hidden="true" className="animate-spin" />
                ) : (
                  <ImagePlus aria-hidden="true" />
                )}
              </Button>
              <label htmlFor="coach-text" className="sr-only">
                Message your coach
              </label>
              <textarea
                id="coach-text"
                ref={textBox}
                rows={1}
                maxLength={800}
                value={draft}
                disabled={!coachEnabled}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey)
                    submitText(event);
                }}
                onPaste={pastePhoto}
                placeholder={
                  !coachEnabled
                    ? "Chat is off"
                    : attachment
                      ? "Ask about this photo…"
                      : inView
                        ? "Ask more about the photo…"
                        : "Message…"
                }
                className="max-h-32 min-h-11 w-0 min-w-0 flex-1 resize-none rounded-xl border border-input bg-background px-3 py-3 text-base outline-none focus-visible:border-ring disabled:opacity-60 sm:text-sm"
              />
              {canSend ? (
                <Button
                  type="submit"
                  size="icon"
                  className="size-11 shrink-0 rounded-xl"
                  aria-label="Send message"
                >
                  <Send aria-hidden="true" />
                </Button>
              ) : (
                <Button
                  type="button"
                  size="icon"
                  className="size-11 shrink-0 rounded-xl"
                  onClick={toggleMic}
                  disabled={!coachEnabled || !voiceEnabled || thinking}
                  aria-label={
                    voiceEnabled
                      ? "Record a voice message"
                      : "Voice chat is unavailable"
                  }
                  title={
                    voiceEnabled
                      ? "Record a voice message — tap again to send"
                      : "Voice chat needs the AI coach to be connected"
                  }
                >
                  {thinking ? (
                    <LoaderCircle aria-hidden="true" className="animate-spin" />
                  ) : micBlocked ? (
                    <MicOff aria-hidden="true" />
                  ) : (
                    <Mic aria-hidden="true" />
                  )}
                </Button>
              )}
            </form>
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {(session.messages.length === 0 && page) || callActive || listening
              ? []
              : suggestionsFor(session.state, session.decision?.outcome ?? null, practiceStage).map((text) => (
                  <button
                    key={text}
                    type="button"
                    disabled={thinking || listening || !coachEnabled}
                    onClick={() => ask(text)}
                    className="min-h-9 cursor-pointer rounded-full border border-border px-3 text-xs text-muted-foreground transition-colors hover:border-gold/50 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {text}
                  </button>
                ))}
          </div>
        </div>

        {/* In the phone sheet the long notice is folded away so the conversation keeps the space; it is one tap away. */}
        {(() => {
          const notice = (
            <>
              AI coach · Replies are generated by AI from approved lesson
              content and may be imperfect. Voice messages and live calls are
              transcribed so the conversation can be saved as text; the audio
              itself is not stored. The animated coach is AI-generated video
              made by Anam from the coach&apos;s voice; your own voice is not
              sent to Anam. Photos you share in the chat are converted on your device and
              never stored; the coach sees a photo only while it is shown above
              the message box. Share only road or driving images.
              {coach.placeholderPhoto &&
                " Coach photo pending academy approval."}
            </>
          );
          const box =
            "border-t border-border px-4 py-2.5 text-[0.7rem] leading-relaxed text-muted-foreground";
          return onClose ? (
            <>
              <details className={cn(box, "lg:hidden")}>
                <summary className="cursor-pointer">
                  AI coach · Replies are generated by AI and may be imperfect.{" "}
                  <span className="underline">Privacy details</span>
                </summary>
                <p className="mt-1.5">{notice}</p>
              </details>
              <p className={cn(box, "max-lg:hidden")}>{notice}</p>
            </>
          ) : (
            <p className={box}>{notice}</p>
          );
        })()}
        {dragging && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-2 z-10 grid place-items-center rounded-2xl border-2 border-dashed border-gold bg-background/85"
          >
            <p className="flex items-center gap-2 font-semibold text-gold">
              <ImagePlus className="size-5" /> Drop the photo to share it with{" "}
              {coach.name}
            </p>
          </div>
        )}
      </section>
    );
  },
);
