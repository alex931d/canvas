"use client";

import {
  ArrowUp,
  Check,
  Clock,
  Flag,
  GraduationCap,
  Lightbulb,
  LayoutGrid,
  RotateCcw,
  SkipForward,
  Sparkles,
  X,
} from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button, ConfirmDialog, Select, Slider, ToggleGroup, ToggleGroupItem } from "@/components/kit";
import {
  DEFAULT_TEST_SETTINGS,
  TEST_MINUTES,
  testSettingsSchema,
  type StudyCardText,
  type TestFeedback,
  type TestQuestion,
  type TestSettings,
  type TestState,
  type Verdict,
} from "@/lib/study/ai-study";
import { plainText } from "@/lib/text/plain";
import { cn } from "@/lib/utils";
import { ChatMarkdown } from "./chat-markdown";

/*
 * The AI test: full screen, a conversation with a tutor who asks about a
 * topic framed on the canvas one question at a time. Multiple choice or in
 * the student's own words; a hint when they're stuck; a follow-up when an
 * answer is half right; the score and what to look at again at the end
 * (src/app/api/drawings/[id]/tests and src/app/api/tests/[id]).
 *
 * A test is on a frame of a drawing (from the canvas, and it may count
 * towards a goal step) or on a goal's step itself (from the goal tracker).
 * It can have a time limit: a countdown in the bar, and when it reaches 0
 * the questions left count as skipped.
 */

export type TestSource =
  | {
      kind: "frame";
      drawingId: string;
      frameId: string;
      frameTitle: string;
      /** A picture of the frame and the words in it, taken when the test starts. */
      capture: () => { dataUrl: string; text: string } | null;
      /** The topic's flashcards from its summary, to test on too. */
      cards: StudyCardText[];
    }
  | { kind: "step"; stepId: string; stepTitle: string; goalId: string };

type GoalOption = { id: string; title: string; steps: { id: string; title: string; status: string }[] };

/** "4:05", or "1:02:03". */
function clock(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

type Line =
  | { id: number; who: "ai"; kind: "intro" | "question" | "feedback" | "hint" | "streak"; text: string; question?: TestQuestion; feedback?: TestFeedback }
  | { id: number; who: "me"; text: string };

type Phase = "setup" | "starting" | "testing" | "done";

const SETTINGS_KEY = "studiables:test-settings";
const STARTING = ["Reading your notes…", "Picking what to ask…", "Writing the questions…", "Checking the answers…"];

const VERDICT_STYLE: Record<Verdict, { dot: string; label: string; edge: string }> = {
  correct: { dot: "bg-green", label: "Right", edge: "border-green" },
  partly: { dot: "bg-gold", label: "Half right", edge: "border-gold" },
  wrong: { dot: "bg-red", label: "Not right", edge: "border-red" },
  skipped: { dot: "bg-grey-300", label: "Skipped", edge: "border-grey-300" },
};

function rememberedSettings(): TestSettings {
  try {
    const parsed = testSettingsSchema.safeParse(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "null"));
    return parsed.success ? parsed.data : DEFAULT_TEST_SETTINGS;
  } catch {
    return DEFAULT_TEST_SETTINGS;
  }
}

function useReducedMotionPref() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduce(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduce;
}

/** The tutor's words, typed out as if being written, then typeset. */
function TypeOut({ text, instant, onDone }: { text: string; instant: boolean; onDone?: () => void }) {
  const plain = plainText(text);
  const [shown, setShown] = useState(instant ? plain.length : 0);
  const done = shown >= plain.length;
  const doneRef = useRef(onDone);
  useLayoutEffect(() => {
    doneRef.current = onDone;
  });
  useEffect(() => {
    if (done) {
      doneRef.current?.();
      return;
    }
    const t = setTimeout(() => setShown((n) => Math.min(plain.length, n + Math.max(2, Math.ceil(plain.length / 60)))), 18);
    return () => clearTimeout(t);
  }, [shown, done, plain.length]);
  if (done) return <ChatMarkdown text={text} />;
  return (
    <p className="whitespace-pre-wrap" aria-hidden>
      {plain.slice(0, shown)}
      <span className="test-caret" />
    </p>
  );
}

