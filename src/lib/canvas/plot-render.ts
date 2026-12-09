import { fmtNum } from "@/lib/math/calculus";
import { formatTick, niceStep } from "@/lib/math/expr";
import type { GraphElement, GraphInterval, GraphPoint } from "./schema";

/*
 * Points on a coordinate plane (labelled, joined into a path or a polygon
 * with its perimeter and area), and number lines with points and shaded
 * intervals. Intervals can be typed as inequalities: "-2 < x <= 3",
 * "x >= 1", "x < 0 or x > 4".
 */

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Box = { x: number; y: number; w: number; h: number };

const num = (v: number) => fmtNum(Number(v.toPrecision(6)));

/** "A (2, 3)", or "(2, 3)" without a label; a number line's points are just "A = 2". */
export function pointText(p: GraphPoint, line: boolean) {
  if (line) return p.label ? `${p.label} = ${num(p.x)}` : num(p.x);
  const at = `(${num(p.x)}, ${num(p.y)})`;
  // A label that is just the coordinates (like "(3, 16)") isn't said twice.
  if (p.label && p.label.replace(/\s+/g, "") === at.replace(/\s+/g, "")) return at;
  return `${p.label ? `${p.label} ` : ""}${at}`;
}

/** The path's length, and for a polygon its perimeter and (shoelace) area. */
export function measurePoints(points: GraphPoint[], join: "path" | "polygon") {
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  if (join === "path" || points.length < 3) return { length, area: null as number | null };
  const last = points[points.length - 1];
  length += Math.hypot(points[0].x - last.x, points[0].y - last.y);
  let a = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    a += p.x * q.y - q.x * p.y;
  });
  return { length, area: Math.abs(a) / 2 };
}

