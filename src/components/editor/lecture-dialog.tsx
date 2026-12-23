"use client";

import { Check, FileAudio, History, Loader2, Mic, Square, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, Dialog, DialogContent, Input, Label } from "@/components/kit";
import { CHUNK_SECONDS, LECTURE_RATE, chunkSamples, decodeLecture, encodeWav, hasSound } from "@/lib/lecture/audio";
import type { LecturePlan, Segment } from "@/lib/lecture/layout";
import {
  GiveUp,
  RetryAfter,
  allSegments,
  dropJob,
  fileKey,
  loadJob,
  loadSound,
  piecesLeft,
  pool,
  saveJob,
  savePiece,
  saveSound,
  unfinishedRecordings,
  withRetries,
  type LectureJob,
} from "@/lib/lecture/saved";
import { MAX_LECTURE_SECONDS } from "@/lib/canvas/schema";
import { clock } from "@/lib/canvas/voice";
import { cn } from "@/lib/utils";
import type { LectureRecording } from "./board";

/*
 * Lecture to board: record a lecture (or pick a recording or a video of
 * one), and it's written down a few minutes at a time (three pieces at
 * once), made into notes by the AI, and laid out on the board. Progress is
 * kept in this browser: a recording is saved as it's made, and each piece
 * written down is saved as it comes back, so a dropped connection or a
 * closed tab carries on where it stopped (src/lib/lecture/saved.ts).
 */

/** The biggest file read in the browser. */
const MAX_FILE_BYTES = 500 * 1024 * 1024;
/** Pieces written down at once. */
const AT_ONCE = 3;
/** The time now (ms since 1970). */
const wallClock = () => Date.now();

type Step = "decode" | "transcribe" | "plan" | "board";
const STEPS: { id: Step; label: string }[] = [
  { id: "decode", label: "Listening to the recording" },
  { id: "transcribe", label: "Writing down what was said" },
  { id: "plan", label: "Making notes" },
  { id: "board", label: "Putting it on the board" },
];

type Job = { file: Blob; kind: "voice" | "video"; key: string; name: string };

type Phase =
  | { kind: "choose" }
  | { kind: "recording"; started: number }
  | { kind: "working"; step: Step; done: number; total: number; length: number; resumed: number }
  | { kind: "error"; message: string; saved: number; total: number; retry?: boolean };

/** The AI calls a lecture uses: one per few minutes, and one for the notes. */
export function lectureCalls(seconds: number) {
  return Math.max(1, Math.ceil(seconds / CHUNK_SECONDS)) + 1;
}

