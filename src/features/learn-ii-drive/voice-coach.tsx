"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { MessageCircle, Paperclip, Send } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requestDrive } from "./contracts";
import { validatePreviewPhoto } from "./photo-preview";

type Mode = "message" | "voice";
type Attachment = { name: string; data: string };
type Message = { id: string; role: "You" | "Coach"; text: string; image?: Attachment };
type Call = { peer: RTCPeerConnection; channel?: RTCDataChannel; stream?: MediaStream; lease?: string; timer?: number; connectTimer?: number };
const ticket = z.object({ lease: z.uuid(), answer: z.string() });
const endpoint = "/api/drive/voice";

async function prepareAttachment(file: File) {
  const error = await validatePreviewPhoto(file);
  if (error) throw new Error(error);
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("This browser could not prepare the image.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.8, 0.55, 0.3]) {
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.length < 48_000) return { name: file.name, data };
    }
    throw new Error("This image is too detailed to send. Try cropping it first.");
  } finally {
    bitmap.close();
  }
}

function close(call: Call) {
  window.clearTimeout(call.timer);
  window.clearTimeout(call.connectTimer);
  call.stream?.getTracks().forEach((track) => track.stop());
  call.peer.close();
  if (call.lease) {
    void fetch(endpoint, {
      method: "DELETE", keepalive: true, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lease: call.lease }),
    }).catch(() => undefined);
  }
}

const previewMessages: Message[] = [
  { id: "sample-question", role: "You", text: "What should I do when the driver behind keeps getting closer?" },
  { id: "sample-answer", role: "Coach", text: "Stay calm, create more space ahead, and let the other driver pass when it’s safe." },
];
const previewStates = ["Ready", "Connecting", "Conversation", "Connection error"] as const;
type PreviewState = typeof previewStates[number];

