import type { Point, Rect } from "./geometry";

/*
 * Paint fill: the area of the board around a click that's closed in by ink,
 * worked out on a picture of the view. Pixels with ink are walls; small gaps
 * in the ink (a pen line that nearly meets) are closed first by thickening
 * the walls a little. The area is flooded from the click, grown back under
 * the ink it touches (it's drawn below that ink, so no paper shows at the
 * edges), and traced into outlines: one for the edge and one for each hole,
 * like the inside of a letter. Pure, for the unit tests.
 */

/** Thicken walls by `r` pixels (4-neighbour steps). Returns a new mask. */
export function dilate(mask: Uint8Array, w: number, h: number, r: number): Uint8Array {
  let cur = mask;
  for (let k = 0; k < r; k++) {
    const next = cur.slice();
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        if (cur[row + x]) continue;
        if (
          (x > 0 && cur[row + x - 1]) ||
          (x < w - 1 && cur[row + x + 1]) ||
          (y > 0 && cur[row - w + x]) ||
          (y < h - 1 && cur[row + w + x])
        ) {
          next[row + x] = 1;
        }
      }
    }
    cur = next;
  }
  return cur;
}

/**
 * Flood from (sx, sy) through pixels that aren't walls. Null when the start
 * is on a wall or the flood reaches the picture's edge (the area isn't closed).
 */
export function flood(walls: Uint8Array, w: number, h: number, sx: number, sy: number): Uint8Array | null {
  sx = Math.floor(sx);
  sy = Math.floor(sy);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h || walls[sy * w + sx]) return null;
  const out = new Uint8Array(w * h);
  const stack: number[] = [sx, sy];
  while (stack.length) {
    const y = stack.pop()!;
    let x = stack.pop()!;
    const row = y * w;
    // Walk left to the start of this run, then fill it rightwards, queueing the rows above and below.
    while (x > 0 && !walls[row + x - 1] && !out[row + x - 1]) x--;
    let upOpen = false;
    let downOpen = false;
    for (; x < w && !walls[row + x] && !out[row + x]; x++) {
      out[row + x] = 1;
      if (x === 0 || x === w - 1 || y === 0 || y === h - 1) return null;
      const up = row - w + x;
      const down = row + w + x;
      const canUp = !walls[up] && !out[up];
      if (canUp && !upOpen) stack.push(x, y - 1);
      upOpen = canUp;
      const canDown = !walls[down] && !out[down];
      if (canDown && !downOpen) stack.push(x, y + 1);
      downOpen = canDown;
    }
  }
  return out;
}

/**
 * The outlines of a region, in pixel-corner coordinates: each a closed
 * loop of points (the last joins the first). Holes come out as loops too;
 * filled even-odd, they stay empty.
 */
export function traceRings(region: Uint8Array, w: number, h: number): Point[][] {
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && region[y * w + x] === 1;
  // Every pixel side between inside and outside, as an edge going round the inside clockwise.
  const out = new Map<number, number[]>();
  const key = (x: number, y: number) => y * (w + 1) + x;
  const add = (x0: number, y0: number, x1: number, y1: number) => {
    const k = key(x0, y0);
    const list = out.get(k);
    if (list) list.push(key(x1, y1));
    else out.set(k, [key(x1, y1)]);
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(x, y)) continue;
      if (!at(x, y - 1)) add(x, y, x + 1, y);
      if (!at(x + 1, y)) add(x + 1, y, x + 1, y + 1);
      if (!at(x, y + 1)) add(x + 1, y + 1, x, y + 1);
      if (!at(x - 1, y)) add(x, y + 1, x, y);
    }
  }
  const rings: Point[][] = [];
  for (const startKey of [...out.keys()]) {
    while (out.get(startKey)?.length) {
      const ring: Point[] = [];
      let k = startKey;
      for (let guard = 0; guard < 4 * w * h + 8; guard++) {
        ring.push({ x: k % (w + 1), y: Math.floor(k / (w + 1)) });
        const next = out.get(k);
        if (!next?.length) break;
        const to = next.pop()!;
        if (!next.length) out.delete(k);
        k = to;
        if (k === startKey) break;
      }
      if (ring.length >= 4) rings.push(ring);
    }
  }
  return rings;
}

function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Fewer points along an open line, none further than `tol` from it (Ramer–Douglas–Peucker). */
function simplifyOpen(pts: Point[], tol: number): Point[] {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let far = -1;
    let farD = tol;
    for (let i = a + 1; i < b; i++) {
      const d = distToSegment(pts[i], pts[a], pts[b]);
      if (d > farD) {
        farD = d;
        far = i;
      }
    }
    if (far >= 0) {
      keep[far] = 1;
      stack.push([a, far], [far, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

/** A closed loop with fewer points: split at the point furthest from the first, simplify each half. */
export function simplifyRing(ring: Point[], tol: number): Point[] {
  if (ring.length < 4) return ring;
  let far = 0;
  let farD = -1;
  for (let i = 1; i < ring.length; i++) {
    const d = Math.hypot(ring[i].x - ring[0].x, ring[i].y - ring[0].y);
    if (d > farD) {
      farD = d;
      far = i;
    }
  }
  const a = simplifyOpen(ring.slice(0, far + 1), tol);
  const b = simplifyOpen([...ring.slice(far), ring[0]], tol);
  return [...a, ...b.slice(1, -1)];
}

export type FillOutcome =
  { ok: true; rings: Point[][]; /** pixels filled */ area: number } | { ok: false; reason: "wall" | "open" | "tiny" };

/**
 * The closed area around (sx, sy) in a picture whose ink pixels are `walls`,
 * as simplified outlines in pixel coordinates. `gap` pixels of gap in the ink
 * are bridged; the area is grown `gap + under` pixels back under the ink.
 */
export function fillArea(walls: Uint8Array, w: number, h: number, sx: number, sy: number, gap = 2, under = 2): FillOutcome {
  const sealed = gap > 0 ? dilate(walls, w, h, gap) : walls;
  if (walls[Math.floor(sy) * w + Math.floor(sx)]) return { ok: false, reason: "wall" };
  const region = flood(sealed, w, h, sx, sy);
  if (!region) return { ok: false, reason: sealed[Math.floor(sy) * w + Math.floor(sx)] ? "wall" : "open" };
  let area = 0;
  for (let i = 0; i < region.length; i++) area += region[i];
  if (area < 6) return { ok: false, reason: "tiny" };
  const grown = dilate(region, w, h, gap + under);
  const rings = traceRings(grown, w, h)
    .map((r) => simplifyRing(r, 0.75))
    .filter((r) => r.length >= 3);
  return rings.length ? { ok: true, rings, area } : { ok: false, reason: "tiny" };
}

/** Outlines in pixels to a stroke's flat points and where each ring starts, in world units. */
export function ringsToWorld(rings: readonly Point[][], region: Rect, scale: number): { points: number[]; rings: number[] } {
  const points: number[] = [];
  const starts: number[] = [];
  const r1 = (v: number) => Math.round(v * 10) / 10;
  for (const ring of rings) {
    starts.push(points.length / 2);
    for (const p of ring) points.push(r1(region.x + p.x / scale), r1(region.y + p.y / scale));
  }
  return { points, rings: starts };
}
