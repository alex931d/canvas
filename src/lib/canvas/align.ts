import type { Rect } from "./geometry";

/*
 * Smart guides and aligning. While things are dragged, their box's edges
 * and middle catch on the edges and middles of other things nearby, and on
 * the same gap as between two neighbours; a guide line shows what lined up.
 * The align buttons line selected things up on one side or the middle, or
 * space them evenly. Pure: boxes in, offsets out.
 */

/** A guide line to draw: vertical at x (from y0 to y1), or horizontal at y. */
export type SnapLine = { axis: "x"; at: number; from: number; to: number } | { axis: "y"; at: number; from: number; to: number };
/** An even gap found while dragging: the two spans with the same gap, drawn as measured arrows. */
export type GapMark = { axis: "x" | "y"; spans: { from: number; to: number; at: number }[] };

export type SnapResult = { dx: number; dy: number; lines: SnapLine[]; gaps: GapMark[] };

const xs = (r: Rect) => [r.x, r.x + r.w / 2, r.x + r.w];
const ys = (r: Rect) => [r.y, r.y + r.h / 2, r.y + r.h];

/**
 * How far to nudge `box` (where it's been dragged to) so it lines up with
 * one of `others`, within `tol` on each axis. Others far away don't count.
 */
export function snapBox(box: Rect, others: readonly Rect[], tol: number): SnapResult {
  let bestX: { d: number; at: number } | null = null;
  let bestY: { d: number; at: number } | null = null;
  for (const o of others) {
    for (const a of xs(box)) {
      for (const b of xs(o)) {
        const d = b - a;
        if (Math.abs(d) <= tol && (!bestX || Math.abs(d) < Math.abs(bestX.d))) bestX = { d, at: b };
      }
    }
    for (const a of ys(box)) {
      for (const b of ys(o)) {
        const d = b - a;
        if (Math.abs(d) <= tol && (!bestY || Math.abs(d) < Math.abs(bestY.d))) bestY = { d, at: b };
      }
    }
  }
  // Equal gaps: the box sits as far from its neighbour as that neighbour is from the next one along.
  const gapX = evenGap(box, others, tol, "x");
  const gapY = evenGap(box, others, tol, "y");
  if (gapX && (!bestX || Math.abs(gapX.d) < Math.abs(bestX.d))) bestX = null;
  if (gapY && (!bestY || Math.abs(gapY.d) < Math.abs(bestY.d))) bestY = null;

  const dx = bestX ? bestX.d : gapX ? gapX.d : 0;
  const dy = bestY ? bestY.d : gapY ? gapY.d : 0;
  const moved = { ...box, x: box.x + dx, y: box.y + dy };
  const lines: SnapLine[] = [];
  const near = (v: number, w: number) => Math.abs(v - w) < 0.01;
  if (bestX) {
    // Everything lined up on that x, from the top-most to the bottom-most.
    const hits = others.filter((o) => xs(o).some((v) => near(v, bestX!.at)));
    const top = Math.min(moved.y, ...hits.map((o) => o.y));
    const bottom = Math.max(moved.y + moved.h, ...hits.map((o) => o.y + o.h));
    lines.push({ axis: "x", at: bestX.at, from: top, to: bottom });
  }
  if (bestY) {
    const hits = others.filter((o) => ys(o).some((v) => near(v, bestY!.at)));
    const left = Math.min(moved.x, ...hits.map((o) => o.x));
    const right = Math.max(moved.x + moved.w, ...hits.map((o) => o.x + o.w));
    lines.push({ axis: "y", at: bestY.at, from: left, to: right });
  }
  const gaps: GapMark[] = [];
  // The spans are worked out from the neighbours, so they're where the box lands.
  if (!bestX && gapX) gaps.push(gapX.mark);
  if (!bestY && gapY) gaps.push(gapY.mark);
  return { dx, dy, lines, gaps };
}

/**
 * Does the box nearly sit one even gap past a pair of neighbours in a row
 * with it (overlapping it across the row)? The nudge to make it exact.
 */
