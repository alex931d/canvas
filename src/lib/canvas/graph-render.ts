import { contourSegments, derivativeAt, fmtNum, integrate, niceLevels, riemann, solveODE, type F1, type F2 } from "@/lib/math/calculus";
import { compiledVarsOrError, ExprError, formatTick, niceStep, stripLhs, type CompiledVars } from "@/lib/math/expr";
import type { GraphElement, GraphFunction, GraphKind } from "./schema";
import { drawNumberLine, drawPlanePoints, numberLineX } from "./plot-render";
import { drawSurface, type SurfaceFn } from "./surface-render";

/** A graph with a surface in it is drawn in 3D. */
export const is3d = (el: Pick<GraphElement, "fns">) => el.fns.some((f) => f.kind === "surface");

/**
 * Draws a graph element: grid, axes with labels, and each line by its kind:
 * y = f(x) (with a tangent, f′, or a shaded area or Riemann sum), parametric
 * and polar curves, equations in x and y and contour lines, slope fields
 * with solution curves, and vector fields. Slider constants (`params`) feed
 * every expression. Everything is vector, in world units, so it stays crisp
 * when zoomed and exports like the rest of the canvas.
 */

/** The graph's text size, in world units: from its smaller side, or its length for a number line. */
export function graphFont(el: Pick<GraphElement, "w" | "h" | "mode">) {
  if (el.mode === "numberline") return Math.max(10, Math.min(30, Math.min(el.w / 40, el.h / 7)));
  return Math.max(9, Math.min(28, Math.min(el.w, el.h) / 22));
}

export const kindOf = (fn: Pick<GraphFunction, "kind">): GraphKind => fn.kind ?? "y";

/** The variables an expression of this kind is written in, before the sliders. */
export function varsOf(kind: GraphKind): string[] {
  return kind === "y" ? ["x"] : kind === "param" ? ["t"] : kind === "polar" ? ["theta", "t"] : ["x", "y"];
}

/** Compile one of a line's expressions with its variables and the graph's sliders. */
export function compileFn(el: Pick<GraphElement, "params">, fn: GraphFunction, which: "expr" | "expr2" = "expr"): CompiledVars | ExprError {
  const kind = kindOf(fn);
  const src = (which === "expr" ? fn.expr : fn.expr2) ?? "";
  if (!src.trim()) return new ExprError(kind === "param" ? "Type y(t) too." : "Type the second part too.");
  const names = [...varsOf(kind), ...(el.params ?? []).map((p) => p.name)];
  if (kind === "xy" && src.includes("=")) {
    // An equation: plot where the two sides are equal.
    const [lhs, rhs, ...more] = src.split("=");
    if (more.length) return new ExprError("Use one = sign.");
    const l = compiledVarsOrError(lhs, names);
    if (l instanceof ExprError) return l;
    const r = compiledVarsOrError(rhs, names);
    if (r instanceof ExprError) return r;
    return (env) => l(env) - r(env);
  }
  return compiledVarsOrError(src, names);
}

/** A line's expression as a function of x alone (kind "y"), with the sliders' values in. */
export function fnOfX(el: Pick<GraphElement, "params">, fn: GraphFunction): F1 | ExprError {
  const c = compileFn(el, fn);
  if (c instanceof ExprError) return c;
  const env = [0, ...(el.params ?? []).map((p) => p.value)];
  return (x) => {
    env[0] = x;
    try {
      return c(env);
    } catch {
      return NaN;
    }
  };
}

function fnOfXY(el: Pick<GraphElement, "params">, fn: GraphFunction, which: "expr" | "expr2" = "expr"): F2 | ExprError {
  const c = compileFn(el, fn, which);
  if (c instanceof ExprError) return c;
  const env = [0, 0, ...(el.params ?? []).map((p) => p.value)];
  return (x, y) => {
    env[0] = x;
    env[1] = y;
    try {
      return c(env);
    } catch {
      return NaN;
    }
  };
}

