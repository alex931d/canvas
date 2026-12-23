import { bulbGlow, solveCircuit } from "./circuit";
import { solveForces } from "./forces";
import { pendulumAt, projectileAt, slopeAt, solvePendulum, solveProjectile, solveSlope, solveSpring, springAt } from "./mechanics";
import {
  si,
  type CircuitModel,
  type ForcesModel,
  type OpticsModel,
  type PendulumModel,
  type ProjectileModel,
  type SimModel,
  type SlopeModel,
  type SpringModel,
} from "./model";
import { isMirror, solveOptics } from "./optics";
import { isRereading, simClock } from "./play";
import { n3, readSim } from "./readings";

/*
 * A simulation on the board, drawn over the student's own sketch: a thin
 * dashed box round it, a badge above saying what it is and the headline
 * result, then its results where they belong: currents at each part,
 * force arrows, a projectile's path, light rays. While it's playing, the
 * moving thing moves over the sketch. In predict mode the numbers are
 * hidden (shown as ?) until the student turns it off. Everything scales
 * with the box, so it zooms with the sketch.
 */

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Box = { x: number; y: number; w: number; h: number };
export type SimLike = Box & { id?: string; model: SimModel; predict?: boolean };

const TEAL = "#277c78";
const RED = "#c94736";
const BLUE = "#3f82b2";
const PURPLE = "#826cb0";
const INK = "#201f24";

/** How big annotations are drawn: about 1 for a sketch 480 units across (its longer side). */
export function simScale(el: Box): number {
  return Math.max(0.25, Math.max(el.w, el.h) / 480);
}

/** The badge above the box's top-left corner (hit like a frame's title). */
export function simBadge(el: Box): Box {
  const s = simScale(el);
  const h = 30 * s;
  return { x: el.x, y: el.y - h - 6 * s, w: Math.min(Math.max(el.w, 260 * s), 360 * s), h };
}

/** The headline on the badge. */
export function simHeadline(model: SimModel, predict = false): string {
  if (predict) return "Predict first: guess, then check in the panel";
  return readSim(model).headline;
}

const ICONS: Record<SimModel["kind"], string> = {
  circuit: "⚡",
  forces: "➜",
  slope: "◢",
  projectile: "↗",
  spring: "≋",
  pendulum: "◡",
  optics: "◐",
};