function Tutor({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-full bg-green text-white shadow-sm", className)}>
      <GraduationCap className="size-5" />
    </span>
  );
}

function ThinkingBubble({ labels }: { labels?: string[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!labels?.length) return;
    const t = setInterval(() => setI((n) => (n + 1) % labels.length), 2000);
    return () => clearInterval(t);
  }, [labels]);
  return (
    <div className="flex items-end gap-3" role="status" aria-live="polite" data-testid="test-thinking">
      <Tutor />
      <div className="flex items-center gap-3 rounded-2xl rounded-bl-md bg-white px-4 py-3 shadow-sm ring-1 ring-black/5">
        <span className="ai-dots flex items-end gap-1" aria-hidden>
          <span />
          <span />
          <span />
        </span>
        {labels?.length ? (
          <span key={i} className="ai-thinking-label text-sm text-grey-500">
            {labels[i]}
          </span>
        ) : (
          <span className="sr-only">The tutor is thinking</span>
        )}
      </div>
    </div>
  );
}

/** A ring that fills to the score. */
function ScoreRing({ score, total, reduce }: { score: number; total: number; reduce: boolean }) {
  const share = total ? score / total : 0;
  const [shown, setShown] = useState(reduce ? share : 0);
  useEffect(() => {
    if (reduce) return;
    const t = setTimeout(() => setShown(share), 120);
    return () => clearTimeout(t);
  }, [share, reduce]);
  const r = 54;
  const c = 2 * Math.PI * r;
  const tone = share >= 0.8 ? "#277c78" : share >= 0.5 ? "#cab361" : "#c94736";
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, ""));
  return (
    <div className="relative grid size-40 place-items-center" data-testid="test-score">
      <svg viewBox="0 0 128 128" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="64" cy="64" r={r} fill="none" stroke="#efe6dc" strokeWidth="10" />
        <circle
          cx="64"
          cy="64"
          r={r}
          fill="none"
          stroke={tone}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - shown)}
          style={{ transition: reduce ? "none" : "stroke-dashoffset 1.2s cubic-bezier(0.3, 0.7, 0.3, 1)" }}
        />
      </svg>
      <div className="text-center">
        <p className="text-4xl leading-none font-bold">{fmt(score)}</p>
        <p className="mt-1 text-sm text-grey-500">out of {total}</p>
      </div>
    </div>
  );
}