function fnOfT(el: Pick<GraphElement, "params">, fn: GraphFunction, which: "expr" | "expr2" = "expr"): F1 | ExprError {
  const c = compileFn(el, fn, which);
  if (c instanceof ExprError) return c;
  const polar = kindOf(fn) === "polar";
  const env = polar ? [0, 0, ...(el.params ?? []).map((p) => p.value)] : [0, ...(el.params ?? []).map((p) => p.value)];
  return (t) => {
    env[0] = t;
    if (polar) env[1] = t;
    try {
      return c(env);
    } catch {
      return NaN;
    }
  };
}

/** The first mistake in a line's expressions, or null. */
export function fnError(el: Pick<GraphElement, "params">, fn: GraphFunction): string | null {
  const a = compileFn(el, fn);
  if (a instanceof ExprError) return a.message;
  if (kindOf(fn) === "param" || kindOf(fn) === "vector") {
    const b = compileFn(el, fn, "expr2");
    if (b instanceof ExprError) return b.message;
  }
  return null;
}

/** The legend's words for a line. */
export function fnLabel(fn: GraphFunction): string {
  const e = stripLhs(fn.expr);
  switch (kindOf(fn)) {
    case "param":
      return `(x, y) = (${e}, ${stripLhs(fn.expr2 ?? "")})`;
    case "polar":
      return `r = ${e}`;
    case "xy":
      return fn.expr.includes("=") ? fn.expr : `${e} = c`;
    case "slope":
      return `dy/dx = ${e}`;
    case "vector":
      return `F = ⟨${e}, ${stripLhs(fn.expr2 ?? "")}⟩`;
    case "surface":
      return `z = ${e}`;
    default:
      return `y = ${e}`;
  }
}

type Ctx = CanvasRenderingContext2D;

const DEFAULT_RANGE = { xMin: -10, xMax: 10, yMin: -6, yMax: 6 };

export function graphRanges(el: GraphElement) {
  const xOk = el.xMax > el.xMin;
  const yOk = el.yMax > el.yMin;
  return {
    xMin: xOk ? el.xMin : DEFAULT_RANGE.xMin,
    xMax: xOk ? el.xMax : DEFAULT_RANGE.xMax,
    yMin: yOk ? el.yMin : DEFAULT_RANGE.yMin,
    yMax: yOk ? el.yMax : DEFAULT_RANGE.yMax,
  };
}

/** Samples of one function across [xMin, xMax], cached per element and density. */
const sampleCache = new WeakMap<GraphElement, Map<string, Float64Array | ExprError>>();

function samples(el: GraphElement, index: number, n: number): Float64Array | ExprError {
  let perEl = sampleCache.get(el);
  if (!perEl) {
    perEl = new Map();
    sampleCache.set(el, perEl);
  }
  const key = `${index}:${n}`;
  const hit = perEl.get(key);
  if (hit) return hit;
  const f = fnOfX(el, el.fns[index]);
  let out: Float64Array | ExprError;
  if (f instanceof ExprError) {
    out = f;
  } else {
    const { xMin, xMax } = graphRanges(el);
    out = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const x = xMin + ((xMax - xMin) * i) / (n - 1);
      out[i] = f(x);
    }
  }
  perEl.set(key, out);
  return out;
}

