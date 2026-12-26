import type { CodeElement, CodeLang } from "./schema";

/*
 * Code blocks on the board: a dark card with the language and a title,
 * line numbers, syntax colours from a small tokenizer per language, and
 * the last run's output underneath. Text size follows the card's width
 * (15 units at 560 wide), so resizing scales it like a picture.
 */

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const CODE_LANGS: { lang: CodeLang; label: string; runs: boolean }[] = [
  { lang: "python", label: "Python", runs: true },
  { lang: "javascript", label: "JavaScript", runs: true },
  { lang: "typescript", label: "TypeScript", runs: false },
  { lang: "java", label: "Java", runs: false },
  { lang: "c", label: "C", runs: false },
  { lang: "cpp", label: "C++", runs: false },
  { lang: "csharp", label: "C#", runs: false },
  { lang: "sql", label: "SQL", runs: false },
  { lang: "html", label: "HTML", runs: false },
  { lang: "css", label: "CSS", runs: false },
  { lang: "text", label: "Plain text", runs: false },
];
export const langLabel = (l: CodeLang) => CODE_LANGS.find((c) => c.lang === l)?.label ?? l;

const KEYWORDS: Partial<Record<CodeLang, string[]>> = {
  python:
    "False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case".split(
      " ",
    ),
  javascript:
    "async await break case catch class const continue debugger default delete do else export extends false finally for function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while with yield".split(
      " ",
    ),
  java: "abstract boolean break byte case catch char class continue default do double else enum extends final finally float for if implements import instanceof int interface long new null package private protected public return short static super switch this throw throws true false try void while var record".split(
    " ",
  ),
  c: "auto break case char const continue default do double else enum extern float for goto if int long register return short signed sizeof static struct switch typedef union unsigned void volatile while include define NULL true false bool".split(
    " ",
  ),
  csharp:
    "abstract as base bool break byte case catch char class const continue decimal default do double else enum false finally float for foreach if int interface internal is long namespace new null object override private protected public readonly return static string struct switch this throw true try using var void while".split(
      " ",
    ),
  sql: "select from where and or not insert into values update set delete create table drop alter join left right inner outer on group by order having limit as distinct count sum avg min max null is in like between union primary key foreign references index view".split(
    " ",
  ),
  css: "important media keyframes from to import".split(" "),
};
KEYWORDS.typescript = [...KEYWORDS.javascript!, ..."interface type enum implements private public protected readonly namespace declare abstract as keyof never unknown any number string boolean".split(" ")];
KEYWORDS.cpp = [...KEYWORDS.c!, ..."class namespace using template typename public private protected new delete this virtual override nullptr auto std cout cin endl vector string".split(" ")];

const BUILTINS: Partial<Record<CodeLang, string[]>> = {
  python: "print len range int str float list dict set tuple input open sum min max abs sorted enumerate zip map filter round type isinstance self".split(" "),
  javascript: "console Math JSON Array Object String Number Promise document window".split(" "),
};
BUILTINS.typescript = BUILTINS.javascript;

export type TokenKind = "plain" | "keyword" | "string" | "number" | "comment" | "builtin" | "function" | "tag" | "punct";
export type Token = { kind: TokenKind; text: string };

export const TOKEN_COLORS: Record<TokenKind, string> = {
  plain: "#e6e3dc",
  keyword: "#c792ea",
  string: "#a5d6a7",
  number: "#f5b97a",
  comment: "#7f8391",
  builtin: "#82c9d7",
  function: "#8fb6ff",
  tag: "#f28b82",
  punct: "#b8b4ac",
};

const lineComment = (l: CodeLang) => (l === "python" ? "#" : l === "sql" ? "--" : l === "html" || l === "css" || l === "text" ? null : "//");

/**
 * Colours for a whole program, line by line. Block comments and Python's
 * triple-quoted strings carry across lines.
 */
