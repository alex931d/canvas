import { drawMathLayout, mathEntry } from "@/lib/math/layout";
import type { CanvasElement, TheoremElement, TheoremKind } from "./schema";

/*
 * Definition, theorem and proof cards: a heading like "Theorem 2 (Mean
 * value theorem)." and a body with $inline$ and $$display$$ math, wrapped to
 * the card's width. Numbers come from the drawing: each kind counts on its
 * own, in the order the cards were made. Proofs aren't numbered and end
 * with ∎, like in a book.
 */

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const THEOREM_KINDS: { kind: TheoremKind; label: string }[] = [
  { kind: "definition", label: "Definition" },
  { kind: "theorem", label: "Theorem" },
  { kind: "lemma", label: "Lemma" },
  { kind: "proposition", label: "Proposition" },
  { kind: "corollary", label: "Corollary" },
  { kind: "example", label: "Example" },
  { kind: "remark", label: "Remark" },
  { kind: "proof", label: "Proof" },
];

export const kindLabel = (k: TheoremKind) => THEOREM_KINDS.find((t) => t.kind === k)?.label ?? "Theorem";

/** Theorem-like statements are set in italics, as in most books. */
const ITALIC = new Set<TheoremKind>(["theorem", "lemma", "proposition", "corollary"]);

export const THEOREM_STYLE: Record<TheoremKind, { fill: string; edge: string }> = {
  definition: { fill: "#eef3fc", edge: "#3f6fc4" },
  theorem: { fill: "#f3effb", edge: "#7c5cc4" },
  lemma: { fill: "#f3effb", edge: "#9a82d6" },
  proposition: { fill: "#f3effb", edge: "#7c5cc4" },
  corollary: { fill: "#f6f1fb", edge: "#a07cc4" },
  example: { fill: "#edf7f3", edge: "#277c78" },
  remark: { fill: "#fbf6ea", edge: "#b8962e" },
  proof: { fill: "#ffffff", edge: "#6b6a72" },
};

const numberCache = new WeakMap<readonly CanvasElement[], Map<string, number>>();

/** Each card's number among the cards of its kind, in drawing order (proofs aren't numbered). */
export function theoremNumbers(elements: readonly CanvasElement[]): Map<string, number> {
  const hit = numberCache.get(elements);
  if (hit) return hit;
  const counts = new Map<TheoremKind, number>();
  const out = new Map<string, number>();
  for (const el of elements) {
    if (el.type !== "theorem" || el.kind === "proof") continue;
    const n = (counts.get(el.kind) ?? 0) + 1;
    counts.set(el.kind, n);
    out.set(el.id, n);
  }
  numberCache.set(elements, out);
  return out;
}

/** "Theorem 2 (Mean value theorem)." or "Proof." */
export function theoremHeading(el: Pick<TheoremElement, "kind" | "title">, n: number | null): string {
  const title = el.title.trim();
  return `${kindLabel(el.kind)}${n ? ` ${n}` : ""}${title ? ` (${title})` : ""}.`;
}

export const THEOREM_FONT_SIZE = 18;
const SERIF = '"EB Garamond Variable", "EB Garamond", Georgia, serif';
const PAD = 20;
const LINE = 1.4;

type Piece = { math: boolean; text: string; w: number; h: number; display?: boolean };
type Line = { pieces: Piece[]; h: number; display: boolean };
export type TheoremLayout = { lines: Line[]; heading: string; headingW: number; height: number };

/** Sizes of equations in em, or null while they're still typesetting (then they're guessed). */
type MathSize = (tex: string) => { w: number; h: number } | null;

const browserMath: MathSize = (tex) => {
  if (typeof window === "undefined") return null;
  const e = mathEntry(tex);
  return e.status === "ready" ? { w: e.layout.width, h: e.layout.height } : null;
};

