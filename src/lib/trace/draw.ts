import type { TraceElement } from "@/lib/canvas/schema";
import { stepTitle } from "./explain";
import type { ObjSnap, Step, Trace, ValSnap } from "./interp";
import { show } from "./explain";
import { stepOf, traceOf } from "./play";

/*
 * A code run on the board: a card with each function call's variables on
 * the left (Global first, then each call stacked under it), the lists,
 * dicts and objects they point at on the right with arrows, and what's
 * been printed underneath. What just changed is picked out in amber. Over
 * the student's handwriting, the line about to run is highlighted (red
 * for the line an error happened on).
 */

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Box = { x: number; y: number; w: number; h: number };

const INK = "#201f24";
const MUTED = "#76737d";
const LINE = "#d9d6dd";
const TEAL = "#277c78";
const TEAL_SOFT = "#e3f0ef";
const BLUE = "#3f82b2";
const AMBER = "#fbe3a0";
const RED = "#c94736";
const RED_SOFT = "#f8dcd7";
const CARD = "#ffffff";
const SANS = "ui-sans-serif, system-ui, sans-serif";
const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";

/** The card's width in design units: everything inside is laid out at this width, then scaled. */
export const TRACE_W = 560;
const HEADER = 34;
const ROW = 24;
const FRAME_W = 210;
const NAME_W = 78;
const GAP = 12;
const CELL_H = 28;

/** A new run's card size for a sketch (beside it, about as tall). */
export function traceBoxFor(sketch: Box): Box {
  const h = Math.max(400, Math.min(900, sketch.h * 1.1));
  const w = h * (TRACE_W / 420);
  return { x: sketch.x + sketch.w + Math.max(24, sketch.w * 0.06), y: sketch.y, w, h };
}

/** The written line the step is on, as a box over the sketch (or null). */
export function writtenLineBox(el: TraceElement, line: number): Box | null {
  if (!el.sketch || !el.written?.length) return null;
  const idx = el.map ? el.map[line - 1] : line - 1;
  const w = idx !== undefined && idx >= 0 ? el.written[idx] : undefined;
  if (!w) return null;
  const pad = Math.max(2, el.sketch.h * 0.006);
  return {
    x: el.sketch.x - pad,
    y: el.sketch.y + w.top * el.sketch.h - pad,
    w: el.sketch.w + pad * 2,
    h: (w.bottom - w.top) * el.sketch.h + pad * 2,
  };
}

type Placed = { x: number; y: number; w: number; h: number };
type Arrow = { x1: number; y1: number; to: number };
type Changed = { vars: Set<string>; cells: Set<string> };

function measure(ctx: Ctx, text: string, font: string) {
  ctx.font = font;
  return ctx.measureText(text).width;
}

function fit(ctx: Ctx, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(text.slice(0, mid) + "…").width <= max) lo = mid;
    else hi = mid - 1;
  }
  return text.slice(0, lo) + "…";
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const textOf = (v: ValSnap) => ("r" in v ? "" : v.p);
const VALUE_FONT = `13px ${MONO}`;

/** What changed since the step before: variables (frame:name) and object cells (id:index). */
function changes(step: Step, prev: Step | undefined): Changed {
  const vars = new Set<string>();
  const cells = new Set<string>();
  if (!prev) return { vars, cells };
  for (const f of step.frames) {
    const pf = prev.frames.find((p) => p.id === f.id);
    if (!pf) continue;
    const before = new Map(pf.vars);
    for (const [k, v] of f.vars) {
      const o = before.get(k);
      if (!o || ("r" in v ? !("r" in o) || o.r !== v.r : "r" in o || o.p !== v.p)) vars.add(`${f.id}:${k}`);
    }
  }
  for (const [id, o] of Object.entries(step.heap)) {
    const p = prev.heap[Number(id)];
    if (!p) continue;
    const a = o.items ?? o.entries?.map((e) => e[1]) ?? o.fields?.map((e) => e[1]) ?? [];
    const b = p.items ?? p.entries?.map((e) => e[1]) ?? p.fields?.map((e) => e[1]) ?? [];
    a.forEach((v, i) => {
      const w = b[i];
      if (!w || JSON.stringify(v) !== JSON.stringify(w)) cells.add(`${id}:${i}`);
    });
  }
  return { vars, cells };
}