export function drawSim(ctx: Ctx, el: SimLike) {
  const s = simScale(el);
  const hide = !!el.predict;
  const t = el.id ? simClock(el.id) : null;
  ctx.save();
  ctx.setLineDash([6 * s, 5 * s]);
  ctx.lineWidth = 1.2 * s;
  ctx.strokeStyle = "rgba(39,124,120,0.55)";
  ctx.beginPath();
  ctx.roundRect(el.x, el.y, el.w, el.h, 10 * s);
  ctx.stroke();
  ctx.setLineDash([]);
  const m = el.model;
  switch (m.kind) {
    case "circuit":
      drawCircuit(ctx, el, m, s, hide);
      break;
    case "forces":
      drawForces(ctx, el, m, s, hide);
      break;
    case "slope":
      drawSlope(ctx, el, m, s, hide, t);
      break;
    case "projectile":
      drawProjectile(ctx, el, m, s, hide, t);
      break;
    case "spring":
      drawSpring(ctx, el, m, s, hide, t);
      break;
    case "pendulum":
      drawPendulum(ctx, el, m, s, hide, t);
      break;
    case "optics":
      drawOptics(ctx, el, m, s, hide);
      break;
  }
  // the badge
  const b = simBadge(el);
  const bad = !readSim(m).ok;
  ctx.fillStyle = bad ? RED : hide ? PURPLE : TEAL;
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, b.h / 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = `600 ${14 * s}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textBaseline = "middle";
  const words = el.id && isRereading(el.id) ? "Reading your changes…" : simHeadline(m, hide);
  ctx.fillText(fitText(ctx, `${ICONS[m.kind]}  ${words}`, b.w - 20 * s), b.x + 12 * s, b.y + b.h / 2 + 0.5 * s);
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

const at = (el: Box, p: { x: number; y: number }) => ({ x: el.x + p.x * el.w, y: el.y + p.y * el.h });
const hid = (hide: boolean, text: string) => (hide ? "?" : text);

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

/** A ghost of the moving thing: a soft teal disc with a ring. */
function ghost(ctx: Ctx, x: number, y: number, r: number, s: number) {
  ctx.fillStyle = "rgba(39,124,120,0.35)";
  ctx.strokeStyle = TEAL;
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

// ------------------------------------------------------------ circuit

function drawCircuit(ctx: Ctx, el: Box, model: CircuitModel, s: number, hide: boolean) {
  const result = solveCircuit(model);
  if (result.ok && !hide) {
    const glow = bulbGlow(model, result);
    for (const p of model.parts) {
      const g = glow.get(p.id) ?? 0;
      if (p.kind !== "bulb" || g <= 0.01) continue;
      const c = at(el, p);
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
    const c = at(el, p);
    const below = c.y + 24 * s;
    if (!result.ok) {
      if (p.kind === "battery") chip(ctx, si(p.value, "V"), c.x, below, s, RED);
      continue;
    }
    const r = result.parts.get(p.id);
    if (!r) continue;
    const amps = hid(hide, si(Math.abs(r.current), "A"));
    const volts = hid(hide, si(Math.abs(r.voltage), "V"));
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
        chip(ctx, hide ? `${si(p.value, "Ω")}` : `${amps} · ${volts}`, c.x, below, s);
    }
  }
}

// ------------------------------------------------------------ forces

function drawForces(ctx: Ctx, el: Box, model: ForcesModel, s: number, hide: boolean) {
  const r = solveForces(model);
  const c = at(el, model.body);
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
  if (!hide && !r.balanced && r.angle !== null) {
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
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(c.x, c.y, 4 * s, 0, Math.PI * 2);
  ctx.fill();
}

// ------------------------------------------------------------ slope

function drawSlope(ctx: Ctx, el: Box, m: SlopeModel, s: number, hide: boolean, t: number | null) {
  const r = solveSlope(m);
  const low = at(el, m.low);
  const high = at(el, m.high);
  const B = at(el, m.block);
  const L = Math.hypot(low.x - high.x, low.y - high.y) || 1;
  const d = { x: (low.x - high.x) / L, y: (low.y - high.y) / L }; // down the slope
  let n = { x: d.y, y: -d.x }; // out of the slope, pointing up
  if (n.y > 0) n = { x: -n.x, y: -n.y };
  const reach = 0.22 * Math.max(el.w, el.h);
  const k = reach / Math.max(1e-9, r.weight);
  arrow(ctx, B.x, B.y, B.x, B.y + r.weight * k, 2.4 * s, BLUE, s);
  chip(ctx, `W ${si(r.weight, "N")}`, B.x, B.y + r.weight * k + 16 * s, s, BLUE);
  arrow(ctx, B.x, B.y, B.x + n.x * r.normal * k, B.y + n.y * r.normal * k, 2.4 * s, BLUE, s);
  chip(ctx, `R ${hid(hide, si(r.normal, "N"))}`, B.x + n.x * (r.normal * k + 20 * s), B.y + n.y * (r.normal * k + 16 * s), s, BLUE);
  if (r.friction > 1e-9) {
    arrow(ctx, B.x, B.y, B.x - d.x * r.friction * k, B.y - d.y * r.friction * k, 2.4 * s, PURPLE, s);
    chip(
      ctx,
      `F ${hid(hide, si(r.friction, "N"))}`,
      B.x - d.x * (r.friction * k + 26 * s),
      B.y - d.y * (r.friction * k + 14 * s) - 10 * s,
      s,
      PURPLE,
    );
  }
  chip(ctx, `θ = ${n3(m.angle)}°`, low.x - d.x * 50 * s, low.y - 14 * s, s, INK);
  if (t !== null && r.slides) {
    // Slide down from where it's drawn, to the bottom of the slope.
    const pxPerM = L / m.length;
    const room = Math.hypot(low.x - B.x, low.y - B.y);
    const go = Math.min(room, slopeAt(m, r, t) * pxPerM);
    ghost(ctx, B.x + d.x * go, B.y + d.y * go, 14 * s, s);
  }
}

// ------------------------------------------------------------ projectile

/** Where a projectile's path sits over the sketch: launch point and pixels per metre (its whole flight fits the box). */
export function projectileFrame(el: Box, m: ProjectileModel) {
  const r = solveProjectile(m);
  const L = at(el, m.launch);
  const across = Math.max(1e-6, el.x + el.w - L.x - 12);
  const up = Math.max(1e-6, L.y - el.y - 12);
  const down = Math.max(1e-6, el.y + el.h - L.y - 4);
  const rise = r.peak - m.height;
  const k = Math.min(
    r.range > 1e-6 ? across / r.range : Infinity,
    rise > 1e-6 ? up / rise : Infinity,
    m.height > 1e-6 ? down / m.height : Infinity,
  );
  return { r, L, k: Number.isFinite(k) ? k : 1 };
}

function drawProjectile(ctx: Ctx, el: Box, m: ProjectileModel, s: number, hide: boolean, t: number | null) {
  const { r, L, k } = projectileFrame(el, m);
  const toPx = (p: { x: number; y: number }) => ({ x: L.x + p.x * k, y: L.y - (p.y - m.height) * k });
  if (!hide) {
    ctx.setLineDash([5 * s, 5 * s]);
    ctx.strokeStyle = TEAL;
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const p = toPx(projectileAt(m, r, (r.time * i) / 48));
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    const top = toPx(projectileAt(m, r, r.peakTime));
    if (r.peak > m.height + 1e-6) chip(ctx, `top ${si(r.peak, "m")}`, top.x, top.y - 16 * s, s, TEAL);
    const land = toPx({ x: r.range, y: 0 });
    chip(ctx, `lands ${si(r.range, "m")} · ${si(r.time, "s")}`, Math.min(land.x, el.x + el.w - 60 * s), land.y + 16 * s, s, TEAL, true);
  }
  const a = (m.angle * Math.PI) / 180;
  const len = 46 * s;
  arrow(ctx, L.x, L.y, L.x + Math.cos(a) * len, L.y - Math.sin(a) * len, 2.4 * s, BLUE, s);
  chip(ctx, `${si(m.speed, "m/s")} at ${n3(m.angle)}°`, L.x + Math.cos(a) * len, L.y - Math.sin(a) * len - 16 * s, s, BLUE);
  if (t !== null) {
    // Real time, or faster for a long flight (no more than 4 s to watch).
    const k2 = Math.max(1, r.time / 4);
    const p = toPx(projectileAt(m, r, t * k2));
    ghost(ctx, p.x, p.y, 9 * s, s);
  }
}

// ------------------------------------------------------------ spring

function zigzag(ctx: Ctx, a: { x: number; y: number }, b: { x: number; y: number }, s: number) {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  const p = { x: -u.y, y: u.x };
  const turns = 9;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  for (let i = 1; i < turns * 2; i++) {
    const f = i / (turns * 2);
    const side = i % 2 ? 1 : -1;
    ctx.lineTo(a.x + u.x * len * f + p.x * side * 8 * s, a.y + u.y * len * f + p.y * side * 8 * s);
  }
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function drawSpring(ctx: Ctx, el: Box, m: SpringModel, s: number, hide: boolean, t: number | null) {
  const r = solveSpring(m);
  const A = at(el, m.anchor);
  const E = at(el, m.end);
  chip(ctx, `T = ${hid(hide, si(r.period, "s"))}`, E.x + 48 * s, E.y, s, TEAL, true);
  chip(ctx, `k = ${si(m.k, "N/m")}`, (A.x + E.x) / 2 + 48 * s, (A.y + E.y) / 2, s, BLUE);
  if (t !== null) {
    // Not to scale: it bobs a quarter of the drawn length either side.
    const len = Math.hypot(E.x - A.x, E.y - A.y) || 1;
    const u = { x: (E.x - A.x) / len, y: (E.y - A.y) / len };
    const off = (springAt(m, r, t) / Math.max(1e-9, m.amplitude)) * len * 0.25;
    const P = { x: E.x + u.x * off, y: E.y + u.y * off };
    ctx.strokeStyle = TEAL;
    ctx.lineWidth = 1.6 * s;
    zigzag(ctx, A, P, s);
    ghost(ctx, P.x, P.y, 14 * s, s);
  }
}

// ------------------------------------------------------------ pendulum

function drawPendulum(ctx: Ctx, el: Box, m: PendulumModel, s: number, hide: boolean, t: number | null) {
  const r = solvePendulum(m);
  const P = at(el, m.pivot);
  const B = at(el, m.bob);
  const L = Math.hypot(B.x - P.x, B.y - P.y) || 1;
  const th = (m.angle * Math.PI) / 180;
  ctx.setLineDash([4 * s, 4 * s]);
  ctx.strokeStyle = "rgba(39,124,120,0.7)";
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath();
  ctx.arc(P.x, P.y, L, Math.PI / 2 - th, Math.PI / 2 + th);
  ctx.stroke();
  ctx.setLineDash([]);
  chip(ctx, `T = ${hid(hide, si(r.period, "s"))}`, P.x, P.y + L + 26 * s, s, TEAL, true);
  chip(ctx, `L = ${si(m.length, "m")}`, P.x + 40 * s, P.y + L / 2, s, BLUE);
  if (t !== null) {
    const a = (pendulumAt(m, r, t) * Math.PI) / 180;
    const bob = { x: P.x + Math.sin(a) * L, y: P.y + Math.cos(a) * L };
    ctx.strokeStyle = TEAL;
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(P.x, P.y);
    ctx.lineTo(bob.x, bob.y);
    ctx.stroke();
    ghost(ctx, bob.x, bob.y, 12 * s, s);
  }
}

// ------------------------------------------------------------ optics

function drawOptics(ctx: Ctx, el: Box, m: OpticsModel, s: number, hide: boolean) {
  const r = solveOptics(m);
  const axisY = el.y + m.axis * el.h;
  const lensX = el.x + m.lens * el.w;
  const objX = el.x + m.object * el.w;
  const k = Math.abs(lensX - objX) / m.distance || 1;
  const objH = m.height * k;
  const mirror = isMirror(m);
  const f = m.focal * k;
  for (const fx of mirror ? [lensX - f] : [lensX - f, lensX + f]) {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(fx, axisY, 3.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `600 ${12 * s}px ui-sans-serif, system-ui, sans-serif`;
    ctx.fillText("F", fx - 4 * s, axisY + 16 * s);
  }
  if (hide) return;
  const O = { x: objX, y: axisY - objH };
  const C = { x: lensX, y: axisY };
  /** The point where a ray from p along d leaves the box. */
  const edge = (p: { x: number; y: number }, d: { x: number; y: number }) => {
    const ts = [
      d.x > 0 ? (el.x + el.w - p.x) / d.x : d.x < 0 ? (el.x - p.x) / d.x : Infinity,
      d.y > 0 ? (el.y + el.h - p.y) / d.y : d.y < 0 ? (el.y - p.y) / d.y : Infinity,
    ];
    const tt = Math.max(0, Math.min(...ts));
    return { x: p.x + d.x * tt, y: p.y + d.y * tt };
  };
  const ray = (a: { x: number; y: number }, b: { x: number; y: number }, dashed = false) => {
    ctx.setLineDash(dashed ? [5 * s, 4 * s] : []);
    ctx.strokeStyle = RED;
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  const P1 = { x: lensX, y: O.y };
  if (!r.ok) {
    // At the focus: both rays leave parallel to the ray through the centre.
    const out = mirror ? { x: O.x - C.x, y: -(O.y - C.y) } : { x: C.x - O.x, y: C.y - O.y };
    ray(O, P1);
    ray(P1, edge(P1, out));
    ray(O, C);
    ray(C, edge(C, out));
    chip(ctx, "no image: the rays come out parallel", lensX, axisY + 30 * s, s, RED);
    return;
  }
  // The image: beyond a lens or in front of a mirror when it's real.
  const ix = mirror ? lensX - r.v * k : lensX + r.v * k;
  const I = { x: ix, y: axisY - r.height * k };
  for (const P of [P1, C]) {
    ray(O, P);
    const dir = r.real ? { x: I.x - P.x, y: I.y - P.y } : { x: P.x - I.x, y: P.y - I.y };
    ray(P, edge(P, dir));
    if (!r.real) ray(P, I, true);
  }
  ctx.setLineDash(r.real ? [] : [5 * s, 4 * s]);
  arrow(ctx, I.x, axisY, I.x, I.y, 2.6 * s, PURPLE, s);
  ctx.setLineDash([]);
  chip(ctx, `image ${n3(Math.abs(r.v))} cm, ×${n3(Math.abs(r.m))}`, I.x, axisY + (r.height > 0 ? 22 : -22) * s, s, PURPLE, true);
}
