import "server-only";

import { z } from "zod";
import { askAi, parseJsonReply } from "./chat";

/*
 * Turn handwriting into typed maths: the AI reads each numbered line of a
 * picture of someone's writing and gives it back typed the plain way the
 * equation box understands (x^2/3, sqrt(x), pi, <=: src/lib/math/plain.ts),
 * with LaTeX as a fallback. The board then puts an editable equation where
 * each line was written (src/components/editor/board/board.tsx).
 */

export const readMathSchema = z.object({
  lines: z
    .array(
      z.object({
        line: z.number().int().min(1).max(60),
        /** Plain typed maths, as the equation box's "Type it" mode reads it. */
        typed: z.string().trim().max(500).nullable().optional(),
        latex: z.string().trim().max(800).nullable().optional(),
      }),
    )
    .max(60),
});
export type ReadMath = z.infer<typeof readMathSchema>;

const SYSTEM = (
  n: number,
) => `You read a student's handwritten maths so it can be typed up neatly.
The picture has ${n} line${n === 1 ? "" : "s"} of writing, numbered 1 to ${n} in grey circles in the left margin (the numbers aren't part of the maths).

For every numbered line that holds maths, give:
- "typed": the line typed plainly, the way a calculator reads it:
  powers x^2 and x^(n+1); fractions a/b, with brackets round a top or bottom of more than one term: (x+1)/(2x);
  sqrt(x), cbrt(x), abs(x); Greek letters by name (pi, theta, alpha); <=, >=, !=, +- for ±, -> for arrows, oo for infinity;
  functions by name: sin(x), log(x), ln(x), lim_(x->0), sum_(i=1)^n, int_0^1;
  a times sign only where it was written (use *).
- "latex": the same line in LaTeX.
Copy exactly what's written, mistakes included: don't correct, simplify or solve anything.
Leave out lines that are only words or drawings.

Reply with JSON only: {"lines": [{"line": 1, "typed": "...", "latex": "..."}, ...]}`;

export async function readMath(
  image: string,
  lines: number,
): Promise<ReadMath> {
  const text = await askAi({
    name: "maths reader",
    system: SYSTEM(Math.max(1, lines)),
    user: [
      { type: "text", text: "Type up the maths on each numbered line." },
      { type: "image_url", image_url: { url: image } },
    ],
    tooLong: "The AI took too long to read it. Try fewer lines at a time.",
  });
  const parsed = readMathSchema.safeParse(parseJsonReply(text));
  if (!parsed.success) return { lines: [] };
  // Only the lines that were numbered, once each.
  const seen = new Set<number>();
  return {
    lines: parsed.data.lines.filter(
      (l) =>
        l.line <= Math.max(1, lines) &&
        !seen.has(l.line) &&
        seen.add(l.line) &&
        (l.typed || l.latex),
    ),
  };
}
