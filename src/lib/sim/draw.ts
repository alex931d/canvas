import { bulbGlow, solveCircuit, type CircuitResult } from "./circuit";
import { directionWord, solveForces, type ForcesResult } from "./forces";
import { si, type CircuitModel, type ForcesModel, type SimModel } from "./model";

/*
 * A simulation on the board, drawn over the student's own sketch: a thin
 * dashed box round it, a badge above saying what it is and the headline
 * result, then the results at each part (currents and voltages, glowing
 * bulbs) or the force arrows and the resultant. Everything scales with the
 * box, so it zooms with the sketch.
 */

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Box = { x: number; y: number; w: number; h: number };
export type SimLike = Box & { model: SimModel };

const TEAL = "#277c78";
const RED = "#c94736";
const BLUE = "#3f82b2";
const INK = "#201f24";

/** How big annotations are drawn: about 1 for a sketch 480 units across (its longer side). */
export function simScale(el: Box): number {
  return Math.max(0.25, Math.max(el.w, el.h) / 480);
}

/** The badge above the box's top-left corner (hit like a frame's title). */
export function simBadge(el: Box): Box {
  const s = simScale(el);
  const h = 30 * s;
  return { x: el.x, y: el.y - h - 6 * s, w: Math.min(el.w, 340 * s), h };
}

export type SimSolved = { kind: "circuit"; result: CircuitResult } | { kind: "forces"; result: ForcesResult };

/** Results are worked out once per model (the board redraws often). */
const solved = new WeakMap<SimModel, SimSolved>();
export function solveSim(model: SimModel): SimSolved {
  let s = solved.get(model);
  if (!s) {
    s = model.kind === "circuit" ? { kind: "circuit", result: solveCircuit(model) } : { kind: "forces", result: solveForces(model) };
    solved.set(model, s);
  }
  return s;
}

/** The headline under the badge: "Circuit: 0.5 A from the battery", "Net force 5 N right". */
export function simHeadline(model: SimModel): string {
  const s = solveSim(model);
  if (s.kind === "circuit") {
    if (!s.result.ok) return s.result.reason === "short" ? "Short circuit!" : "No battery";
    return `Live circuit: ${si(Math.abs(s.result.total), "A")} from the battery`;
  }
  const r = s.result;
  return r.balanced ? "Forces balanced: no resultant" : `Resultant ${si(r.size, "N")} ${directionWord(r.angle)}`;
}

