/*
 * Maths typed the way you'd write it in a message, turned into TeX for the
 * typesetter: the equation box's "Type it" mode.
 *
 *   x^2 + 1/2 x = sqrt(x+1)    x^{2}+\frac{1}{2}x=\sqrt{x+1}   (1/2x is 1 over 2x)
 *   (a+b)/(c-d)                \frac{a+b}{c-d}
 *   e^-x, x_1^2                e^{-x}, x_{1}^{2}
 *   sum_(i=1)^n i = n(n+1)/2   \sum_{i=1}^{n}i=\frac{n\left(n+1\right)}{2}
 *   lim_(x->0) sin(x)/x        \lim_{x\to 0}\frac{\sin\left(x\right)}{x}
 *   int_0^pi sin x dx          \int_{0}^{\pi}\sin x dx
 *   pi, theta, Delta, oo, <=, !=, +-, ->, *, xx, |x|, abs(x), cbrt(x), root(3, x)
 *
 * A slash makes a fraction of what's either side of it: a number, a name, a
 * power, a function call or a bracket (whose brackets then go). Anything
 * it doesn't know is kept as it is, so it never refuses to show something.
 */

const GREEK = [
  "alpha",
  "beta",
  "gamma",
  "delta",
  "epsilon",
  "varepsilon",
  "zeta",
  "eta",
  "theta",
  "vartheta",
  "iota",
  "kappa",
  "lambda",
  "mu",
  "nu",
  "xi",
  "pi",
  "rho",
  "sigma",
  "tau",
  "upsilon",
  "phi",
  "varphi",
  "chi",
  "psi",
  "omega",
  "Gamma",
  "Delta",
  "Theta",
  "Lambda",
  "Xi",
  "Pi",
  "Sigma",
  "Phi",
  "Psi",
  "Omega",
];
/** Written \name, upright, and taking an argument in brackets. */
const FUNCTIONS = [
  "sin",
  "cos",
  "tan",
  "sec",
  "csc",
  "cot",
  "arcsin",
  "arccos",
  "arctan",
  "sinh",
  "cosh",
  "tanh",
  "log",
  "ln",
  "exp",
  "det",
  "max",
  "min",
  "gcd",
  "lcm",
  "deg",
];
/** Written \name, with limits under and over. */
const BIG = ["sum", "prod", "int", "iint", "oint", "lim"];
const WORDS: Record<string, string> = {
  oo: "\\infty",
  inf: "\\infty",
  infinity: "\\infty",
  xx: "\\times",
  del: "\\partial",
  partial: "\\partial",
  nabla: "\\nabla",
  degree: "^{\\circ}",
  therefore: "\\therefore",
  in: "\\in",
  RR: "\\mathbb{R}",
  NN: "\\mathbb{N}",
  ZZ: "\\mathbb{Z}",
  QQ: "\\mathbb{Q}",
  CC: "\\mathbb{C}",
};
/** Calls that build something from their arguments. */
const CALLS = [
  "sqrt",
  "cbrt",
  "root",
  "abs",
  "frac",
  "vec",
  "hat",
  "bar",
  "dot",
  "norm",
];

const KNOWN = [
  ...GREEK,
  ...FUNCTIONS,
  ...BIG,
  ...Object.keys(WORDS),
  ...CALLS,
].sort((a, b) => b.length - a.length);

const SYMBOLS: [string, string][] = [
  ["<=>", "\\Leftrightarrow "],
  ["<->", "\\leftrightarrow "],
  ["...", "\\ldots "],
  ["<=", "\\le "],
  [">=", "\\ge "],
  ["!=", "\\ne "],
  ["~~", "\\approx "],
  ["+-", "\\pm "],
  ["-+", "\\mp "],
  ["->", "\\to "],
  ["=>", "\\Rightarrow "],
  ["**", "^"],
  ["*", "\\cdot "],
  ["≤", "\\le "],
  ["≥", "\\ge "],
  ["≠", "\\ne "],
  ["±", "\\pm "],
  ["×", "\\times "],
  ["÷", "\\div "],
  ["→", "\\to "],
  ["∞", "\\infty "],
  ["π", "\\pi "],
  ["θ", "\\theta "],
  ["√", "\\surd "],
];

