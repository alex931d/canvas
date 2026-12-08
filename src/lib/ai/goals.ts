import "server-only";

import { AiError, askAi, parseJsonReply } from "./chat";

/*
 * The AI tutor for goals: it turns "learn pre-calculus" (or a photo of
 * homework, a deck of flashcards, or a mind map) into a short path of steps, and later
 * looks at how the tests on those steps went and says what to do next.
 */

const MATH = "Write math in LaTeX between $…$, and chemistry as \\ce{H2O}.";

export type GoalMaterial =
  | { kind: "text" }
  | { kind: "homework"; image: string; text?: string }
  | { kind: "flashcards"; deck: string; cards: { front: string; back: string }[] }
  | { kind: "mindmap"; title: string; outline: string };

export type PlannedStep = { title: string; detail: string };

export async function planGoal(input: { title: string; why: string | null; targetDate: string | null; level: string | null; material: GoalMaterial }) {
  const from =
    input.material.kind === "homework"
      ? "They gave you a photo of their homework. Read it carefully: work out what topics it practises, and where they went wrong if they wrote answers. Build the path around what they need to learn for it, weakest parts first."
      : input.material.kind === "flashcards"
        ? `They gave you their flashcard deck "${input.material.deck}". Build the path around what the cards cover, grouping them into topics, so they understand the ideas behind the cards, not just the answers.`
        : input.material.kind === "mindmap"
          ? `They gave you their mind map of "${input.material.title}". Build the path around its branches, in an order that makes sense to learn them, covering what the map covers.`
          : "Build the path from what they wrote.";
  const system = `You are a warm, practical tutor inside Studiables, a study app. A student set a learning goal. ${from}

Split it into between 4 and 8 steps, in the order to learn them. Each step is one topic small enough to learn in a few study sessions and to be tested on with a short quiz. Give each step a short title (a few words) and a detail: one or two sentences on exactly what to know or be able to do, specific enough to write test questions from.
${input.targetDate ? `They want to get there by ${input.targetDate}: pace the steps to fit.` : ""}
${MATH}

Reply with JSON only: {"title": "the goal, tidied into a few words", "steps": [{"title": "...", "detail": "..."}], "note": "one or two encouraging sentences on how to start"}`;
  const lines = [
    `Goal: ${input.title}`,
    input.why ? `Why: ${input.why}` : "",
    input.level ? `Where they are now: ${input.level}` : "",
    input.targetDate ? `By: ${input.targetDate}` : "",
    input.material.kind === "flashcards"
      ? `Cards:\n${input.material.cards
          .slice(0, 60)
          .map((c) => `Q: ${c.front.slice(0, 200)} | A: ${c.back.slice(0, 200)}`)
          .join("\n")}`
      : "",
    input.material.kind === "mindmap" ? `Mind map:\n${input.material.outline.slice(0, 6000)}` : "",
    input.material.kind === "homework" && input.material.text ? `Typed text on the page:\n${input.material.text.slice(0, 2000)}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  const user =
    input.material.kind === "homework"
      ? [
          { type: "text" as const, text: lines },
          { type: "image_url" as const, image_url: { url: input.material.image } },
        ]
      : lines;
  const reply = await askAi({
    name: "goal tutor",
    system,
    user,
    temperature: 0.4,
    tooLong: "The tutor took too long to plan that. Try again.",
  });
  let raw: Record<string, unknown> = {};
  try {
    raw = (parseJsonReply(reply) ?? {}) as Record<string, unknown>;
  } catch {
    throw new AiError("The tutor's plan didn't come through. Try again.", 502);
  }
  const steps: PlannedStep[] = (Array.isArray(raw.steps) ? raw.steps : [])
    .map((s) => {
      const o = (s ?? {}) as Record<string, unknown>;
      return {
        title: typeof o.title === "string" ? o.title.trim().slice(0, 120) : "",
        detail: typeof o.detail === "string" ? o.detail.trim().slice(0, 600) : "",
      };
    })
    .filter((s) => s.title)
    .slice(0, 10);
  if (steps.length < 2) throw new AiError("The tutor couldn't make a plan from that. Say a bit more about what you want to learn.", 502);
  const title = typeof raw.title === "string" && raw.title.trim() ? raw.title.trim().slice(0, 120) : input.title;
  const note = typeof raw.note === "string" ? raw.note.trim().slice(0, 1000) : null;
  return { title, steps, note };
}

/** How it's going and what to do next, from the steps' progress and recent tests. */
export async function checkIn(input: {
  title: string;
  why: string | null;
  targetDate: string | null;
  today: string;
  steps: { title: string; status: string; bestScore: number | null; tests: number }[];
  tests: { title: string; score: number; total: number; when: string }[];
}) {
  const system = `You are a warm, practical tutor inside Studiables checking in on a student's learning goal. Look at their steps (todo, learning or mastered, with their best test score) and recent tests.

Write a short note to them (3 to 5 sentences, Markdown allowed): say honestly how it's going, name the one step to work on next and why, and suggest one concrete thing to do today (for example: take a test on that step, make flashcards on it, draw a mind map of it, or re-read the notes on a step where the score was low). ${input.targetDate ? `Mention whether they're on track for ${input.targetDate} (today is ${input.today}).` : ""} ${MATH}

Reply with JSON only: {"note": "...", "next": the number of the step to work on next (1-based), or null if every step is mastered}`;
  const user = [
    `Goal: ${input.title}`,
    input.why ? `Why: ${input.why}` : "",
    "Steps:",
    ...input.steps.map(
      (s, i) => `${i + 1}. ${s.title}: ${s.status}${s.bestScore !== null ? `, best ${Math.round(s.bestScore * 100)}%` : ""}${s.tests ? `, ${s.tests} test(s)` : ""}`,
    ),
    input.tests.length ? "Recent tests:" : "No tests yet.",
    ...input.tests.map((t) => `- ${t.title}: ${t.score}/${t.total} (${t.when})`),
  ]
    .filter(Boolean)
    .join("\n");
  const reply = await askAi({ name: "goal tutor", system, user, temperature: 0.5, tooLong: "The tutor took too long. Try again." });
  let raw: Record<string, unknown> = {};
  try {
    raw = (parseJsonReply(reply) ?? {}) as Record<string, unknown>;
  } catch {
    throw new AiError("The tutor's note didn't come through. Try again.", 502);
  }
  const note = typeof raw.note === "string" ? raw.note.trim().slice(0, 2000) : "";
  if (!note) throw new AiError("The tutor's note came back empty. Try again.", 502);
  const next = typeof raw.next === "number" && Number.isInteger(raw.next) ? raw.next - 1 : null;
  return { note, next };
}
