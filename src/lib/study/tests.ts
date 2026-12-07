import "server-only";

import { z } from "zod";
import type { aiTests } from "@/db/schema";
import {
  plannedQuestionSchema,
  type PlannedQuestion,
  type TestQuestion,
  type TestState,
  type TestWrapUp,
} from "./ai-study";

/*
 * Where a test is, kept with it in the database (ai_tests.progress), and
 * what the student is shown of it. The questions' answers never leave the
 * server until the student has answered.
 */

export const progressSchema = z.object({
  intro: z.string(),
  /** The question being asked (0-based); equal to the number of questions when finished. */
  index: z.number().int().min(0),
  /** A follow-up the AI asked about a half-right answer to this question. */
  followUp: z.string().nullable(),
  /** A hint was shown for this question. */
  hinted: z.boolean(),
  results: z.array(
    z.object({
      verdict: z.enum(["correct", "partly", "wrong", "skipped"]),
      points: z.number(),
      answer: z.string(),
    }),
  ),
  wrapUp: z.object({ message: z.string(), review: z.array(z.string()) }).nullable(),
  /** It ended because time ran out. */
  timedOut: z.boolean().optional(),
});
export type Progress = z.infer<typeof progressSchema>;

export type TestRow = typeof aiTests.$inferSelect;

export function questionsOf(row: TestRow): PlannedQuestion[] {
  return z.array(plannedQuestionSchema).catch([]).parse(row.questions);
}

export function progressOf(row: TestRow): Progress {
  return progressSchema.parse(row.progress);
}

/** The most AI marking calls one test may make: two per question, plus the wrap-up and a few retries. */
export const maxAiTurns = (questions: number) => questions * 2 + 4;

export function publicQuestion(questions: PlannedQuestion[], p: Progress): TestQuestion | null {
  const q = questions[p.index];
  if (!q) return null;
  if (p.followUp) return { number: p.index + 1, kind: "open", prompt: p.followUp, choices: null, followUp: true };
  return { number: p.index + 1, kind: q.kind, prompt: q.prompt, choices: q.kind === "choice" ? (q.choices ?? []) : null, followUp: false };
}

/** Some leeway past a timed test's end, for the last answer on its way. */
export const GRACE_MS = 5000;

/** When a timed test's time runs out, or null. */
export const deadlineOf = (row: TestRow) => (row.timeLimit ? new Date(row.createdAt.getTime() + row.timeLimit * 1000) : null);

export type StepInfo = TestState["goalStep"];

export function stateOf(row: TestRow, questions = questionsOf(row), p = progressOf(row), goalStep: StepInfo = null): TestState {
  const done = p.index >= questions.length;
  const q = questions[p.index];
  const deadline = deadlineOf(row);
  return {
    id: row.id,
    title: row.title,
    intro: p.intro,
    total: questions.length,
    score: p.results.reduce((n, r) => n + r.points, 0),
    answered: p.results.length,
    results: p.results.map((r) => r.verdict),
    question: done ? null : publicQuestion(questions, p),
    hintsLeft: !done && !!q?.hint && !p.hinted && !p.followUp,
    done,
    wrapUp: done ? p.wrapUp : null,
    timeLimit: row.timeLimit ?? null,
    startedAt: row.createdAt.toISOString(),
    deadline: deadline?.toISOString() ?? null,
    secondsLeft: deadline && !done ? Math.max(0, Math.ceil((deadline.getTime() - Date.now()) / 1000)) : null,
    seconds: row.finishedAt ? Math.round((row.finishedAt.getTime() - row.createdAt.getTime()) / 1000) : null,
    timedOut: !!p.timedOut,
    goalStep,
  };
}

const CHEERS = ["Yes, that's it!", "Spot on.", "Exactly right.", "Nicely done.", "Correct!"];
const MISSES = ["Not quite.", "Not this time.", "Close, but no."];
export const cheer = (n: number) => CHEERS[n % CHEERS.length];
export const miss = (n: number) => MISSES[n % MISSES.length];

/** Without the AI: a wrap-up from the score alone. */
export function plainWrapUp(questions: PlannedQuestion[], results: Progress["results"]): TestWrapUp {
  const score = results.reduce((n, r) => n + r.points, 0);
  const share = questions.length ? score / questions.length : 0;
  const missed = questions.filter((_, i) => results[i] && results[i].verdict !== "correct").map((q) => q.prompt);
  const message =
    share >= 0.9
      ? "Brilliant: you know this topic well. Try a harder test next time."
      : share >= 0.6
        ? "Good work: most of it is there. Go over the questions you missed and try again."
        : "A good start. Read through your notes on the questions you missed, then have another go.";
  return { message, review: missed.slice(0, 3) };
}
