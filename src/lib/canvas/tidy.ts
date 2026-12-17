/**
 * Tidy up: line up a selection and space it evenly.
 *
 * The selection is first split into pieces: ink that touches or nearly
 * touches (the strokes of one handwritten word, a shape and its label) is one
 * piece and moves as one, so tidying never pulls handwriting apart. Lines
 * that are stuck to shapes at both ends are left out: they follow the
 * shapes (src/lib/canvas/connectors.ts).
 *
 * Then the pieces are laid out the way they already roughly are:
 * - in a row: middles on one line, equal gaps, left to right
 * - in a column: left edges on one line, equal gaps, top to bottom
 * - otherwise a grid: rows as they are, columns lined up, equal gaps
 *
 * Pure: it returns how far to move each element.
 */
import type { CanvasElement } from "./schema";
import type { Rect } from "./geometry";

export type TidyLayout = "row" | "column" | "grid";

export interface TidyPlan {
  layout: TidyLayout;
  /** How far each element moves (world units). Elements that don't move aren't listed. */
  moves: Map<string, { dx: number; dy: number }>;
}

interface Piece {
  ids: string[];
  box: Rect;
}

/** Ink this close together (world units) is one piece. */
export const JOIN = 14;
/** The smallest gap tidying leaves between pieces. */
export const MIN_GAP = 24;

const right = (r: Rect) => r.x + r.w;
const bottom = (r: Rect) => r.y + r.h;
const cx = (r: Rect) => r.x + r.w / 2;
const cy = (r: Rect) => r.y + r.h / 2;

function union(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    w: Math.max(right(a), right(b)) - x,
    h: Math.max(bottom(a), bottom(b)) - y,
  };
}

function near(a: Rect, b: Rect, pad: number): boolean {
  return (
    a.x - pad <= right(b) &&
    b.x - pad <= right(a) &&
    a.y - pad <= bottom(b) &&
    b.y - pad <= bottom(a)
  );
}

/**
 * Handwriting joins whatever it nearly touches; shapes, lines and typed
 * words join only what they overlap (a label on a box); cards, frames and
 * pictures always stand alone.
 */
const MARKS = new Set<CanvasElement["type"]>([
  "stroke",
  "line",
  "rect",
  "ellipse",
  "text",
  "math",
]);

function pieces(items: { el: CanvasElement; box: Rect }[]): Piece[] {
  type Part = Piece & { ink: boolean; hand: boolean };
  const out: Part[] = items.map(({ el, box }) => ({
    ids: [el.id],
    box,
    ink: MARKS.has(el.type),
    hand: el.type === "stroke",
  }));
  const joins = (a: Part, b: Part) =>
    a.ink && b.ink && near(a.box, b.box, a.hand || b.hand ? JOIN : 0);
  // Merge until nothing is near anything else it may join.
  for (let merged = true; merged;) {
    merged = false;
    for (let i = 0; i < out.length && !merged; i++) {
      for (let j = i + 1; j < out.length; j++) {
        if (!joins(out[i], out[j])) continue;
        out[i] = {
          ids: [...out[i].ids, ...out[j].ids],
          box: union(out[i].box, out[j].box),
          ink: true,
          hand: out[i].hand || out[j].hand,
        };
        out.splice(j, 1);
        merged = true;
        break;
      }
    }
  }
  return out.map(({ ids, box }) => ({ ids, box }));
}

/** Pieces whose vertical spans overlap (by chain) are one row. Rows top to bottom, each left to right. */
function rowsOf(ps: Piece[]): Piece[][] {
  const sorted = [...ps].sort((a, b) => cy(a.box) - cy(b.box));
  const rows: { top: number; bottom: number; items: Piece[] }[] = [];
  for (const p of sorted) {
    const row = rows.find((r) => cy(p.box) >= r.top && cy(p.box) <= r.bottom);
    if (row) {
      row.items.push(p);
      row.top = Math.min(row.top, p.box.y);
      row.bottom = Math.max(row.bottom, bottom(p.box));
    } else rows.push({ top: p.box.y, bottom: bottom(p.box), items: [p] });
  }
  return rows
    .sort((a, b) => a.top - b.top)
    .map((r) => r.items.sort((a, b) => a.box.x - b.box.x));
}

