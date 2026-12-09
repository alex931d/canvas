import { linkCurve, nodeAt, type LaidLink, type LaidNode, type MapLayout } from "./layout";

/*
 * Drawing on the mind map: what a pen stroke means, worked out from where it
 * starts, where it ends and its shape. The editor turns each meaning into an
 * edit of the Orbit code.
 *
 * - From an idea out into space: a new idea under it.
 * - From one idea to another: a link between them.
 * - A loop in empty space: a new idea there (an oval, or a box if the loop is
 *   boxy), under the nearest idea.
 * - A loop round an idea: select it.
 * - A scribble over an idea: delete it.
 */

type P = { x: number; y: number };

export type StrokeMeaning =
  | { kind: "child"; parent: LaidNode; side: "left" | "right" | null; shape: "circle" | "box" | null }
  | { kind: "link"; from: LaidNode; to: LaidNode }
  | { kind: "delete"; node: LaidNode }
  | { kind: "select"; node: LaidNode };

const center = (n: LaidNode): P => ({ x: n.x + n.w / 2, y: n.y + n.h / 2 });

function pathLength(pts: P[]) {
  let d = 0;
  for (let i = 1; i < pts.length; i++) d += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return d;
}

function bbox(pts: P[]) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** The polygon's area (shoelace). */
function area(pts: P[]) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

function inside(p: P, poly: P[]) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/** How many times the stroke turns back on itself, sideways or up and down. */
function reversals(pts: P[], min: number) {
  let count = 0;
  for (const axis of ["x", "y"] as const) {
    let dir = 0;
    let anchor = pts[0][axis];
    let turns = 0;
    for (const p of pts) {
      const d = p[axis] - anchor;
      if (Math.abs(d) < min) continue;
      const s = Math.sign(d);
      if (dir !== 0 && s !== dir) turns++;
      dir = s;
      anchor = p[axis];
    }
    count = Math.max(count, turns);
  }
  return count;
}

/**
 * What a stroke means, or null if it doesn't match anything. `scale` is the
 * view's zoom, so the thresholds are the same on screen at any zoom.
 */
export function strokeMeaning(layout: MapLayout, pts: P[], scale = 1): StrokeMeaning | null {
  if (pts.length < 2) return null;
  const px = (n: number) => n / scale;
  const len = pathLength(pts);
  const first = pts[0];
  const last = pts[pts.length - 1];
  const start = nodeAt(layout, first);
  const end = nodeAt(layout, last);

  // A tap, or nearly: selects what's under it.
  if (len < px(12)) return start ? { kind: "select", node: start } : null;

  // A scribble: deletes the idea most of it is over.
  if (reversals(pts, px(10)) >= 3 && len > px(120)) {
    const counts = new Map<LaidNode, number>();
    for (const p of pts) {
      const n = nodeAt(layout, p);
      if (n) counts.set(n, (counts.get(n) ?? 0) + 1);
    }
    let best: LaidNode | null = null;
    let most = 0;
    for (const [n, c] of counts) if (c > most) [best, most] = [n, c];
    if (best && most >= pts.length * 0.35 && best.depth > 0) return { kind: "delete", node: best };
  }

  // A loop: round an idea selects it; in empty space it makes one.
  const box = bbox(pts);
  const gap = Math.hypot(last.x - first.x, last.y - first.y);
  const closed = box.w > px(28) && box.h > px(20) && gap < Math.max(px(36), 0.35 * Math.max(box.w, box.h)) && len > px(90);
  if (closed) {
    const round = layout.nodes.find((n) => inside(center(n), pts));
    if (round) return { kind: "select", node: round };
    if (!start && !end) {
      const c = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
      const parent = nearest(layout, c);
      const fill = area(pts) / Math.max(1, box.w * box.h);
      return { kind: "child", parent, side: sideOf(layout, parent, c), shape: fill > 0.86 ? "box" : "circle" };
    }
  }

  if (start && end && start !== end) return { kind: "link", from: start, to: end };
  if (start && !end) return { kind: "child", parent: start, side: sideOf(layout, start, last), shape: null };
  if (!start && end) return { kind: "child", parent: end, side: sideOf(layout, end, first), shape: null };
  return null;
}

