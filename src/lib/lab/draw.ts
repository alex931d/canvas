import type { LabElement } from "@/lib/canvas/schema";
import { LabEngine } from "./custom/engine";
import { colorHex, type CustomRun, emptyRun } from "./custom/types";
import { drawLabGraph, LAB_INK } from "./graph";
import { BuiltInExperiments, runTimeUnit, sampleAt, type Run } from "./physics";

/*
 * A physics lab on the board: a card with the 3D experiment (rendered by
 * three.js elsewhere and handed in as a picture) and, when there's room,
 * its motion graph beside or below it. Everything here is 2D canvas, so
 * it also draws in exports, where the 3D picture comes from the same place.
 */

type Rect = { x: number; y: number; w: number; h: number };

/** Where the experiment and the graph go inside a lab of this size. */
export function labLayout(el: Pick<LabElement, "x" | "y" | "w" | "h" | "graph">): { scene: Rect; graph: Rect | null } {
  const pad = Math.min(el.w, el.h) * 0.03;
  const inner = { x: el.x + pad, y: el.y + pad, w: el.w - pad * 2, h: el.h - pad * 2 };
  if (el.graph === "none" || inner.w < 120 || inner.h < 90) return { scene: inner, graph: null };
  if (el.w >= el.h * 1.25) {
    const gw = inner.w * 0.38;
    return { scene: { ...inner, w: inner.w - gw - pad }, graph: { x: inner.x + inner.w - gw, y: inner.y, w: gw, h: inner.h } };
  }
  const gh = inner.h * 0.36;
  return { scene: { ...inner, h: inner.h - gh - pad }, graph: { x: inner.x, y: inner.y + inner.h - gh, w: inner.w, h: gh } };
}

/** What a custom lab shows while its run is worked out. */
export const PENDING_RUN: CustomRun = emptyRun(null);

/**
 * The lab's run, from its saved settings, or for a custom lab its code's run
 * (worked out in a worker: PENDING_RUN until it's ready, see LabEngine.onRun).
 */
export const labRun = (el: Pick<LabElement, "sim" | "params" | "source">): Run =>
  el.source !== undefined ? (LabEngine.shared.peek(el.source) ?? PENDING_RUN) : BuiltInExperiments.shared.run(el.sim, el.params);

/** The moment shown when nothing is playing (exports, reduced motion): most of the way through. */
export const posterTime = (run: Run) => run.duration * 0.62;

const fmtTime = (t: number) => (t >= 10 ? t.toFixed(1) : t.toFixed(2));

function roundRect(ctx: CanvasRenderingContext2D, r: Rect, radius: number) {
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, radius);
}

/**
 * Draw a lab. `frame` is the 3D picture for the scene rectangle (or null
 * while three.js loads, or where it can't run); `time` the moment to show.
 */
export function drawLab(ctx: CanvasRenderingContext2D, el: LabElement, frame: CanvasImageSource | null, time: number) {
  const run = labRun(el);
  const { scene, graph } = labLayout(el);
  const unit = Math.min(el.w, el.h);
  ctx.save();
  // The card.
  roundRect(ctx, el, unit * 0.04);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.lineWidth = Math.max(0.5, unit * 0.004);
  ctx.strokeStyle = "#dcd8cf";
  ctx.stroke();

  // The experiment.
  ctx.save();
  roundRect(ctx, scene, unit * 0.025);
  ctx.clip();
  if (frame) ctx.drawImage(frame, scene.x, scene.y, scene.w, scene.h);
  else drawStandIn(ctx, run, scene, time);
  ctx.restore();

  // Its name and the clock, top left of the experiment.
  const title = run === PENDING_RUN ? "Working it out" : run.sim === "custom" ? ((run as CustomRun).error ? "Experiment (has a mistake)" : "Experiment") : BuiltInExperiments.shared.def(run.sim).title;
  const fs = Math.max(6, Math.min(scene.h * 0.07, scene.w * 0.045));
  ctx.font = `600 ${fs}px "Public Sans", ui-sans-serif, system-ui, sans-serif`;
  const label = `${title}  ·  t = ${fmtTime(Math.min(time, run.duration))} ${runTimeUnit(run)}`;
  const tw = ctx.measureText(label).width;
  const chip = { x: scene.x + fs * 0.6, y: scene.y + fs * 0.6, w: tw + fs * 1.2, h: fs * 1.8 };
  roundRect(ctx, chip, chip.h / 2);
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  ctx.fill();
  ctx.fillStyle = LAB_INK;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(label, chip.x + fs * 0.6, chip.y + chip.h / 2);

  if (graph && run !== PENDING_RUN) drawLabGraph(ctx, run, el.graph, time, graph, { scale: Math.max(0.35, Math.min(3, graph.h / 230)) });
  ctx.restore();
}

/** A custom experiment, flat: its bodies where they are at time t, and the ground. */
function drawCustomStandIn(ctx: CanvasRenderingContext2D, run: CustomRun, r: Rect, time: number) {
  const { minX, maxX, minY, maxY } = run.extent;
  const k = Math.min((r.w * 0.84) / Math.max(maxX - minX, 1e-3), (r.h * 0.8) / Math.max(maxY - minY, 1e-3));
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const X = (x: number) => cx + (x - (minX + maxX) / 2) * k;
  const Y = (y: number) => cy - (y - (minY + maxY) / 2) * k;
  if (run.ground) {
    ctx.fillStyle = "#efece4";
    ctx.fillRect(r.x, Y(0), r.w, r.y + r.h - Y(0));
  }
  const s = sampleAt(run, time);
  for (const b of run.bodies) {
    const x = s[`${b.name}.x`];
    const y = s[`${b.name}.y`];
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    ctx.save();
    ctx.translate(X(x), Y(y));
    ctx.rotate(-(s[`${b.name}.angle`] || 0));
    ctx.fillStyle = colorHex(b.color);
    ctx.beginPath();
    if (b.shape === "ball") ctx.arc(0, 0, Math.max(1, (b.w / 2) * k), 0, Math.PI * 2);
    else ctx.rect((-b.w / 2) * k, (-b.h / 2) * k, b.w * k, b.h * k);
    ctx.fill();
    ctx.restore();
  }
}

