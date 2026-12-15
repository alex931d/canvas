import { quantityOf, runTimeUnit, type Run } from "./physics";

/*
 * A physics lab's motion graph: one quantity against time, the whole run
 * faint and the part played so far in colour, with a dot at "now". Drawn
 * with the 2D canvas, so it's the same on the board, in exports and in the
 * lab's editor.
 */

type Rect = { x: number; y: number; w: number; h: number };

export const LAB_INK = "#1f2a2e";
export const LAB_MUTED = "#6b6a72";
export const LAB_LINE = "#277c78";

/** Tidy steps for an axis: 1, 2 or 5 × 10ⁿ. */
function niceStep(span: number, count: number) {
  const raw = span / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw || 1));
  const n = raw / mag;
  return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * mag;
}

const fmt = (v: number) => {
  const a = Math.abs(v);
  const s = a >= 100 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : a >= 1 ? v.toFixed(2) : v.toFixed(3);
  return String(Number(s)).replace("-", "−");
};

/** One channel at time t, between its two nearest samples (cheaper than sampleAt's every channel). */
function valueAt(ts: number[], values: number[], time: number) {
  const at = Math.min(Math.max(time, ts[0]), ts[ts.length - 1]);
  let lo = 0;
  let hi = ts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ts[mid] <= at) lo = mid;
    else hi = mid;
  }
  const span = ts[hi] - ts[lo];
  const k = span > 0 ? (at - ts[lo]) / span : 0;
  return values[lo] + (values[hi] - values[lo]) * k;
}

export function drawLabGraph(ctx: CanvasRenderingContext2D, run: Run, key: string, time: number, r: Rect, opts: { scale?: number } = {}) {
  const s = opts.scale ?? Math.max(0.6, Math.min(2.2, r.h / 220));
  const q = quantityOf(run, key);
  const values = run.ch[q.key] ?? [];
  const ts = run.t;
  if (!values.length || !ts.length) return;
  // A custom experiment's body has no values before it's made or after it's removed.
  const finite = values.filter(Number.isFinite);
  let lo = finite.length ? Math.min(...finite) : 0;
  let hi = finite.length ? Math.max(...finite) : 1;
  if (hi - lo < 1e-9) {
    const pad = Math.max(1e-3, Math.abs(hi) * 0.1 || 1);
    lo -= pad;
    hi += pad;
  }
  // Something nearly steady (a total energy that's kept) draws flat, not as its rounding wobble magnified.
  const least = Math.max(Math.abs(hi), Math.abs(lo)) * 0.04;
  if (hi - lo < least) {
    const mid = (hi + lo) / 2;
    lo = mid - least / 2;
    hi = mid + least / 2;
  }
  const padV = (hi - lo) * 0.08;
  lo -= padV;
  hi += padV;
  const t1 = Math.max(run.duration, 1e-6);

  ctx.save();
  const font = (size: number, weight = 500) => `${weight} ${size * s}px "Public Sans", ui-sans-serif, system-ui, sans-serif`;
  ctx.font = font(12, 600);
  ctx.fillStyle = LAB_INK;
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  const title = q.unit ? `${q.label} (${q.unit})` : q.label;
  ctx.fillText(title, r.x + 4 * s, r.y + 2 * s);

  const left = r.x + 44 * s;
  const top = r.y + 24 * s;
  const right = r.x + r.w - 8 * s;
  const bottom = r.y + r.h - 22 * s;
  if (right - left < 20 || bottom - top < 20) {
    ctx.restore();
    return;
  }
  const X = (t: number) => left + ((t - ts[0]) / (t1 - ts[0] || 1)) * (right - left);
  const Y = (v: number) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);

  // Grid and axes labels.
  ctx.lineWidth = 1 * s;
  ctx.font = font(10);
  ctx.fillStyle = LAB_MUTED;
  const yStep = niceStep(hi - lo, Math.max(2, Math.round((bottom - top) / (34 * s))));
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let v = Math.ceil(lo / yStep) * yStep; v <= hi; v += yStep) {
    const y = Y(v);
    ctx.strokeStyle = Math.abs(v) < yStep / 1e6 ? "#b9b5ab" : "#e6e3dc";
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
    ctx.fillText(fmt(Math.abs(v) < yStep / 1e6 ? 0 : v), left - 5 * s, y);
  }
  const tStep = niceStep(t1, Math.max(2, Math.round((right - left) / (60 * s))));
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (let t = 0; t <= t1 + 1e-9; t += tStep) {
    const x = X(t);
    ctx.strokeStyle = "#ece9e2";
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.stroke();
    ctx.fillText(fmt(t), x, bottom + 4 * s);
  }
  ctx.textAlign = "right";
  ctx.fillText(`t (${runTimeUnit(run)})`, right, r.y + 2 * s);

  // Events, as dashed lines.
  ctx.setLineDash([4 * s, 4 * s]);
  ctx.strokeStyle = "#c9502f";
  for (const e of run.events) {
    const x = X(e.t);
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // The whole run, faint; then up to now, in colour.
  const path = (until: number) => {
    ctx.beginPath();
    let started = false;
    const stride = Math.max(1, Math.floor(ts.length / Math.max(60, right - left)));
    for (let i = 0; i < ts.length; i += stride) {
      if (ts[i] > until) break;
      if (!Number.isFinite(values[i])) {
        started = false;
        continue;
      }
      const x = X(ts[i]);
      const y = Y(values[i]);
      if (!started) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      started = true;
    }
    if (until >= ts[0]) {
      const now = valueAt(ts, values, Math.min(until, t1));
      if (started && Number.isFinite(now)) ctx.lineTo(X(Math.min(until, t1)), Y(now));
    }
  };
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = "#d4d0c6";
  ctx.lineWidth = 1.5 * s;
  path(Infinity);
  ctx.stroke();
  ctx.strokeStyle = LAB_LINE;
  ctx.lineWidth = 2.4 * s;
  path(time);
  ctx.stroke();

  // Now: a dot and its value.
  const now = valueAt(ts, values, time);
  if (!Number.isFinite(now)) {
    ctx.restore();
    return;
  }
  const nx = X(Math.min(time, t1));
  const ny = Y(now);
  ctx.fillStyle = LAB_LINE;
  ctx.beginPath();
  ctx.arc(nx, ny, 4 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = font(11, 600);
  ctx.fillStyle = LAB_INK;
  ctx.textBaseline = "bottom";
  ctx.textAlign = nx > (left + right) / 2 ? "right" : "left";
  ctx.fillText(fmt(now), nx + (nx > (left + right) / 2 ? -7 : 7) * s, ny - 4 * s);
  ctx.restore();
}
