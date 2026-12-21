import { fnError, fnOfX, kindOf } from "./graph-render";
import type { GraphElement, GraphFunction } from "./schema";
import { latexToExpr } from "@/lib/math/tex-plain";
import type { Rect } from "./geometry";

/*
 * Graphs from maths someone wrote: an equation (read from handwriting, or
 * typed in a maths box) becomes a line on a graph, with a window that shows
 * its shape. And moving round a graph on the canvas: panning and zooming
 * its window (src/components/editor/board/board.tsx, "explore").
 */

export const GRAPH_INK = ["#2a62c9", "#c2362f", "#1f7a4c", "#9a5bd6", "#d9822b", "#201f24"];

/** One equation as a graph line, or null if it isn't something to graph. */
export function equationToFn(source: string, syntax: "plain" | "tex", color = GRAPH_INK[0]): GraphFunction | null {
  let s = (syntax === "tex" ? latexToExpr(source) : source)
    .replace(/\$/g, "")
    .replace(/[−–]/g, "-")
    .replace(/[·×]/g, "*")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.,;]$/, "");
  if (!s || s.length > 200) return null;
  const try1 = (fn: GraphFunction) => (fnError({}, fn) ? null : fn);
  const has = (v: string, t: string) => new RegExp(`(^|[^a-z])${v}([^a-z]|$)`, "i").test(t);
  // y = f(x), f(x) = …, or the other way round.
  let m = /^(?:y|[a-z]\s*\(\s*x\s*\))\s*=\s*(.+)$/i.exec(s) ?? /^(.+?)\s*=\s*y$/i.exec(s);
  if (m && !has("y", m[1])) return try1({ expr: m[1].trim(), kind: "y", color });
  // r = f(θ)
  m = /^r\s*=\s*(.+)$/i.exec(s);
  if (m) {
    s = m[1].replace(/\btheta\b|\bt\b/g, "θ");
    return try1({ expr: s.trim(), kind: "polar", color });
  }
  // An equation in x and y (a circle, a line written ax + by = c…).
  if (s.includes("=") && has("y", s) && has("x", s) && s.split("=").length === 2) return try1({ expr: s, kind: "xy", color });
  // y = a number: a flat line.
  m = /^y\s*=\s*(.+)$/i.exec(s);
  if (m) return try1({ expr: m[1].trim(), kind: "y", color });
  // An expression in x alone.
  if (!s.includes("=") && has("x", s) && !has("y", s)) return try1({ expr: s, kind: "y", color });
  return null;
}

/** A window that shows a y = f(x) line's shape (or a square one for the rest). */
export function windowFor(fns: GraphFunction[]): Pick<GraphElement, "xMin" | "xMax" | "yMin" | "yMax"> {
  const ys: number[] = [];
  for (const fn of fns) {
    if (kindOf(fn) !== "y") continue;
    const f = fnOfX({}, fn);
    if (typeof f !== "function") continue;
    for (let i = 0; i <= 200; i++) {
      const v = f(-10 + i / 10);
      if (Number.isFinite(v) && Math.abs(v) < 1e4) ys.push(v);
    }
  }
  if (!ys.length) return { xMin: -10, xMax: 10, yMin: -10, yMax: 10 };
  ys.sort((a, b) => a - b);
  // Leave out the steepest tenth at each end, so one asymptote doesn't flatten the rest.
  let lo = ys[Math.floor(ys.length * 0.05)];
  let hi = ys[Math.ceil(ys.length * 0.95) - 1];
  if (hi - lo < 1) {
    lo -= 5;
    hi += 5;
  }
  const pad = (hi - lo) * 0.15;
  return { xMin: -10, xMax: 10, yMin: round(lo - pad), yMax: round(hi + pad) };
}

const round = (v: number) => Math.round(v * 100) / 100;

/** The graph's plot area on the canvas (inside its panel's padding; see graph-render.ts). */
export function plotRect(g: Pick<GraphElement, "x" | "y" | "w" | "h">, font: number): Rect {
  const pad = font * 0.6;
  return { x: g.x + pad, y: g.y + pad, w: g.w - pad * 2, h: g.h - pad * 2 };
}

/** The graph moved by a drag of (dx, dy) canvas units: what was under the pointer stays under it. */
export function panGraph<G extends Pick<GraphElement, "xMin" | "xMax" | "yMin" | "yMax">>(g: G, plot: Rect, dx: number, dy: number): G {
  const ux = ((g.xMax - g.xMin) / plot.w) * dx;
  const uy = ((g.yMax - g.yMin) / plot.h) * dy;
  return { ...g, xMin: clampV(g.xMin - ux), xMax: clampV(g.xMax - ux), yMin: clampV(g.yMin + uy), yMax: clampV(g.yMax + uy) };
}

/** The graph zoomed by `factor` (above 1 zooms in) about a canvas point in its plot. */
export function zoomGraph<G extends Pick<GraphElement, "xMin" | "xMax" | "yMin" | "yMax">>(
  g: G,
  plot: Rect,
  at: { x: number; y: number },
  factor: number,
): G {
  const fx = Math.min(1, Math.max(0, (at.x - plot.x) / plot.w));
  const fy = Math.min(1, Math.max(0, (at.y - plot.y) / plot.h));
  const cx = g.xMin + fx * (g.xMax - g.xMin);
  const cy = g.yMax - fy * (g.yMax - g.yMin);
  const span = (lo: number, hi: number) => Math.min(1e5, Math.max(1e-3, (hi - lo) / factor));
  const wx = span(g.xMin, g.xMax);
  const wy = span(g.yMin, g.yMax);
  return {
    ...g,
    xMin: clampV(cx - fx * wx),
    xMax: clampV(cx + (1 - fx) * wx),
    yMin: clampV(cy - (1 - fy) * wy),
    yMax: clampV(cy + fy * wy),
  };
}

const clampV = (v: number) => Math.round(Math.min(1e6, Math.max(-1e6, v)) * 1e6) / 1e6;