/** Without 3D: a flat side view of the experiment, so the card still says what it is. */
function drawStandIn(ctx: CanvasRenderingContext2D, run: Run, r: Rect, time: number) {
  ctx.fillStyle = "#fbfaf7";
  ctx.fillRect(r.x, r.y, r.w, r.h);
  if (run.sim === "custom") {
    drawCustomStandIn(ctx, run as CustomRun, r, time);
    return;
  }
  const s = sampleAt(run, time);
  const ink = LAB_INK;
  ctx.strokeStyle = ink;
  ctx.fillStyle = "#e0823a";
  ctx.lineWidth = Math.max(1, r.h * 0.008);
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const u = Math.min(r.w, r.h) * 0.38;
  ctx.beginPath();
  if (run.sim === "projectile") {
    const { maxX, maxY } = run.extent;
    const k = Math.min((r.w * 0.8) / maxX, (r.h * 0.6) / maxY);
    const X = (x: number) => r.x + r.w * 0.1 + x * k;
    const Y = (y: number) => r.y + r.h * 0.82 - y * k;
    ctx.strokeStyle = "#277c78";
    run.ch.x.forEach((x, i) => (i ? ctx.lineTo(X(x), Y(run.ch.y[i])) : ctx.moveTo(X(x), Y(run.ch.y[i]))));
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(X(s.x), Y(s.y), u * 0.06, 0, Math.PI * 2);
  } else if (run.sim === "pendulum") {
    const L = run.params.length;
    const px = cx;
    const py = r.y + r.h * 0.15;
    const bx = px + (s.bx / L) * u * 1.6;
    const by = py - (s.by / L) * u * 1.6;
    ctx.moveTo(px, py);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(bx, by, u * 0.1, 0, Math.PI * 2);
  } else if (run.sim === "spring") {
    const left = r.x + r.w * 0.12;
    const bx = cx + s.x * u * 0.9;
    ctx.moveTo(left, cy);
    for (let i = 1; i <= 16; i++) ctx.lineTo(left + ((bx - left) * i) / 16, cy + (i % 2 ? -1 : 1) * u * 0.08 * (i < 16 ? 1 : 0));
    ctx.stroke();
    ctx.beginPath();
    ctx.rect(bx, cy - u * 0.15, u * 0.3, u * 0.3);
  } else if (run.sim === "collision") {
    const k = (r.w * 0.42) / 3.4;
    ctx.fillStyle = "#277c78";
    ctx.fillRect(cx + s.x1 * k - u * 0.12, cy - u * 0.06, u * 0.24, u * 0.12);
    ctx.fillStyle = "#e0823a";
    ctx.rect(cx + s.x2 * k - u * 0.12, cy - u * 0.06, u * 0.24, u * 0.12);
  } else {
    const { minX, maxX, minY, maxY } = run.extent;
    const k = Math.min((r.w * 0.8) / (maxX - minX || 1), (r.h * 0.8) / (maxY - minY || 1));
    const X = (x: number) => cx + (x - (minX + maxX) / 2) * k;
    const Y = (y: number) => cy - (y - (minY + maxY) / 2) * k;
    ctx.strokeStyle = "#277c78";
    run.ch.px.forEach((x, i) => (i ? ctx.lineTo(X(x), Y(run.ch.py[i])) : ctx.moveTo(X(x), Y(run.ch.py[i]))));
    ctx.stroke();
    ctx.beginPath();
    ctx.fillStyle = "#ffc83d";
    ctx.arc(X(0), Y(0), u * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = "#3f6fc4";
    ctx.arc(X(s.px), Y(s.py), u * 0.04, 0, Math.PI * 2);
  }
  ctx.fill();
}

/** A lab in words (for the AI and for search): the experiment, its settings and what it found. */
export function labSummary(el: Pick<LabElement, "sim" | "params" | "source">): string {
  const run = labRun(el);
  if (run.sim === "custom") {
    const c = run as CustomRun;
    const things = c.bodies.map((b) => `${b.shape} "${b.name}"${b.fixed ? " (fixed)" : ""}`).join(", ");
    const found = c.readouts.map((r) => `${r.label}: ${r.value}`).join("; ");
    return `Physics lab (a custom experiment in Lua). Bodies: ${things || "none yet"}.${found ? ` Results: ${found}.` : ""}${c.error ? ` Its code has a mistake: ${c.error.message}` : ""}`;
  }
  const def = BuiltInExperiments.shared.def(el.sim);
  const settings = def.params.map((p) => `${p.label} ${Number(run.params[p.key].toFixed(3))}${p.unit ? ` ${p.unit}` : ""}`).join(", ");
  const found = run.readouts.map((r) => `${r.label}: ${r.value}`).join("; ");
  return `Physics lab (${def.title}). Settings: ${settings}. Results: ${found}.`;
}
