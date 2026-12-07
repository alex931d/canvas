import { z } from "zod";

/*
 * Summaries and tests made by the AI from a frame on the canvas: what a
 * student can choose, and what comes back. Shared by the study panel, the
 * test window and the API routes, so no server-only imports.
 */

// ------------------------------------------------------------ summaries

export const summarySettingsSchema = z.object({
  /** What to make: a summary, flashcards, or both. */
  make: z.enum(["both", "summary", "cards"]),
  length: z.enum(["short", "medium", "long"]),
  /** Simpler words than the notes, the same level, or going further. */
  level: z.enum(["simpler", "same", "deeper"]),
  style: z.enum(["bullets", "paragraph", "terms"]),
  cards: z.number().int().min(3).max(20),
  /** Question and answer, term and meaning, or fill in the blank. */
  cardStyle: z.enum(["qa", "term", "cloze"]),
  /** Anything to focus on, in the student's words. */
  focus: z.string().trim().max(200),
});
export type SummarySettings = z.infer<typeof summarySettingsSchema>;

export const DEFAULT_SUMMARY_SETTINGS: SummarySettings = {
  make: "both",
  length: "medium",
  level: "same",
  style: "bullets",
  cards: 8,
  cardStyle: "qa",
  focus: "",
};

const cardSchema = z.object({
  front: z.string().trim().min(1).max(1000),
  back: z.string().trim().min(1).max(1000),
});
export type StudyCardText = z.infer<typeof cardSchema>;

export const summaryResultSchema = z.object({
  title: z.string().trim().min(1).max(120),
  /** Markdown, with LaTeX between $…$. Empty when only cards were asked for. */
  summary: z.string().max(8000),
  keyTerms: z.array(z.object({ term: z.string().trim().min(1).max(120), meaning: z.string().trim().min(1).max(400) })).max(16),
  cards: z.array(cardSchema).max(20),
});
export type SummaryResult = z.infer<typeof summaryResultSchema>;

/** A model's reply as a summary, keeping what's usable; null if nothing is. */
export function parseSummaryReply(raw: unknown, settings: SummarySettings): SummaryResult | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const cards = (Array.isArray(r.cards) ? r.cards : [])
    .map((c) => cardSchema.safeParse({ front: str((c as Record<string, unknown>)?.front, 1000), back: str((c as Record<string, unknown>)?.back, 1000) }))
    .flatMap((c) => (c.success ? [c.data] : []))
    .slice(0, settings.make === "summary" ? 0 : settings.cards);
  const keyTerms = (Array.isArray(r.keyTerms) ? r.keyTerms : [])
    .map((t) => ({ term: str((t as Record<string, unknown>)?.term, 120), meaning: str((t as Record<string, unknown>)?.meaning, 400) }))
    .filter((t) => t.term && t.meaning)
    .slice(0, 16);
  const summary = settings.make === "cards" ? "" : str(r.summary, 8000);
  if (!summary && cards.length === 0) return null;
  return { title: str(r.title, 120) || "Summary", summary, keyTerms, cards };
}

// ------------------------------------------------------------ tests

export const testSettingsSchema = z.object({
  questions: z.number().int().min(3).max(15),
  difficulty: z.enum(["easy", "mixed", "hard"]),
  /** Multiple choice, written answers, or some of each. */
  kinds: z.enum(["mixed", "choice", "open"]),
  /** A time limit in minutes; 0 for no limit. */
  minutes: z.number().int().min(0).max(60).default(0),
});
export type TestSettings = z.infer<typeof testSettingsSchema>;

export const DEFAULT_TEST_SETTINGS: TestSettings = { questions: 6, difficulty: "mixed", kinds: "mixed", minutes: 0 };

/** Time limits offered for a test, in minutes (0: none). */
export const TEST_MINUTES = [0, 5, 10, 15, 20, 30, 45] as const;

/** A question as the AI planned it, answer included: kept on the server. */
export const plannedQuestionSchema = z.object({
  kind: z.enum(["choice", "open"]),
  prompt: z.string().trim().min(1).max(1000),
  /** Four options for a multiple-choice question. */
  choices: z.array(z.string().trim().min(1).max(300)).max(6).optional(),
  /** The right option's text, or a model answer. */
  answer: z.string().trim().min(1).max(1000),
  /** Why it's right, in a sentence or two. */
  explain: z.string().trim().max(1000),
  hint: z.string().trim().max(400),
});
export type PlannedQuestion = z.infer<typeof plannedQuestionSchema>;