function valueCell(ctx: Ctx, v: ValSnap, x: number, y: number, w: number, h: number, highlight: boolean, arrows: Arrow[], err = false) {
  roundRect(ctx, x, y, w, h, 4);
  ctx.fillStyle = highlight ? AMBER : err ? RED_SOFT : CARD;
  ctx.fill();
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1;
  ctx.stroke();
  if ("r" in v) {
    ctx.beginPath();
    ctx.arc(x + Math.min(12, w / 2), y + h / 2, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = BLUE;
    ctx.fill();
    arrows.push({ x1: x + Math.min(12, w / 2), y1: y + h / 2, to: v.r });
    return;
  }
  ctx.font = v.t === "func" || v.t === "class" || v.t === "other" ? `italic 12px ${SANS}` : VALUE_FONT;
  ctx.fillStyle = v.t === "str" ? "#7a4a12" : v.t === "func" || v.t === "class" || v.t === "other" ? MUTED : v.t === "none" ? MUTED : INK;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(fit(ctx, v.p, w - 10), x + 6, y + h / 2 + 0.5);
}

/** An object's cell width: its text, within limits. */
function cellW(ctx: Ctx, v: ValSnap) {
  if ("r" in v) return 28;
  return Math.min(110, Math.max(30, measure(ctx, v.p, VALUE_FONT) + 14));
}

type Layout = {
  frames: { snap: Step["frames"][number]; y: number; h: number }[];
  objects: Map<number, Placed>;
  order: number[];
  height: number;
  width: number;
};

function layout(ctx: Ctx, step: Step, availW: number): Layout {
  // Frames: a title row, a row per variable, and the return value.
  const frames: Layout["frames"] = [];
  let y = 0;
  for (const f of step.frames) {
    const rows = f.vars.length + (f.ret ? 1 : 0);
    const h = 24 + Math.max(1, rows) * ROW + 6;
    frames.push({ snap: f, y, h });
    y += h + 10;
  }
  const framesH = y;
  // Objects in the order they're first pointed at.
  const order: number[] = [];
  const visit = (v: ValSnap) => {
    if (!("r" in v) || order.includes(v.r) || !step.heap[v.r]) return;
    order.push(v.r);
    const o = step.heap[v.r];
    for (const x of [...(o.items ?? []), ...(o.entries ?? []).flat(), ...(o.fields ?? []).map((e) => e[1])]) visit(x);
  };
  for (const f of step.frames) {
    for (const [, v] of f.vars) visit(v);
    if (f.ret) visit(f.ret);
  }
  const objects = new Map<number, Placed>();
  const ox = FRAME_W + 48;
  const colW = Math.max(160, availW - ox);
  let oy = 0;
  let maxRight = ox + 160;
  for (const id of order) {
    const o = step.heap[id];
    const size = objectSize(ctx, o, colW);
    objects.set(id, { x: ox, y: oy + 14, w: size.w, h: size.h });
    maxRight = Math.max(maxRight, ox + size.w);
    oy += 14 + size.h + 16;
  }
  return { frames, objects, order, height: Math.max(framesH, oy), width: Math.max(maxRight, FRAME_W) };
}

function objectSize(ctx: Ctx, o: ObjSnap, colW: number) {
  if (o.kind === "dict" || o.kind === "object") {
    const rows = o.kind === "dict" ? (o.entries ?? []) : (o.fields ?? []).map(([k, v]) => [{ t: "other", p: k } as ValSnap, v] as const);
    const kw = Math.min(110, Math.max(40, ...rows.map(([k]) => cellW(ctx, k))));
    const vw = Math.min(130, Math.max(40, ...rows.map(([, v]) => cellW(ctx, v))));
    return { w: kw + vw + 4, h: Math.max(1, rows.length) * CELL_H + (o.more ? 18 : 0) };
  }
  const items = o.items ?? [];
  let x = 0;
  let rows = 1;
  for (const v of items) {
    const w = cellW(ctx, v);
    if (x + w > colW && x > 0) {
      rows++;
      x = 0;
    }
    x += w;
  }
  const w = Math.min(
    colW,
    Math.max(
      44,
      items.reduce((s, v) => s + cellW(ctx, v), 0),
    ),
  );
  const indexed = o.kind === "list" || o.kind === "tuple";
  return { w: Math.max(w, items.length ? 0 : 44), h: rows * (CELL_H + (indexed ? 12 : 0)) + (o.more ? 16 : 0) };
}

function drawObject(ctx: Ctx, id: number, o: ObjSnap, p: Placed, changed: Changed, arrows: Arrow[]) {
  ctx.font = `600 10.5px ${SANS}`;
  ctx.fillStyle = MUTED;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const label = o.kind === "object" ? o.label : o.kind === "iter" ? o.label : o.label;
  ctx.fillText(label, p.x, p.y - 4);
  if (o.kind === "dict" || o.kind === "object") {
    const rows: [ValSnap, ValSnap][] = o.kind === "dict" ? (o.entries ?? []) : (o.fields ?? []).map(([k, v]) => [{ t: "other", p: k }, v]);
    const kw = Math.min(110, Math.max(40, ...rows.map(([k]) => cellW(ctx, k))));
    const vw = p.w - kw - 4;
    if (!rows.length) {
      roundRect(ctx, p.x, p.y, 44, CELL_H, 4);
      ctx.strokeStyle = LINE;
      ctx.stroke();
      ctx.font = `12px ${MONO}`;
      ctx.fillStyle = MUTED;
      ctx.textBaseline = "middle";
      ctx.fillText(o.kind === "dict" ? "{ }" : "", p.x + 8, p.y + CELL_H / 2);
    }
    rows.forEach(([k, v], i) => {
      const y = p.y + i * CELL_H;
      ctx.fillStyle = o.kind === "object" ? TEAL_SOFT : "#f3f1f5";
      roundRect(ctx, p.x, y + 1, kw, CELL_H - 2, 4);
      ctx.fill();
      ctx.font = o.kind === "object" ? `600 12px ${SANS}` : VALUE_FONT;
      ctx.fillStyle = INK;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillText(fit(ctx, "r" in k ? "…" : k.p, kw - 10), p.x + 6, y + CELL_H / 2 + 0.5);
      valueCell(ctx, v, p.x + kw + 4, y + 1, vw, CELL_H - 2, changed.cells.has(`${id}:${i}`), arrows);
    });
    if (o.more) {
      ctx.font = `italic 11px ${SANS}`;
      ctx.fillStyle = MUTED;
      ctx.fillText(`… ${o.more} more`, p.x + 4, p.y + rows.length * CELL_H + 9);
    }
    return;
  }
  const items = o.items ?? [];
  const indexed = o.kind === "list" || o.kind === "tuple";
  const rowH = CELL_H + (indexed ? 12 : 0);
  let x = p.x;
  let y = p.y;
  if (!items.length) {
    roundRect(ctx, p.x, p.y + (indexed ? 12 : 0), 44, CELL_H, 4);
    ctx.strokeStyle = LINE;
    ctx.stroke();
    ctx.font = `12px ${MONO}`;
    ctx.fillStyle = MUTED;
    ctx.textBaseline = "middle";
    ctx.fillText("empty", p.x + 5, p.y + (indexed ? 12 : 0) + CELL_H / 2);
  }
  items.forEach((v, i) => {
    const w = cellW(ctx, v);
    if (x + w > p.x + p.w + 0.5 && x > p.x) {
      x = p.x;
      y += rowH;
    }
    if (indexed) {
      ctx.font = `10px ${MONO}`;
      ctx.fillStyle = MUTED;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(String(i), x + w / 2, y + 9);
    }
    const cy = y + (indexed ? 12 : 0);
    ctx.save();
    if (o.kind === "set") {
      roundRect(ctx, x + 1, cy, w - 2, CELL_H, 12);
      ctx.fillStyle = changed.cells.has(`${id}:${i}`) ? AMBER : CARD;
      ctx.fill();
      ctx.strokeStyle = LINE;
      ctx.stroke();
      ctx.font = VALUE_FONT;
      ctx.fillStyle = INK;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(fit(ctx, textOf(v) || "•", w - 10), x + w / 2, cy + CELL_H / 2 + 0.5);
    } else {
      // Cells sit edge to edge, like boxes in a row.
      ctx.fillStyle = changed.cells.has(`${id}:${i}`) ? AMBER : o.kind === "tuple" ? "#f3f1f5" : CARD;
      ctx.fillRect(x, cy, w, CELL_H);
      ctx.strokeStyle = "#b9b5bf";
      ctx.lineWidth = 1;
      ctx.strokeRect(x, cy, w, CELL_H);
      if ("r" in v) {
        ctx.beginPath();
        ctx.arc(x + w / 2, cy + CELL_H / 2, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = BLUE;
        ctx.fill();
        arrows.push({ x1: x + w / 2, y1: cy + CELL_H / 2, to: v.r });
      } else {
        ctx.font = VALUE_FONT;
        ctx.fillStyle = v.t === "str" ? "#7a4a12" : INK;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(fit(ctx, v.p, w - 8), x + w / 2, cy + CELL_H / 2 + 0.5);
      }
    }
    ctx.restore();
    x += w;
  });
  if (o.more) {
    ctx.font = `italic 11px ${SANS}`;
    ctx.fillStyle = MUTED;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`… ${o.more} more`, p.x + 2, y + rowH + 8);
  }
}

function drawArrow(ctx: Ctx, a: Arrow, target: Placed) {
  const x2 = target.x - 3;
  const y2 = target.y + Math.min(CELL_H / 2 + 6, target.h / 2);
  const dx = Math.max(30, Math.abs(x2 - a.x1) * 0.45);
  ctx.beginPath();
  ctx.moveTo(a.x1, a.y1);
  // Pointing back to the left (an object pointing at one above it): loop round the right.
  if (x2 < a.x1 + 10) {
    const out = Math.max(a.x1, target.x + target.w) + 28;
    ctx.bezierCurveTo(out, a.y1, out, y2 - 26, target.x + 20, target.y - 8);
    ctx.strokeStyle = BLUE;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    head(ctx, target.x + 20, target.y - 2, Math.PI / 2);
    return;
  }
  ctx.bezierCurveTo(a.x1 + dx, a.y1, x2 - dx, y2, x2, y2);
  ctx.strokeStyle = BLUE;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  head(ctx, x2, y2, 0);
}

function head(ctx: Ctx, x: number, y: number, angle: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-8, -4);
  ctx.lineTo(-8, 4);
  ctx.closePath();
  ctx.fillStyle = BLUE;
  ctx.fill();
  ctx.restore();
}

