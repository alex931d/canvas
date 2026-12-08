/*
 * A circuit diagram from a netlist, made of ordinary canvas elements:
 * ground along the bottom, the other nodes along the top, parts to ground
 * hanging down, parts between nodes across the top (raised over the ones
 * they'd overlap). Resistors are zigzags, batteries two plates (the long
 * one +), current sources a circle with an arrow. With a solution, each
 * node shows its voltage and each part its current.
 */

import { show, type Circuit, type Part, type Solution } from "./circuit";
import { figLine, figText, FIGURE_COLORS, type FigurePart } from "./figures";

type P = { x: number; y: number };

const SP = 260;
const H = 240;
const BODY = 64;

const unitOf = (p: Part) => (p.kind === "R" ? "Ω" : p.kind === "V" ? "V" : "A");

export function circuitFigure(c: Circuit, sol: Solution | null, ink: string): FigurePart[] {
  const parts: FigurePart[] = [];
  const top = c.nodes.filter((n) => n !== "0");
  // Nodes left to right in the order the netlist first names them.
  const order = [...new Set(c.parts.flatMap((p) => [p.a, p.b]))].filter((n) => n !== "0");
  const col = new Map(order.map((n, i) => [n, i]));
  const at = (n: string): P => ({ x: (col.get(n) ?? 0) * SP, y: 0 });

  const toGround = c.parts.filter((p) => p.a === "0" || p.b === "0");
  const across = c.parts.filter((p) => p.a !== "0" && p.b !== "0");
  const dot = (p: P) => parts.push({ type: "ellipse", color: ink, size: 2, fill: ink, x: p.x - 5, y: p.y - 5, w: 10, h: 10 });

  /** A part's symbol on the segment from p to q (a at p, b at q), with wires either side and its label. */
  const symbol = (part: Part, p: P, q: P, labelSide: 1 | -1) => {
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    const ux = (q.x - p.x) / len;
    const uy = (q.y - p.y) / len;
    const vx = -uy;
    const vy = ux;
    const m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
    const s = { x: m.x - (ux * BODY) / 2, y: m.y - (uy * BODY) / 2 };
    const e = { x: m.x + (ux * BODY) / 2, y: m.y + (uy * BODY) / 2 };
    const along = (t: number, side = 0) => ({ x: s.x + ux * BODY * t + vx * side, y: s.y + uy * BODY * t + vy * side });
    if (part.kind === "R") {
      parts.push(figLine(p.x, p.y, s.x, s.y, ink, 3), figLine(e.x, e.y, q.x, q.y, ink, 3));
      const peaks = 6;
      let prev = along(0);
      for (let k = 1; k <= peaks * 2; k++) {
        const next = k === peaks * 2 ? along(1) : along(k / (peaks * 2), k % 2 ? 12 : -12);
        parts.push(figLine(prev.x, prev.y, next.x, next.y, ink, 3));
        prev = next;
      }
    } else if (part.kind === "V") {
      // The long plate is + (at a), the short thick one − (at b).
      const g1 = along(0.4);
      const g2 = along(0.6);
      parts.push(figLine(p.x, p.y, g1.x, g1.y, ink, 3), figLine(g2.x, g2.y, q.x, q.y, ink, 3));
      const a1 = along(0.4, 26);
      const a2 = along(0.4, -26);
      const b1 = along(0.6, 14);
      const b2 = along(0.6, -14);
      parts.push(figLine(a1.x, a1.y, a2.x, a2.y, ink, 3), figLine(b1.x, b1.y, b2.x, b2.y, ink, 7));
      const plus = along(0.2, 26);
      parts.push(figText("+", plus, 18, ink, "center"));
    } else {
      const r = BODY / 2.4;
      const ws = { x: m.x - ux * r, y: m.y - uy * r };
      const we = { x: m.x + ux * r, y: m.y + uy * r };
      parts.push(figLine(p.x, p.y, ws.x, ws.y, ink, 3), figLine(we.x, we.y, q.x, q.y, ink, 3));
      parts.push({ type: "ellipse", color: ink, size: 3, fill: null, x: m.x - r, y: m.y - r, w: r * 2, h: r * 2 });
      parts.push(figLine(m.x - ux * r * 0.6, m.y - uy * r * 0.6, m.x + ux * r * 0.6, m.y + uy * r * 0.6, ink, 3, true));
    }
    // Label: name and value, then the current (from a to b) when solved.
    const res = sol?.parts.find((r) => r.part === part);
    const lines = [`${part.name} = ${show(part.value, unitOf(part)).split(" ≈")[0]}`];
    if (res && part.kind !== "I") lines.push(`I = ${show(res.i.sign() < 0 ? res.i.neg() : res.i, "A").split(" ≈")[0]}`);
    const vertical = Math.abs(uy) > Math.abs(ux);
    if (vertical) {
      // Beside an upright part: words to its right, the current's arrow to its left.
      lines.forEach((t, k) => parts.push(figText(t, { x: m.x + 26, y: m.y - lines.length * 11 + k * 22 }, 16, k ? FIGURE_COLORS.accent : ink)));
    } else {
      const off = 46 * labelSide;
      lines.forEach((t, k) => parts.push(figText(t, { x: m.x + vx * off, y: m.y + vy * off + (k - (lines.length - 1) / 2) * 22 }, 16, k ? FIGURE_COLORS.accent : ink, "center")));
    }
    if (res && part.kind !== "I" && !res.i.isZero()) {
      // An arrow beside the part, the way the current really goes.
      const dir = res.i.sign() > 0 ? 1 : -1;
      const side = vertical ? { x: -24, y: 0 } : { x: -vx * 22 * labelSide, y: -vy * 22 * labelSide };
      parts.push(figLine(m.x + side.x - ux * 18 * dir, m.y + side.y - uy * 18 * dir, m.x + side.x + ux * 18 * dir, m.y + side.y + uy * 18 * dir, FIGURE_COLORS.accent, 2, true));
    }
  };

  // Parts to ground hang down from their node; a second one at a node steps right.
  const used = new Map<string, number>();
  let right = Math.max(0, ...top.map((n) => at(n).x));
  let left = 0;
  for (const p of toGround) {
    const n = p.a === "0" ? p.b : p.a;
    const k = used.get(n) ?? 0;
    used.set(n, k + 1);
    const base = at(n);
    const x = base.x + k * (SP * 0.6);
    if (k) parts.push(figLine(base.x, 0, x, 0, ink, 3));
    right = Math.max(right, x);
    left = Math.min(left, x);
    const pTop = { x, y: 0 };
    const pBot = { x, y: H };
    if (p.a === "0") symbol(p, pBot, pTop, 1);
    else symbol(p, pTop, pBot, 1);
  }
  // Parts across: neighbours on the top line; others raised, higher the more they'd overlap.
  const lanes: { from: number; to: number; level: number }[] = [];
  across.forEach((p) => {
    const i = col.get(p.a)!;
    const j = col.get(p.b)!;
    const lo = Math.min(i, j);
    const hi = Math.max(i, j);
    let level = hi - lo === 1 && !lanes.some((l) => l.level === 0 && l.from === lo && l.to === hi) ? 0 : 1;
    while (lanes.some((l) => l.level === level && l.from < hi && lo < l.to)) level++;
    lanes.push({ from: lo, to: hi, level });
    const a = at(p.a);
    const b = at(p.b);
    if (level === 0) symbol(p, a, b, -1);
    else {
      const y = -level * 110;
      parts.push(figLine(a.x, 0, a.x, y, ink, 3), figLine(b.x, 0, b.x, y, ink, 3));
      symbol(p, { x: a.x, y }, { x: b.x, y }, -1);
    }
  });
  // Ground rail and its symbol.
  if (toGround.length) {
    parts.push(figLine(left, H, right, H, ink, 3));
    const gx = (left + right) / 2;
    parts.push(figLine(gx, H, gx, H + 18, ink, 3));
    [30, 20, 10].forEach((w, k) => parts.push(figLine(gx - w / 2, H + 18 + k * 7, gx + w / 2, H + 18 + k * 7, ink, 3)));
  }
  // Nodes, with their voltages when solved.
  for (const n of top) {
    const p = at(n);
    dot(p);
    const v = sol?.voltages.get(n);
    parts.push(figText(v ? `${n}: ${show(v, "V").split(" ≈")[0]}` : n, { x: p.x + 8, y: p.y + 10 }, 15, FIGURE_COLORS.muted));
  }
  return parts;
}
