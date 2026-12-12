"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, UserRound } from "lucide-react";
import type { Room } from "livekit-client";
import { Button } from "@/components/ui/button";
import { liveConnectionSchema } from "../avatar-contracts";
import { lessonRequest, postJson } from "../contracts";

type Connection = {
  room?: Room;
  microphone?: MediaStream;
  lease?: string;
  timer?: number;
};

async function release(connection: Connection) {
  window.clearTimeout(connection.timer);
  connection.microphone?.getTracks().forEach((track) => track.stop());
  const disconnected = connection.room?.disconnect().catch(() => undefined);
  if (connection.lease) {
    const response = await fetch("/api/drive/live", {
      method: "DELETE", keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lease: connection.lease }),
    });
    if (!response.ok) throw new Error("Live session cleanup could not be confirmed.");
  }
  await disconnected;
}

export function LiveCoach({ name, scenarioId }: { name: string; scenarioId: string }) {
  const current = useRef<Connection | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const [status, setStatus] = useState("Ready to connect");
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [muted, setMuted] = useState(false);
  const [videoVisible, setVideoVisible] = useState(false);
  const [needsAudio, setNeedsAudio] = useState(false);
  const [caption, setCaption] = useState("");

  useEffect(() => {
    function exit() {
      const connection = current.current;
      current.current = null;
      if (connection) void release(connection).catch(() => undefined);
    }
    window.addEventListener("pagehide", exit);
    return () => {
      window.removeEventListener("pagehide", exit);
      exit();
    };
  }, []);

  async function end(message: string) {
    const connection = current.current;
    current.current = null;
    setActive(false);
    setBusy(true);
    setVideoVisible(false);
    setNeedsAudio(false);
    setCaption("");
    setStatus(message);
    try {
      if (connection) await release(connection);
    } catch {
      setStatus("Microphone disconnected. The live session will expire automatically.");
    } finally {
      setBusy(false);
    }
  }

  async function start() {
    if (current.current || busy) return;
    const connection: Connection = {};
    current.current = connection;
    setBusy(true);
    setMuted(false);
    setStatus("Requesting microphone access…");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Microphone access requires a supported browser and a secure connection.");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      if (current.current !== connection) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      connection.microphone = stream;
      setStatus("Connecting to your coach…");
      const { Room, RoomEvent, Track } = await import("livekit-client");
      if (current.current !== connection) return;
      const ticket = await lessonRequest("/api/drive/live", liveConnectionSchema, postJson({ scenarioId }));
      connection.lease = ticket.lease;
      if (current.current !== connection) {
        await release(connection);
        return;
      }
      const room = new Room({ adaptiveStream: true });
      connection.room = room;
      room.on(RoomEvent.TrackSubscribed, (track) => {
        if (current.current !== connection) return;
        if (track.kind === Track.Kind.Video && video.current) {
          track.attach(video.current);
          setVideoVisible(true);
        }
        if (track.kind === Track.Kind.Audio && audio.current) {
          track.attach(audio.current);
          setNeedsAudio(true);
        }
      });
      room.on(RoomEvent.TrackUnsubscribed, (track) => {
        track.detach();
        if (current.current === connection && track.kind === Track.Kind.Video) setVideoVisible(false);
      });
      room.on(RoomEvent.Disconnected, () => {
        if (current.current === connection) void end("Coach disconnected. You can reconnect.");
      });
      room.on(RoomEvent.Reconnecting, () => {
        if (current.current === connection) setStatus("Reconnecting…");
      });
      room.on(RoomEvent.Reconnected, () => {
        if (current.current === connection) setStatus("Connected");
      });
      room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        if (current.current !== connection) return;
        if (speakers.some((speaker) => speaker !== room.localParticipant)) setStatus("Coach speaking");
        else if (speakers.includes(room.localParticipant)) setStatus("Listening to you");
        else setStatus("Connected");
      });
      room.on(RoomEvent.TranscriptionReceived, (segments, participant) => {
        if (current.current !== connection || !participant || participant === room.localParticipant) return;
        const text = segments.at(-1)?.text;
        if (text) setCaption(text.slice(0, 500));
      });
      await room.connect(ticket.url, ticket.token);
      if (current.current !== connection) {
        await release(connection);
        return;
      }
      const track = stream.getAudioTracks()[0];
      if (!track) throw new Error("No microphone track is available.");
      await room.localParticipant.publishTrack(track, { source: Track.Source.Microphone });
      if (current.current !== connection) {
        await release(connection);
        return;
      }
      connection.timer = window.setTimeout(() => {
        if (current.current === connection) void end("Live practice time ended. You can reconnect.");
      }, Math.max(0, ticket.expiresAt - Date.now()));
      setActive(true);
      setStatus("Connected");
    } catch (error) {
      if (current.current !== connection) return;
      const permissionDenied = error instanceof DOMException && ["NotAllowedError", "SecurityError"].includes(error.name);
      const noDevice = error instanceof DOMException && ["NotFoundError", "NotReadableError"].includes(error.name);
      const message = permissionDenied ? "Microphone access was denied. Check your browser permissions." :
        noDevice ? "No microphone is available. Check your device and try again." :
          error instanceof Error && !(error instanceof DOMException) ? error.message : "Could not connect to your coach. Try again.";
      await end(message);
    } finally {
      if (!current.current || current.current === connection) setBusy(false);
    }
  }

  function toggleMicrophone() {
    const track = current.current?.microphone?.getAudioTracks()[0];
    if (!track || !active) return;
    track.enabled = muted;
    setMuted(!muted);
  }

  async function enableAudio() {
    try {
      await current.current?.room?.startAudio();
      await audio.current?.play();
      setNeedsAudio(false);
    } catch {
      setStatus("Your browser blocked coach audio. Select Enable coach audio to retry.");
    }
  }

  return (
    <section aria-label="Live coach" className="panel-gold grid gap-4 p-5">
      <h2 className="text-xl font-semibold">{name}</h2>
      <div className="relative grid aspect-[9/16] max-h-[60vh] w-full place-items-center overflow-hidden rounded-xl border bg-background">
        <video ref={video} autoPlay playsInline muted className={`absolute inset-0 size-full object-contain ${videoVisible ? "opacity-100" : "opacity-0"}`} aria-label="Personalized live coach video" />
        {!videoVisible && <UserRound aria-hidden="true" className="size-9 text-primary" />}
      </div>
      <audio ref={audio} autoPlay onPlaying={() => setNeedsAudio(false)} aria-label="Live coach audio" />
      <p role="status" className="text-sm text-muted-foreground">{status}{active && muted && " · Microphone muted"}</p>
      {caption && <p className="rounded-lg border bg-background p-3 text-sm" aria-live="polite">{caption}</p>}
      {active ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="min-h-11" onClick={toggleMicrophone}>
            {muted ? <Mic aria-hidden="true" /> : <MicOff aria-hidden="true" />}
            {muted ? "Unmute microphone" : "Mute microphone"}
          </Button>
          <Button type="button" variant="ghost" className="min-h-11" onClick={() => void end("Live session ended.")}>End live session</Button>
        </div>
      ) : (
        <Button type="button" className="min-h-12" disabled={busy} onClick={() => void start()}>
          <Mic aria-hidden="true" /> {busy ? "Please wait…" : "Connect microphone"}
        </Button>
      )}
      {needsAudio && <Button type="button" variant="outline" className="min-h-11" onClick={() => void enableAudio()}>Enable coach audio</Button>}
    </section>
  );
}
