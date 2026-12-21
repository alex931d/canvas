import "server-only";

import { z } from "zod";
import { AiError, askAi, parseJsonReply } from "./chat";

/*
 * Flashcards suggested by the AI from material the Study tab can read
 * without opening the canvas: a board's typed words, equations, mind maps
 * and code plus pictures of up to three of its PDF pages, or a goal step's
 * title and description. The student accepts, edits or skips each one.
 */

export type CardMaterial = {
  title: string;
  text: string;
  pages: string[];
  /** A goal step: only a title and a description, so the cards teach its topic from the AI's own knowledge. */
  goal?: boolean;
};
export type SuggestedCard = { front: string; back: string };

const replySchema = z.object({
  cards: z.array(z.object({ front: z.string().trim().min(1).max(600), back: z.string().trim().min(1).max(1200) })),
});

export async function suggestCards(m: CardMaterial, count: number): Promise<SuggestedCard[]> {
  const system = `You make flashcards for a student on Studiables, from their own study material: typed notes, equations, mind maps${m.pages.length ? ", and pictures of pages of a document they imported" : ""}. Read all of it first.

Make up to ${count} flashcards that test the important ideas, definitions, formulas and methods, not trivia or page layout. Each card: a clear question on the front, and a short answer on the back (one or two lines). Don't make two cards about the same thing. ${
    m.goal
      ? "The material is one step of the student's learning goal: make cards that teach that step's essential ideas, from your own knowledge, at the level it describes."
      : `Only use what the material covers; if it's too thin for ${count}, make fewer.`
  } Write math in LaTeX between $…$, and chemistry as \\ce{H2O}.

Reply with JSON only: {"cards": [{"front": "...", "back": "..."}]}`;
  const ask = `Make flashcards from "${m.title}".\n\n${m.text.trim() ? `The material:\n${m.text.trim().slice(0, 6000)}` : "There's no typed text: use the pictures."}`;
  const reply = await askAi({
    name: "card maker",
    system,
    user: m.pages.length
      ? [{ type: "text" as const, text: ask }, ...m.pages.map((url) => ({ type: "image_url" as const, image_url: { url } }))]
      : ask,
    temperature: 0.3,
    tooLong: "The AI took too long to make cards. Try fewer cards.",
  });
  let raw: unknown = null;
  try {
    raw = parseJsonReply(reply);
  } catch {
    /* below */
  }
  const parsed = replySchema.safeParse(raw);
  if (!parsed.success || !parsed.data.cards.length)
    throw new AiError(
      "The AI couldn't find enough to make cards from. Add some typed notes, or make cards from a frame on the board.",
      502,
    );
  const seen = new Set<string>();
  return parsed.data.cards.filter((c) => !seen.has(c.front.toLowerCase()) && seen.add(c.front.toLowerCase())).slice(0, count);
}

/** Keys whose string values are what someone wrote or typed on a board. */
const WORDY = new Set(["text", "latex", "title", "label", "code", "source", "question", "answer", "note", "body", "name", "caption"]);

/** The typed words of a board, frame by frame, as one text (not handwriting: that's a picture). */
export function boardText(elements: readonly unknown[]): string {
  const out: string[] = [];
  const walk = (v: unknown, key: string | null, depth: number) => {
    if (depth > 6 || out.length > 800) return;
    if (typeof v === "string") {
      if (key && WORDY.has(key) && v.trim() && !/^(data:|https?:)/.test(v)) out.push(key === "latex" ? `$${v.trim()}$` : v.trim());
      return;
    }
    if (Array.isArray(v)) for (const x of v) walk(x, key, depth + 1);
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, k, depth + 1);
  };
  for (const el of elements) walk(el, null, 0);
  return [...new Set(out)].join("\n").slice(0, 8000);
}