/** The gaps the pieces already have, kept if sensible, else MIN_GAP. */
function gapFrom(spans: number[], sizes: number[]): number {
  const n = sizes.length;
  if (n < 2) return MIN_GAP;
  const free = spans[1] - spans[0] - sizes.reduce((s, v) => s + v, 0);
  return Math.max(MIN_GAP, Math.round(free / (n - 1)));
}

/**
 * Which way the pieces already lie: a row when every pair overlaps across
 * (shares some height), a column when every pair shares some width.
 */
function layoutOf(ps: Piece[]): TidyLayout {
  const rows = rowsOf(ps);
  if (rows.length === 1) return "row";
  const byX = [...ps].sort((a, b) => cx(a.box) - cx(b.box));
  const spreadX = cx(byX[byX.length - 1].box) - cx(byX[0].box);
  const widest = Math.max(...ps.map((p) => p.box.w));
  if (rows.every((r) => r.length === 1) && spreadX <= widest) return "column";
  return "grid";
}

export function tidy(
  elements: readonly CanvasElement[],
  boundsOf: (el: CanvasElement) => Rect,
): TidyPlan | null {
  const items = elements
    .filter(
      (el) =>
        el.type !== "eraser" && !(el.type === "line" && el.start && el.end),
    )
    .map((el) => ({ el, box: boundsOf(el) }));
  const ps = pieces(items);
  if (ps.length < 2) return null;
  const layout = layoutOf(ps);
  const target = new Map<Piece, { x: number; y: number }>();

  if (layout === "row") {
    const row = [...ps].sort((a, b) => a.box.x - b.box.x);
    const gap = gapFrom(
      [row[0].box.x, right(row[row.length - 1].box)],
      row.map((p) => p.box.w),
    );
    const mid = row.reduce((s, p) => s + cy(p.box), 0) / row.length;
    let x = row[0].box.x;
    for (const p of row) {
      target.set(p, { x, y: mid - p.box.h / 2 });
      x += p.box.w + gap;
    }
  } else if (layout === "column") {
    const col = [...ps].sort((a, b) => a.box.y - b.box.y);
    const gap = gapFrom(
      [col[0].box.y, bottom(col[col.length - 1].box)],
      col.map((p) => p.box.h),
    );
    const left = Math.min(...col.map((p) => p.box.x));
    let y = col[0].box.y;
    for (const p of col) {
      target.set(p, { x: left, y });
      y += p.box.h + gap;
    }
  } else {
    const rows = rowsOf(ps);
    const cols = Math.max(...rows.map((r) => r.length));
    const colW = Array.from({ length: cols }, (_, c) =>
      Math.max(0, ...rows.map((r) => r[c]?.box.w ?? 0)),
    );
    const rowH = rows.map((r) => Math.max(...r.map((p) => p.box.h)));
    const gaps = rows
      .filter((r) => r.length > 1)
      .map((r) =>
        gapFrom(
          [r[0].box.x, right(r[r.length - 1].box)],
          r.map((p) => p.box.w),
        ),
      );
    const gap = gaps.length
      ? Math.round(gaps.reduce((s, g) => s + g, 0) / gaps.length)
      : MIN_GAP;
    const left = Math.min(...ps.map((p) => p.box.x));
    let y = Math.min(...ps.map((p) => p.box.y));
    rows.forEach((r, ri) => {
      let x = left;
      r.forEach((p, c) => {
        // Each piece sits in the middle of its cell across, at the top of its row.
        target.set(p, { x: x + (colW[c] - p.box.w) / 2, y });
        x += colW[c] + gap;
      });
      y += rowH[ri] + gap;
    });
  }

  const moves = new Map<string, { dx: number; dy: number }>();
  for (const [p, t] of target) {
    const dx = Math.round((t.x - p.box.x) * 10) / 10;
    const dy = Math.round((t.y - p.box.y) * 10) / 10;
    if (dx === 0 && dy === 0) continue;
    for (const id of p.ids) moves.set(id, { dx, dy });
  }
  return { layout, moves };
}
