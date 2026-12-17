"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Square, X } from "lucide-react";
import { Button, toast } from "@/components/kit";
import type { Point } from "@/lib/canvas/geometry";
import { MAX_VOICE_SECONDS } from "@/lib/canvas/schema";
import { clock } from "@/lib/canvas/voice";

/**
 * Recording a voice note. Pick "Voice note", tap where it goes, and talk:
 * the board stays usable, so you can write and point while you explain.
 * Strokes drawn meanwhile keep their times, and the replay plays them in
 * step with the recording (src/lib/canvas/replay.ts).
 */

/** What MediaRecorder should make, best first: Opus in WebM (Chrome, Firefox), AAC in MP4 (Safari). */
const FORMATS = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"];

export type Recording = { blob: Blob; at: Point; duration: number; recordedAt: number };

type Live = { recorder: MediaRecorder; stream: MediaStream; at: Point; startedAt: number; cancelled: boolean };

export function useVoiceRecorder(onDone: (r: Recording) => void) {
  const [live, setLive] = useState<{ at: Point; startedAt: number } | null>(null);
  const ref = useRef<Live | null>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  const start = useCallback(async (at: Point) => {
    if (ref.current) return;
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      toast.error("This browser can't record sound. Try an up-to-date Chrome, Edge, Firefox or Safari.", { id: "voice" });
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      toast.error("Recording needs your microphone. Allow it for this site in your browser's settings, then try again.", { id: "voice" });
      return;
    }
    const mimeType = FORMATS.find((f) => MediaRecorder.isTypeSupported(f));
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 48_000 } : undefined);
    const chunks: Blob[] = [];
    const startedAt = Date.now();
    const me: Live = { recorder, stream, at, startedAt, cancelled: false };
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    recorder.onstop = () => {
      for (const t of stream.getTracks()) t.stop();
      ref.current = null;
      setLive(null);
      if (me.cancelled) return;
      const duration = (Date.now() - startedAt) / 1000;
      if (duration < 0.6 || chunks.length === 0) {
        toast("That was too short to keep.", { id: "voice" });
        return;
      }
      done.current({
        blob: new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/webm" }),
        at,
        duration,
        recordedAt: startedAt,
      });
    };
    recorder.start(1000);
    ref.current = me;
    setLive({ at, startedAt });
  }, []);

  const stop = useCallback(() => {
    const r = ref.current;
    if (r && r.recorder.state !== "inactive") r.recorder.stop();
  }, []);

  const cancel = useCallback(() => {
    const r = ref.current;
    if (!r) return;
    r.cancelled = true;
    if (r.recorder.state !== "inactive") r.recorder.stop();
  }, []);

  // Never keep the microphone after leaving the board.
  useEffect(
    () => () => {
      const r = ref.current;
      if (!r) return;
      r.cancelled = true;
      if (r.recorder.state !== "inactive") r.recorder.stop();
      for (const t of r.stream.getTracks()) t.stop();
    },
    [],
  );

  return { recording: live, start, stop, cancel };
}

/** The bar shown while recording: how long so far, Stop and Cancel. Stops by itself at the longest a note can be. */
export function VoiceRecorderBar({ startedAt, onStop, onCancel }: { startedAt: number; onStop: () => void; onCancel: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  const seconds = (now - startedAt) / 1000;
  useEffect(() => {
    if (seconds >= MAX_VOICE_SECONDS) onStop();
  }, [seconds, onStop]);
  const left = MAX_VOICE_SECONDS - seconds;
  return (
    <div
      role="status"
      aria-live="off"
      className="fixed top-20 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-full bg-foreground py-1.5 pr-1.5 pl-4 text-sm text-background shadow-lg"
      data-testid="voice-recording"
    >
      <span className="relative flex size-2.5" aria-hidden>
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-red opacity-75 motion-reduce:animate-none" />
        <span className="relative inline-flex size-2.5 rounded-full bg-red" />
      </span>
      <Mic className="size-4" aria-hidden />
      <span className="tabular-nums" data-testid="voice-time">
        {clock(seconds)}
      </span>
      <span className="max-sm:hidden">{left < 30 ? `Stops in ${Math.ceil(left)} s` : "Keep writing while you talk"}</span>
      <Button size="sm" variant="light" onClick={onStop} data-testid="voice-stop">
        <Square className="fill-current" /> Stop
      </Button>
      <Button
        size="icon-sm"
        variant="ghost"
        className="text-background hover:bg-background/15"
        onClick={onCancel}
        aria-label="Cancel recording"
        data-testid="voice-cancel"
      >
        <X />
      </Button>
    </div>
  );
}
