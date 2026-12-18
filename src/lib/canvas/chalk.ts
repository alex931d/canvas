/**
 * Chalkboard paper: a dark slate board for presenting. Nothing in the
 * drawing changes: ink is shown as chalk when it's drawn (dark ink as chalk
 * white, colours lightened to chalk tints), so switching back to paper
 * gives the board exactly as it was, and pictures sent to the AI keep the
 * real colours.
 */
import type { CanvasElement } from "./schema";

/** The board's colour on chalkboard paper. */
export const CHALKBOARD = "#24342e";
/** What black and other dark ink becomes. */
export const CHALK_WHITE = "#f1eee4";

/** The colour behind the board: the drawing's own, or slate on chalkboard paper. */
export function boardBackground(background: string, paper: string | null | undefined): string {
  return paper === "chalkboard" ? CHALKBOARD : background;
}

function rgb(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const hex = (c: number[]) =>
  `#${c
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

/** Relative luminance, 0 (black) to 1 (white). */
export function luminance(color: string): number {
  const c = rgb(color);
  if (!c) return 1;
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Ink as chalk: dark ink is chalk white; colours are mixed towards white so they show on slate. */
export function chalkColor(color: string): string {
  const c = rgb(color);
  if (!c) return color;
  const l = luminance(color);
  if (l < 0.06) return CHALK_WHITE;
  if (l > 0.55) return color;
  // Lighter the darker it is, keeping its hue.
  const k = 0.55 - l * 0.6;
  return hex(c.map((v) => v + (255 - v) * k));
}

/** A fill as chalk: a light fill becomes a faint wash of itself, a dark one is lightened like ink. */
export function chalkFill(fill: string): string {
  const c = rgb(fill);
  if (!c) return fill;
  if (luminance(fill) > 0.5) return `rgba(${c[0]}, ${c[1]}, ${c[2]}, 0.22)`;
  return chalkColor(fill);
}

/** The kinds of things drawn in ink (pictures, cards, graphs and the like keep their own colours). */
const INKED = new Set<CanvasElement["type"]>(["stroke", "line", "rect", "ellipse", "text", "math"]);

const cache = new WeakMap<CanvasElement, CanvasElement>();

/** The element as it's drawn on chalkboard paper (the same object when nothing changes). */
export function chalkElement(el: CanvasElement): CanvasElement {
  if (!INKED.has(el.type)) return el;
  const hit = cache.get(el);
  if (hit) return hit;
  const e = el as CanvasElement & { color?: string; fill?: string | null };
  const out = { ...e } as typeof e;
  if (typeof e.color === "string") out.color = chalkColor(e.color);
  if (typeof e.fill === "string") out.fill = chalkFill(e.fill);
  cache.set(el, out);
  return out;
}