type Tok =
  | { t: "num"; v: string }
  | { t: "word"; v: string }
  | { t: "op"; v: string }
  | {
      t:
        | "open"
        | "close"
        | "bar"
        | "comma"
        | "slash"
        | "caret"
        | "under"
        | "space";
    };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      if (out.length && out[out.length - 1].t !== "space")
        out.push({ t: "space" });
      i++;
      continue;
    }
    const sym = SYMBOLS.find(([s]) => src.startsWith(s, i));
    if (sym && sym[0] === "**") {
      out.push({ t: "caret" });
      i += 2;
      continue;
    }
    if (sym) {
      out.push({ t: "op", v: sym[1] });
      i += sym[0].length;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      const m = /^[0-9]*\.?[0-9]+|^[0-9]+\.?/.exec(src.slice(i))!;
      out.push({ t: "num", v: m[0] });
      i += m[0].length;
      continue;
    }
    if (/[A-Za-z]/.test(c)) {
      // The longest known word here, else one letter (xy is x times y).
      const rest = src.slice(i);
      const word = KNOWN.find((w) => rest.startsWith(w) && !(w.length === 1));
      const v = word ?? c;
      out.push({ t: "word", v });
      i += v.length;
      continue;
    }
    const single: Record<string, Tok> = {
      "(": { t: "open" },
      "[": { t: "open" },
      "{": { t: "open" },
      ")": { t: "close" },
      "]": { t: "close" },
      "}": { t: "close" },
      "|": { t: "bar" },
      ",": { t: "comma" },
      "/": { t: "slash" },
      "^": { t: "caret" },
      _: { t: "under" },
    };
    if (single[c]) out.push(single[c]);
    else if ("+-=<>!:;'".includes(c))
      out.push({ t: "op", v: c === "'" ? "'" : c });
    else
      out.push({
        t: "op",
        v:
          c === "\\"
            ? "\\backslash "
            : c === "%"
              ? "\\%"
              : c === "#"
                ? "\\#"
                : c === "&"
                  ? "\\&"
                  : c === "$"
                    ? "\\$"
                    : c === "~"
                      ? "\\sim "
                      : c,
      });
    i++;
  }
  return out;
}

/** A piece of output: its TeX, and for a bracket, what's inside (so a fraction or power can drop the brackets). */
type Piece = { tex: string; inner?: string; op?: boolean };

class Parser {
  private i = 0;
  constructor(private readonly toks: Tok[]) {}

  private peek(skipSpace = true) {
    let j = this.i;
    while (skipSpace && this.toks[j]?.t === "space") j++;
    return this.toks[j];
  }
  private next() {
    while (this.toks[this.i]?.t === "space") this.i++;
    return this.toks[this.i++];
  }

  /** Items up to a closing bracket, a comma, a bar (when inside |…|) or the end. */
  sequence(stopAtBar = false): string {
    const parts: Piece[] = [];
    for (;;) {
      const t = this.peek();
      if (
        !t ||
        t.t === "close" ||
        t.t === "comma" ||
        (stopAtBar && t.t === "bar")
      )
        break;
      const item = this.fraction();
      if (!item) break;
      parts.push(item);
    }
    let out = "";
    parts.forEach((p, k) => {
      const prev = parts[k - 1];
      // Between two plain things written side by side, keep a thin gap only where TeX would run them together.
      if (
        prev &&
        !p.op &&
        !prev.op &&
        /[A-Za-z]$/.test(prev.tex) &&
        /^[A-Za-z]/.test(p.tex)
      )
        out += " ";
      out += p.tex;
    });
    return out;
  }

  /** a/b/c, where each side is a term: what's written together, up to a space or an operator. */
  private fraction(): Piece | null {
    let left = this.term();
    if (!left) return null;
    while (this.peek()?.t === "slash" && !left.op) {
      this.next();
      const right = this.term();
      if (!right) return { tex: `${left.tex}/` };
      left = {
        tex: `\\frac{${left.inner ?? left.tex}}{${right.inner ?? right.tex}}`,
      };
    }
    return left;
  }

  /** Powers written together with nothing between: n(n+1), 2x, dy. */
  private term(): Piece | null {
    const first = this.power();
    if (!first || first.op) return first;
    const parts = [first];
    for (;;) {
      const t = this.toks[this.i];
      // (Not a bar: |x| closes with one.)
      if (!t || !(t.t === "num" || t.t === "word" || t.t === "open")) break;
      const p = this.power();
      if (!p) break;
      parts.push(p);
    }
    if (parts.length === 1) return first;
    let tex = "";
    parts.forEach((p, k) => {
      if (k && /[A-Za-z]$/.test(parts[k - 1].tex) && /^[A-Za-z]/.test(p.tex))
        tex += " ";
      tex += p.tex;
    });
    return { tex };
  }

