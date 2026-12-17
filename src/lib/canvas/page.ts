/**
 * Photo to board, typed up: a page's headings, paragraphs and equations
 * (src/lib/ai/read-page.ts) laid out on the board as one column, the way
 * they were on the paper. Pure: equations are typeset first by the caller,
 * which passes in their sizes.
 */
import type { CanvasElement } from "./schema";

/** A block of a typed-up page, as /api/read-page sends it. */
export type ReadBlock = {
  kind: "heading" | "text" | "math" | "diagram";
  text?: string | null;
  typed?: string | null;
  latex?: string | null;
};

export type PagePart =
  | { kind: "heading" | "text"; text: string }
  | { kind: "math"; syntax: "plain" | "tex"; source: string; /** Typeset size per unit of font size. */ width: number; height: number };

export type PageLayout = {
  /** Top-left of the column, and its width (world units). */
  x: number;
  y: number;
  width: number;
  /** One CSS pixel in world units (1 / zoom), so the text reads the same size at any zoom. */
  unit: number;
  color: string;
  newId: () => string;
};

/** Sizes in CSS pixels at zoom 1. */
export const PAGE_TEXT = 20;
export const PAGE_HEADING = 30;
export const PAGE_MATH = 26;
const LINE = 1.25; // TEXT_LINE_HEIGHT
/** About how wide a character of the sans font is, per unit of font size. */
const CHAR = 0.52;

/** Words wrapped into lines of at most `max` characters (a longer word gets a line of its own). Kept line breaks stay. */
export function wrapText(text: string, max: number): string {
  const out: string[] = [];
  for (const para of text.replace(/\r/g, "").split("\n")) {
    const words = para.split(/\s+/).filter(Boolean);
    let line = "";
    for (const w of words) {
      if (!line) line = w;
      else if (line.length + 1 + w.length <= max) line += ` ${w}`;
      else {
        out.push(line);
        line = w;
      }
    }
    out.push(line);
  }
  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const r1 = (v: number) => Math.round(v * 10) / 10;
/** Font sizes the drawing allows (4–800 world units), whatever the zoom. */
const fit = (size: number) => Math.min(800, Math.max(4, size));

/** The elements for a typed-up page, top to bottom, and how tall the column is. */
export function layoutPage(parts: readonly PagePart[], o: PageLayout): { elements: CanvasElement[]; height: number } {
  const elements: CanvasElement[] = [];
  let y = o.y;
  let first = true;
  for (const part of parts) {
    if (part.kind === "math") {
      // At the usual size, or smaller to fit the column.
      let size = PAGE_MATH * o.unit;
      if (part.width * size > o.width) size = Math.max(10 * o.unit, o.width / part.width);
      size = fit(size);
      const w = Math.max(0.1, part.width * size);
      const h = Math.max(0.1, part.height * size);
      if (!first) y += 10 * o.unit;
      elements.push({
        id: o.newId(),
        type: "math",
        syntax: part.syntax,
        source: part.source,
        color: o.color,
        x: r1(o.x),
        y: r1(y),
        size: r1(size * 10) / 10,
        w,
        h,
      });
      y += h;
    } else {
      const heading = part.kind === "heading";
      const px = heading ? PAGE_HEADING : PAGE_TEXT;
      const fontSize = fit(px * o.unit);
      const text = wrapText(part.text, Math.max(12, Math.floor(o.width / (fontSize * CHAR))));
      if (!text) continue;
      if (!first) y += (heading ? 22 : 12) * o.unit;
      elements.push({
        id: o.newId(),
        type: "text",
        text,
        font: "sans",
        fontSize: r1(fontSize * 10) / 10,
        color: o.color,
        x: r1(o.x),
        y: r1(y),
      });
      y += text.split("\n").length * fontSize * LINE;
    }
    first = false;
  }
  return { elements, height: y - o.y };
}