/** Points, and the lines joining them, on a coordinate plane. Returns notes for the legend. */
export function drawPlanePoints(
  ctx: Ctx,
  el: GraphElement,
  px: (v: number) => number,
  py: (v: number) => number,
  font: number,
  lw: number,
): { text: string; color: string }[] {
  const pts = el.points ?? [];
  const notes: { text: string; color: string }[] = [];
  if (!pts.length) return notes;
  const color = pts[0].color;
  if (el.join && pts.length > 1) {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(px(p.x), py(p.y)) : ctx.moveTo(px(p.x), py(p.y))));
    if (el.join === "polygon") {
      ctx.closePath();
      ctx.fillStyle = `${color}22`;
      ctx.fill();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.setLineDash([]);
    ctx.stroke();
    const m = measurePoints(pts, el.join);
    notes.push({
      text: m.area === null ? `Length ${num(m.length)}` : `Perimeter ${num(m.length)}, area ${num(m.area)}`,
      color,
    });
  }
  ctx.font = `600 ${font * 0.74}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  for (const p of pts) {
    const X = px(p.x);
    const Y = py(p.y);
    ctx.beginPath();
    ctx.arc(X, Y, lw * 1.9, 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(1, lw * 0.5);
    ctx.stroke();
    const t = pointText(p, false);
    // A pale backing keeps the label readable over the grid.
    const w = ctx.measureText(t).width;
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.fillRect(X + lw * 2, Y - lw * 2 - font * 0.82, w + 4, font * 0.82);
    ctx.fillStyle = "#201f24";
    ctx.fillText(t, X + lw * 2 + 2, Y - lw * 2);
  }
  return notes;
}

// ------------------------------------------------------------ intervals

const LE = /^(<=|≤|=<)$/;

/** "[−2, 3)" */
export function intervalNotation(iv: GraphInterval) {
  const a = iv.a === null ? "(−∞" : `${iv.aOpen ? "(" : "["}${num(iv.a)}`;
  const b = iv.b === null ? "∞)" : `${num(iv.b)}${iv.bOpen ? ")" : "]"}`;
  return `${a}, ${b}`;
}

/** "−2 ≤ x < 3" */
export function inequalityText(iv: GraphInterval) {
  if (iv.a === null && iv.b === null) return "all x";
  if (iv.a !== null && iv.b !== null && iv.a === iv.b) return `x = ${num(iv.a)}`;
  if (iv.a === null) return `x ${iv.bOpen ? "<" : "≤"} ${num(iv.b!)}`;
  if (iv.b === null) return `x ${iv.aOpen ? ">" : "≥"} ${num(iv.a)}`;
  return `${num(iv.a)} ${iv.aOpen ? "<" : "≤"} x ${iv.bOpen ? "<" : "≤"} ${num(iv.b)}`;
}

/**
 * Reads inequalities in x: "x > 2", "3 >= x", "-1 <= x < 4", "x = 5", and
 * several joined with "or" (or commas). Returns intervals, or what's wrong.
 */
export function parseInequality(text: string, color: string): GraphInterval[] | { error: string } {
  const parts = text
    .replace(/−/g, "-")
    .split(/\s*(?:\bor\b|∪|,|;)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!parts.length) return { error: "Type an inequality in x, like -2 < x <= 3." };
  const out: GraphInterval[] = [];
  const NUM = "(-?\\d+(?:\\.\\d+)?(?:/\\d+)?|-?(?:\\d+(?:\\.\\d+)?)?(?:pi|π))";
  const OP = "(<=|>=|≤|≥|=<|=>|<|>|=)";
  const val = (s: string) => {
    const t = s.replace(/π/g, "pi");
    if (/pi$/.test(t)) return (t === "pi" ? 1 : t === "-pi" ? -1 : Number(t.slice(0, -2))) * Math.PI;
    if (t.includes("/")) {
      const [a, b] = t.split("/").map(Number);
      return a / b;
    }
    return Number(t);
  };
  for (const part of parts) {
    const s = part.replace(/\s+/g, "");
    let m = new RegExp(`^${NUM}${OP}x${OP}${NUM}$`).exec(s);
    if (m) {
      let a = val(m[1]);
      let b = val(m[4]);
      let o1 = m[2];
      let o2 = m[3];
      const down = /^(>|>=|≥|=>)$/.test(o1);
      if (down !== /^(>|>=|≥|=>)$/.test(o2)) return { error: `“${part}”: both signs should point the same way.` };
      if (down) {
        [a, b] = [b, a];
        [o1, o2] = [o2.replace(">", "<").replace("≥", "≤").replace("=>", "<="), o1.replace(">", "<").replace("≥", "≤").replace("=>", "<=")];
      }
      if (!(a <= b)) return { error: `“${part}” has no x in it: the left end is bigger.` };
      out.push({ a, b, aOpen: !LE.test(o1), bOpen: !LE.test(o2), color });
      continue;
    }
    m = new RegExp(`^x${OP}${NUM}$`).exec(s) ?? null;
    let flipped = false;
    if (!m) {
      const r = new RegExp(`^${NUM}${OP}x$`).exec(s);
      if (r) {
        m = [r[0], r[2], r[1]] as unknown as RegExpExecArray;
        flipped = true;
      }
    }
    if (m) {
      let op = m[1];
      const v = val(m[2]);
      if (flipped) op = op.replace(/[<>]/, (c) => (c === "<" ? ">" : "<")).replace("≤", "#").replace("≥", "≤").replace("#", "≥");
      if (op === "=") out.push({ a: v, b: v, aOpen: false, bOpen: false, color });
      else if (/^(<|<=|≤|=<)$/.test(op)) out.push({ a: null, b: v, aOpen: true, bOpen: !LE.test(op), color });
      else out.push({ a: v, b: null, aOpen: !/^(>=|≥|=>)$/.test(op), bOpen: true, color });
      continue;
    }
    return { error: `Can't read “${part}”. Write it like x > 2, -1 <= x < 4, or x < 0 or x > 3.` };
  }
  if (out.some((iv) => [iv.a, iv.b].some((v) => v !== null && !Number.isFinite(v)))) return { error: "Use numbers you can write down." };
  return out;
}

// ------------------------------------------------------------ number lines

