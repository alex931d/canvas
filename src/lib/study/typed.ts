import { readNumber, sameExpression } from "@/lib/learn/check";

/*
 * "Type the answer": comparing what was typed with the back of the card,
 * in the browser. Numbers are compared as numbers (7/2 = 3.5), maths as
 * expressions at many points (2(x+1) = 2x+2), and words loosely (case,
 * punctuation and a small typo don't matter). It's a suggestion: the
 * student still says how well they knew it.
 */

export type TypedVerdict = "right" | "close" | "wrong";

/** Simple LaTeX to the expression syntax the checker reads. */
export function latexToExpr(tex: string): string {
  let s = tex.replace(/\\left|\\right|\\,|\\;|\\!|\\ /g, "");
  for (let i = 0; i < 4; i++) {
    s = s
      .replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, "(($1)/($2))")
      .replace(/\\sqrt\{([^{}]*)\}/g, "sqrt($1)")
      .replace(/\^\{([^{}]*)\}/g, "^($1)")
      .replace(/_\{[^{}]*\}/g, "");
  }
  return s
    .replace(/\\(cdot|times)/g, "*")
    .replace(/\\div/g, "/")
    .replace(/\\pi/g, "pi")
    .replace(/\\(sin|cos|tan|ln|log|exp)/g, "$1")
    .replace(/\\[a-zA-Z]+/g, "")
    .replace(/[{}]/g, "")
    .trim();
}

/** The answer part of a card's back: maths between $…$ if that's all there is, else the text. */
function answerOf(back: string): { text: string; math: string | null } {
  const firstLine = back.trim().split(/\n/)[0].trim();
  const only = /^\$+([^$]+)\$+\.?$/.exec(firstLine);
  const plain = firstLine.replace(/\$+([^$]+)\$+/g, (_, m: string) => latexToExpr(m)).replace(/\*\*/g, "");
  return { text: plain, math: only ? latexToExpr(only[1]) : null };
}

const words = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s.-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(the|a|an) /, "");

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return row[b.length];
}

/** The right-hand side of "x = 4", or the whole thing. */
const rhs = (s: string) => (/^[a-z]\w*\s*=\s*(.+)$/i.exec(s.trim())?.[1] ?? s).trim();

/** Letters used as variables in an expression (not function names). */
function variables(expr: string): string[] {
  const names = expr.toLowerCase().match(/[a-z]+/g) ?? [];
  const known = new Set(["sqrt", "sin", "cos", "tan", "ln", "log", "exp", "pi", "e", "abs"]);
  return [...new Set(names.filter((n) => !known.has(n) && n.length === 1))];
}

export function judgeTyped(back: string, typed: string): TypedVerdict {
  const input = typed.trim();
  if (!input) return "wrong";
  const { text, math } = answerOf(back);
  const want = rhs(math ?? text);
  const got = rhs(input.replace(/\$/g, ""));
  // Numbers.
  const a = readNumber(got);
  const b = readNumber(want);
  if (a !== null && b !== null) {
    if (Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b))) return "right";
    return Math.abs(a - b) <= 0.01 * Math.max(1, Math.abs(b)) ? "close" : "wrong";
  }
  // Maths.
  if (math || /[\d^*/()+]/.test(want)) {
    const vars = variables(want);
    if (vars.length && sameExpression(got, want, vars)) return "right";
  }
  // Words.
  const w = words(text);
  const g = words(input);
  if (!w) return "wrong";
  if (w === g) return "right";
  const d = distance(w, g);
  if (d <= Math.max(1, Math.floor(w.length / 8))) return "right";
  if (d <= Math.floor(w.length / 4) || (g.length >= 4 && w.includes(g)) || (w.length >= 4 && g.includes(w))) return "close";
  return "wrong";
}
