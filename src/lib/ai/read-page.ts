import "server-only";

import { z } from "zod";
import { askAi, parseJsonReply } from "./chat";

/*
 * Photo to board, typed up: the AI reads a photo of a page (handwritten
 * notes, a textbook problem, a worksheet) top to bottom and gives back its
 * headings, paragraphs and equations in order. The board lays them out as
 * text and editable equations (src/lib/canvas/page.ts). Diagrams are only
 * named, so the student can trace them as ink instead.
 */

export const readPageSchema = z.object({
  blocks: z
    .array(
      z.object({
        kind: z.enum(["heading", "text", "math", "diagram"]),
        /** Headings and text: the words. Diagrams: what it shows, briefly. */
        text: z.string().trim().max(3000).nullable().optional(),
        /** Maths typed plainly, as the equation box's "Type it" mode reads it. */
        typed: z.string().trim().max(500).nullable().optional(),
        latex: z.string().trim().max(800).nullable().optional(),
      }),
    )
    .max(120),
});
export type ReadPage = z.infer<typeof readPageSchema>;
export type PageBlock = ReadPage["blocks"][number];

const SYSTEM = `You type up a photo of a page so it can go on a student's whiteboard as editable text and maths.
The page may be handwritten notes, a printed textbook problem, a worksheet or a screenshot.

Read it top to bottom (left column before right) and reply with its parts in order, as blocks:
- {"kind": "heading", "text": "..."} for a title or heading.
- {"kind": "text", "text": "..."} for a paragraph, a bullet or a numbered part ("(a) Find ..."). Keep line breaks only between separate points. Short maths inside a sentence stays in the text, typed plainly (x^2, sqrt(x), pi).
- {"kind": "math", "typed": "...", "latex": "..."} for an equation or working on a line of its own. "typed" is the line typed plainly, the way a calculator reads it:
  powers x^2 and x^(n+1); fractions a/b, with brackets round a top or bottom of more than one term: (x+1)/(2x);
  sqrt(x), cbrt(x), abs(x); Greek letters by name (pi, theta); <=, >=, !=, +- for ±, -> for arrows, oo for infinity;
  sin(x), log(x), ln(x), lim_(x->0), sum_(i=1)^n, int_0^1. "latex" is the same line in LaTeX.
- {"kind": "diagram", "text": "..."} for a drawing, graph or figure: a few words saying what it shows.

Copy exactly what's there, mistakes included: don't correct, solve, summarise or add anything.
Leave out page numbers, running headers and anything you can't read.

Reply with JSON only: {"blocks": [...]}`;

export async function readPage(image: string): Promise<ReadPage> {
  const text = await askAi({
    name: "page reader",
    system: SYSTEM,
    user: [
      { type: "text", text: "Type up this page." },
      { type: "image_url", image_url: { url: image } },
    ],
    tooLong: "The AI took too long to read it. Try a smaller part of the page.",
  });
  const parsed = readPageSchema.safeParse(parseJsonReply(text));
  if (!parsed.success) return { blocks: [] };
  // Only blocks that say something.
  return {
    blocks: parsed.data.blocks.filter((b) => (b.kind === "math" ? b.typed || b.latex : b.text)),
  };
}