  /** x^2, x_1, x_1^2: what's raised or lowered, without its brackets. */
  private power(): Piece | null {
    const base = this.atom();
    if (!base || base.op) return base;
    let tex = base.tex;
    let changed = false;
    for (;;) {
      const t = this.peek(false);
      if (t?.t !== "caret" && t?.t !== "under") break;
      this.next();
      const arg = this.signed();
      const body = arg ? (arg.inner ?? arg.tex) : "";
      tex += `${t.t === "caret" ? "^" : "_"}{${body}}`;
      changed = true;
    }
    return changed ? { tex } : base;
  }

  /** An atom with an optional sign in front (e^-x). */
  private signed(): Piece | null {
    const t = this.peek();
    if (t?.t === "op" && (t.v === "-" || t.v === "+")) {
      this.next();
      const a = this.atomNoScripts();
      return { tex: `${t.v}${a ? (a.inner ?? a.tex) : ""}` };
    }
    return this.atomNoScripts();
  }

  /** An exponent's own atom: a bracket, a number, one name (x^2y is x² times y). */
  private atomNoScripts(): Piece | null {
    return this.atom(true);
  }

  private group(): { inner: string; args: string[] } {
    // After the opening bracket: comma-separated pieces up to the closing one.
    const args = [this.sequence()];
    while (this.peek()?.t === "comma") {
      this.next();
      args.push(this.sequence());
    }
    if (this.peek()?.t === "close") this.next();
    return { inner: args.join(", "), args };
  }

  private atom(tight = false): Piece | null {
    const t = this.next();
    if (!t) return null;
    switch (t.t) {
      case "num":
        return { tex: t.v };
      case "op":
        return { tex: t.v, op: true };
      case "open": {
        const g = this.group();
        return { tex: `\\left(${g.inner}\\right)`, inner: g.inner };
      }
      case "bar": {
        const inner = this.sequence(true);
        if (this.peek()?.t === "bar") this.next();
        return { tex: `\\left|${inner}\\right|` };
      }
      case "close":
        return { tex: ")", op: true };
      case "comma":
        return { tex: ",", op: true };
      case "slash":
        return { tex: "/", op: true };
      case "caret":
        return { tex: "\\hat{}", op: true };
      case "under":
        return { tex: "\\_", op: true };
      case "space":
        return null;
      case "word":
        return this.word(t.v, tight);
    }
  }

  private word(w: string, tight: boolean): Piece {
    if (GREEK.includes(w)) return { tex: `\\${w} ` };
    if (WORDS[w]) return { tex: `${WORDS[w]} ` };
    if (BIG.includes(w)) return { tex: `\\${w}` };
    if (FUNCTIONS.includes(w)) {
      // sin(x) keeps its brackets; sin x is written without.
      if (!tight && this.peek(false)?.t === "open") {
        this.next();
        const g = this.group();
        return { tex: `\\${w}\\left(${g.inner}\\right)` };
      }
      return { tex: `\\${w} ` };
    }
    if (CALLS.includes(w) && this.peek(false)?.t === "open") {
      this.next();
      const { args } = this.group();
      const [a = "", b = ""] = args;
      switch (w) {
        case "sqrt":
          return { tex: `\\sqrt{${a}}` };
        case "cbrt":
          return { tex: `\\sqrt[3]{${a}}` };
        case "root":
          return {
            tex: args.length > 1 ? `\\sqrt[${a}]{${b}}` : `\\sqrt{${a}}`,
          };
        case "abs":
          return { tex: `\\left|${a}\\right|` };
        case "norm":
          return { tex: `\\left\\|${a}\\right\\|` };
        case "frac":
          return { tex: `\\frac{${a}}{${b}}` };
        default:
          return { tex: `\\${w}{${a}}` };
      }
    }
    return { tex: w };
  }

  get done() {
    return this.i >= this.toks.length;
  }
  /** A closing bracket or comma with nothing open: kept as typed. */
  stray(): string {
    const t = this.next();
    return t?.t === "close" ? ")" : t?.t === "comma" ? "," : "";
  }
}

/** TeX for maths typed plainly. */
export function plainToTex(src: string): string {
  const parser = new Parser(tokenize(src.trim()));
  let out = "";
  // Stray closing brackets or commas at the top don't stop the rest.
  while (!parser.done) {
    out += parser.sequence();
    if (!parser.done) out += parser.stray();
  }
  return out.trim();
}