function evenGap(box: Rect, others: readonly Rect[], tol: number, axis: "x" | "y"): { d: number; mark: GapMark } | null {
  const lo = (r: Rect) => (axis === "x" ? r.x : r.y);
  const len = (r: Rect) => (axis === "x" ? r.w : r.h);
  const hi = (r: Rect) => lo(r) + len(r);
  const crossLo = (r: Rect) => (axis === "x" ? r.y : r.x);
  const crossHi = (r: Rect) => crossLo(r) + (axis === "x" ? r.h : r.w);
  const inRow = others.filter((o) => crossLo(o) < crossHi(box) && crossHi(o) > crossLo(box));
  let best: { d: number; mark: GapMark } | null = null;
  for (const a of inRow) {
    for (const b of inRow) {
      if (a === b || hi(a) > lo(b)) continue;
      const gap = lo(b) - hi(a);
      if (gap <= 0) continue;
      // after b: box starts one gap past b's end
      const afterD = hi(b) + gap - lo(box);
      // before a: box ends one gap before a's start
      const beforeD = lo(a) - gap - hi(box);
      const mid = (r: Rect) => (crossLo(r) + crossHi(r)) / 2;
      for (const [d, spans] of [
        [
          afterD,
          [
            { from: hi(a), to: lo(b), at: mid(a) },
            { from: hi(b), to: hi(b) + gap, at: mid(b) },
          ],
        ],
        [
          beforeD,
          [
            { from: lo(a) - gap, to: lo(a), at: mid(a) },
            { from: hi(a), to: lo(b), at: mid(b) },
          ],
        ],
      ] as const) {
        if (Math.abs(d) <= tol && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, mark: { axis, spans: [...spans] } };
      }
    }
  }
  return best;
}

export const ALIGNS = ["left", "center", "right", "top", "middle", "bottom"] as const;
export type Align = (typeof ALIGNS)[number];

/** How far to move each box to line them all up on one side or their middles. */
export function alignOffsets(boxes: readonly Rect[], how: Align): { dx: number; dy: number }[] {
  if (boxes.length < 2) return boxes.map(() => ({ dx: 0, dy: 0 }));
  const left = Math.min(...boxes.map((b) => b.x));
  const right = Math.max(...boxes.map((b) => b.x + b.w));
  const top = Math.min(...boxes.map((b) => b.y));
  const bottom = Math.max(...boxes.map((b) => b.y + b.h));
  return boxes.map((b) => {
    switch (how) {
      case "left":
        return { dx: left - b.x, dy: 0 };
      case "right":
        return { dx: right - (b.x + b.w), dy: 0 };
      case "center":
        return { dx: (left + right) / 2 - (b.x + b.w / 2), dy: 0 };
      case "top":
        return { dx: 0, dy: top - b.y };
      case "bottom":
        return { dx: 0, dy: bottom - (b.y + b.h) };
      case "middle":
        return { dx: 0, dy: (top + bottom) / 2 - (b.y + b.h / 2) };
    }
  });
}

/**
 * Space boxes evenly along an axis: the first and last stay put and the
 * gaps between neighbours become equal. Needs three or more.
 */
export function distributeOffsets(boxes: readonly Rect[], axis: "x" | "y"): { dx: number; dy: number }[] {
  const none = boxes.map(() => ({ dx: 0, dy: 0 }));
  if (boxes.length < 3) return none;
  const lo = (r: Rect) => (axis === "x" ? r.x : r.y);
  const len = (r: Rect) => (axis === "x" ? r.w : r.h);
  const order = boxes.map((b, i) => i).sort((a, b) => lo(boxes[a]) + len(boxes[a]) / 2 - (lo(boxes[b]) + len(boxes[b]) / 2));
  const first = boxes[order[0]];
  const last = boxes[order[order.length - 1]];
  const total = order.reduce((s, i) => s + len(boxes[i]), 0);
  const gap = (lo(last) + len(last) - lo(first) - total) / (order.length - 1);
  let at = lo(first);
  const out = none.slice();
  for (const i of order) {
    const d = at - lo(boxes[i]);
    out[i] = axis === "x" ? { dx: d, dy: 0 } : { dx: 0, dy: d };
    at += len(boxes[i]) + gap;
  }
  return out;
}