export function drawNumberLine(ctx: Ctx, el: GraphElement, plot: Box, font: number, xMin: number, xMax: number) {
  const unit = Math.min(el.w, el.h * 3);
  const lw = Math.max(1.5, Math.min(6, unit / 150));
  const intervals = el.intervals ?? [];
  const points = el.points ?? [];
  // Intervals that don't overlap share a lane above the line.
  const laneOf: number[] = [];
  const ends: number[] = [];
  intervals.forEach((iv, i) => {
    const a = iv.a ?? -Infinity;
    const k = ends.findIndex((e) => e < a);
    const lane = k < 0 ? ends.length : k;
    ends[lane] = iv.b ?? Infinity;
    laneOf[i] = lane;
  });
  // The line sits low enough to leave room for them.
  const lanes = ends.length;
  const lane = font * 1.15;
  const below = font * (points.some((p) => p.label) ? 2.8 : 2) + intervals.length * font * 1.05;
  const axisY = Math.max(plot.y + font, Math.min(plot.y + plot.h - below, plot.y + font * 0.9 + lanes * lane + font * 0.6));
  const px = (v: number) => plot.x + font + ((v - xMin) / (xMax - xMin)) * (plot.w - font * 2);
  const left = px(xMin) - font * 0.6;
  const right = px(xMax) + font * 0.6;

  ctx.save();
  // The line, with an arrow each way.
  ctx.strokeStyle = "#4d4b52";
  ctx.fillStyle = "#4d4b52";
  ctx.lineWidth = Math.max(1.2, lw * 0.6);
  ctx.beginPath();
  ctx.moveTo(left, axisY);
  ctx.lineTo(right, axisY);
  ctx.stroke();
  for (const [tip, dir] of [
    [left, -1],
    [right, 1],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(tip + dir * font * 0.3, axisY);
    ctx.lineTo(tip - dir * font * 0.3, axisY - font * 0.3);
    ctx.lineTo(tip - dir * font * 0.3, axisY + font * 0.3);
    ctx.closePath();
    ctx.fill();
  }
  // Ticks and numbers.
  const step = niceStep(xMax - xMin, Math.max(2, Math.round((plot.w - font * 2) / (font * 4.2))));
  const minor = step / (Math.abs(step / 10 ** Math.floor(Math.log10(step)) - 2) < 1e-9 ? 4 : 5);
  ctx.lineWidth = Math.max(1, lw * 0.45);
  ctx.beginPath();
  for (let v = Math.ceil(xMin / minor) * minor; v <= xMax + minor * 1e-9; v += minor) {
    const major = Math.abs(v / step - Math.round(v / step)) < 1e-6;
    const X = px(v);
    ctx.moveTo(X, axisY - font * (major ? 0.38 : 0.2));
    ctx.lineTo(X, axisY + font * (major ? 0.38 : 0.2));
  }
  ctx.stroke();
  ctx.font = `${font * 0.8}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#4d4b52";
  for (let v = Math.ceil(xMin / step) * step; v <= xMax + step * 1e-9; v += step) ctx.fillText(formatTick(v, step), px(v), axisY + font * 0.55);

  // Intervals, one lane each above the line.
  const dot = (X: number, Y: number, open: boolean, color: string) => {
    ctx.beginPath();
    ctx.arc(X, Y, font * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = open ? "#ffffff" : color;
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, lw * 0.6);
    ctx.stroke();
  };
  intervals.forEach((iv, i) => {
    const Y = axisY - font * 0.9 - laneOf[i] * lane;
    const a = iv.a === null ? left : px(Math.max(xMin, Math.min(xMax, iv.a)));
    const b = iv.b === null ? right : px(Math.max(xMin, Math.min(xMax, iv.b)));
    ctx.strokeStyle = iv.color;
    ctx.fillStyle = iv.color;
    ctx.lineWidth = lw * 1.3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(a, Y);
    ctx.lineTo(b, Y);
    ctx.stroke();
    for (const [end, X, dir] of [
      [iv.a, a, -1],
      [iv.b, b, 1],
    ] as const) {
      if (end === null) {
        // Runs off: an arrowhead.
        ctx.beginPath();
        ctx.moveTo(X + dir * font * 0.35, Y);
        ctx.lineTo(X - dir * font * 0.15, Y - font * 0.3);
        ctx.lineTo(X - dir * font * 0.15, Y + font * 0.3);
        ctx.closePath();
        ctx.fill();
      }
    }
    if (iv.a !== null) dot(a, Y, iv.aOpen, iv.color);
    if (iv.b !== null && iv.b !== iv.a) dot(b, Y, iv.bOpen, iv.color);
    // Faint guides down to the line at each end.
    ctx.strokeStyle = `${iv.color}55`;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    for (const [end, X] of [
      [iv.a, a],
      [iv.b, b],
    ] as const)
      if (end !== null) {
        ctx.moveTo(X, Y + font * 0.3);
        ctx.lineTo(X, axisY);
      }
    ctx.stroke();
    ctx.setLineDash([]);
  });

  // Points on the line, labels under the numbers.
  ctx.font = `600 ${font * 0.78}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textBaseline = "top";
  for (const p of points) {
    const X = px(p.x);
    dot(X, axisY, !!p.open, p.color);
    if (p.label) {
      ctx.fillStyle = p.color;
      ctx.textAlign = "center";
      ctx.fillText(p.label, X, axisY + font * 1.6);
    }
  }
  ctx.restore();

  // What the intervals are, in words, under the line.
  if (intervals.length) {
    ctx.save();
    ctx.font = `600 ${font * 0.78}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    const top = axisY + font * (points.some((p) => p.label) ? 2.7 : 1.8);
    intervals.forEach((iv, i) => {
      ctx.fillStyle = iv.color;
      ctx.fillText(`${inequalityText(iv)}    ${intervalNotation(iv)}`, plot.x + font * 0.4, top + i * font * 1.05);
    });
    ctx.restore();
  }
}

/** Where a click on a number line lands, in x. */
export function numberLineX(el: GraphElement, plot: Box, font: number, xMin: number, xMax: number, wx: number) {
  return xMin + ((wx - plot.x - font) / (plot.w - font * 2)) * (xMax - xMin);
}
