/*
 * Numbers for the graphs' calculus: slopes, areas and Riemann sums,
 * solution curves of dy/dx = f(x, y), and contour lines of f(x, y). All
 * numeric (the graph shows them; it doesn't do algebra).
 */

export type F1 = (x: number) => number;
export type F2 = (x: number, y: number) => number;
export type Pt = { x: number; y: number };

const finite = (v: number) => Number.isFinite(v);

/** f′(x), by central differences with Richardson extrapolation; NaN where it doesn't exist. */
export function derivativeAt(f: F1, x: number, scale = 1): number {
  const h = 1e-3 * Math.max(1, Math.abs(x), scale * 1e-2);
  const d = (k: number) => (f(x + k) - f(x - k)) / (2 * k);
  const d1 = d(h);
  const d2 = d(h / 2);
  const r = (4 * d2 - d1) / 3;
  if (!finite(r)) return NaN;
  // A corner or a jump: the one-sided slopes disagree.
  const left = (f(x) - f(x - h / 8)) / (h / 8);
  const right = (f(x + h / 8) - f(x)) / (h / 8);
  if (!finite(left) || !finite(right)) return NaN;
  if (Math.abs(left - right) > 1e-2 * Math.max(1, Math.abs(r)) + 1e-3) return NaN;
  return r;
}

/** ∫ₐᵇ f by composite Simpson's rule (n even). NaN if f isn't finite somewhere on the way. */
export function integrate(f: F1, a: number, b: number, n = 2000): number {
  if (a === b) return 0;
  const m = n % 2 ? n + 1 : n;
  const h = (b - a) / m;
  let s = f(a) + f(b);
  for (let i = 1; i < m; i++) s += (i % 2 ? 4 : 2) * f(a + i * h);
  const v = (s * h) / 3;
  return finite(v) ? v : NaN;
}

export type RiemannRule = "left" | "right" | "mid" | "trap";

/** A Riemann sum's pieces (rectangles, or trapezoids for "trap") and their total. */
export function riemann(f: F1, a: number, b: number, n: number, rule: RiemannRule) {
  const w = (b - a) / n;
  const pieces: { x0: number; x1: number; y0: number; y1: number }[] = [];
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const x0 = a + i * w;
    const x1 = x0 + w;
    if (rule === "trap") {
      const y0 = f(x0);
      const y1 = f(x1);
      pieces.push({ x0, x1, y0, y1 });
      sum += ((y0 + y1) / 2) * w;
    } else {
      const at = rule === "left" ? x0 : rule === "right" ? x1 : (x0 + x1) / 2;
      const y = f(at);
      pieces.push({ x0, x1, y0: y, y1: y });
      sum += y * w;
    }
  }
  return { pieces, sum: finite(sum) ? sum : NaN };
}

/**
 * The solution of dy/dx = f(x, y) through (x0, y0), both ways, by RK4 with
 * a step fitted to the window; stops where it leaves the box (with some room)
 * or blows up.
 */
export function solveODE(f: F2, x0: number, y0: number, box: { xMin: number; xMax: number; yMin: number; yMax: number }): Pt[] {
  const span = box.xMax - box.xMin;
  const ySpan = box.yMax - box.yMin;
  const h = span / 600;
  const run = (dir: 1 | -1) => {
    const out: Pt[] = [];
    let x = x0;
    let y = y0;
    for (let i = 0; i < 1600; i++) {
      const k1 = f(x, y);
      const k2 = f(x + (dir * h) / 2, y + (dir * h * k1) / 2);
      const k3 = f(x + (dir * h) / 2, y + (dir * h * k2) / 2);
      const k4 = f(x + dir * h, y + dir * h * k3);
      const ny = y + ((dir * h) / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
      x += dir * h;
      y = ny;
      if (!finite(y) || x < box.xMin - span * 0.05 || x > box.xMax + span * 0.05 || y < box.yMin - ySpan * 2 || y > box.yMax + ySpan * 2) break;
      out.push({ x, y });
    }
    return out;
  };
  const back = run(-1).reverse();
  return [...back, { x: x0, y: y0 }, ...run(1)];
}

/** About `count` round contour levels between lo and hi. */
export function niceLevels(lo: number, hi: number, count = 8): number[] {
  if (!finite(lo) || !finite(hi) || hi <= lo) return [];
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3.5 ? 2 : norm < 7.5 ? 5 : 10) * mag;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}

/**
 * Where f(x, y) = level, as line segments, by marching squares over an
 * nx × ny grid of samples (`values[j * (nx + 1) + i]` at grid corner i, j).
 */
export function contourSegments(
  values: Float64Array,
  nx: number,
  ny: number,
  box: { xMin: number; xMax: number; yMin: number; yMax: number },
  level: number,
): [Pt, Pt][] {
  const out: [Pt, Pt][] = [];
  const dx = (box.xMax - box.xMin) / nx;
  const dy = (box.yMax - box.yMin) / ny;
  const at = (i: number, j: number) => values[j * (nx + 1) + i] - level;
  const lerp = (a: number, b: number) => (a === b ? 0.5 : a / (a - b));
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const v0 = at(i, j);
      const v1 = at(i + 1, j);
      const v2 = at(i + 1, j + 1);
      const v3 = at(i, j + 1);
      if (!finite(v0) || !finite(v1) || !finite(v2) || !finite(v3)) continue;
      const x = box.xMin + i * dx;
      const y = box.yMin + j * dy;
      // Edges: bottom (0-1), right (1-2), top (3-2), left (0-3).
      const e = [
        v0 > 0 !== v1 > 0 ? { x: x + lerp(v0, v1) * dx, y } : null,
        v1 > 0 !== v2 > 0 ? { x: x + dx, y: y + lerp(v1, v2) * dy } : null,
        v3 > 0 !== v2 > 0 ? { x: x + lerp(v3, v2) * dx, y: y + dy } : null,
        v0 > 0 !== v3 > 0 ? { x, y: y + lerp(v0, v3) * dy } : null,
      ];
      const hit = e.filter((p): p is Pt => !!p);
      if (hit.length === 2) out.push([hit[0], hit[1]]);
      else if (hit.length === 4) {
        // A saddle: pair the edges by the centre's sign.
        const c = (v0 + v1 + v2 + v3) / 4;
        if (c > 0 === v0 > 0) out.push([e[0]!, e[1]!], [e[2]!, e[3]!]);
        else out.push([e[0]!, e[3]!], [e[1]!, e[2]!]);
      }
    }
  }
  return out;
}

/** Round a value for a label: 4 significant figures, no float noise, a real minus sign. */
export function fmtNum(v: number): string {
  if (!finite(v)) return "undefined";
  if (Math.abs(v) < 1e-10) return "0";
  const s = Math.abs(v) >= 1e5 || Math.abs(v) < 1e-3 ? v.toExponential(3) : String(Number(v.toPrecision(4)));
  return s.replace("-", "−");
}