export function VoiceCoach({ available, review = false }: { available: boolean; review?: boolean }) {
  const current = useRef<Call | null>(null);
  const player = useRef<HTMLAudioElement>(null);
  const [status, setStatus] = useState("");
  const [mode, setMode] = useState<Mode>("message");
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState<Attachment>();
  const [preparing, setPreparing] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [waiting, setWaiting] = useState(false);
  const [inputError, setInputError] = useState("");
  const [preview, setPreview] = useState<PreviewState>("Ready");
  const [voice, setVoice] = useState<"marin" | "cedar">("marin");
  const [active, setActive] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [muted, setMuted] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const canPreview = review && !available;
  const previewActive = canPreview && preview === "Conversation";
  const shownMessages = previewActive ? previewMessages : messages;

  useEffect(() => {
    function leave() {
      const call = current.current;
      current.current = null;
      if (call) close(call);
    }
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, []);

  function end(message: string) {
    const call = current.current;
    current.current = null;
    if (call) close(call);
    if (player.current) player.current.srcObject = null;
    setActive(false);
    setConnecting(false);
    setMuted(false);
    setAudioBlocked(false);
    setWaiting(false);
    setStatus(message);
  }

  function send(channel: RTCDataChannel, text: string, image?: Attachment) {
    const content = [
      ...(text ? [{ type: "input_text", text }] : []),
      ...(image ? [{ type: "input_image", image_url: image.data }] : []),
    ];
    const item = JSON.stringify({ type: "conversation.item.create", item: { type: "message", role: "user", content } });
    if (channel.readyState !== "open" || new TextEncoder().encode(item).length > 60_000) {
      throw new Error("This message could not be sent. Try a shorter message or smaller image.");
    }
    channel.send(item);
    channel.send(JSON.stringify({ type: "response.create", response: { output_modalities: ["text"] } }));
    setMessages((items) => [...items, { id: crypto.randomUUID(), role: "You", text, image }]);
    setDraft("");
    setAttachment(undefined);
    setWaiting(true);
    setStatus("Waiting for the coach…");
  }

  async function start(first?: { text: string; image?: Attachment }) {
    if (!available || current.current) return;
    if (typeof RTCPeerConnection === "undefined" || (mode === "voice" && !navigator.mediaDevices?.getUserMedia)) {
      setStatus("Coach chat needs a supported browser and a secure connection.");
      return;
    }
    const call: Call = { peer: new RTCPeerConnection() };
    current.current = call;
    setConnecting(true);
    setStatus(mode === "voice" ? "Waiting for microphone permission…" : "Connecting to your coach…");
    try {
      const stream = mode === "voice" ? await navigator.mediaDevices.getUserMedia({ audio: true, video: false }) : undefined;
      call.stream = stream;
      if (current.current !== call) { close(call); return; }
      setStatus("Connecting to your coach…");
      call.peer.ontrack = ({ track }) => {
        if (current.current !== call || !player.current || track.kind !== "audio") return;
        player.current.srcObject = new MediaStream([track]);
        void player.current.play().catch(() => { if (current.current === call) setAudioBlocked(true); });
      };
      call.peer.onconnectionstatechange = () => {
        if (current.current !== call) return;
        if (call.peer.connectionState === "failed" || call.peer.connectionState === "closed") end("Call disconnected. You can start another call.");
        if (call.peer.connectionState === "disconnected") setStatus("Connection interrupted…");
        if (call.peer.connectionState === "connected" && mode === "voice") setStatus("Connected. Speak when you’re ready.");
      };
      if (stream) for (const track of stream.getAudioTracks()) call.peer.addTrack(track, stream);
      const channel = call.peer.createDataChannel("oai-events");
      call.channel = channel;
      channel.onopen = () => {
        if (current.current !== call) return;
        window.clearTimeout(call.connectTimer);
        setActive(true);
        setConnecting(false);
        try {
          if (first) send(channel, first.text, first.image);
          else channel.send(JSON.stringify({ type: "response.create", response: { instructions: "Briefly introduce the scene and ask what the student would do and why." } }));
        } catch (error) {
          end(error instanceof Error ? error.message : "Could not send your message.");
        }
      };
      channel.onmessage = ({ data }) => {
        if (current.current !== call || typeof data !== "string") return;
        let event: unknown;
        try { event = JSON.parse(data); } catch { return; }
        const parsed = z.object({ type: z.string(), transcript: z.string().optional(), text: z.string().optional(), response: z.object({ status: z.string() }).optional() }).safeParse(event);
        if (!parsed.success) return;
        if (parsed.data.type === "input_audio_buffer.speech_started") setStatus("Listening…");
        if (parsed.data.type === "output_audio_buffer.started") setStatus("Coach speaking…");
        if (parsed.data.type === "output_audio_buffer.stopped") setStatus("Your turn. Speak when you’re ready.");
        const answer = parsed.data.type === "response.output_audio_transcript.done" ? parsed.data.transcript :
          parsed.data.type === "response.output_text.done" ? parsed.data.text : undefined;
        if (answer) {
          const id = crypto.randomUUID();
          setMessages((items) => [...items, { id, role: "Coach", text: answer }]);
        }
        if (parsed.data.type === "response.done" && mode === "message") {
          setWaiting(false);
          setStatus(parsed.data.response?.status === "completed" ? "Ready for your next message." : "The reply was interrupted. You can send another message.");
        }
        if (parsed.data.type === "error") end("Coach chat encountered an error. Try again.");
      };
      const offer = await call.peer.createOffer();
      await call.peer.setLocalDescription(offer);
      const result = await requestDrive(endpoint, ticket, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ offer: offer.sdp, voice, mode }),
      });
      call.lease = result.lease;
      if (current.current !== call) { close(call); return; }
      await call.peer.setRemoteDescription({ type: "answer", sdp: result.answer });
      if (current.current !== call) return;
      call.timer = window.setTimeout(() => end("Voice session ended. You can start another call."), 180_000);
      if (channel.readyState !== "open") call.connectTimer = window.setTimeout(() => end("Connection timed out. Try again."), 12_000);
    } catch (error) {
      if (current.current !== call) return;
      end(error instanceof DOMException && error.name === "NotAllowedError" ? "Microphone access was denied. Check browser permissions and try again." : error instanceof DOMException ? "Could not connect your microphone. Check your device and try again." : error instanceof Error ? error.message : "Could not start voice coaching.");
    }
  }

  function toggleMute() {
    current.current?.stream?.getAudioTracks().forEach((track) => { track.enabled = muted; });
    setMuted(!muted);
  }

  function chooseMode(value: Mode) {
    if (value === mode) return;
    if (current.current) end("Previous chat ended. You can start a new conversation.");
    setMode(value);
  }

  async function attach(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setPreparing(true);
    setInputError("");
    try { setAttachment(await prepareAttachment(file)); }
    catch (error) { setInputError(error instanceof Error ? error.message : "This image could not be opened."); }
    finally { setPreparing(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!available || (!text && !attachment) || preparing || waiting || connecting) return;
    setInputError("");
    const channel = current.current?.channel;
    try {
      if (channel) send(channel, text, attachment);
      else await start({ text, image: attachment });
    } catch (error) {
      setInputError(error instanceof Error ? error.message : "Could not send your message.");
    }
  }

  return (
    <Card className="gap-4 p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-xl font-semibold"><MessageCircle aria-hidden="true" className="size-5 text-primary" /> Coach chat</h2>
      <div role="group" aria-label="Chat mode" className="grid grid-cols-2 gap-2">
        <Button type="button" variant={mode === "message" ? "default" : "outline"} className="min-h-11" aria-pressed={mode === "message"} onClick={() => chooseMode("message")}>Message</Button>
        <Button type="button" variant={mode === "voice" ? "default" : "outline"} className="min-h-11" aria-pressed={mode === "voice"} onClick={() => chooseMode("voice")}>Voice</Button>
      </div>
      <p role="status" className="text-sm text-muted-foreground">{!available ? "Coach chat is unavailable in this review environment. You can still submit your practice decision below." : status || (mode === "voice" ? "Start a call to speak with your coach." : "Ask about the road scene or attach a road image.")}{muted && " Microphone muted."}</p>
      {canPreview && <div className="grid gap-2 rounded-lg border border-primary/35 bg-primary/5 p-3">
        <label htmlFor="chat-preview-state" className="text-sm font-semibold text-primary">UI preview · Chat state</label>
        <select id="chat-preview-state" value={preview} onChange={(event) => setPreview(previewStates.find((value) => value === event.target.value) ?? "Ready")} className="min-h-11 rounded-lg border border-input bg-background px-3 text-sm">
          {previewStates.map((state) => <option key={state}>{state}</option>)}
        </select>
        {preview === "Connecting" && <p role="status" className="text-sm text-muted-foreground">Sample status · Connecting to your coach…</p>}
        {preview === "Connection error" && <p role="status" className="text-sm text-destructive">Sample error · Could not connect to the coach. Try again.</p>}
        {previewActive && <p className="text-sm text-muted-foreground">The example conversation below is sample content.</p>}
      </div>}
      {shownMessages.length > 0 && <ol aria-label="Conversation" aria-live="polite" className="grid max-h-64 gap-2 overflow-y-auto rounded-lg border bg-background p-3">
        {shownMessages.map((message) => <li key={message.id} className="rounded-lg border bg-card p-3 [overflow-wrap:anywhere]">
          <p className="text-xs font-semibold text-primary">{message.role}</p>
          {message.text && <p className="mt-1 whitespace-pre-wrap text-sm">{message.text}</p>}
          {message.image && <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground"><Paperclip aria-hidden="true" className="size-4" />{message.image.name}</p>}
        </li>)}
      </ol>}
      <audio ref={player} autoPlay />
      {mode === "message" && (
        <form className="grid gap-3" onSubmit={(event) => void submit(event)}>
          <label htmlFor="coach-message" className="text-sm font-medium">Your message</label>
          <textarea id="coach-message" maxLength={1500} rows={3} value={draft} onChange={(event) => setDraft(event.target.value)} className="min-w-0 rounded-lg border border-input bg-background p-3 focus-visible:outline-2 focus-visible:outline-ring" placeholder="What would you do in this situation?" />
          <p className="text-sm text-muted-foreground">Optional JPEG or PNG of a road scene. Attach only images you’re authorized to share.</p>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-input px-3 text-sm focus-within:outline-2 focus-within:outline-ring">
            <Paperclip aria-hidden="true" className="size-4" /> {preparing ? "Preparing image…" : "Attach image"}
            <input className="sr-only" type="file" accept="image/jpeg,image/png" onChange={(event) => void attach(event)} disabled={preparing || connecting} />
          </label>
          {attachment && <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="break-all">{attachment.name}</span><Button type="button" variant="ghost" className="min-h-11" onClick={() => setAttachment(undefined)}>Remove image</Button></div>}
          {inputError && <p role="alert" className="text-sm text-destructive">{inputError}</p>}
          <Button className="min-h-12" type="submit" disabled={!available || (!draft.trim() && !attachment) || preparing || waiting || connecting}><Send aria-hidden="true" /> Send message</Button>
        </form>
      )}
      {mode === "voice" && !active && !connecting && (
        <div className="grid gap-2">
          <label htmlFor="practice-voice" className="text-sm font-medium">Coach voice</label>
          <select id="practice-voice" value={voice} onChange={(event) => setVoice(event.target.value === "cedar" ? "cedar" : "marin")} className="min-h-11 rounded-lg border border-input bg-background px-3">
            <option value="marin">Marin</option><option value="cedar">Cedar</option>
          </select>
          <Button className="min-h-12" disabled={!available} onClick={() => void start()}>Start voice chat</Button>
        </div>
      )}
      {(connecting || active) && <div className="flex flex-wrap gap-2">
        {active && mode === "voice" && <Button variant="outline" className="min-h-11" onClick={toggleMute}>{muted ? "Unmute microphone" : "Mute microphone"}</Button>}
        <Button variant="ghost" className="min-h-11" onClick={() => end("Chat ended.")}>{connecting ? "Cancel connection" : "End chat"}</Button>
      </div>}
      {audioBlocked && <Button variant="outline" className="min-h-11" onClick={() => void player.current?.play().then(() => setAudioBlocked(false)).catch(() => undefined)}>Enable coach audio</Button>}
      {previewActive && mode === "voice" && <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled className="min-h-11">Mute microphone</Button>
        <Button variant="outline" disabled className="min-h-11">End voice chat</Button>
      </div>}
    </Card>
  );
}
