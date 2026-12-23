"use client";

import { Check, FileAudio, Loader2, Mic, Square, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, Dialog, DialogContent, Input, Label } from "@/components/kit";
import { CHUNK_SECONDS, LECTURE_RATE, chunkSamples, decodeLecture, encodeWav, hasSound } from "@/lib/lecture/audio";
import type { LecturePlan, Segment } from "@/lib/lecture/layout";
import { MAX_LECTURE_SECONDS } from "@/lib/canvas/schema";
import { clock } from "@/lib/canvas/voice";
import { cn } from "@/lib/utils";
import type { LectureRecording } from "./board";

/*
 * Lecture to board: record a lecture (or pick a recording or a video of
 * one), and it's transcribed a few minutes at a time, made into notes by
 * the AI, and laid out on the board: a frame per topic, equations, key
 * words, a mind map and flashcards, each heading playing the recording
 * from its moment.
 */

/** The biggest file read in the browser. */
const MAX_FILE_BYTES = 500 * 1024 * 1024;

type Step = "decode" | "transcribe" | "plan" | "board";
const STEPS: { id: Step; label: string }[] = [
  { id: "decode", label: "Listening to the recording" },
  { id: "transcribe", label: "Writing down what was said" },
  { id: "plan", label: "Making notes" },
  { id: "board", label: "Putting it on the board" },
];

type Phase =
  | { kind: "choose" }
  | { kind: "recording"; started: number }
  | { kind: "working"; step: Step; done: number; total: number; length: number }
  | { kind: "error"; message: string };

/** The AI calls a lecture uses: one per few minutes, and one for the notes. */
export function lectureCalls(seconds: number) {
  return Math.max(1, Math.ceil(seconds / CHUNK_SECONDS)) + 1;
}

async function postJson<T>(url: string, body: unknown, signal: AbortSignal): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error ?? `That didn't work (${res.status}).`);
  return json as T;
}