/** For a new branch off the centre of a mind map: which side the stroke went. */
function sideOf(layout: MapLayout, parent: LaidNode, p: P): "left" | "right" | null {
  if (layout.mode !== "mind" || parent.depth !== 0) return null;
  return p.x < center(parent).x ? "left" : "right";
}

/** The idea closest to a point. */
export function nearest(layout: MapLayout, p: P): LaidNode {
  let best = layout.root;
  let d = Infinity;
  for (const n of layout.nodes) {
    const c = center(n);
    const dist = Math.hypot(Math.max(0, Math.abs(p.x - c.x) - n.w / 2), Math.max(0, Math.abs(p.y - c.y) - n.h / 2));
    if (dist < d) [best, d] = [n, dist];
  }
  return best;
}

/** The cross-link whose curve passes within `tol` of a point, or null. */
export function linkAt(layout: MapLayout, p: P, tol: number): LaidLink | null {
  if (layout.mode === "hasse") return null;
  for (const l of layout.links) {
    const [a, b, c] = linkCurve(l);
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const x = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * c.x + t * t * b.x;
      const y = (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * c.y + t * t * b.y;
      if (Math.hypot(x - p.x, y - p.y) <= tol) return l;
    }
  }
  return null;
}

/** A few words for what letting go now would do, shown by the pen. */
export function describeMeaning(m: StrokeMeaning | null): string | null {
  if (!m) return null;
  switch (m.kind) {
    case "child":
      return m.shape ? `New ${m.shape === "box" ? "box" : "oval"} under “${short(m.parent.node.label)}”` : `New idea under “${short(m.parent.node.label)}”`;
    case "link":
      return `Link “${short(m.from.node.label)}” to “${short(m.to.node.label)}”`;
    case "delete":
      return `Delete “${short(m.node.node.label)}”`;
    case "select":
      return `Select “${short(m.node.node.label)}”`;
  }
}

const short = (s: string) => (s.length > 22 ? `${s.slice(0, 21)}…` : s);

export type Drop = { node: LaidNode; where: "inside" | "before" | "after" };

const inBranch = (outer: LaidNode, n: LaidNode): boolean => outer === n || outer.children.some((c) => inBranch(c, n));

/**
 * Where a dragged idea would go if dropped at `p`: onto an idea's middle
 * puts it under that idea; near the edge it shares with its brothers and
 * sisters (above or below them, or left or right, as the layout lines them
 * up) puts it before or after. Null over empty paper or its own branch.
 */
export function dropTarget(layout: MapLayout, dragged: LaidNode, p: P): Drop | null {
  const n = nodeAt(layout, p);
  if (!n || inBranch(dragged, n)) return null;
  if (n.depth === 0 || layout.mode === "hasse") return { node: n, where: "inside" };
  // Which way its level runs: siblings side by side, or one above another.
  const sibs = n.parent?.children ?? [];
  let across = false;
  if (sibs.length > 1) {
    const xs = sibs.map((s) => s.x + s.w / 2);
    const ys = sibs.map((s) => s.y + s.h / 2);
    across = Math.max(...xs) - Math.min(...xs) > Math.max(...ys) - Math.min(...ys);
  } else across = layout.mode === "tree" || layout.mode === "org" || layout.mode === "timeline";
  const t = across ? (p.x - n.x) / n.w : (p.y - n.y) / n.h;
  if (t < 0.25) return { node: n, where: "before" };
  if (t > 0.75) return { node: n, where: "after" };
  return { node: n, where: "inside" };
}

/** The fold button at `p`, if any (within `tol` map units). */
export function knobAt(layout: MapLayout, p: P, tol: number): LaidNode | null {
  for (const n of layout.nodes) if (n.knob && Math.hypot(n.knob.x - p.x, n.knob.y - p.y) <= tol) return n;
  return null;
}