function drawFrames(ctx: Ctx, l: Layout, step: Step, changed: Changed, arrows: Arrow[], error: boolean) {
  const topId = step.frames[step.frames.length - 1]?.id;
  for (const { snap: f, y, h } of l.frames) {
    const active = f.id === topId;
    roundRect(ctx, 0, y, FRAME_W, h, 7);
    ctx.fillStyle = active ? "#fbfcfc" : "#f7f6f8";
    ctx.fill();
    ctx.strokeStyle = active ? (error ? RED : TEAL) : LINE;
    ctx.lineWidth = active ? 1.6 : 1;
    ctx.stroke();
    ctx.font = `700 12px ${SANS}`;
    ctx.fillStyle = active ? (error ? RED : TEAL) : MUTED;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(fit(ctx, f.name === "Global" ? "Global variables" : `${f.name}()`, FRAME_W - 16), 9, y + 13);
    if (!f.vars.length && !f.ret) {
      ctx.font = `italic 11.5px ${SANS}`;
      ctx.fillStyle = MUTED;
      ctx.fillText("nothing yet", 9, y + 24 + ROW / 2);
    }
    const rows: [string, ValSnap, boolean][] = f.vars.map(([k, v]) => [k, v, false]);
    if (f.ret) rows.push(["return", f.ret, true]);
    rows.forEach(([k, v, isRet], i) => {
      const ry = y + 24 + i * ROW;
      ctx.font = isRet ? `italic 600 12px ${SANS}` : `12.5px ${MONO}`;
      ctx.fillStyle = isRet ? RED : INK;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(fit(ctx, k, NAME_W - 8), NAME_W, ry + ROW / 2);
      valueCell(ctx, v, NAME_W + 6, ry + 2, FRAME_W - NAME_W - 14, ROW - 4, !isRet && changed.vars.has(`${f.id}:${k}`), arrows);
    });
  }
}