export function LectureDialog({
  open,
  onClose,
  onBuild,
  onCallsUsed,
}: {
  open: boolean;
  onClose: () => void;
  /** Lay the notes out on the board; how many frames went on, and whether the recording was kept. */
  onBuild: (plan: LecturePlan, recording: LectureRecording | null) => Promise<{ frames: number; kept: boolean } | null>;
  /** The AI allowance changed (a response's headers). */
  onCallsUsed?: (res: Response) => void;
}) {
  const [phase, setPhase] = useState<Phase>({ kind: "choose" });
  const [hint, setHint] = useState("");
  const [now, setNow] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // the recording timer
  useEffect(() => {
    if (phase.kind !== "recording") return;
    const t = setInterval(() => {
      const elapsed = (Date.now() - phase.started) / 1000;
      setNow(elapsed);
      if (elapsed >= MAX_LECTURE_SECONDS) recorderRef.current?.stop();
    }, 250);
    return () => clearInterval(t);
  }, [phase]);

  const close = () => {
    abortRef.current?.abort();
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.onstop = null;
      recorderRef.current.stop();
    }
    recorderRef.current?.stream.getTracks().forEach((t) => t.stop());
    recorderRef.current = null;
    setPhase({ kind: "choose" });
    onClose();
  };

  const run = async (file: Blob, kind: "voice" | "video") => {
    const abort = new AbortController();
    abortRef.current = abort;
    try {
      setPhase({ kind: "working", step: "decode", done: 0, total: 0, length: 0 });
      if (file.size > MAX_FILE_BYTES) throw new Error("That file is over 500 MB. Try a recording of just the sound, or a shorter part.");
      const { samples, duration } = await decodeLecture(file);
      if (duration > MAX_LECTURE_SECONDS + 5)
        throw new Error(`That's over ${MAX_LECTURE_SECONDS / 3600} hours. Try one lecture at a time.`);
      if (abort.signal.aborted) return;
      const chunks = chunkSamples(samples, LECTURE_RATE).filter((c) => hasSound(c.samples));
      if (!chunks.length) throw new Error("Nothing could be heard in that recording.");
      const segments: Segment[] = [];
      for (let i = 0; i < chunks.length; i++) {
        setPhase({ kind: "working", step: "transcribe", done: i, total: chunks.length, length: duration });
        const form = new FormData();
        form.set("file", new Blob([encodeWav(chunks[i].samples, LECTURE_RATE)], { type: "audio/wav" }), "piece.wav");
        form.set("offset", String(chunks[i].offset));
        const res = await fetch("/api/lecture/transcribe", { method: "POST", body: form, signal: abort.signal });
        const json = await res.json().catch(() => null);
        if (!res.ok) throw new Error(json?.error ?? `Transcribing failed (${res.status}).`);
        onCallsUsed?.(res);
        segments.push(...((json?.segments ?? []) as Segment[]));
      }
      if (!segments.length) throw new Error("No words could be made out in that recording.");
      setPhase({ kind: "working", step: "plan", done: chunks.length, total: chunks.length, length: duration });
      const { plan } = await postJson<{ plan: LecturePlan }>(
        "/api/lecture/plan",
        { segments, hint: hint.trim() || undefined },
        abort.signal,
      );
      setPhase({ kind: "working", step: "board", done: chunks.length, total: chunks.length, length: duration });
      const placed = await onBuild(plan, { blob: file, duration, kind });
      if (!placed) throw new Error("The notes couldn't be put on this board.");
      setPhase({ kind: "choose" });
      onClose();
    } catch (err) {
      if (abort.signal.aborted || (err instanceof DOMException && err.name === "AbortError")) return;
      setPhase({ kind: "error", message: err instanceof Error ? err.message : "Something went wrong." });
    }
  };

  const startRecording = async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true } });
    } catch {
      setPhase({ kind: "error", message: "The microphone couldn't be used. Allow it for this site, or upload a recording instead." });
      return;
    }
    const mime = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
    const recorder = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32_000 });
    const parts: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      recorderRef.current = null;
      const blob = new Blob(parts, { type: (recorder.mimeType || "audio/webm").split(";")[0] });
      void run(blob, "voice");
    };
    recorder.start(10_000);
    recorderRef.current = recorder;
    setNow(0);
    setPhase({ kind: "recording", started: Date.now() });
  };

  const pick = (file: File | undefined) => {
    if (!file) return;
    const video = file.type.startsWith("video/");
    // Some browsers call an .m4a "audio/x-m4a": it's an MP4 recording.
    const type = file.type === "audio/x-m4a" ? "audio/mp4" : file.type;
    void run(type === file.type ? file : new Blob([file], { type }), video ? "video" : "voice");
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent
        title="Lecture to board"
        description="Record a lecture, or pick a recording or video of one. It's written down and made into notes on the board: a frame for each topic, the equations, key words, a mind map and flashcards. Each topic plays the recording from that moment."
      >
        <div data-testid="lecture-dialog" className="space-y-4">
          {phase.kind === "choose" ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => void startRecording()}
                  className="flex flex-col items-start gap-1 rounded-xl border p-4 text-left outline-none hover:border-green hover:bg-muted focus-visible:ring-2 focus-visible:ring-green"
                  data-testid="lecture-record"
                >
                  <Mic className="size-5 text-green" aria-hidden />
                  <span className="font-semibold">Record it now</span>
                  <span className="text-sm text-grey-600">Leave this open during the lecture, up to 3 hours.</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex flex-col items-start gap-1 rounded-xl border p-4 text-left outline-none hover:border-green hover:bg-muted focus-visible:ring-2 focus-visible:ring-green"
                  data-testid="lecture-upload"
                >
                  <Upload className="size-5 text-green" aria-hidden />
                  <span className="font-semibold">Pick a recording</span>
                  <span className="text-sm text-grey-600">MP3, M4A, WAV, WebM, or a video (MP4, MOV).</span>
                </button>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="audio/*,video/*,.m4a,.mp3,.wav"
                className="hidden"
                data-testid="lecture-file"
                onChange={(e) => {
                  pick(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <div className="space-y-1.5">
                <Label htmlFor="lecture-hint">What&rsquo;s it about? (optional)</Label>
                <Input
                  id="lecture-hint"
                  value={hint}
                  onChange={(e) => setHint(e.target.value)}
                  placeholder="e.g. A-level physics: waves"
                  maxLength={200}
                />
              </div>
              <p className="text-xs leading-snug text-grey-500">
                Uses one AI call of your allowance for every {CHUNK_SECONDS / 60} minutes, plus one for the notes: about{" "}
                {lectureCalls(3600)} for an hour-long lecture.
              </p>
            </>
          ) : phase.kind === "recording" ? (
            <div className="flex flex-col items-center gap-3 py-4">
              <span className="relative flex size-14 items-center justify-center rounded-full bg-red/10 text-red">
                <span className="absolute inset-0 animate-ping rounded-full bg-red/20 motion-reduce:animate-none" aria-hidden />
                <Mic className="size-6" aria-hidden />
              </span>
              <p className="text-3xl font-semibold tabular-nums" aria-live="off">
                {clock(now)}
              </p>
              <p className="text-sm text-grey-600">Recording. Keep this tab open until the lecture ends.</p>
              <Button onClick={() => recorderRef.current?.stop()} data-testid="lecture-stop">
                <Square /> Stop and make notes
              </Button>
            </div>
          ) : phase.kind === "working" ? (
            <ol className="space-y-2.5 py-2" aria-live="polite" data-testid="lecture-progress">
              {STEPS.map((s, i) => {
                const at = STEPS.findIndex((x) => x.id === phase.step);
                const state = i < at ? "done" : i === at ? "now" : "later";
                return (
                  <li key={s.id} className={cn("flex items-center gap-3 text-sm", state === "later" && "text-grey-400")} data-state={state}>
                    <span className="grid size-6 place-items-center">
                      {state === "done" ? (
                        <Check className="size-4 text-green" aria-label="Done" />
                      ) : state === "now" ? (
                        <Loader2 className="size-4 animate-spin text-green" aria-label="Working" />
                      ) : (
                        <FileAudio className="size-4" aria-hidden />
                      )}
                    </span>
                    <span className={cn(state === "now" && "font-medium")}>
                      {s.label}
                      {s.id === "transcribe" && state === "now" && phase.total
                        ? ` (${phase.done + 1} of ${phase.total}, ${clock(phase.length)} in all)`
                        : ""}
                    </span>
                  </li>
                );
              })}
              <li className="pt-2">
                <Button variant="secondary" size="sm" onClick={close}>
                  Cancel
                </Button>
              </li>
            </ol>
          ) : (
            <div className="space-y-3">
              <p role="alert" className="rounded-md bg-red/10 px-3 py-2 text-sm text-red" data-testid="lecture-error">
                {phase.message}
              </p>
              <Button variant="secondary" onClick={() => setPhase({ kind: "choose" })}>
                Try again
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