/** A failed request: retried if trying again could help (a dropped connection, the server busy), else given up on. */
async function failure(res: Response): Promise<Error> {
  const json = await res.json().catch(() => null);
  const message = json?.error ?? `That didn't work (${res.status}).`;
  if (res.status === 429) return new RetryAfter(message, Number(res.headers.get("Retry-After") ?? 10) * 1000);
  if (res.status >= 500 && res.status !== 503) return new Error(message);
  return new GiveUp(message);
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
  onBuild: (
    plan: LecturePlan,
    recording: LectureRecording | null,
    transcript: Segment[],
  ) => Promise<{ frames: number; kept: boolean } | null>;
  /** The AI allowance changed (a response's headers). */
  onCallsUsed?: (res: Response) => void;
}) {
  const [phase, setPhase] = useState<Phase>({ kind: "choose" });
  const [hint, setHint] = useState("");
  const [now, setNow] = useState(0);
  const [unfinished, setUnfinished] = useState<LectureJob[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lastJob = useRef<Job | null>(null);

  // Recordings made here that never became a board (the tab closed, or it failed).
  useEffect(() => {
    if (!open || phase.kind !== "choose") return;
    let live = true;
    void unfinishedRecordings().then((jobs) => live && setUnfinished(jobs.slice(0, 3)));
    return () => {
      live = false;
    };
  }, [open, phase.kind]);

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
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    setPhase({ kind: "choose" });
    onClose();
  };

  const run = async (job: Job) => {
    lastJob.current = job;
    const abort = new AbortController();
    abortRef.current = abort;
    const { file, kind, key, name } = job;
    let saved: LectureJob | null = null;
    let total = 0;
    try {
      setPhase({ kind: "working", step: "decode", done: 0, total: 0, length: 0, resumed: 0 });
      if (file.size > MAX_FILE_BYTES) throw new GiveUp("That file is over 500 MB. Try a recording of just the sound, or a shorter part.");
      const { samples, duration } = await decodeLecture(file);
      if (duration > MAX_LECTURE_SECONDS + 5)
        throw new GiveUp(`That's over ${MAX_LECTURE_SECONDS / 3600} hours. Try one lecture at a time.`);
      if (abort.signal.aborted) return;
      const chunks = chunkSamples(samples, LECTURE_RATE);
      total = chunks.length;
      // Carry on from what was written down before (the same file, or the same recording).
      saved = await loadJob(key);
      if (saved && saved.total !== total) saved = null;
      const job: LectureJob = saved ?? { key, name, savedAt: wallClock(), total, pieces: {} };
      job.total = total;
      saved = job;
      chunks.forEach((c, i) => {
        if (!job.pieces[i] && !hasSound(c.samples)) job.pieces[i] = [];
      });
      const todo = piecesLeft(job, total);
      const resumed = total - todo.length - chunks.filter((c) => !hasSound(c.samples)).length;
      if (!chunks.some((c) => hasSound(c.samples))) throw new GiveUp("Nothing could be heard in that recording.");
      await saveJob(job);
      let done = total - todo.length;
      setPhase({ kind: "working", step: "transcribe", done, total, length: duration, resumed: Math.max(0, resumed) });
      await pool(
        todo,
        AT_ONCE,
        async (i) => {
          const segments = await withRetries(
            async () => {
              const form = new FormData();
              form.set("file", new Blob([encodeWav(chunks[i].samples, LECTURE_RATE)], { type: "audio/wav" }), "piece.wav");
              form.set("offset", String(chunks[i].offset));
              let res: Response;
              try {
                res = await fetch("/api/lecture/transcribe", { method: "POST", body: form, signal: abort.signal });
              } catch (err) {
                if (abort.signal.aborted) throw new GiveUp("Stopped.");
                throw err instanceof Error ? err : new Error("The connection dropped.");
              }
              if (!res.ok) throw await failure(res);
              onCallsUsed?.(res);
              return ((await res.json())?.segments ?? []) as Segment[];
            },
            { signal: abort.signal },
          );
          job.pieces[i] = segments;
          await savePiece(key, i, total, segments, name);
          done++;
          setPhase({ kind: "working", step: "transcribe", done, total, length: duration, resumed: Math.max(0, resumed) });
        },
        abort.signal,
      );
      if (abort.signal.aborted) return;
      const segments = allSegments(job);
      if (!segments.length) throw new GiveUp("No words could be made out in that recording.");
      setPhase({ kind: "working", step: "plan", done: total, total, length: duration, resumed: 0 });
      const plan = await withRetries(
        async () => {
          const res = await fetch("/api/lecture/plan", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ segments, hint: hint.trim() || undefined }),
            signal: abort.signal,
          });
          if (!res.ok) throw await failure(res);
          onCallsUsed?.(res);
          return ((await res.json()) as { plan: LecturePlan }).plan;
        },
        { signal: abort.signal, tries: 3 },
      );
      setPhase({ kind: "working", step: "board", done: total, total, length: duration, resumed: 0 });
      const placed = await onBuild(plan, { blob: file, duration, kind }, segments);
      if (!placed) throw new GiveUp("The notes couldn't be put on this board.");
      await dropJob(key);
      lastJob.current = null;
      setPhase({ kind: "choose" });
      onClose();
    } catch (err) {
      if (abort.signal.aborted || (err instanceof DOMException && err.name === "AbortError")) return;
      const keep = saved ? Object.keys(saved.pieces).length : 0;
      setPhase({ kind: "error", message: err instanceof Error ? err.message : "Something went wrong.", saved: keep, total, retry: true });
    }
  };

  const startRecording = async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true } });
    } catch {
      setPhase({
        kind: "error",
        message: "The microphone couldn't be used. Allow it for this site, or upload a recording instead.",
        saved: 0,
        total: 0,
      });
      return;
    }
    const mime = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
    const recorder = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32_000 });
    const startedAt = wallClock();
    const key = `rec|${startedAt}`;
    const type = (recorder.mimeType || "audio/webm").split(";")[0];
    const name = `Recorded ${new Date(startedAt).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}`;
    const job: LectureJob = {
      key,
      name,
      savedAt: startedAt,
      total: 0,
      pieces: {},
      recording: { mime: type, startedAt, finished: false, seconds: 0 },
    };
    await saveJob(job);
    const parts: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (!e.data.size) return;
      parts.push(e.data);
      // Saved as it's made: a closed tab doesn't lose the lecture.
      void saveSound(key, parts.length - 1, e.data);
      job.recording!.seconds = (wallClock() - startedAt) / 1000;
      void saveJob(job);
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      recorderRef.current = null;
      job.recording!.finished = true;
      job.recording!.seconds = (wallClock() - startedAt) / 1000;
      void saveJob(job);
      if (!open) return;
      void run({ file: new Blob(parts, { type }), kind: "voice", key, name });
    };
    recorder.start(10_000);
    recorderRef.current = recorder;
    setNow(0);
    setPhase({ kind: "recording", started: startedAt });
  };

  const pick = (file: File | undefined) => {
    if (!file) return;
    const video = file.type.startsWith("video/");
    // Some browsers call an .m4a "audio/x-m4a": it's an MP4 recording.
    const type = file.type === "audio/x-m4a" ? "audio/mp4" : file.type;
    void run({
      file: type === file.type ? file : new Blob([file], { type }),
      kind: video ? "video" : "voice",
      key: fileKey(file),
      name: file.name,
    });
  };

  const carryOnWith = async (job: LectureJob) => {
    const sound = job.recording ? await loadSound(job.key, job.recording.mime) : null;
    if (!sound) {
      setPhase({ kind: "error", message: "The sound for that recording wasn't saved in this browser.", saved: 0, total: 0 });
      await dropJob(job.key);
      return;
    }
    void run({ file: sound, kind: "voice", key: job.key, name: job.name });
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
              {unfinished.length ? (
                <section
                  aria-label="Unfinished recordings"
                  className="space-y-1.5 rounded-xl border border-gold/50 bg-gold/10 p-3"
                  data-testid="lecture-unfinished"
                >
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                    <History className="size-4" aria-hidden /> Not made into notes yet
                  </h3>
                  {unfinished.map((j) => (
                    <div key={j.key} className="flex items-center gap-2 text-sm">
                      <span className="flex-1">
                        {j.name} · {clock(j.recording?.seconds ?? 0)}
                        {j.total ? `, ${Object.keys(j.pieces).length} of ${j.total} pieces written down` : ""}
                      </span>
                      <Button size="sm" onClick={() => void carryOnWith(j)} data-testid="lecture-carry-on">
                        Make notes
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Throw away ${j.name}`}
                        onClick={() => {
                          void dropJob(j.key);
                          setUnfinished((u) => u.filter((x) => x.key !== j.key));
                        }}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  ))}
                </section>
              ) : null}
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => void startRecording()}
                  className="flex flex-col items-start gap-1 rounded-xl border p-4 text-left outline-none hover:border-green hover:bg-muted focus-visible:ring-2 focus-visible:ring-green"
                  data-testid="lecture-record"
                >
                  <Mic className="size-5 text-green" aria-hidden />
                  <span className="font-semibold">Record it now</span>
                  <span className="text-sm text-grey-600">
                    Up to 3 hours. It&rsquo;s saved as it records, so a closed tab doesn&rsquo;t lose it.
                  </span>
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
                {lectureCalls(3600)} for an hour-long lecture. Pieces already written down aren&rsquo;t sent again.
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
              <p className="text-center text-sm text-grey-600">
                Recording, and saving as it goes. Keep this tab open until the lecture ends.
              </p>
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
                      {s.id === "transcribe" && state === "now" && phase.total ? (
                        <span data-testid="lecture-count">{` (${phase.done} of ${phase.total} pieces, ${clock(phase.length)} in all)`}</span>
                      ) : null}
                    </span>
                  </li>
                );
              })}
              {phase.step === "transcribe" && phase.resumed > 0 ? (
                <li className="pl-9 text-xs text-grey-600" data-testid="lecture-resumed">
                  Carrying on: {phase.resumed} {phase.resumed === 1 ? "piece was" : "pieces were"} already written down.
                </li>
              ) : null}
              <li className="pt-2">
                <Button variant="secondary" size="sm" onClick={close}>
                  Stop
                </Button>
              </li>
            </ol>
          ) : (
            <div className="space-y-3">
              <p role="alert" className="rounded-md bg-red/10 px-3 py-2 text-sm text-red" data-testid="lecture-error">
                {phase.message}
              </p>
              {phase.saved > 0 && phase.total ? (
                <p className="text-sm text-grey-600" data-testid="lecture-saved">
                  {phase.saved} of {phase.total} pieces are saved in this browser, so carrying on only sends the rest.
                </p>
              ) : null}
              <div className="flex gap-2">
                {phase.retry ? (
                  <Button onClick={() => lastJob.current && void run(lastJob.current)} data-testid="lecture-retry">
                    Carry on
                  </Button>
                ) : null}
                <Button variant="secondary" onClick={() => setPhase({ kind: "choose" })}>
                  Start again
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