/** The header: what it is, what's happening, which step. */
function drawHeader(ctx: Ctx, el: TraceElement, trace: Trace, i: number) {
  const step = trace.steps[i];
  const err = step?.event === "error";
  ctx.fillStyle = err ? RED_SOFT : TEAL_SOFT;
  ctx.fillRect(0, 0, TRACE_W, HEADER);
  ctx.font = `700 13px ${SANS}`;
  ctx.fillStyle = err ? RED : TEAL;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const kind = el.pseudo ? "Pseudocode ▸ Python" : "Python";
  ctx.fillText(`▶ ${kind}`, 12, HEADER / 2);
  const kw = ctx.measureText(`▶ ${kind}`).width;
  const count = trace.steps.length ? `Step ${i + 1} of ${trace.steps.length}` : "Not running";
  ctx.font = `600 12px ${SANS}`;
  const cw = ctx.measureText(count).width;
  ctx.textAlign = "right";
  ctx.fillStyle = MUTED;
  ctx.fillText(count, TRACE_W - 12, HEADER / 2);
  ctx.textAlign = "left";
  ctx.fillStyle = INK;
  ctx.font = `500 12.5px ${SANS}`;
  const title = trace.steps.length ? stepTitle(trace, i) : trace.error ? `${trace.error.type} on line ${trace.error.line}` : "";
  ctx.fillText(fit(ctx, title, TRACE_W - 24 - kw - cw - 24), 12 + kw + 14, HEADER / 2);
}