/** Suggest a y range that shows the functions well (for "Fit"). */
export function fitYRange(el: GraphElement): { yMin: number; yMax: number } | null {
  const values: number[] = [];
  for (let i = 0; i < el.fns.length; i++) {
    if (kindOf(el.fns[i]) !== "y") continue;
    const s = samples(el, i, 400);
    if (s instanceof ExprError) continue;
    for (const v of s) if (Number.isFinite(v)) values.push(v);
  }
  if (values.length === 0) return null;
  values.sort((a, b) => a - b);
  // Ignore the extreme 2 % on each side (asymptotes like tan x).
  let lo = values[Math.floor(values.length * 0.02)];
  let hi = values[Math.ceil(values.length * 0.98) - 1];
  if (hi - lo < 1e-9) {
    lo -= 1;
    hi += 1;
  }
  const pad = (hi - lo) * 0.1;
  const step = niceStep(hi - lo + 2 * pad, 6);
  return { yMin: Math.floor((lo - pad) / step) * step, yMax: Math.ceil((hi + pad) / step) * step };
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

export function drawGraph(ctx: Ctx, el: GraphElement) {
  const { xMin, xMax, yMin, yMax } = graphRanges(el);
  const { x, y, w, h } = el;
  const unit = Math.min(w, h);
  const font = graphFont(el);
  const t = ctx.getTransform();
  const screenScale = Math.hypot(t.a, t.b) || 1;

  // Panel
  roundRect(ctx, x, y, w, h, font * 0.7);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.lineWidth = Math.max(1, unit / 320);
  ctx.strokeStyle = "#d6d1cc";
  ctx.stroke();

  const pad = font * 0.6;
  const plot = { x: x + pad, y: y + pad, w: w - pad * 2, h: h - pad * 2 };
  if (plot.w <= 0 || plot.h <= 0) return;

  if (is3d(el)) {
    // Surfaces: a 3D view of every z = f(x, y), and a legend.
    const fns: SurfaceFn[] = [];
    for (const fn of el.fns) {
      if (kindOf(fn) !== "surface" || fnError(el, fn)) continue;
      fns.push({ f: fnOfXY(el, fn) as F2, color: fn.color, label: fnLabel(fn) });
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(plot.x, plot.y, plot.w, plot.h);
    ctx.clip();
    if (fns.length) drawSurface(ctx, el, fns, font, plot);
    ctx.restore();
    drawLegend(ctx, el, plot, font, []);
    return;
  }
  if (el.mode === "numberline") {
    drawNumberLine(ctx, el, plot, font, xMin, xMax);
    return;
  }
  const px = (vx: number) => plot.x + ((vx - xMin) / (xMax - xMin)) * plot.w;
  const py = (vy: number) => plot.y + ((yMax - vy) / (yMax - yMin)) * plot.h;

  ctx.save();
  ctx.beginPath();
  ctx.rect(plot.x, plot.y, plot.w, plot.h);
  ctx.clip();

  const xStep = niceStep(xMax - xMin, Math.max(2, Math.round(plot.w / (font * 5))));
  const yStep = niceStep(yMax - yMin, Math.max(2, Math.round(plot.h / (font * 3.2))));
  const xTicks: number[] = [];
  for (let v = Math.ceil(xMin / xStep) * xStep; v <= xMax + xStep * 1e-9; v += xStep) xTicks.push(v);
  const yTicks: number[] = [];
  for (let v = Math.ceil(yMin / yStep) * yStep; v <= yMax + yStep * 1e-9; v += yStep) yTicks.push(v);

  // Grid
  if (el.grid) {
    ctx.lineWidth = Math.max(0.5, unit / 700);
    ctx.strokeStyle = "#ebe6e1";
    ctx.beginPath();
    for (const v of xTicks) {
      ctx.moveTo(px(v), plot.y);
      ctx.lineTo(px(v), plot.y + plot.h);
    }
    for (const v of yTicks) {
      ctx.moveTo(plot.x, py(v));
      ctx.lineTo(plot.x + plot.w, py(v));
    }
    ctx.stroke();
  }

  // Axes (where 0 is visible)
  const axisX = yMin <= 0 && yMax >= 0 ? py(0) : null;
  const axisY = xMin <= 0 && xMax >= 0 ? px(0) : null;
  ctx.lineWidth = Math.max(1, unit / 260);
  ctx.strokeStyle = "#4d4b52";
  ctx.beginPath();
  if (axisX !== null) {
    ctx.moveTo(plot.x, axisX);
    ctx.lineTo(plot.x + plot.w, axisX);
  }
  if (axisY !== null) {
    ctx.moveTo(axisY, plot.y);
    ctx.lineTo(axisY, plot.y + plot.h);
  }
  ctx.stroke();

  // Tick labels along the axes, or along the edges when an axis is off view.
  ctx.fillStyle = "#696868";
  ctx.font = `${font * 0.78}px ui-sans-serif, system-ui, sans-serif`;
  const labelY = axisX === null ? plot.y + plot.h - font * 0.25 : Math.min(axisX + font * 0.25, plot.y + plot.h - font);
  ctx.textAlign = "center";
  ctx.textBaseline = axisX === null ? "bottom" : "top";
  for (const v of xTicks) {
    if (Math.abs(v) < xStep * 1e-9 && axisY !== null) continue;
    const X = px(v);
    if (X < plot.x + font || X > plot.x + plot.w - font) continue;
    ctx.fillText(formatTick(v, xStep), X, labelY);
  }
  const labelX = axisY === null ? plot.x + font * 0.3 : Math.max(axisY - font * 0.3, plot.x + font * 1.8);
  ctx.textAlign = axisY === null ? "left" : "right";
  ctx.textBaseline = "middle";
  for (const v of yTicks) {
    if (Math.abs(v) < yStep * 1e-9 && axisX !== null) continue;
    const Y = py(v);
    if (Y < plot.y + font * 0.6 || Y > plot.y + plot.h - font * 0.6) continue;
    ctx.fillText(formatTick(v, yStep), labelX, Y);
  }
  if (axisX !== null && axisY !== null) {
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillText("0", axisY - font * 0.3, axisX + font * 0.25);
  }

  // Lines, by kind
  const n = Math.max(64, Math.min(4096, 2 ** Math.round(Math.log2(Math.max(1, plot.w * screenScale)))));
  const lw = Math.max(1.5, Math.min(6, unit / 150));
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const notes: { text: string; color: string }[] = [];
  const box = { xMin, xMax, yMin, yMax };
  const clampY = (Y: number) => Math.max(plot.y - plot.h * 4, Math.min(plot.y + plot.h * 5, Y));

  /** A path through points, lifting the pen over gaps and jumps. */
  const path = (pts: { x: number; y: number }[], color: string, width = lw, dash: number[] = [], jumps = true) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    let down = false;
    let prev: { x: number; y: number } | null = null;
    const far = Math.max(xMax - xMin, yMax - yMin);
    for (const p of pts) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
        down = false;
        prev = null;
        continue;
      }
      const jump = jumps && prev && Math.hypot(p.x - prev.x, p.y - prev.y) > far * 0.8;
      const X = px(p.x);
      const Y = clampY(py(p.y));
      if (!down || jump) ctx.moveTo(X, Y);
      else ctx.lineTo(X, Y);
      down = true;
      prev = p;
    }
    ctx.stroke();
    ctx.setLineDash([]);
  };

  const arrow = (x0: number, y0: number, x1: number, y1: number, head: number) => {
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    const a = Math.atan2(y1 - y0, x1 - x0);
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - head * Math.cos(a - 0.5), y1 - head * Math.sin(a - 0.5));
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - head * Math.cos(a + 0.5), y1 - head * Math.sin(a + 0.5));
  };

  for (let i = 0; i < el.fns.length; i++) {
    const fn = el.fns[i];
    const kind = kindOf(fn);
    const color = fn.color;
    if (fnError(el, fn)) continue;

    if (kind === "y") {
      const f = fnOfX(el, fn) as F1;
      const s = samples(el, i, n);
      if (s instanceof ExprError) continue;
      // The area first, under the curve.
      if (fn.area && fn.area.b !== fn.area.a) {
        const a = Math.min(fn.area.a, fn.area.b);
        const b = Math.max(fn.area.a, fn.area.b);
        ctx.fillStyle = `${color}2e`;
        ctx.strokeStyle = `${color}aa`;
        ctx.lineWidth = Math.max(1, lw * 0.45);
        if (fn.area.rule === "exact") {
          ctx.beginPath();
          ctx.moveTo(px(a), py(0));
          const steps = 200;
          for (let k = 0; k <= steps; k++) {
            const xv = a + ((b - a) * k) / steps;
            const yv = f(xv);
            ctx.lineTo(px(xv), clampY(py(Number.isFinite(yv) ? yv : 0)));
          }
          ctx.lineTo(px(b), py(0));
          ctx.closePath();
          ctx.fill();
          notes.push({ text: `∫ from ${fmtNum(a)} to ${fmtNum(b)} = ${fmtNum(integrate(f, a, b))}`, color });
        } else {
          const r = riemann(f, a, b, fn.area.n, fn.area.rule);
          for (const p of r.pieces) {
            if (!Number.isFinite(p.y0) || !Number.isFinite(p.y1)) continue;
            ctx.beginPath();
            ctx.moveTo(px(p.x0), py(0));
            ctx.lineTo(px(p.x0), clampY(py(p.y0)));
            ctx.lineTo(px(p.x1), clampY(py(p.y1)));
            ctx.lineTo(px(p.x1), py(0));
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
          const name = { left: "Left", right: "Right", mid: "Midpoint", trap: "Trapezoid" }[fn.area.rule];
          notes.push({ text: `${name} sum, n = ${fn.area.n}: ${fmtNum(r.sum)} (exact ${fmtNum(integrate(f, a, b))})`, color });
        }
      }
      // The curve.
      const pts: { x: number; y: number }[] = [];
      for (let k = 0; k < n; k++) pts.push({ x: xMin + ((xMax - xMin) * k) / (n - 1), y: s[k] });
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.beginPath();
      let down = false;
      let prev = NaN;
      const span = yMax - yMin;
      for (let k = 0; k < n; k++) {
        const v = s[k];
        if (!Number.isFinite(v)) {
          down = false;
          prev = NaN;
          continue;
        }
        // A jump from far above to far below (or back) is an asymptote: lift the pen.
        const jump = Number.isFinite(prev) && ((prev > yMax + span && v < yMin - span) || (prev < yMin - span && v > yMax + span));
        const X = px(pts[k].x);
        const Y = clampY(py(v));
        if (!down || jump) ctx.moveTo(X, Y);
        else ctx.lineTo(X, Y);
        down = true;
        prev = v;
      }
      ctx.stroke();
      // f′, dashed.
      if (fn.derivative) {
        const m = Math.min(n, 1024);
        const d: { x: number; y: number }[] = [];
        for (let k = 0; k < m; k++) {
          const xv = xMin + ((xMax - xMin) * k) / (m - 1);
          d.push({ x: xv, y: derivativeAt(f, xv, xMax - xMin) });
        }
        path(d, color, lw * 0.8, [lw * 3, lw * 2.2]);
        notes.push({ text: `y = (${stripLhs(fn.expr)})′, dashed`, color });
      }
      // The tangent at x₀.
      if (fn.tangent !== null && fn.tangent !== undefined && Number.isFinite(fn.tangent)) {
        const x0 = fn.tangent;
        const y0 = f(x0);
        const m = derivativeAt(f, x0, xMax - xMin);
        if (Number.isFinite(y0) && Number.isFinite(m)) {
          path(
            [
              { x: xMin, y: y0 + m * (xMin - x0) },
              { x: xMax, y: y0 + m * (xMax - x0) },
            ],
            "#18181b",
            lw * 0.7,
            [lw * 2, lw * 1.5],
            false,
          );
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(px(x0), py(y0), lw * 1.7, 0, Math.PI * 2);
          ctx.fill();
          notes.push({ text: `At x = ${fmtNum(x0)}: y = ${fmtNum(y0)}, slope ${fmtNum(m)}`, color });
        } else notes.push({ text: `No tangent at x = ${fmtNum(x0)}`, color });
      }
    } else if (kind === "param" || kind === "polar") {
      const fx = fnOfT(el, fn);
      const fy = kind === "param" ? fnOfT(el, fn, "expr2") : null;
      if (fx instanceof ExprError || fy instanceof ExprError) continue;
      const t0 = fn.tMin ?? 0;
      const t1 = fn.tMax ?? 2 * Math.PI;
      const m = 1500;
      const pts: { x: number; y: number }[] = [];
      for (let k = 0; k <= m; k++) {
        const t = t0 + ((t1 - t0) * k) / m;
        if (kind === "param") pts.push({ x: fx(t), y: fy!(t) });
        else {
          const r = fx(t);
          pts.push({ x: r * Math.cos(t), y: r * Math.sin(t) });
        }
      }
      path(pts, color);
    } else if (kind === "xy") {
      const f = fnOfXY(el, fn) as F2;
      const cols = Math.max(40, Math.min(160, Math.round((plot.w * screenScale) / 6)));
      const rows = Math.max(30, Math.round((cols * plot.h) / plot.w));
      const values = new Float64Array((cols + 1) * (rows + 1));
      for (let j = 0; j <= rows; j++)
        for (let k = 0; k <= cols; k++) values[j * (cols + 1) + k] = f(xMin + ((xMax - xMin) * k) / cols, yMin + ((yMax - yMin) * j) / rows);
      let levels: number[];
      if (fn.expr.includes("=")) levels = [0];
      else {
        const sorted = Array.from(values).filter(Number.isFinite).sort((a, b) => a - b);
        levels = sorted.length ? niceLevels(sorted[Math.floor(sorted.length * 0.03)], sorted[Math.ceil(sorted.length * 0.97) - 1], 9) : [];
        if (levels.length) notes.push({ text: `Levels ${fmtNum(levels[0])} to ${fmtNum(levels.at(-1)!)}, every ${fmtNum(levels[1] - levels[0] || 0)}`, color });
      }
      ctx.strokeStyle = color;
      levels.forEach((level, li) => {
        ctx.lineWidth = levels.length === 1 ? lw : Math.max(1, lw * (0.45 + (0.5 * li) / Math.max(1, levels.length - 1)));
        ctx.beginPath();
        for (const [a, b] of contourSegments(values, cols, rows, box, level)) {
          ctx.moveTo(px(a.x), py(a.y));
          ctx.lineTo(px(b.x), py(b.y));
        }
        ctx.stroke();
      });
    } else if (kind === "slope") {
      const f = fnOfXY(el, fn) as F2;
      const cols = Math.max(8, Math.min(26, Math.round(plot.w / (font * 2.2))));
      const rows = Math.max(6, Math.round((cols * plot.h) / plot.w));
      const cw = plot.w / cols;
      const chh = plot.h / rows;
      const half = Math.min(cw, chh) * 0.36;
      ctx.strokeStyle = `${color}99`;
      ctx.lineWidth = Math.max(1, lw * 0.5);
      ctx.beginPath();
      for (let j = 0; j < rows; j++)
        for (let k = 0; k < cols; k++) {
          const X = plot.x + (k + 0.5) * cw;
          const Y = plot.y + (j + 0.5) * chh;
          const xv = xMin + ((X - plot.x) / plot.w) * (xMax - xMin);
          const yv = yMax - ((Y - plot.y) / plot.h) * (yMax - yMin);
          const m = f(xv, yv);
          if (!Number.isFinite(m)) continue;
          // The slope on screen: dy/dx scaled by the window's aspect.
          const a = Math.atan2(-m * (plot.h / (yMax - yMin)), plot.w / (xMax - xMin));
          ctx.moveTo(X - half * Math.cos(a), Y - half * Math.sin(a));
          ctx.lineTo(X + half * Math.cos(a), Y + half * Math.sin(a));
        }
      ctx.stroke();
      for (const seed of fn.seeds ?? []) {
        path(solveODE(f, seed.x, seed.y, box), color, lw);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(px(seed.x), py(seed.y), lw * 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      if (!fn.seeds?.length) notes.push({ text: "Click the graph (when editing) to draw a solution", color });
    } else if (kind === "vector") {
      const P = fnOfXY(el, fn) as F2;
      const Q = fnOfXY(el, fn, "expr2") as F2;
      const cols = Math.max(6, Math.min(22, Math.round(plot.w / (font * 2.6))));
      const rows = Math.max(5, Math.round((cols * plot.h) / plot.w));
      const cw = plot.w / cols;
      const chh = plot.h / rows;
      const vs: { X: number; Y: number; u: number; v: number; len: number }[] = [];
      let most = 0;
      for (let j = 0; j < rows; j++)
        for (let k = 0; k < cols; k++) {
          const X = plot.x + (k + 0.5) * cw;
          const Y = plot.y + (j + 0.5) * chh;
          const xv = xMin + ((X - plot.x) / plot.w) * (xMax - xMin);
          const yv = yMax - ((Y - plot.y) / plot.h) * (yMax - yMin);
          const u = P(xv, yv);
          const v = Q(xv, yv);
          if (!Number.isFinite(u) || !Number.isFinite(v)) continue;
          const len = Math.hypot(u, v);
          most = Math.max(most, len);
          vs.push({ X, Y, u, v, len });
        }
      const cell = Math.min(cw, chh) * 0.85;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, lw * 0.55);
      ctx.beginPath();
      for (const a of vs) {
        if (a.len === 0) continue;
        // Longer for stronger, but never past the cell.
        const s = (cell * (0.35 + 0.65 * (a.len / (most || 1)))) / a.len;
        const dx = a.u * s;
        const dy = -a.v * s;
        arrow(a.X - dx / 2, a.Y - dy / 2, a.X + dx / 2, a.Y + dy / 2, Math.max(3, cell * 0.22));
      }
      ctx.stroke();
      if (most) notes.push({ text: `Strongest |F| ≈ ${fmtNum(most)}`, color });
    }
  }
  notes.push(...drawPlanePoints(ctx, el, px, py, font, lw));
  ctx.restore();

  drawLegend(ctx, el, plot, font, notes);
}

function drawLegend(ctx: Ctx, el: GraphElement, plot: { x: number; y: number; w: number; h: number }, font: number, notes: { text: string; color: string }[]) {
  ctx.font = `600 ${font * 0.82}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const lineH = font * 1.25;
  type Row = { text: string; color: string; swatch: boolean; error?: boolean; small?: boolean };
  const rows: Row[] = [];
  el.fns.forEach((fn) => {
    const error = fnError(el, fn);
    rows.push(error ? { text: `Can't plot ${fnLabel(fn)}`, color: "#c94736", swatch: true, error: true } : { text: fnLabel(fn), color: fn.color, swatch: true });
  });
  for (const note of notes) rows.push({ text: note.text, color: note.color, swatch: false, small: true });
  for (const p of el.params ?? []) rows.push({ text: `${p.name} = ${fmtNum(p.value)}`, color: "#4d4b52", swatch: false, small: true });
  const widthOf = (r: Row) => {
    ctx.font = r.small ? `${font * 0.74}px ui-sans-serif, system-ui, sans-serif` : `600 ${font * 0.82}px ui-sans-serif, system-ui, sans-serif`;
    return ctx.measureText(r.text).width;
  };
  const maxW = Math.min(plot.w - font * 2, Math.max(...rows.map(widthOf)) + font * 2.2);
  const boxH = lineH * rows.length + font * 0.4;
  if (maxW > font * 3 && boxH < plot.h * 0.85) {
    roundRect(ctx, plot.x + font * 0.4, plot.y + font * 0.4, maxW, boxH, font * 0.35);
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.fill();
    rows.forEach((row, i) => {
      const cy = plot.y + font * 0.6 + lineH * (i + 0.5);
      if (row.swatch) {
        ctx.strokeStyle = row.color;
        ctx.lineWidth = Math.max(1.5, font / 6);
        ctx.beginPath();
        ctx.moveTo(plot.x + font * 0.8, cy);
        ctx.lineTo(plot.x + font * 1.6, cy);
        ctx.stroke();
      }
      ctx.font = row.small ? `${font * 0.74}px ui-sans-serif, system-ui, sans-serif` : `600 ${font * 0.82}px ui-sans-serif, system-ui, sans-serif`;
      ctx.fillStyle = row.error ? "#c94736" : row.small ? "#4d4b52" : "#201f24";
      ctx.save();
      ctx.beginPath();
      ctx.rect(plot.x, plot.y, maxW, plot.h);
      ctx.clip();
      ctx.fillText(row.text, plot.x + font * (row.swatch ? 1.9 : 1.9), cy);
      ctx.restore();
    });
  }
}

/** The graph's x and y at a point on the element (world units), for clicks in the editor. */
export function graphPointAt(el: GraphElement, wx: number, wy: number): { x: number; y: number } | null {
  const { xMin, xMax, yMin, yMax } = graphRanges(el);
  const font = graphFont(el);
  const pad = font * 0.6;
  const plot = { x: el.x + pad, y: el.y + pad, w: el.w - pad * 2, h: el.h - pad * 2 };
  if (wx < plot.x || wx > plot.x + plot.w || wy < plot.y || wy > plot.y + plot.h) return null;
  if (el.mode === "numberline") return { x: numberLineX(el, plot, font, xMin, xMax, wx), y: 0 };
  return { x: xMin + ((wx - plot.x) / plot.w) * (xMax - xMin), y: yMax - ((wy - plot.y) / plot.h) * (yMax - yMin) };
}
