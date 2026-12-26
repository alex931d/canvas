/*
 * Python's tokens, for Studiables' own small Python (./interp.ts): names,
 * numbers, strings (f-strings kept as their parts), operators, and the
 * NEWLINE / INDENT / DEDENT tokens Python's indentation makes. Brackets
 * join lines, as in Python; a tab counts as four spaces.
 */

export type TokKind = "name" | "num" | "str" | "fstr" | "op" | "newline" | "indent" | "dedent" | "eof";
export type Tok = { kind: TokKind; text: string; line: number; col: number; value?: number | string; float?: boolean };

export class PySyntaxError extends Error {
  constructor(
    message: string,
    public line: number,
  ) {
    super(message);
  }
}

const OPS = [
  "**=",
  "//=",
  ">>=",
  "<<=",
  "...",
  "**",
  "//",
  "==",
  "!=",
  "<=",
  ">=",
  "->",
  "+=",
  "-=",
  "*=",
  "/=",
  "%=",
  "&=",
  "|=",
  "^=",
  ":=",
  "<<",
  ">>",
  "+",
  "-",
  "*",
  "/",
  "%",
  "<",
  ">",
  "=",
  "(",
  ")",
  "[",
  "]",
  "{",
  "}",
  ",",
  ":",
  ".",
  ";",
  "&",
  "|",
  "^",
  "~",
  "@",
];

const ESCAPES: Record<string, string> = {
  n: "\n",
  t: "\t",
  r: "\r",
  "\\": "\\",
  "'": "'",
  '"': '"',
  "0": "\0",
  a: "\x07",
  b: "\b",
  f: "\f",
  v: "\v",
};

function unescape(s: string, line: number): string {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c !== "\\") {
      out += c;
      continue;
    }
    const n = s[++i];
    if (n === undefined) throw new PySyntaxError("A string ends with a lone backslash", line);
    if (n === "\n") continue;
    if (n in ESCAPES) out += ESCAPES[n];
    else if (n === "x") {
      out += String.fromCharCode(parseInt(s.slice(i + 1, i + 3), 16));
      i += 2;
    } else if (n === "u") {
      out += String.fromCharCode(parseInt(s.slice(i + 1, i + 5), 16));
      i += 4;
    } else out += "\\" + n;
  }
  return out;
}

export function tokenize(src: string): Tok[] {
  const toks: Tok[] = [];
  const indents = [0];
  let depth = 0; // open brackets: newlines inside don't count
  let i = 0;
  let line = 1;
  let atLineStart = true;
  const push = (kind: TokKind, text: string, col: number, extra: Partial<Tok> = {}) => toks.push({ kind, text, line, col, ...extra });
  src = src.replace(/\r\n?/g, "\n");
  while (i < src.length) {
    if (atLineStart && depth === 0) {
      // Measure the indent; blank and comment-only lines don't count.
      let width = 0;
      let j = i;
      while (j < src.length && (src[j] === " " || src[j] === "\t")) {
        width += src[j] === "\t" ? 4 : 1;
        j++;
      }
      if (j >= src.length || src[j] === "\n" || src[j] === "#") {
        while (j < src.length && src[j] !== "\n") j++;
        i = j + 1;
        line++;
        continue;
      }
      i = j;
      atLineStart = false;
      const top = indents[indents.length - 1];
      if (width > top) {
        indents.push(width);
        push("indent", "", width);
      } else if (width < top) {
        while (indents[indents.length - 1] > width) {
          indents.pop();
          push("dedent", "", width);
        }
        if (indents[indents.length - 1] !== width) throw new PySyntaxError("This line's indent doesn't match any line above it", line);
      }
    }
    const c = src[i];
    const col = i;
    if (c === "\n") {
      if (depth === 0 && toks.length && toks[toks.length - 1].kind !== "newline") push("newline", "\n", col);
      i++;
      line++;
      atLineStart = true;
      continue;
    }
    if (c === " " || c === "\t") {
      i++;
      continue;
    }
    if (c === "#") {
      while (i < src.length && src[i] !== "\n") i++;
      continue;
    }
    if (c === "\\" && src[i + 1] === "\n") {
      i += 2;
      line++;
      continue;
    }
    // Strings, with an optional prefix (f, r, b, u and their pairs).
    const pre = /^([rRbBuUfF]{0,2})("""|'''|"|')/.exec(src.slice(i, i + 5));
    if (pre && (pre[1] === "" || /^[a-zA-Z]/.test(c))) {
      const prefix = pre[1].toLowerCase();
      const q = pre[2];
      let j = i + pre[0].length;
      const startLine = line;
      let body = "";
      for (;;) {
        if (j >= src.length) throw new PySyntaxError("A string is never closed (missing a quote)", startLine);
        if (src.startsWith(q, j)) break;
        const ch = src[j];
        if (ch === "\n") {
          if (q.length === 1) throw new PySyntaxError("A string is never closed (missing a quote)", startLine);
          line++;
        }
        if (ch === "\\" && !prefix.includes("r")) {
          body += ch + (src[j + 1] ?? "");
          if (src[j + 1] === "\n") line++;
          j += 2;
          continue;
        }
        body += ch;
        j++;
      }
      i = j + q.length;
      const raw = prefix.includes("r");
      if (prefix.includes("f")) toks.push({ kind: "fstr", text: body, line: startLine, col, value: raw ? body : body });
      else toks.push({ kind: "str", text: body, line: startLine, col, value: raw ? body : unescape(body, startLine) });
      continue;
    }
    const num = /^(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?)/.exec(
      src.slice(i, i + 80),
    );
    if (num && (/\d/.test(c) || (c === "." && /\d/.test(src[i + 1] ?? "")))) {
      const text = num[0];
      const clean = text.replace(/_/g, "");
      let value: number;
      let float = false;
      if (/^0[xX]/.test(clean)) value = parseInt(clean.slice(2), 16);
      else if (/^0[bB]/.test(clean)) value = parseInt(clean.slice(2), 2);
      else if (/^0[oO]/.test(clean)) value = parseInt(clean.slice(2), 8);
      else {
        value = Number(clean);
        float = /[.eE]/.test(clean);
      }
      push("num", text, col, { value, float });
      i += text.length;
      continue;
    }
    // Curly quotes from handwriting or a word processor: say so plainly.
    if ("“”‘’".includes(c)) throw new PySyntaxError("Use straight quotes (\" or ') for strings, not curly ones", line);
    const name = /^[A-Za-z_\u00c0-\u2017\u2020-\uffff][\w\u00c0-\u2017\u2020-\uffff]*/.exec(src.slice(i, i + 200));
    if (name) {
      push("name", name[0], col);
      i += name[0].length;
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (op) {
      if (op === "(" || op === "[" || op === "{") depth++;
      if (op === ")" || op === "]" || op === "}") depth = Math.max(0, depth - 1);
      push("op", op, col);
      i += op.length;
      continue;
    }
    throw new PySyntaxError(`Python doesn't understand the character "${c}" here`, line);
  }
  if (toks.length && toks[toks.length - 1].kind !== "newline") push("newline", "\n", i);
  while (indents.length > 1) {
    indents.pop();
    push("dedent", "", 0);
  }
  push("eof", "", i);
  return toks;
}

export { unescape as unescapePy };