const fontFor = (italic: boolean, bold = false, size = THEOREM_FONT_SIZE) => `${italic ? "italic " : ""}${bold ? 700 : 400} ${size}px ${SERIF}`;
/** "Theorem 2." in bold; "Proof." in italics. */
const headingFont = (kind: TheoremKind) => (kind === "proof" ? fontFor(true) : fontFor(false, true));

/** Words and equations, wrapped to the width, with $$display$$ math on lines of its own. */
export function layoutTheorem(
  el: Pick<TheoremElement, "kind" | "title" | "body" | "w">,
  n: number | null,
  measure: (text: string, font: string) => number,
  math: MathSize = browserMath,
): TheoremLayout {
  const size = THEOREM_FONT_SIZE;
  const italic = ITALIC.has(el.kind);
  const font = fontFor(italic);
  const heading = theoremHeading(el, n);
  const headingW = measure(`${heading} `, headingFont(el.kind));
  const maxW = Math.max(60, el.w - PAD * 2);
  const sizeOf = (tex: string, display: boolean) => {
    const m = math(display ? `\\displaystyle ${tex}` : tex);
    const em = m ?? { w: Math.max(1, tex.replace(/\\[a-zA-Z]+/g, "x").length * 0.5), h: display ? 2 : 1.2 };
    return { w: em.w * size, h: em.h * size };
  };
  const lines: Line[] = [];
  let cur: Piece[] = [];
  // The heading runs into the first line, like a book.
  let x = headingW;
  const lineH = size * LINE;
  const push = () => {
    lines.push({ pieces: cur, h: Math.max(lineH, ...cur.map((p) => p.h + 6)), display: false });
    cur = [];
    x = 0;
  };
  const body = el.body.replace(/\r/g, "");
  const paragraphs = body.split(/\n/);
  paragraphs.forEach((para, pi) => {
    if (pi > 0) push();
    const parts = para.split(/(\$\$[^$]+\$\$|\$[^$\n]+\$)/).filter((s) => s !== "");
    for (const part of parts) {
      if (part.startsWith("$$")) {
        const tex = part.slice(2, -2).trim();
        if (x > 0) push();
        const s = sizeOf(tex, true);
        const k = Math.min(1, maxW / s.w);
        lines.push({ pieces: [{ math: true, display: true, text: tex, w: s.w * k, h: s.h * k }], h: s.h * k + size * 0.6, display: true });
        continue;
      }
      if (part.startsWith("$")) {
        const tex = part.slice(1, -1).trim();
        const s = sizeOf(tex, false);
        const k = Math.min(1, maxW / s.w);
        if (x + s.w * k > maxW && x > 0) push();
        cur.push({ math: true, text: tex, w: s.w * k, h: s.h * k });
        x += s.w * k;
        continue;
      }
      for (const word of part.split(/(\s+)/)) {
        if (!word) continue;
        const space = /^\s+$/.test(word);
        if (space && x === 0) continue;
        const w = measure(space ? " " : word, font);
        if (!space && x + w > maxW && x > 0) push();
        cur.push({ math: false, text: space ? " " : word, w, h: size });
        x += w;
      }
    }
  });
  if (cur.length || !lines.length) push();
  // Drop a blank line left by a display equation that ended a paragraph.
  const cleaned = lines.filter((l, i) => l.pieces.length || l.display || i === 0 || !lines[i - 1].display);
  if (el.kind === "proof") {
    // ∎ at the end of the last line (or on a line of its own after a display).
    const last = cleaned[cleaned.length - 1];
    if (last.display) cleaned.push({ pieces: [], h: lineH, display: false });
    cleaned[cleaned.length - 1].pieces.push({ math: false, text: "∎", w: 0, h: size });
  }
  const height = PAD * 2 + cleaned.reduce((t, l) => t + l.h, 0);
  return { lines: cleaned, heading, headingW, height };
}

/** The card's height for its words at its width. */
export function theoremHeight(el: Pick<TheoremElement, "kind" | "title" | "body" | "w">, measure: (text: string, font: string) => number, n: number | null = 1, math?: MathSize): number {
  return Math.ceil(layoutTheorem(el, n, measure, math).height);
}