/** What the student sees of a question. */
export type TestQuestion = {
  number: number;
  kind: "choice" | "open";
  prompt: string;
  choices: string[] | null;
  /** A follow-up the AI asked about a half-right answer. */
  followUp: boolean;
};

export type Verdict = "correct" | "partly" | "wrong" | "skipped";

/** The AI's reaction to an answer (or a hint), shown in the conversation. */
export type TestFeedback = {
  verdict: Verdict | "hint";
  /** Markdown with LaTeX. */
  text: string;
  /** Shown when the answer wasn't right. */
  answer: string | null;
};

export type TestWrapUp = {
  /** Markdown: how it went and what to look at again. */
  message: string;
  review: string[];
};

/** Everything the test window needs after each turn. */
export type TestState = {
  id: string;
  title: string;
  intro: string;
  total: number;
  /** Points so far (½ for half-right), and how many questions are done. */
  score: number;
  answered: number;
  results: Verdict[];
  question: TestQuestion | null;
  hintsLeft: boolean;
  done: boolean;
  wrapUp: TestWrapUp | null;
  /** Seconds allowed, for a timed test. */
  timeLimit: number | null;
  /** When it started and, for a timed test, when time runs out (ISO). */
  startedAt: string;
  deadline: string | null;
  /**
   * Seconds left on a timed test when the server answered. The countdown
   * runs from this on the device's own clock, so a device whose clock is
   * off from the server's still shows the right time.
   */
  secondsLeft: number | null;
  /** Seconds it took, once done. */
  seconds: number | null;
  /** It ended because time ran out. */
  timedOut: boolean;
  /** The goal step it counts towards, and what the test did to it. */
  goalStep: { id: string; title: string; goalId: string; status: "todo" | "learning" | "mastered" } | null;
};

/** The plan a model replied with, keeping the usable questions; null if there are none. */
export function parseTestPlan(raw: unknown, settings: TestSettings): { title: string; intro: string; questions: PlannedQuestion[] } | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const questions: PlannedQuestion[] = [];
  for (const q of Array.isArray(r.questions) ? r.questions : []) {
    const o = (q ?? {}) as Record<string, unknown>;
    const choices = Array.isArray(o.choices) ? o.choices.filter((c): c is string => typeof c === "string" && c.trim() !== "").map((c) => c.trim()) : [];
    let kind: "choice" | "open" = o.kind === "choice" && choices.length >= 2 ? "choice" : "open";
    if (settings.kinds === "open") kind = "open";
    const parsed = plannedQuestionSchema.safeParse({
      kind,
      prompt: typeof o.prompt === "string" ? o.prompt : "",
      choices: kind === "choice" ? choices.slice(0, 6) : undefined,
      answer: typeof o.answer === "string" ? o.answer : "",
      explain: typeof o.explain === "string" ? o.explain.slice(0, 1000) : "",
      hint: typeof o.hint === "string" ? o.hint.slice(0, 400) : "",
    });
    if (!parsed.success) continue;
    // A multiple-choice answer has to be one of the options.
    if (parsed.data.kind === "choice" && !parsed.data.choices!.some((c) => sameText(c, parsed.data.answer))) continue;
    questions.push(parsed.data);
    if (questions.length >= settings.questions) break;
  }
  if (questions.length === 0) return null;
  const title = typeof r.title === "string" && r.title.trim() ? r.title.trim().slice(0, 120) : "Test";
  const intro = typeof r.intro === "string" ? r.intro.trim().slice(0, 400) : "";
  return { title, intro, questions };
}

export const sameText = (a: string, b: string) => a.trim().toLowerCase().replace(/\s+/g, " ") === b.trim().toLowerCase().replace(/\s+/g, " ");

/** Points for a verdict: a hint or a follow-up takes a quarter off a right answer. */
export function points(verdict: Verdict, helped: boolean): number {
  const base = verdict === "correct" ? 1 : verdict === "partly" ? 0.5 : 0;
  return helped && base > 0 ? base - 0.25 : base;
}
