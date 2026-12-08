/*
 * Free-body diagrams: forces on a point, a box or a beam, each with a size,
 * a direction (degrees anticlockwise from +x) and where it acts. Adds up
 * the components, the net force and its direction, the acceleration for a
 * mass, and the moment about the centre (anticlockwise positive), and draws
 * the diagram for the canvas.
 */

import { figLine, figText, FIGURE_COLORS, type FigurePart } from "./figures";

export type Body = "point" | "box" | "beam";
export type Force = { name: string; mag: number; angle: number; x: number; y: number };

export type ForceSum = {
  comps: { f: Force; fx: number; fy: number; moment: number }[];
  fx: number;
  fy: number;
  net: number;
  /** Degrees anticlockwise from +x, or null with no net force. */
  dir: number | null;
  moment: number;
  balanced: boolean;
};

const clean = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);

export function sumForces(forces: Force[]): ForceSum {
  const comps = forces.map((f) => {
    const t = (f.angle * Math.PI) / 180;
    const fx = clean(f.mag * Math.cos(t));
    const fy = clean(f.mag * Math.sin(t));
    return { f, fx, fy, moment: clean(f.x * fy - f.y * fx) };
  });
  const fx = clean(comps.reduce((s, c) => s + c.fx, 0));
  const fy = clean(comps.reduce((s, c) => s + c.fy, 0));
  const net = Math.hypot(fx, fy);
  const moment = clean(comps.reduce((s, c) => s + c.moment, 0));
  const tol = 1e-6 * Math.max(1, ...forces.map((f) => Math.abs(f.mag)));
  return {
    comps,
    fx,
    fy,
    net: clean(net),
    dir: net > tol ? (((Math.atan2(fy, fx) * 180) / Math.PI + 360) % 360) : null,
    moment,
    balanced: net <= tol && Math.abs(moment) <= tol * Math.max(1, ...forces.map((f) => Math.hypot(f.x, f.y))),
  };
}

export const fmt = (v: number, digits = 4) => {
  const r = Number(v.toPrecision(digits));
  return (Object.is(r, -0) ? 0 : r).toString().replace("-", "−");
};

/** The working, as TeX lines. */
export function forceLines(forces: Force[], mass: number | null): string[] {
  const s = sumForces(forces);
  const t = (v: number) => fmt(v).replace("−", "-");
  const lines = [
    `\\Sigma F_x = ${s.comps.map((c) => `(${t(c.fx)})`).join(" + ") || "0"} = ${t(s.fx)}\\,\\text{N}`,
    `\\Sigma F_y = ${s.comps.map((c) => `(${t(c.fy)})`).join(" + ") || "0"} = ${t(s.fy)}\\,\\text{N}`,
    `|F_{\\text{net}}| = \\sqrt{(${t(s.fx)})^2 + (${t(s.fy)})^2} = ${t(s.net)}\\,\\text{N}`,
  ];
  if (s.dir !== null) lines.push(`\\theta = \\operatorname{atan2}(${t(s.fy)}, ${t(s.fx)}) = ${t(s.dir)}^\\circ`);
  if (mass && mass > 0) lines.push(`a = \\frac{F_{\\text{net}}}{m} = \\frac{${t(s.net)}}{${t(mass)}} = ${t(s.net / mass)}\\,\\text{m/s}^2`);
  if (forces.some((f) => f.x || f.y))
    lines.push(`\\Sigma M_O = ${s.comps.filter((c) => c.moment).map((c) => `(${t(c.moment)})`).join(" + ") || "0"} = ${t(s.moment)}\\,\\text{N·m}`);
  lines.push(s.balanced ? "\\text{In equilibrium: } \\Sigma F = 0, \\ \\Sigma M = 0" : "\\text{Not in equilibrium}");
  return lines;
}

/** The diagram: the body, each force as an arrow from where it acts, and the net force. */
export function forceFigure(forces: Force[], body: Body, length: number, ink: string, components: boolean): FigurePart[] {
  const parts: FigurePart[] = [];
  const s = sumForces(forces);
  const biggest = Math.max(1e-9, ...forces.map((f) => Math.abs(f.mag)), s.net);
  const ARROW = 170;
  const HALF = 45;
  const k = ARROW / biggest;
  // Positions (in m) to the drawing: a beam's length fills 360 units.
  const reach = Math.max(1e-9, ...forces.map((f) => Math.hypot(f.x, f.y)), body === "beam" ? length / 2 : 0);
  const pk = body === "point" ? 0 : (body === "beam" ? 180 : HALF) / reach;
  const P = (f: { x: number; y: number }) => ({ x: f.x * pk, y: -f.y * pk });
  if (body === "box") parts.push({ type: "rect", color: ink, size: 3, fill: FIGURE_COLORS.fill, x: -HALF, y: -HALF, w: HALF * 2, h: HALF * 2 });
  else if (body === "beam") parts.push({ type: "rect", color: ink, size: 3, fill: FIGURE_COLORS.fill, x: -((length / 2) * pk), y: -12, w: length * pk, h: 24 });
  else parts.push({ type: "ellipse", color: ink, size: 2, fill: ink, x: -7, y: -7, w: 14, h: 14 });
  const colors = ["#c2362f", "#2a62c9", "#1f7a4c", "#9b4dca", "#d27a2c", "#2a9d9a", "#c4508a", "#6b6a72"];
  s.comps.forEach((c, i) => {
    if (!c.f.mag) return;
    let o = P(c.f);
    // A force on a box's centre is drawn from the box's edge, pointing out.
    if (body === "box" && !c.f.x && !c.f.y) {
      const t = HALF / Math.max(Math.abs(c.fx), Math.abs(c.fy));
      o = { x: c.fx * t, y: -c.fy * t };
    }
    const color = colors[i % colors.length];
    const tip = { x: o.x + c.fx * k, y: o.y - c.fy * k };
    if (components && c.fx && c.fy) {
      parts.push(figLine(o.x, o.y, o.x + c.fx * k, o.y, color, 1.5, true), figLine(o.x, o.y, o.x, o.y - c.fy * k, color, 1.5, true));
    }
    parts.push(figLine(o.x, o.y, tip.x, tip.y, color, 4, true));
    const len = Math.hypot(tip.x - o.x, tip.y - o.y) || 1;
    const label = `${c.f.name} = ${fmt(c.f.mag)} N`;
    // Past the tip, far enough that the words clear it sideways too.
    const ux = (tip.x - o.x) / len;
    const uy = (tip.y - o.y) / len;
    const gap = 16 + Math.abs(ux) * label.length * 4.6 + Math.abs(uy) * 6;
    parts.push(figText(label, { x: tip.x + ux * gap, y: tip.y + uy * gap }, 16, color, "center"));
  });
  if (s.dir !== null && forces.length > 1) {
    const tip = { x: s.fx * k, y: -s.fy * k };
    parts.push(figLine(0, 0, tip.x, tip.y, ink, 2.5, true));
    const label = `F net = ${fmt(s.net)} N at ${fmt(s.dir)}°`;
    parts.push(figText(label, { x: 0, y: (body === "beam" ? 40 : HALF + 30) + ARROW * 1.15 }, 15, FIGURE_COLORS.muted, "center"));
  }
  return parts;
}
