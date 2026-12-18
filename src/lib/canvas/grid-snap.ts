/**
 * Snap to graph paper. On graph paper (the board's, or a frame's own), the
 * ends of lines and arrows, the corners of shapes, pen dots and the
 * compass land on the grid's corners, and the board shows where they are
 * in the paper's own units: one numbered unit is five small squares, and
 * y counts up, as on paper. Pure: the board decides when to use it.
 */
import type { Point, Rect } from "./geometry";
import { GRAPH_UNIT_SQUARES, SQUARE, type BoardPaper } from "./paper";
import type { FrameElement } from "./schema";

export type GraphGrid = {
  /** Where the axes cross (world units). */
  origin: Point;
  /** The frame it belongs to, if it's a frame's paper. */
  frame: Rect | null;
};

/** One numbered unit on graph paper, in world units. */
export const GRAPH_UNIT = SQUARE * GRAPH_UNIT_SQUARES;

const inside = (r: Rect, p: Point) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

/**
 * The graph paper under `p`: a frame's (its axes cross in its middle; the
 * last frame drawn is on top), else the board's (axes at the board's
 * origin), else none.
 */
export function graphGridAt(p: Point, board: BoardPaper | null | undefined, frames: readonly FrameElement[]): GraphGrid | null {
  for (let i = frames.length - 1; i >= 0; i--) {
    const f = frames[i];
    if (!f.paper || !inside(f, p)) continue;
    // A frame with other paper hides the board's graph paper.
    if (f.paper !== "graph") return null;
    const r = { x: f.x, y: f.y, w: f.w, h: f.h };
    return { origin: { x: f.x + f.w / 2, y: f.y + f.h / 2 }, frame: r };
  }
  return board === "graph" ? { origin: { x: 0, y: 0 }, frame: null } : null;
}

/** The nearest corner of the small squares. */
export function snapToGrid(p: Point, g: GraphGrid): Point {
  return {
    x: g.origin.x + Math.round((p.x - g.origin.x) / SQUARE) * SQUARE,
    y: g.origin.y + Math.round((p.y - g.origin.y) / SQUARE) * SQUARE,
  };
}

/** A length snapped to whole small squares (at least one). */
export function snapLength(length: number): number {
  return Math.max(1, Math.round(length / SQUARE)) * SQUARE;
}

/** A point in the paper's units (y up), to the nearest small square. */
export function gridCoords(p: Point, g: GraphGrid): { x: number; y: number } {
  const step = 1 / GRAPH_UNIT_SQUARES;
  const round = (v: number) => Math.round(v / step) * step;
  return { x: round((p.x - g.origin.x) / GRAPH_UNIT), y: round(-(p.y - g.origin.y) / GRAPH_UNIT) };
}

/** A number as it's written on the paper: whole, or to one decimal place, with a real minus sign. */
export function formatCoord(v: number): string {
  const n = Math.round(v * 10) / 10;
  const s = Number.isInteger(n) ? String(Math.abs(n)) : Math.abs(n).toFixed(1);
  return n < 0 ? `−${s}` : s;
}

/** "(2, −1.4)". */
export function coordLabel(p: Point, g: GraphGrid): string {
  const c = gridCoords(p, g);
  return `(${formatCoord(c.x)}, ${formatCoord(c.y)})`;
}
