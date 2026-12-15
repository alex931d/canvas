import { compileVars, ExprError } from "@/lib/math/expr";
import type { Answer } from "./types";

/*
 * Checking a practice answer in the browser, without the AI: numbers (typed
 * as 3.5, 7/2, sqrt(2) or 2pi), choices, and expressions, which are
 * compared with the right answer at many points (so 2x+2 and 2(x+1) are
 * both right). Written answers go to the AI instead (see /api/learn/ai).
 */

export type Verdict = { ok: boolean; message: string };

/** A typed number: plain, a fraction, or a small expression such as sqrt(2) or 2pi. */
export function readNumber(input: string): number | null {
  const text = input
    .trim()
    .replace(/,/g, "")
    .replace(/−/g, "-")
    .replace(/×/g, "*")
    .replace(/π/g, "pi")
    // A trailing unit ("12 m/s", "3 J") doesn't count against an answer.
    .replace(/\s*[a-zA-Z°Ω/²·]*$/, (unit) =>
      /^\s*(pi|e|sqrt|ln|log|sin|cos|tan)\b/.test(unit) ? unit : "",
    );
  if (!text) return null;
  const plain = Number(text);
  if (Number.isFinite(plain)) return plain;
  try {
    const v = compileVars(text, [])([]);
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

/** A small pseudo-random sequence, so checks are the same every time. */
function* points(seed: number) {
  let s = seed;
  for (;;) {
    s = (s * 1103515245 + 12345) % 2147483648;
    yield s / 2147483648;
  }
}

/** Do two expressions agree (or differ by a constant) at many points? */
export function sameExpression(
  input: string,
  value: string,
  vars: string[] = ["x"],
  opts: { upToConstant?: boolean; domain?: [number, number] } = {},
): boolean {
  // The parser reads names in lower case, so "L" and "l" are one variable.
  vars = vars.map((v) => v.toLowerCase());
  let f: (env: number[]) => number;
  let g: (env: number[]) => number;
  try {
    f = compileVars(input.replace(/−/g, "-").replace(/π/g, "pi"), vars);
    g = compileVars(value, vars);
  } catch {
    return false;
  }
  const [lo, hi] = opts.domain ?? [-3, 3];
  const rnd = points(7);
  let tried = 0;
  let agreed = 0;
  let offset: number | null = null;
  for (let i = 0; i < 80 && tried < 24; i++) {
    const env = vars.map(() => lo + (hi - lo) * rnd.next().value!);
    const want = g(env);
    if (!Number.isFinite(want) || Math.abs(want) > 1e8) continue;
    tried++;
    const got = f(env);
    if (!Number.isFinite(got)) return false;
    let diff = got - want;
    if (opts.upToConstant) {
      offset ??= diff;
      diff -= offset;
    }
    if (Math.abs(diff) <= 1e-6 * Math.max(1, Math.abs(want))) agreed++;
  }
  return tried >= 6 && agreed === tried;
}

export function checkAnswer(answer: Answer, input: string | number): Verdict {
  switch (answer.type) {
    case "choice":
      return input === answer.correct
        ? { ok: true, message: "Right." }
        : { ok: false, message: "Not that one." };
    case "number": {
      const v = typeof input === "number" ? input : readNumber(input);
      if (v === null)
        return {
          ok: false,
          message: "Type a number (fractions like 7/2 and sqrt(2) work too).",
        };
      const tol = answer.tol ?? Math.max(0.01, Math.abs(answer.value) * 0.01);
      return Math.abs(v - answer.value) <= tol + 1e-12
        ? { ok: true, message: "Right." }
        : { ok: false, message: "Not quite." };
    }
    case "expr": {
      const text = String(input).trim();
      if (!text) return { ok: false, message: "Type an expression." };
      try {
        compileVars(
          text.replace(/−/g, "-").replace(/π/g, "pi"),
          (answer.vars ?? ["x"]).map((v) => v.toLowerCase()),
        );
      } catch (e) {
        return {
          ok: false,
          message:
            e instanceof ExprError
              ? e.message
              : "That isn't an expression I can read.",
        };
      }
      return sameExpression(text, answer.value, answer.vars, answer)
        ? {
            ok: true,
            message: answer.upToConstant
              ? "Right (plus any constant)."
              : "Right.",
          }
        : { ok: false, message: "Not quite." };
    }
    case "written":
      return { ok: false, message: "Written answers are marked by the AI." };
    case "program":
      return { ok: false, message: "Programs are checked by running their tests." };
  }
}