export function tokenize(lang: CodeLang, source: string): Token[][] {
  const lines = source.replace(/\t/g, "    ").split("\n");
  if (lang === "text") return lines.map((l) => [{ kind: "plain", text: l }]);
  const kw = new Set((KEYWORDS[lang] ?? []).map((k) => (lang === "sql" ? k.toLowerCase() : k)));
  const bi = new Set(BUILTINS[lang] ?? []);
  const lc = lineComment(lang);
  let block: string | null = null; // what ends the open block comment or string
  let blockKind: TokenKind = "comment";
  return lines.map((line) => {
    const out: Token[] = [];
    const push = (kind: TokenKind, text: string) => {
      if (!text) return;
      const last = out[out.length - 1];
      if (last && last.kind === kind) last.text += text;
      else out.push({ kind, text });
    };
    let i = 0;
    while (i < line.length) {
      if (block) {
        const end = line.indexOf(block, i);
        if (end < 0) {
          push(blockKind, line.slice(i));
          i = line.length;
          break;
        }
        push(blockKind, line.slice(i, end + block.length));
        i = end + block.length;
        block = null;
        continue;
      }
      const rest = line.slice(i);
      if (lc && rest.startsWith(lc)) {
        push("comment", rest);
        break;
      }
      if ((lang !== "python" && lang !== "sql" && rest.startsWith("/*")) || (lang === "html" && rest.startsWith("<!--"))) {
        block = lang === "html" ? "-->" : "*/";
        blockKind = "comment";
        push("comment", rest.slice(0, 2));
        i += 2;
        continue;
      }
      if (lang === "python" && (rest.startsWith('"""') || rest.startsWith("'''"))) {
        block = rest.slice(0, 3);
        blockKind = "string";
        push("string", block);
        i += 3;
        continue;
      }
      const c = line[i];
      if (c === '"' || c === "'" || (c === "`" && (lang === "javascript" || lang === "typescript"))) {
        let j = i + 1;
        while (j < line.length && line[j] !== c) j += line[j] === "\\" ? 2 : 1;
        push("string", line.slice(i, j + 1));
        i = j + 1;
        continue;
      }
      if (lang === "html" && c === "<") {
        const m = /^<\/?[A-Za-z][\w-]*/.exec(rest);
        if (m) {
          push("tag", m[0]);
          i += m[0].length;
          continue;
        }
      }
      const num = /^(0x[\da-fA-F]+|\d+(\.\d+)?([eE][+-]?\d+)?)/.exec(rest);
      if (num && !/[\w$]/.test(line[i - 1] ?? "")) {
        push("number", num[0]);
        i += num[0].length;
        continue;
      }
      const word = /^[A-Za-z_$][\w$]*/.exec(rest);
      if (word) {
        const w = word[0];
        const next = line.slice(i + w.length).trimStart()[0];
        const k = lang === "sql" ? w.toLowerCase() : w;
        push(kw.has(k) ? "keyword" : bi.has(w) ? "builtin" : next === "(" ? "function" : lang === "css" && next === ":" ? "builtin" : "plain", w);
        i += w.length;
        continue;
      }
      push(/[{}()[\];,.:<>=+\-*/%!&|^~?]/.test(c) ? "punct" : "plain", c);
      i++;
    }
    return out;
  });
}

const MONO = '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
const LINE = 1.5;
/** Text size for a card this wide. */
export const codeFont = (w: number) => Math.max(6, w / 37);
const HEADER = 2.2; // in font sizes
const PAD = 0.9;
const MAX_OUTPUT_LINES = 14;

function outputLines(el: Pick<CodeElement, "output">): string[] {
  if (el.output === undefined || el.output === null) return [];
  const lines = (el.output || "(no output)").replace(/\s+$/, "").split("\n");
  return lines.length > MAX_OUTPUT_LINES ? [...lines.slice(0, MAX_OUTPUT_LINES - 1), `… ${lines.length - MAX_OUTPUT_LINES + 1} more lines`] : lines;
}

/** How tall the card is for its code and output at its width. */
export function codeHeight(el: Pick<CodeElement, "source" | "output" | "w">): number {
  const f = codeFont(el.w);
  const n = Math.max(1, el.source.split("\n").length);
  const out = outputLines(el);
  return Math.round((HEADER + PAD * 2 + n * LINE + (out.length ? 1.4 + out.length * LINE + PAD : 0)) * f * 10) / 10;
}