let measurer: Ctx | null = null;
export function canvasTextMeasure(text: string, font: string): number {
  if (!measurer) {
    if (typeof OffscreenCanvas !== "undefined") measurer = new OffscreenCanvas(1, 1).getContext("2d");
    else if (typeof document !== "undefined") measurer = document.createElement("canvas").getContext("2d");
  }
  if (!measurer) return text.length * (parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? "18") * 0.5);
  measurer.font = font;
  return measurer.measureText(text).width;
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawTheorem(ctx: Ctx, el: TheoremElement, n: number | null) {
  const style = THEOREM_STYLE[el.kind];
  const lay = layoutTheorem(el, n, (t, f) => {
    ctx.font = f;
    return ctx.measureText(t).width;
  });
  ctx.save();
  roundRect(ctx, el.x, el.y, el.w, el.h, 10);
  ctx.fillStyle = style.fill;
  ctx.fill();
  ctx.strokeStyle = el.kind === "proof" ? "#d9d6cf" : style.edge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // A bar down the left, the kind's colour.
  ctx.save();
  ctx.clip();
  ctx.fillStyle = style.edge;
  ctx.fillRect(el.x, el.y, 5, el.h);
  ctx.restore();

  ctx.save();
  roundRect(ctx, el.x, el.y, el.w, el.h, 10);
  ctx.clip();
  const ink = "#201f24";
  const italic = ITALIC.has(el.kind);
  let y = el.y + PAD;
  lay.lines.forEach((line, i) => {
    const mid = y + line.h / 2;
    ctx.textBaseline = "middle";
    let x = el.x + PAD;
    if (i === 0) {
      ctx.font = headingFont(el.kind);
      ctx.fillStyle = el.kind === "proof" ? ink : style.edge === "#6b6a72" ? ink : style.edge;
      ctx.textAlign = "left";
      ctx.fillText(lay.heading, x, mid);
      x += lay.headingW;
    }
    if (line.display) {
      const p = line.pieces[0];
      drawPiece(ctx, p, el.x + (el.w - p.w) / 2, mid, ink, italic);
    } else {
      line.pieces.forEach((p, k) => {
        if (p.text === "∎" && k === line.pieces.length - 1) {
          ctx.font = fontFor(false);
          ctx.fillStyle = ink;
          ctx.textAlign = "right";
          ctx.fillText("∎", el.x + el.w - PAD, mid);
          ctx.textAlign = "left";
          return;
        }
        drawPiece(ctx, p, x, mid, ink, italic);
        x += p.w;
      });
    }
    y += line.h;
  });
  ctx.restore();
  if (lay.height > el.h + 1) {
    // More than fits: a fade at the bottom says so.
    const g = ctx.createLinearGradient(0, el.y + el.h - 28, 0, el.y + el.h);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(1, style.fill);
    ctx.fillStyle = g;
    ctx.fillRect(el.x + 6, el.y + el.h - 28, el.w - 12, 26);
  }
  ctx.restore();
}

function drawPiece(ctx: Ctx, p: Piece, x: number, mid: number, ink: string, italic: boolean) {
  if (p.math) {
    const e = mathEntry(p.display ? `\\displaystyle ${p.text}` : p.text);
    if (e.status === "ready") drawMathLayout(ctx as CanvasRenderingContext2D, e.layout, x, mid - p.h / 2, p.w, p.h, ink);
    else {
      ctx.font = fontFor(false, false, THEOREM_FONT_SIZE * 0.8);
      ctx.fillStyle = e.status === "error" ? "#c94736" : "#8a8891";
      ctx.textAlign = "left";
      ctx.fillText(p.text, x, mid, p.w);
    }
    return;
  }
  ctx.font = fontFor(italic);
  ctx.fillStyle = ink;
  ctx.textAlign = "left";
  ctx.fillText(p.text, x, mid);
}