export function drawSim(ctx: Ctx, el: SimLike) {
  const s = simScale(el);
  ctx.save();
  // the box round the sketch
  ctx.setLineDash([6 * s, 5 * s]);
  ctx.lineWidth = 1.2 * s;
  ctx.strokeStyle = "rgba(39,124,120,0.55)";
  ctx.beginPath();
  ctx.roundRect(el.x, el.y, el.w, el.h, 10 * s);
  ctx.stroke();
  ctx.setLineDash([]);
  if (el.model.kind === "circuit") drawCircuit(ctx, el, el.model, s);
  else drawForces(ctx, el, el.model, s);
  // the badge
  const b = simBadge(el);
  const now = solveSim(el.model);
  const bad = now.kind === "circuit" && !now.result.ok;
  ctx.fillStyle = bad ? RED : TEAL;
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, b.h / 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = `600 ${14 * s}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textBaseline = "middle";
  ctx.fillText(
    fitText(ctx, `${el.model.kind === "circuit" ? "⚡" : "➜"}  ${simHeadline(el.model)}`, b.w - 20 * s),
    b.x + 12 * s,
    b.y + b.h / 2 + 0.5 * s,
  );
  ctx.restore();
}

function fitText(ctx: Ctx, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 4 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

/** A rounded label: dark text on a white pill, so it reads over ink. */
function chip(ctx: Ctx, text: string, cx: number, cy: number, s: number, color = INK, bold = false) {
  ctx.font = `${bold ? 700 : 600} ${12.5 * s}px ui-sans-serif, system-ui, sans-serif`;
  const w = ctx.measureText(text).width + 12 * s;
  const h = 20 * s;
  ctx.fillStyle = "rgba(255,255,255,0.94)";
  ctx.strokeStyle = color;
  ctx.lineWidth = 1 * s;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillText(text, cx, cy + 0.5 * s);
  ctx.textAlign = "start";
}

function drawCircuit(ctx: Ctx, el: SimLike, model: CircuitModel, s: number) {
  const solvedNow = solveSim(model);
  if (solvedNow.kind !== "circuit") return;
  const result = solvedNow.result;
  const at = (p: { x: number; y: number }) => ({ x: el.x + p.x * el.w, y: el.y + p.y * el.h });
  if (result.ok) {
    // Lit bulbs glow first, under everything.
    const glow = bulbGlow(model, result);
    for (const p of model.parts) {
      const g = glow.get(p.id) ?? 0;
      if (p.kind !== "bulb" || g <= 0.01) continue;
      const c = at(p);
      const r = 46 * s * (0.5 + g);
      const grad = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
      grad.addColorStop(0, `rgba(255, 214, 64, ${0.75 * g})`);
      grad.addColorStop(0.45, `rgba(255, 196, 40, ${0.35 * g})`);
      grad.addColorStop(1, "rgba(255, 196, 40, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const p of model.parts) {
    if (p.kind === "wire") continue;
    const c = at(p);
    const below = c.y + 24 * s;
    if (!result.ok) {
      if (p.kind === "battery") chip(ctx, si(p.value, "V"), c.x, below, s, RED);
      continue;
    }
    const r = result.parts.get(p.id);
    if (!r) continue;
    const amps = si(Math.abs(r.current), "A");
    const volts = si(Math.abs(r.voltage), "V");
    switch (p.kind) {
      case "battery":
        chip(ctx, `${si(p.value, "V")} · ${amps}`, c.x, below, s, TEAL, true);
        break;
      case "ammeter":
        chip(ctx, amps, c.x, below, s, BLUE, true);
        break;
      case "voltmeter":
        chip(ctx, volts, c.x, below, s, BLUE, true);
        break;
      case "switch":
        chip(ctx, p.closed ? "closed" : "open", c.x, below, s, p.closed ? TEAL : RED);
        break;
      default:
        chip(ctx, `${amps} · ${volts}`, c.x, below, s);
    }
  }
}

function arrow(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, width: number, color: string, s: number) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 1e-6) return;
  const ux = (x1 - x0) / len;
  const uy = (y1 - y0) / len;
  const head = Math.min(len * 0.45, 12 * s + width * 2);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1 - ux * head * 0.8, y1 - uy * head * 0.8);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - ux * head - uy * head * 0.5, y1 - uy * head + ux * head * 0.5);
  ctx.lineTo(x1 - ux * head + uy * head * 0.5, y1 - uy * head - ux * head * 0.5);
  ctx.closePath();
  ctx.fill();
}

function drawForces(ctx: Ctx, el: SimLike, model: ForcesModel, s: number) {
  const solvedNow = solveSim(model);
  if (solvedNow.kind !== "forces") return;
  const r = solvedNow.result;
  const c = { x: el.x + model.body.x * el.w, y: el.y + model.body.y * el.h };
  const biggest = Math.max(1e-9, ...model.forces.map((f) => f.size), r.size);
  const reach = 0.3 * Math.max(el.w, el.h);
  const len = (n: number) => Math.max(10 * s, (n / biggest) * reach);
  for (const f of model.forces) {
    if (f.size <= 0) continue;
    const a = (f.angle * Math.PI) / 180;
    const L = len(f.size);
    const tip = { x: c.x + Math.cos(a) * L, y: c.y - Math.sin(a) * L };
    arrow(ctx, c.x, c.y, tip.x, tip.y, 2.4 * s, BLUE, s);
    chip(ctx, `${f.label ? `${f.label} ` : ""}${si(f.size, "N")}`, tip.x + Math.cos(a) * 26 * s, tip.y - Math.sin(a) * 18 * s, s, BLUE);
  }
  if (!r.balanced && r.angle !== null) {
    const a = (r.angle * Math.PI) / 180;
    const L = len(r.size);
    const tip = { x: c.x + Math.cos(a) * L, y: c.y - Math.sin(a) * L };
    ctx.setLineDash([7 * s, 4 * s]);
    arrow(ctx, c.x, c.y, tip.x, tip.y, 4 * s, RED, s);
    ctx.setLineDash([]);
    chip(
      ctx,
      `Resultant ${si(r.size, "N")} · a = ${si(r.accel, "m/s²")}`,
      tip.x + Math.cos(a) * 30 * s,
      tip.y - Math.sin(a) * 22 * s + 22 * s,
      s,
      RED,
      true,
    );
  }
  // the object's centre
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(c.x, c.y, 4 * s, 0, Math.PI * 2);
  ctx.fill();
}
