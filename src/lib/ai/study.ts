import "server-only";

import {
  parseSummaryReply,
  parseTestPlan,
  type PlannedQuestion,
  type StudyCardText,
  type SummaryResult,
  type SummarySettings,
  type TestSettings,
} from "@/lib/study/ai-study";
import { AiError, askAi, parseJsonReply } from "./chat";

/*
 * The AI as a study partner for a topic framed on the canvas: it summarises
 * the topic and makes flashcards (the study panel), and it plans and marks
 * tests (the test window). The canvas comes as a picture plus the typed
 * words and equations in it.
 */

export type Material = {
  /** A picture of the frame (data URL); none for a test on a goal's step. */
  image?: string | null;
  /** Typed text and equation sources inside the frame. */
  text: string;
  /** Flashcards the student already has for this topic. */
  cards?: StudyCardText[];
};

const MATH = "Write math in LaTeX between $…$ (inline) or $$…$$ (on its own line), and chemistry as \\ce{H2O}.";

function materialContent(m: Material, ask: string) {
  const extra = [
    m.text.trim() ? `Typed text and equations in the frame:\n${m.text.trim().slice(0, 3000)}` : "",
    m.cards?.length ? `Flashcards they already have:\n${m.cards.slice(0, 30).map((c) => `Q: ${c.front} | A: ${c.back}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const text = { type: "text" as const, text: `${ask}${extra ? `\n\n${extra}` : ""}` };
  return m.image ? [text, { type: "image_url" as const, image_url: { url: m.image } }] : [text];
}

// ------------------------------------------------------------ summaries

const LENGTH = { short: "3 to 5 bullet points or about 80 words", medium: "about 150 to 250 words", long: "about 300 to 450 words" };
const LEVEL = {
  simpler: "Explain it more simply than the notes do, for someone meeting it for the first time.",
  same: "Keep to the level of the notes.",
  deeper: "Go a little beyond the notes: add the why, a common mistake and one connection to a related idea.",
};
const STYLE = {
  bullets: "Write the summary as short bullet points, grouped under **bold** lead-ins where that helps.",
  paragraph: "Write the summary as one or two clear paragraphs.",
  terms: "Write the summary as a list of key terms, each with a one-line meaning, then one sentence tying them together.",
};
const CARD_STYLE = {
  qa: "Each card: a question on the front and its answer on the back.",
  term: "Each card: a term on the front and its meaning on the back.",
  cloze: "Each card: a sentence with one key word replaced by ____ on the front, and the missing word on the back.",
};

export async function summariseTopic(material: Material, s: SummarySettings): Promise<SummaryResult> {
  const wantSummary = s.make !== "cards";
  const wantCards = s.make !== "summary";
  const system = `You help students study inside Studiables, a canvas where they write notes by hand. You get a picture of one topic they framed on their canvas: handwriting, equations, diagrams. Read all of it carefully first.

${wantSummary ? `Write a summary of the topic, ${LENGTH[s.length]}. ${LEVEL[s.level]} ${STYLE[s.style]} Use Markdown (bold, lists), no headings.` : "Don't write a summary: leave it empty."}
${wantSummary ? "List up to 8 key terms with short meanings." : ""}
${wantCards ? `Make exactly ${s.cards} flashcards that test the important ideas, not trivia. ${CARD_STYLE[s.cardStyle]} Keep each side short: one line if you can.` : "Don't make flashcards: leave the list empty."}
Only use what the notes cover${s.level === "deeper" ? ", plus the little extra asked for above" : ""}. If part of the picture is unreadable, leave it out rather than guess. ${MATH}

Reply with JSON only:
{"title": "the topic in a few words", "summary": "Markdown", "keyTerms": [{"term": "...", "meaning": "..."}], "cards": [{"front": "...", "back": "..."}]}`;
  const reply = await askAi({
    name: "summariser",
    system,
    user: materialContent(material, `Summarise this topic${s.focus ? `, focusing on: ${s.focus}` : ""}.`),
    temperature: 0.3,
    tooLong: "The AI took too long to summarise that. Try a smaller frame, or fewer cards.",
  });
  let raw: unknown = null;
  try {
    raw = parseJsonReply(reply);
  } catch {
    /* below */
  }
  const result = parseSummaryReply(raw, s);
  if (!result) throw new AiError("The AI couldn't read enough in this frame to summarise it. Check the frame is around your notes.", 502);
  return result;
}

// ------------------------------------------------------------ tests

const DIFFICULTY = {
  easy: "Keep the questions gentle: recall and simple use of the ideas.",
  mixed: "Start easy and get harder: recall first, then using the ideas, then one or two that make them think.",
  hard: "Make them think: using the ideas in new situations, multi-step problems, and why questions.",
};
const KINDS = {
  mixed: "Mix multiple-choice questions (four options) with questions they answer in their own words, about half and half.",
  choice: "Every question is multiple choice with four options.",
  open: "Every question is answered in their own words or with a short calculation: no multiple choice.",
};

export async function planTest(material: Material, s: TestSettings) {
  const source = material.image
    ? "You get a picture of the notes they framed on their canvas. Read all of it first."
    : "You get the topic they're learning, as a step in a goal they set. Test what a student at that step should know.";
  const system = `You are a friendly, encouraging tutor inside Studiables giving a student a short test on a topic from their own notes. ${source}

Write exactly ${s.questions} questions on ${material.image ? "what the notes cover" : "that topic"}.${s.minutes ? ` It's a timed test: ${s.minutes} minutes in all, so keep each question answerable in about ${Math.max(1, Math.round((s.minutes * 60) / s.questions / 60))} minute(s).` : ""} ${DIFFICULTY[s.difficulty]} ${KINDS[s.kinds]}
For multiple choice, make the wrong options believable (common mistakes), and give the right option's exact text as the answer.
For written questions, give a short model answer.
For every question add a one- or two-sentence explanation of why the answer is right, and a hint that helps without giving it away.
Every answer must be correct: work each one out first. ${MATH}

Also write a title and a one-line friendly intro, as if you were about to start the test with them.

Reply with JSON only:
{"title": "...", "intro": "...", "questions": [{"kind": "choice" | "open", "prompt": "...", "choices": ["...", "...", "...", "..."], "answer": "...", "explain": "...", "hint": "..."}]}`;
  const reply = await askAi({
    name: "test maker",
    system,
    user: materialContent(material, "Plan the test."),
    temperature: 0.5,
    tooLong: "The AI took too long to write the test. Try fewer questions.",
  });
  let raw: unknown = null;
  try {
    raw = parseJsonReply(reply);
  } catch {
    /* below */
  }
  const plan = parseTestPlan(raw, s);
  if (!plan) throw new AiError("The AI couldn't write questions from this frame. Check the frame is around your notes.", 502);
  return plan;
}

export type Marking = { verdict: "correct" | "partly" | "wrong"; feedback: string; followUp: string | null };

/**
 * Marks a written answer against the model answer. A half-right answer can
 * get one follow-up question that draws out what's missing.
 */
export async function markAnswer(q: PlannedQuestion, answer: string, opts: { followUp: string | null }): Promise<Marking> {
  const system = `You are a friendly, encouraging tutor marking one answer in a short test, talking to the student directly.

Decide whether their answer is correct, partly correct or wrong. Be fair: accept other wordings, equivalent forms and small slips in spelling. Don't accept an answer that misses the key idea.
Then write your feedback: one to three short sentences. Start with a natural reaction ("Yes!", "Close.", "Not quite."), then say what was right and what was missing or wrong. Don't lecture.
${opts.followUp ? "This was their answer to your follow-up question. Don't ask another." : `If it's partly correct, you may ask ONE short follow-up question that helps them find what's missing (no answer in it). Otherwise leave followUp null.`}
${MATH}

Reply with JSON only: {"verdict": "correct" | "partly" | "wrong", "feedback": "...", "followUp": "..." | null}`;
  const user = [
    `Question: ${q.prompt}`,
    `Model answer: ${q.answer}`,
    q.explain ? `Why: ${q.explain}` : "",
    opts.followUp ? `Your follow-up question: ${opts.followUp}` : "",
    `The student's answer: ${answer.slice(0, 2000)}`,
  ]
    .filter(Boolean)
    .join("\n");
  const reply = await askAi({ name: "test marker", system, user, temperature: 0.2, tooLong: "The AI took too long to mark that. Try again." });
  let raw: Record<string, unknown> = {};
  try {
    raw = (parseJsonReply(reply) ?? {}) as Record<string, unknown>;
  } catch {
    throw new AiError("The AI's marking didn't come through. Try again.", 502);
  }
  const verdict = raw.verdict === "correct" || raw.verdict === "partly" ? raw.verdict : "wrong";
  const feedback = typeof raw.feedback === "string" && raw.feedback.trim() ? raw.feedback.trim().slice(0, 1500) : verdict === "correct" ? "That's right." : "Not quite.";
  const followUp =
    !opts.followUp && verdict === "partly" && typeof raw.followUp === "string" && raw.followUp.trim() ? raw.followUp.trim().slice(0, 500) : null;
  return { verdict, feedback, followUp };
}

/** A few words at the end: how it went and what to look at again. */
export async function wrapUpTest(title: string, rows: { prompt: string; verdict: string }[], score: number) {
  const system = `You are a friendly, encouraging tutor. A student just finished a short test. In two or three sentences, talk to them: say how it went honestly but kindly, and name what to look at again (the ideas behind the questions they missed), or what to try next if they got everything. Then list up to three short things to review. ${MATH}

Reply with JSON only: {"message": "...", "review": ["...", "..."]}`;
  const user = `Test: ${title}\nScore: ${score} out of ${rows.length}\n${rows.map((r, i) => `${i + 1}. ${r.prompt} — ${r.verdict}`).join("\n")}`;
  const reply = await askAi({ name: "test marker", system, user, temperature: 0.4 });
  const raw = (parseJsonReply(reply) ?? {}) as Record<string, unknown>;
  const message = typeof raw.message === "string" ? raw.message.trim().slice(0, 1500) : "";
  const review = Array.isArray(raw.review) ? raw.review.filter((r): r is string => typeof r === "string").map((r) => r.slice(0, 200)).slice(0, 3) : [];
  if (!message) throw new Error("empty wrap-up");
  return { message, review };
}
