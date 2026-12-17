import type { Point, Rect } from "./geometry";

/*
 * Hold to straighten: a pen stroke that ends with a pause is read as the
 * shape it looks like, and redrawn clean (src/components/editor/board).
 *
 *   line       nearly straight from end to end
 *   arrow      a straight shaft, then a short hook back at its far end
 *   ellipse    a closed, smooth loop (a circle when it's nearly round)
 *   rect       a closed loop with four corners and level sides
 *   polygon    a closed loop with 3 to 6 corners (a triangle, a tilted box…)
 *
 * Anything else stays as it was drawn. Points are world coordinates; the
 * tolerances are relative to the stroke's size, so zoom doesn't matter.
 */

export type Straightened =
  | { kind: "line"; a: Point; b: Point }
  | { kind: "arrow"; a: Point; b: Point }
  | { kind: "ellipse"; rect: Rect }
  | { kind: "rect"; rect: Rect }
  | { kind: "polygon"; points: Point[] };

/** Flat [x0, y0, x1, y1, …] to points. */
export function toPoints(flat: readonly number[]): Point[] {
  const out: Point[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2)
    out.push({ x: flat[i], y: flat[i + 1] });
  return out;
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function pathLength(p: readonly Point[]): number {
  let n = 0;
  for (let i = 1; i < p.length; i++) n += dist(p[i - 1], p[i]);
  return n;
}

function bounds(p: readonly Point[]): Rect {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const q of p) {
    x0 = Math.min(x0, q.x);
    y0 = Math.min(y0, q.y);
    x1 = Math.max(x1, q.x);
    y1 = Math.max(y1, q.y);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** How far `p` is from the line through a and b. */
function offLine(p: Point, a: Point, b: Point): number {
  const len = dist(a, b);
  if (len === 0) return dist(p, a);
  return Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / len;
}

/** Ramer–Douglas–Peucker: the few points that keep the path's shape within `eps`. */
export function simplify(p: readonly Point[], eps: number): Point[] {
  if (p.length < 3) return p.slice();
  let worst = 0,
    at = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const d = offLine(p[i], p[0], p[p.length - 1]);
    if (d > worst) {
      worst = d;
      at = i;
    }
  }
  if (worst <= eps) return [p[0], p[p.length - 1]];
  const left = simplify(p.slice(0, at + 1), eps);
  const right = simplify(p.slice(at), eps);
  return [...left.slice(0, -1), ...right];
}

/** Turn a closed loop's simplified outline into its corners: merge near ones, drop flat ones. */
function corners(loop: Point[], size: number): Point[] {
  let pts = loop.slice();
  if (pts.length > 1 && dist(pts[0], pts[pts.length - 1]) < size * 0.18)
    pts = pts.slice(0, -1);
  // merge corners closer than 12% of the size
  const merged: Point[] = [];
  for (const q of pts) {
    const last = merged[merged.length - 1];
    if (last && dist(last, q) < size * 0.12) {
      merged[merged.length - 1] = {
        x: (last.x + q.x) / 2,
        y: (last.y + q.y) / 2,
      };
    } else merged.push(q);
  }
  if (
    merged.length > 2 &&
    dist(merged[0], merged[merged.length - 1]) < size * 0.12
  )
    merged.pop();
  // drop corners where the outline hardly turns
  let changed = true;
  while (changed && merged.length > 3) {
    changed = false;
    for (let i = 0; i < merged.length; i++) {
      const a = merged[(i + merged.length - 1) % merged.length];
      const b = merged[i];
      const c = merged[(i + 1) % merged.length];
      const v1 = { x: b.x - a.x, y: b.y - a.y };
      const v2 = { x: c.x - b.x, y: c.y - b.y };
      const turn = Math.abs(
        Math.atan2(v1.x * v2.y - v1.y * v2.x, v1.x * v2.x + v1.y * v2.y),
      );
      if (turn < 0.42) {
        merged.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return merged;
}

/** How round a loop is: the spread of its points' distance from an ellipse fitted to its box (0 = perfect). */
function ellipseError(p: readonly Point[], r: Rect): number {
  const cx = r.x + r.w / 2,
    cy = r.y + r.h / 2;
  const rx = r.w / 2 || 1,
    ry = r.h / 2 || 1;
  let sum = 0;
  for (const q of p) {
    const d = Math.hypot((q.x - cx) / rx, (q.y - cy) / ry);
    sum += (d - 1) ** 2;
  }
  return Math.sqrt(sum / p.length);
}

/** The shape a stroke looks like, or null to keep it as drawn. */
export function straighten(points: readonly Point[]): Straightened | null {
  if (points.length < 3) return null;
  const L = pathLength(points);
  const box = bounds(points);
  const size = Math.max(box.w, box.h);
  if (L < 8 || size < 6) return null;
  const first = points[0];
  const last = points[points.length - 1];
  const gap = dist(first, last);

  // A line: the ends are nearly as far apart as the whole path is long,
  // measured with the hand's jitter smoothed out (a shaky line zigzags).
  const steady = pathLength(simplify(points, Math.max(2, size * 0.04)));
  if (gap / steady > 0.9) {
    const worst = Math.max(...points.map((q) => offLine(q, first, last)));
    if (worst < Math.max(4, L * 0.07))
      return { kind: "line", a: first, b: last };
  }

  // An arrow: straight out to the farthest point, then a short hook back.
  let tipAt = 0,
    far = 0;
  for (let i = 0; i < points.length; i++) {
    const d = dist(first, points[i]);
    if (d > far) {
      far = d;
      tipAt = i;
    }
  }
  if (tipAt > 1 && tipAt < points.length - 1) {
    const tip = points[tipAt];
    const shaft = points.slice(0, tipAt + 1);
    const head = points.slice(tipAt);
    const shaftLen = pathLength(shaft);
    const headLen = pathLength(head);
    const straightShaft =
      far / shaftLen > 0.9 &&
      Math.max(...shaft.map((q) => offLine(q, first, tip))) <
        Math.max(4, far * 0.08);
    if (straightShaft && headLen > far * 0.06 && headLen < far * 0.7) {
      // the hook stays near the tip and goes back towards the start
      const ux = (tip.x - first.x) / far,
        uy = (tip.y - first.y) / far;
      const back =
        head.every(
          (q) => (q.x - tip.x) * ux + (q.y - tip.y) * uy <= far * 0.05,
        ) && head.some((q) => offLine(q, first, tip) > far * 0.04);
      const near = head.every((q) => dist(q, tip) < far * 0.45);
      if (back && near) return { kind: "arrow", a: first, b: tip };
    }
  }

  // Closed shapes: the end comes back near the start.
  const closed = gap < size * 0.25 || gap < L * 0.12;
  if (!closed) return null;
  const loop = [...points, first];
  const outline = simplify(loop, size * 0.07);
  const cs = corners(outline, size);
  const roundness = ellipseError(points, box);

  if (cs.length >= 3 && cs.length <= 6) {
    // Straight sides: every drawn point is close to the polygon through the corners.
    const ring = [...cs, cs[0]];
    let worst = 0;
    for (const q of points) {
      let best = Infinity;
      for (let i = 0; i + 1 < ring.length; i++)
        best = Math.min(best, segDist(q, ring[i], ring[i + 1]));
      worst = Math.max(worst, best);
    }
    const straightSides = worst < size * 0.09 && roundness > 0.08;
    if (straightSides) {
      if (cs.length === 4 && isLevelBox(cs)) {
        return { kind: "rect", rect: bounds(cs) };
      }
      return { kind: "polygon", points: cs };
    }
  }
  if (roundness < 0.16) {
    // Nearly round: a circle.
    const ratio = box.w / Math.max(1, box.h);
    if (ratio > 0.85 && ratio < 1.18) {
      const d = (box.w + box.h) / 2;
      return {
        kind: "ellipse",
        rect: {
          x: box.x + box.w / 2 - d / 2,
          y: box.y + box.h / 2 - d / 2,
          w: d,
          h: d,
        },
      };
    }
    return { kind: "ellipse", rect: box };
  }
  return null;
}

function segDist(p: Point, a: Point, b: Point): number {
  const vx = b.x - a.x,
    vy = b.y - a.y;
  const len2 = vx * vx + vy * vy;
  const t = len2
    ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / len2))
    : 0;
  return Math.hypot(p.x - (a.x + t * vx), p.y - (a.y + t * vy));
}

/** Four corners whose sides run (nearly) level and upright. */
function isLevelBox(cs: Point[]): boolean {
  for (let i = 0; i < 4; i++) {
    const a = cs[i],
      b = cs[(i + 1) % 4];
    const ang = Math.abs(Math.atan2(b.y - a.y, b.x - a.x)) % (Math.PI / 2);
    const off = Math.min(ang, Math.PI / 2 - ang);
    if (off > 0.2) return false;
  }
  return true;
}

/** The points of a clean outline through `corners`, closed, as a flat list for a stroke. */
export function polygonPoints(cs: readonly Point[]): number[] {
  const out: number[] = [];
  for (const q of [...cs, cs[0]])
    out.push(Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10);
  return out;
}