/** The card's content height for the output strip and error message (design units). */
function outputLines(trace: Trace, step: Step | undefined) {
  const out = trace.output.slice(0, step ? step.out : trace.output.length);
  if (!out) return [];
  const lines = out.replace(/\n$/, "").split("\n");
  return lines;
}

export function drawTrace(ctx: Ctx, el: TraceElement) {
  const trace = traceOf(el);
  const i = stepOf(el.id, trace);
  const step = trace.steps[i];
  const k = el.w / TRACE_W;
  const H = el.h / k;

  // The line about to run, over the handwriting.
  if (step && step.event !== "done") {
    const box = writtenLineBox(el, step.line);
    if (box) {
      const bad = step.event === "error";
      ctx.save();
      ctx.fillStyle = bad ? "rgba(201, 71, 54, 0.18)" : "rgba(242, 191, 60, 0.26)";
      roundRect(ctx, box.x, box.y, box.w, box.h, Math.min(6, box.h / 4));
      ctx.fill();
      const s = Math.max(6, box.h * 0.35);
      ctx.beginPath();
      ctx.moveTo(box.x - 4, box.y + box.h / 2);
      ctx.lineTo(box.x - 4 - s, box.y + box.h / 2 - s * 0.7);
      ctx.lineTo(box.x - 4 - s, box.y + box.h / 2 + s * 0.7);
      ctx.closePath();
      ctx.fillStyle = bad ? RED : "#d9a521";
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.save();
  ctx.translate(el.x, el.y);
  ctx.scale(k, k);
  // The card.
  ctx.shadowColor = "rgba(20, 18, 30, 0.12)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 3;
  roundRect(ctx, 0, 0, TRACE_W, H, 10);
  ctx.fillStyle = CARD;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = step?.event === "error" ? RED : "#c9dcda";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.save();
  roundRect(ctx, 0, 0, TRACE_W, H, 10);
  ctx.clip();
  drawHeader(ctx, el, trace, i);

  // Output (and an error) along the bottom.
  const lines = outputLines(trace, step);
  const errMsg =
    step?.event === "error" && trace.error
      ? `${trace.error.type}: ${trace.error.message}`
      : step?.event === "input"
        ? "Waiting for input: type it in the panel's Input box."
        : "";
  const outRows = Math.min(lines.length, 6);
  const outH = lines.length || errMsg ? 24 + outRows * 16 + (errMsg ? 20 : 0) + 8 : 0;
  if (outH) {
    const oy = H - outH;
    ctx.fillStyle = "#f6f5f7";
    ctx.fillRect(0, oy, TRACE_W, outH);
    ctx.strokeStyle = LINE;
    ctx.beginPath();
    ctx.moveTo(0, oy);
    ctx.lineTo(TRACE_W, oy);
    ctx.stroke();
    ctx.font = `600 10.5px ${SANS}`;
    ctx.fillStyle = MUTED;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(lines.length ? "Printed" : "", 12, oy + 12);
    ctx.font = `12.5px ${MONO}`;
    ctx.fillStyle = INK;
    lines.slice(-outRows).forEach((ln, j) => ctx.fillText(fit(ctx, ln, TRACE_W - 24), 12, oy + 28 + j * 16));
    if (errMsg) {
      ctx.font = `600 12.5px ${MONO}`;
      ctx.fillStyle = step?.event === "input" ? TEAL : RED;
      ctx.fillText(fit(ctx, errMsg, TRACE_W - 24), 12, oy + 28 + outRows * 16 + (outRows ? 2 : -2));
    }
  }

  // Frames and objects, shrunk to fit if there's a lot.
  if (step) {
    const top = HEADER + GAP + 4;
    const availH = H - top - outH - GAP;
    const l = layout(ctx, step, TRACE_W - GAP * 2);
    const s = Math.min(1, availH / Math.max(1, l.height), (TRACE_W - GAP * 2) / Math.max(1, l.width));
    ctx.save();
    ctx.translate(GAP, top);
    ctx.scale(s, s);
    const changed = changes(step, trace.steps[i - 1]);
    const arrows: Arrow[] = [];
    drawFrames(ctx, l, step, changed, arrows, step.event === "error");
    for (const id of l.order) drawObject(ctx, id, step.heap[id], l.objects.get(id)!, changed, arrows);
    for (const a of arrows) {
      const t = l.objects.get(a.to);
      if (t) drawArrow(ctx, a, t);
    }
    ctx.restore();
  } else if (trace.error) {
    // It didn't start: say why, in the middle.
    ctx.font = `600 14px ${SANS}`;
    ctx.fillStyle = RED;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(fit(ctx, `${trace.error.type} on line ${trace.error.line}`, TRACE_W - 40), TRACE_W / 2, H / 2 - 12);
    ctx.font = `13px ${SANS}`;
    ctx.fillStyle = INK;
    ctx.fillText(fit(ctx, trace.error.message, TRACE_W - 40), TRACE_W / 2, H / 2 + 12);
  }
  ctx.restore();
  ctx.restore();
}

/** For the step's words in tests and the panel. */
export { show as showValue };