/** Where each line of code is drawn: top and bottom as fractions of the card's height (for stepping through it). */
export function codeLineSpans(el: Pick<CodeElement, "source" | "w" | "h">): { text: string; top: number; bottom: number }[] {
  const f = codeFont(el.w);
  const first = HEADER * f + PAD * f;
  return el.source.split("\n").map((text, i) => {
    const top = (first + i * LINE * f) / el.h;
    return { text, top: Math.min(1, top), bottom: Math.min(1, top + (LINE * f) / el.h) };
  });
}

const tokenCache = new WeakMap<CodeElement, Token[][]>();

function round(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawCode(ctx: Ctx, el: CodeElement) {
  const f = codeFont(el.w);
  let tokens = tokenCache.get(el);
  if (!tokens) {
    tokens = tokenize(el.lang, el.source);
    tokenCache.set(el, tokens);
  }
  ctx.save();
  round(ctx, el.x, el.y, el.w, el.h, f * 0.7);
  ctx.fillStyle = "#1d1d21";
  ctx.fill();
  ctx.clip();

  // Header: three dots, the language, the title.
  const hh = HEADER * f;
  ctx.fillStyle = "#26262b";
  ctx.fillRect(el.x, el.y, el.w, hh);
  ["#ff6159", "#ffbd2e", "#28c941"].forEach((c, i) => {
    ctx.beginPath();
    ctx.arc(el.x + f * (1.1 + i * 0.9), el.y + hh / 2, f * 0.28, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
  });
  ctx.textBaseline = "middle";
  ctx.font = `600 ${f * 0.8}px ${MONO}`;
  ctx.fillStyle = "#9a978f";
  ctx.textAlign = "right";
  ctx.fillText(langLabel(el.lang).toUpperCase(), el.x + el.w - f, el.y + hh / 2);
  if (el.title) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#e6e3dc";
    ctx.font = `600 ${f * 0.85}px ui-sans-serif, system-ui, sans-serif`;
    ctx.fillText(el.title, el.x + f * 4, el.y + hh / 2, el.w - f * 11);
  }

  // Code with line numbers.
  const digits = String(tokens.length).length;
  const gutter = f * (digits * 0.62 + 1.4);
  ctx.font = `${f}px ${MONO}`;
  ctx.textAlign = "left";
  const charW = ctx.measureText("M").width;
  let y = el.y + hh + PAD * f + (LINE * f) / 2;
  tokens.forEach((line, i) => {
    if (y > el.y + el.h) return;
    ctx.font = `${f}px ${MONO}`;
    ctx.fillStyle = "#5c5b63";
    ctx.textAlign = "right";
    ctx.fillText(String(i + 1), el.x + gutter - f * 0.6, y);
    ctx.textAlign = "left";
    let x = el.x + gutter;
    for (const t of line) {
      ctx.fillStyle = TOKEN_COLORS[t.kind];
      ctx.font = `${t.kind === "comment" ? "italic " : ""}${f}px ${MONO}`;
      ctx.fillText(t.text, x, y);
      x += t.text.length * charW;
    }
    y += LINE * f;
  });

  // The last run's output.
  const out = outputLines(el);
  if (out.length) {
    const top = el.y + hh + PAD * f * 2 + tokens.length * LINE * f;
    ctx.fillStyle = "#121215";
    ctx.fillRect(el.x, top, el.w, el.y + el.h - top);
    ctx.strokeStyle = "#34343a";
    ctx.lineWidth = Math.max(0.5, f / 15);
    ctx.beginPath();
    ctx.moveTo(el.x, top);
    ctx.lineTo(el.x + el.w, top);
    ctx.stroke();
    ctx.font = `600 ${f * 0.7}px ${MONO}`;
    ctx.fillStyle = el.outputError ? "#f28b82" : "#7f8391";
    ctx.fillText(el.outputError ? "ERROR" : "OUTPUT", el.x + f, top + f * 0.8);
    ctx.font = `${f * 0.92}px ${MONO}`;
    ctx.fillStyle = el.outputError ? "#f28b82" : "#d8d5ce";
    let oy = top + f * 1.4 + (LINE * f) / 2;
    for (const l of out) {
      ctx.fillText(l, el.x + f, oy);
      oy += LINE * f;
    }
  }
  ctx.restore();
}