export function TestModal({
  open,
  onOpenChange,
  source,
  canAddToCanvas,
  onPlaceCards,
  onResponse,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  source: TestSource;
  canAddToCanvas: boolean;
  onPlaceCards: (cards: StudyCardText[]) => void;
  onResponse: (res: Response) => void;
}) {
  const reduce = useReducedMotionPref();
  const [phase, setPhase] = useState<Phase>("setup");
  // Mounted afresh for each test (the editor keys it), so it starts on the setup screen with last time's settings.
  const [settings, setSettings] = useState<TestSettings>(rememberedSettings);
  const [picture, setPicture] = useState<string | null>(null);
  const [state, setState] = useState<TestState | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<{ text: string; retry: () => void } | null>(null);
  const [draft, setDraft] = useState("");
  const [picked, setPicked] = useState<number | null>(null);
  /** The newest question has finished typing out: answers can go in. */
  const [ready, setReady] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  /** What was missed, with the right answers, for flashcards at the end. */
  const [missed, setMissed] = useState<StudyCardText[]>([]);
  /** Goals a frame test can count towards, and the step picked. */
  const [goalOptions, setGoalOptions] = useState<GoalOption[] | null>(null);
  const [countsTowards, setCountsTowards] = useState("");
  /** Seconds left on a timed test (ticks while it runs). */
  const [now, setNow] = useState(() => Date.now());
  const [localDeadline, setLocalDeadline] = useState<number | null>(null);
  /** A new state from the server, and with it how long is left (never trusting this device's clock to match the server's). */
  const take = (s: TestState) => {
    setState(s);
    setLocalDeadline(s.secondsLeft !== null ? Date.now() + s.secondsLeft * 1000 : null);
  };
  const timeUpSent = useRef(false);
  const cards = source.kind === "frame" ? source.cards : [];
  const topicTitle = source.kind === "frame" ? source.frameTitle : source.stepTitle;
  const nextId = useRef(1);
  const streak = useRef(0);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Goals a frame test could count towards.
  useEffect(() => {
    if (!open || source.kind !== "frame") return;
    let alive = true;
    void fetch("/api/goals")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => alive && setGoalOptions((j?.goals as GoalOption[]) ?? []))
      .catch(() => alive && setGoalOptions([]));
    return () => {
      alive = false;
    };
  }, [open, source.kind]);

  // A timed test's clock.
  // When time runs out, on this device's clock: from the seconds left the server last said.
  const deadline = localDeadline;
  const running = phase === "testing" && !!deadline && !state?.done;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [running]);
  const secondsLeft = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;

  // Keep the newest line in view.
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: reduce ? "auto" : "smooth" });
  }, [lines, waiting, ready, reduce]);

  // A written question: the cursor goes in the box once it has typed out.
  useEffect(() => {
    if (ready && state?.question?.kind === "open") inputRef.current?.focus();
  }, [ready, state?.question]);

  const say = (line: Omit<Extract<Line, { who: "ai" }>, "id">) =>
    setLines((ls) => [...ls, { ...line, id: nextId.current++ } as Line]);
  const mine = (text: string) => setLines((ls) => [...ls, { id: nextId.current++, who: "me", text }]);

  const askNext = (s: TestState) => {
    setPicked(null);
    setDraft("");
    if (s.question) {
      setReady(false);
      say({ who: "ai", kind: "question", text: s.question.prompt, question: s.question });
    }
  };

  const start = async () => {
    const shot = source.kind === "frame" ? source.capture() : null;
    if (source.kind === "frame" && !shot) {
      setError({ text: "That frame isn't on the canvas any more.", retry: () => onOpenChange(false) });
      return;
    }
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      /* fine */
    }
    setPicture(shot?.dataUrl ?? null);
    setPhase("starting");
    setError(null);
    timeUpSent.current = false;
    try {
      const res =
        source.kind === "frame"
          ? await fetch(`/api/drawings/${source.drawingId}/tests`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                frameId: source.frameId,
                image: shot!.dataUrl,
                text: shot!.text,
                settings,
                cards: cards.slice(0, 30),
                ...(countsTowards ? { goalStepId: countsTowards } : {}),
              }),
            })
          : await fetch("/api/tests", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ goalStepId: source.stepId, settings }),
            });
      onResponse(res);
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? `Couldn't start the test (${res.status}).`);
      const s = json.state as TestState;
      take(s);
      setMissed([]);
      setNow(Date.now());
      setPhase("testing");
      streak.current = 0;
      setLines([]);
      say({
        who: "ai",
        kind: "intro",
        text:
          (s.intro || `Let's see how well you know ${s.title}. ${s.total} questions: take your time.`) +
          (s.timeLimit ? ` You have ${Math.round(s.timeLimit / 60)} minutes: the clock is at the top.` : ""),
      });
      askNext(s);
    } catch (err) {
      setPhase("setup");
      setError({ text: err instanceof Error ? err.message : "Couldn't start the test.", retry: () => void start() });
    }
  };

  const send = async (
    body: { action: "answer"; answer?: string; choice?: number } | { action: "hint" } | { action: "skip" } | { action: "time-up" },
    shown: string | null,
  ) => {
    if (!state || (waiting && body.action !== "time-up")) return;
    if (shown) mine(shown);
    setWaiting(true);
    setError(null);
    try {
      const res = await fetch(`/api/tests/${state.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? `That didn't go through (${res.status}).`);
      const feedback = json.feedback as TestFeedback;
      const next = json.state as TestState;
      const question = state.question;
      take(next);
      if (feedback.verdict === "hint") {
        say({ who: "ai", kind: "hint", text: feedback.text, feedback });
        return;
      }
      say({ who: "ai", kind: "feedback", text: feedback.text, feedback });
      if (feedback.verdict === "correct") {
        streak.current += 1;
        if (streak.current === 3 || streak.current === 6) {
          say({ who: "ai", kind: "streak", text: streak.current === 3 ? "That's three in a row!" : "Six in a row. You know this." });
        }
      } else streak.current = 0;
      if (feedback.answer && question && !question.followUp) {
        setMissed((m) => [...m, { front: question.prompt, back: feedback.answer! }]);
      }
      if (next.done) setPhase("done");
      else if (next.question && (next.question.number !== question?.number || next.question.followUp !== question?.followUp)) {
        askNext(next);
      } else setPicked(null);
    } catch (err) {
      // Take back what was sent, so it can go again.
      if (shown) setLines((ls) => ls.slice(0, -1));
      setPicked(null);
      if (shown && body.action === "answer" && body.answer) setDraft(body.answer);
      setError({ text: err instanceof Error ? err.message : "That didn't go through.", retry: () => void send(body, shown) });
    } finally {
      setWaiting(false);
    }
  };

  // Time's up: the server counts the rest as skipped.
  useEffect(() => {
    if (secondsLeft === 0 && running && !timeUpSent.current) {
      timeUpSent.current = true;
      void send({ action: "time-up" }, null);
    }
  });

  const answerChoice = (i: number) => {
    const q = state?.question;
    if (!q?.choices || waiting || !ready) return;
    setPicked(i);
    void send({ action: "answer", choice: i }, `${String.fromCharCode(65 + i)}. ${q.choices[i]}`);
  };

  const answerText = () => {
    const text = draft.trim();
    if (!text || waiting || !ready) return;
    setDraft("");
    void send({ action: "answer", answer: text }, text);
  };

  // 1–4 (or A–D) pick an option.
  useEffect(() => {
    if (!open || phase !== "testing") return;
    const onKey = (e: KeyboardEvent) => {
      const q = state?.question;
      if (!q?.choices || e.target instanceof HTMLTextAreaElement || e.metaKey || e.ctrlKey || e.altKey) return;
      const n = /^[1-6]$/.test(e.key) ? Number(e.key) - 1 : /^[a-f]$/i.test(e.key) ? e.key.toLowerCase().charCodeAt(0) - 97 : -1;
      if (n >= 0 && n < q.choices.length) {
        e.preventDefault();
        answerChoice(n);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const close = () => {
    if (phase === "testing" && state && !state.done) setConfirmClose(true);
    else onOpenChange(false);
  };

  const q = phase === "testing" ? state?.question : null;
  const lastQuestionId = [...lines].reverse().find((l) => l.who === "ai" && l.kind === "question")?.id;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          className="test-room kit-fade fixed inset-0 z-50 flex flex-col bg-beige-100 outline-none"
          aria-describedby={undefined}
          onEscapeKeyDown={(e) => {
            e.preventDefault();
            close();
          }}
          data-testid="test-modal"
        >
          {/* Top bar: what's being tested, the progress, and the way out. */}
          <header className="flex items-center gap-4 border-b border-black/5 bg-beige-100/90 px-4 py-3 backdrop-blur sm:px-8">
            <GraduationCap className="size-5 shrink-0 text-green" aria-hidden />
            <div className="min-w-0 flex-1">
              <DialogPrimitive.Title className="truncate text-base leading-tight font-bold sm:text-lg">
                {state?.title ?? `Test: ${topicTitle}`}
              </DialogPrimitive.Title>
              {state ? (
                <ol className="mt-1.5 flex flex-wrap items-center gap-1.5" aria-label="Progress" data-testid="test-progress">
                  {Array.from({ length: state.total }, (_, i) => {
                    const v = state.results[i];
                    const current = !state.done && i === state.answered;
                    return (
                      <li
                        key={i}
                        aria-label={`Question ${i + 1}: ${v ? VERDICT_STYLE[v].label : current ? "now" : "to come"}`}
                        className={cn(
                          "h-1.5 rounded-full transition-all duration-300",
                          v ? VERDICT_STYLE[v].dot : current ? "test-now bg-grey-900" : "bg-black/10",
                          current ? "w-8" : "w-5",
                        )}
                      />
                    );
                  })}
                </ol>
              ) : null}
            </div>
            {state && phase === "testing" && secondsLeft !== null ? (
              <span
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-sm font-semibold tabular-nums",
                  secondsLeft <= 60 ? "test-hurry bg-red text-white" : "bg-white text-grey-900 ring-1 ring-black/10",
                )}
                role="timer"
                aria-label={`Time left: ${clock(secondsLeft)}`}
                data-testid="test-timer"
              >
                <Clock className="size-3.5" aria-hidden /> {clock(secondsLeft)}
              </span>
            ) : null}
            {state && phase === "testing" ? (
              <span className="hidden text-sm font-bold tabular-nums sm:block" data-testid="test-count">
                {Math.min(state.answered + 1, state.total)} / {state.total}
              </span>
            ) : null}
            <Button variant="ghost" size="icon-md" onClick={close} aria-label="Close the test" data-testid="test-close">
              <X />
            </Button>
          </header>

          {phase === "setup" ? (
            <div className="flex flex-1 items-center justify-center overflow-y-auto p-6">
              <div className="ai-answer grid w-full max-w-lg gap-6" data-testid="test-setup">
                <div className="flex items-start gap-4">
                  <Tutor className="size-12" />
                  <div className="grid gap-1">
                    <p className="text-2xl leading-tight font-bold">Ready when you are.</p>
                    <p className="text-grey-500">
                      I&apos;ll ask about <span className="font-bold text-grey-900">{topicTitle}</span>, one question at a time. Stuck? Ask me for a hint.
                    </p>
                  </div>
                </div>
                <div className="grid gap-5 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5">
                  <div className="grid gap-1.5">
                    <span className="text-xs font-bold text-grey-500">Questions: {settings.questions}</span>
                    <Slider min={3} max={15} value={settings.questions} onValueChange={(v) => setSettings((s) => ({ ...s, questions: v }))} aria-label="How many questions" />
                  </div>
                  <div className="grid gap-1.5">
                    <span className="text-xs font-bold text-grey-500">How hard</span>
                    <ToggleGroup value={settings.difficulty} onValueChange={(v) => setSettings((s) => ({ ...s, difficulty: v as TestSettings["difficulty"] }))} className="w-full [&>*]:flex-1" size="md">
                      <ToggleGroupItem value="easy">Gentle</ToggleGroupItem>
                      <ToggleGroupItem value="mixed">Build up</ToggleGroupItem>
                      <ToggleGroupItem value="hard">Make me think</ToggleGroupItem>
                    </ToggleGroup>
                  </div>
                  <div className="grid gap-1.5">
                    <span className="text-xs font-bold text-grey-500">Answers</span>
                    <ToggleGroup value={settings.kinds} onValueChange={(v) => setSettings((s) => ({ ...s, kinds: v as TestSettings["kinds"] }))} className="w-full [&>*]:flex-1" size="md">
                      <ToggleGroupItem value="mixed">Both</ToggleGroupItem>
                      <ToggleGroupItem value="choice">Multiple choice</ToggleGroupItem>
                      <ToggleGroupItem value="open">In my words</ToggleGroupItem>
                    </ToggleGroup>
                  </div>
                  <div className="grid gap-1.5">
                    <span className="text-xs font-bold text-grey-500">Time limit</span>
                    <ToggleGroup
                      value={String(settings.minutes)}
                      onValueChange={(v) => setSettings((s) => ({ ...s, minutes: Number(v) }))}
                      className="w-full flex-wrap [&>*]:flex-1"
                      size="md"
                      data-testid="test-minutes"
                    >
                      {TEST_MINUTES.map((m) => (
                        <ToggleGroupItem key={m} value={String(m)}>
                          {m ? `${m} min` : "None"}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  </div>
                  {source.kind === "frame" && goalOptions && goalOptions.length ? (
                    <div className="grid gap-1.5">
                      <label htmlFor="test-goal" className="text-xs font-bold text-grey-500">
                        Counts towards a goal
                      </label>
                      <Select id="test-goal" fieldSize="sm" value={countsTowards} onChange={(e) => setCountsTowards(e.target.value)} data-testid="test-goal">
                        <option value="">No goal</option>
                        {goalOptions.map((g) => (
                          <optgroup key={g.id} label={g.title}>
                            {g.steps.map((st) => (
                              <option key={st.id} value={st.id}>
                                {st.title}
                                {st.status === "mastered" ? " ✓" : ""}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </Select>
                    </div>
                  ) : null}
                  {source.kind === "step" ? (
                    <p className="flex items-center gap-2 text-sm text-grey-500">
                      <Flag className="size-4 shrink-0 text-green" aria-hidden /> Score 80% or more to master this step.
                    </p>
                  ) : null}
                </div>
                {error ? (
                  <p role="alert" className="rounded-xl border-l-4 border-red bg-white px-4 py-3 text-sm" data-testid="test-error">
                    {error.text}
                  </p>
                ) : null}
                <div className="grid gap-2">
                  <Button size="lg" onClick={() => void start()} data-testid="test-start">
                    <Sparkles /> Start the test
                  </Button>
                  <p className="text-center text-xs text-grey-500">Uses one AI use from your month.{cards.length ? ` Your ${cards.length} flashcards are included.` : ""}</p>
                </div>
              </div>
            </div>
          ) : null}

          {phase === "starting" ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-6 p-6">
              {picture ? (
                <span className="relative block w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a data URL of the frame */}
                  <img src={picture} alt="Your notes being read" className="block max-h-64 w-full object-contain" />
                  <span aria-hidden className="ai-scan absolute inset-0" />
                </span>
              ) : null}
              <ThinkingBubble labels={STARTING} />
            </div>
          ) : null}

          {phase === "testing" || phase === "done" ? (
            <>
              <div ref={listRef} className="flex-1 overflow-y-auto" data-testid="test-thread">
                <div className="mx-auto grid w-full max-w-2xl gap-5 px-4 py-8 sm:px-6">
                  {lines.map((line) =>
                    line.who === "me" ? (
                      <div key={line.id} className="ai-answer max-w-[85%] justify-self-end rounded-2xl rounded-br-md bg-grey-900 px-4 py-3 text-white" data-testid="test-mine">
                        <ChatMarkdown text={line.text} />
                      </div>
                    ) : line.kind === "streak" ? (
                      <p key={line.id} className="test-streak justify-self-center rounded-full bg-gold/25 px-4 py-1.5 text-sm font-bold">
                        <Sparkles className="mr-1.5 inline size-4 align-[-3px] text-gold" aria-hidden />
                        {line.text}
                      </p>
                    ) : (
                      <div key={line.id} className="ai-answer flex items-end gap-3">
                        <Tutor />
                        <div
                          className={cn(
                            "grid max-w-[85%] gap-2 rounded-2xl rounded-bl-md bg-white px-4 py-3 shadow-sm ring-1 ring-black/5",
                            line.kind === "feedback" && line.feedback && line.feedback.verdict !== "hint" && cn("border-l-4", VERDICT_STYLE[line.feedback.verdict].edge),
                            line.kind === "question" && "px-5 py-4",
                          )}
                          data-testid={`test-${line.kind}`}
                          data-verdict={line.feedback?.verdict}
                        >
                          {line.kind === "question" && line.question ? (
                            <p className="text-xs font-bold text-grey-500">
                              {line.question.followUp ? "A quick follow-up" : `Question ${line.question.number} of ${state?.total ?? "?"}`}
                            </p>
                          ) : null}
                          {line.kind === "hint" ? (
                            <p className="flex items-center gap-1.5 text-xs font-bold text-gold">
                              <Lightbulb className="size-3.5" aria-hidden /> Hint
                            </p>
                          ) : null}
                          <div className={cn(line.kind === "question" && "text-lg leading-snug font-bold")}>
                            <TypeOut
                              text={line.text}
                              instant={reduce}
                              onDone={line.kind === "question" && line.id === lastQuestionId ? () => setReady(true) : undefined}
                            />
                          </div>
                          {line.kind === "feedback" && line.feedback?.answer ? (
                            <div className="flex items-baseline gap-1.5 rounded-lg bg-beige-100 px-3 py-2 text-sm">
                              <span className="shrink-0 font-bold">Answer:</span>
                              <div className="min-w-0">
                                <ChatMarkdown text={line.feedback.answer} />
                              </div>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ),
                  )}
                  {waiting ? <ThinkingBubble /> : null}

                  {phase === "done" && state ? (
                    <section className="ai-answer mt-4 grid justify-items-center gap-5 rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-black/5 sm:p-8" data-testid="test-done">
                      <ScoreRing score={state.score} total={state.total} reduce={reduce} />
                      {state.seconds !== null ? (
                        <p className="-mt-2 flex items-center gap-1.5 font-mono text-sm text-grey-500" data-testid="test-time-taken">
                          <Clock className="size-3.5" aria-hidden />
                          {state.timedOut ? `Time ran out (${clock(state.timeLimit ?? 0)})` : `Took ${clock(state.seconds)}${state.timeLimit ? ` of ${clock(state.timeLimit)}` : ""}`}
                        </p>
                      ) : null}
                      {state.goalStep ? (
                        <p
                          className={cn(
                            "rounded-full px-4 py-1.5 text-sm font-bold",
                            state.goalStep.status === "mastered" ? "bg-green text-white" : "bg-gold/25 text-grey-900",
                          )}
                          data-testid="test-goal-step"
                        >
                          {state.goalStep.status === "mastered" ? `Step mastered: ${state.goalStep.title} ✓` : `${state.goalStep.title}: score 80% to master it`}
                        </p>
                      ) : null}
                      {state.wrapUp ? (
                        <div className="grid max-w-md gap-3">
                          <div className="text-[15px]">
                            <ChatMarkdown text={state.wrapUp.message} />
                          </div>
                          {state.wrapUp.review.length ? (
                            <ul className="grid gap-1.5 text-left text-sm">
                              {state.wrapUp.review.map((r) => (
                                <li key={r} className="flex gap-2">
                                  <RotateCcw className="mt-0.5 size-4 shrink-0 text-green" aria-hidden />
                                  <ChatMarkdown text={r} />
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </div>
                      ) : null}
                      <div className="flex flex-wrap justify-center gap-2">
                        {missed.length && canAddToCanvas ? (
                          <Button
                            variant="secondary"
                            onClick={() => {
                              onPlaceCards(missed);
                              onOpenChange(false);
                            }}
                            data-testid="test-missed-cards"
                          >
                            <LayoutGrid /> Flashcards of what I missed
                          </Button>
                        ) : null}
                        <Button variant="secondary" onClick={() => setPhase("setup")} data-testid="test-again">
                          <RotateCcw /> Another test
                        </Button>
                        {state.goalStep && source.kind === "frame" ? (
                          <Button asChild variant="secondary">
                            <Link href={`/goals/${state.goalStep.goalId}`}>
                              <Flag /> See the goal
                            </Link>
                          </Button>
                        ) : null}
                        <Button onClick={() => onOpenChange(false)}>
                          <Check /> Done
                        </Button>
                      </div>
                    </section>
                  ) : null}
                </div>
              </div>

              {phase === "testing" && q ? (
                <footer className="border-t border-black/5 bg-white/80 backdrop-blur">
                  <div className="mx-auto grid w-full max-w-2xl gap-3 px-4 py-4 sm:px-6">
                    {error ? (
                      <div role="alert" className="flex items-center gap-3 rounded-xl border-l-4 border-red bg-red/5 px-4 py-2.5 text-sm" data-testid="test-error">
                        <p className="flex-1">{error.text}</p>
                        <Button size="sm" variant="ghost" onClick={error.retry}>
                          <RotateCcw /> Try again
                        </Button>
                      </div>
                    ) : null}
                    {q.kind === "choice" && q.choices ? (
                      <div className={cn("grid gap-2 sm:grid-cols-2", !ready && "pointer-events-none opacity-40")} role="group" aria-label="Options" data-testid="test-choices">
                        {q.choices.map((c, i) => (
                          <button
                            key={`${q.number}:${i}`}
                            type="button"
                            disabled={waiting || !ready}
                            onClick={() => answerChoice(i)}
                            className={cn(
                              "test-choice flex items-start gap-3 rounded-xl border-2 bg-white px-4 py-3 text-left transition-all outline-none hover:-translate-y-0.5 hover:border-grey-900 focus-visible:ring-[3px] focus-visible:ring-green/45 disabled:hover:translate-y-0",
                              picked === i ? "border-grey-900 bg-grey-900 text-white" : "border-black/10",
                            )}
                            style={{ animationDelay: `${i * 60}ms` }}
                            data-testid="test-choice"
                          >
                            <span className={cn("grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold", picked === i ? "bg-white text-grey-900" : "bg-beige-100")}>
                              {String.fromCharCode(65 + i)}
                            </span>
                            <span className="min-w-0 flex-1 text-[15px]">
                              <ChatMarkdown text={c} />
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <form
                        className="flex items-end gap-2 rounded-2xl border-2 border-black/10 bg-white p-2 focus-within:border-grey-900"
                        onSubmit={(e) => {
                          e.preventDefault();
                          answerText();
                        }}
                      >
                        <textarea
                          ref={inputRef}
                          rows={2}
                          value={draft}
                          maxLength={2000}
                          disabled={!ready}
                          onChange={(e) => setDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              answerText();
                            }
                          }}
                          placeholder={q.followUp ? "Answer the follow-up…" : "Your answer… (math as $x^2$)"}
                          aria-label="Your answer"
                          className="max-h-40 min-h-12 flex-1 resize-none bg-transparent px-2 py-1.5 text-[15px] outline-none"
                          data-testid="test-input"
                        />
                        <Button type="submit" size="icon-md" disabled={!draft.trim() || waiting || !ready} aria-label="Send answer" data-testid="test-send">
                          <ArrowUp />
                        </Button>
                      </form>
                    )}
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!state?.hintsLeft || waiting || !ready}
                        onClick={() => void send({ action: "hint" }, null)}
                        data-testid="test-hint"
                      >
                        <Lightbulb /> Hint
                      </Button>
                      <Button size="sm" variant="ghost" disabled={waiting || !ready} onClick={() => void send({ action: "skip" }, "Skip this one.")} data-testid="test-skip">
                        <SkipForward /> Skip
                      </Button>
                      <span className="ml-auto text-xs text-grey-500 max-sm:hidden">
                        {q.kind === "choice" ? "Press 1–4 to choose" : "Enter to send, Shift+Enter for a new line"}
                      </span>
                    </div>
                  </div>
                </footer>
              ) : null}
            </>
          ) : null}

          <ConfirmDialog
            open={confirmClose}
            onOpenChange={setConfirmClose}
            title="Stop the test?"
            description="Your answers so far won't count towards a score."
            confirmLabel="Stop"
            cancelLabel="Keep going"
            onConfirm={() => {
              setConfirmClose(false);
              onOpenChange(false);
            }}
          />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
