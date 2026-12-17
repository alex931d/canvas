import type { Point } from "@/lib/canvas/geometry";

/*
 * A ruler and a protractor lying on the board, like real ones on paper:
 * in world units (they zoom with the drawing), moved by dragging them with
 * a finger or the mouse, turned with two fingers or their round handle.
 * A pen stroke that starts on an edge runs along it: straight along the
 * ruler, around the protractor's arc or along its base.
 *
 * Only this device sees them: they're tools in your hand, not part of the
 * drawing.
 */

export type Ruler = {
  x: number;
  y: number;
  angle: number;
  length: number;
  width: number;
};
export type Protractor = { x: number; y: number; angle: number; r: number };
export type Guides = { ruler: Ruler | null; protractor: Protractor | null };
export type GuideKind = keyof Guides;
export type GuideHit = { kind: GuideKind; part: "body" | "turn" };

/** The ruler's numbered unit, in world units (a graph-paper square is 24). */
export const RULER_UNIT = 40;
/** How close (CSS pixels) a pen must start to an edge to run along it. */
export const EDGE_SNAP = 16;
const TURN_KNOB = 13; // CSS px radius

const rot = (x: number, y: number, a: number) => ({
  x: x * Math.cos(a) - y * Math.sin(a),
  y: x * Math.sin(a) + y * Math.cos(a),
});
/** `p` in the guide's own frame: x along it, y across it, from its centre. */
function local(p: Point, g: { x: number; y: number; angle: number }) {
  return rot(p.x - g.x, p.y - g.y, -g.angle);
}
function world(q: Point, g: { x: number; y: number; angle: number }): Point {
  const r = rot(q.x, q.y, g.angle);
  return { x: g.x + r.x, y: g.y + r.y };
}

/** Where a ruler or protractor goes when it's taken out: the middle of the view, sized for the screen. */
export function placeRuler(center: Point, viewW: number, z: number): Ruler {
  const length = Math.min(viewW * 0.7, 900) / z;
  return { x: center.x, y: center.y, angle: 0, length, width: 78 / z };
}
export function placeProtractor(center: Point, z: number): Protractor {
  return { x: center.x, y: center.y + 90 / z, angle: 0, r: 170 / z };
}

/** The ruler's turning knob (at its right end) and the protractor's (at the top of the arc), in world units. */
export function turnKnob(
  kind: GuideKind,
  g: Ruler | Protractor,
  px: number,
): Point {
  if (kind === "ruler") {
    const r = g as Ruler;
    return world({ x: r.length / 2 + 22 * px, y: 0 }, r);
  }
  const p = g as Protractor;
  return world({ x: 0, y: -p.r - 22 * px }, p);
}

/** What part of a guide is at `p` (`px`: one CSS pixel in world units). The protractor lies on top. */
export function hitGuide(
  guides: Guides,
  p: Point,
  px: number,
): GuideHit | null {
  for (const kind of ["protractor", "ruler"] as const) {
    const g = guides[kind];
    if (!g) continue;
    const k = turnKnob(kind, g, px);
    if (Math.hypot(p.x - k.x, p.y - k.y) <= (TURN_KNOB + 6) * px)
      return { kind, part: "turn" };
    const q = local(p, g);
    if (kind === "ruler") {
      const r = g as Ruler;
      if (Math.abs(q.x) <= r.length / 2 && Math.abs(q.y) <= r.width / 2)
        return { kind, part: "body" };
    } else {
      const pr = g as Protractor;
      if (q.y <= 0 && Math.hypot(q.x, q.y) <= pr.r)
        return { kind, part: "body" };
    }
  }
  return null;
}

/**
 * When a pen starts at `p`: the edge it's on, as a function that pulls each
 * later point onto that edge, or null when it isn't near one. Pens on the
 * ruler's body run along the nearer long edge.
 */
export function edgeAt(
  guides: Guides,
  p: Point,
  px: number,
): { of: GuideKind; project: (q: Point) => Point } | null {
  const snap = EDGE_SNAP * px;
  const pr = guides.protractor;
  if (pr) {
    const q = local(p, pr);
    const d = Math.hypot(q.x, q.y);
    // around the arc
    if (q.y <= snap && Math.abs(d - pr.r) <= snap) {
      return {
        of: "protractor",
        project: (w) => {
          const l = local(w, pr);
          let a = Math.atan2(l.y, l.x);
          if (a > 0) a = l.x >= 0 ? 0 : -Math.PI; // the arc is the top half
          return world({ x: Math.cos(a) * pr.r, y: Math.sin(a) * pr.r }, pr);
        },
      };
    }
    // along the base
    if (Math.abs(q.y) <= snap && Math.abs(q.x) <= pr.r + snap) {
      return {
        of: "protractor",
        project: (w) => {
          const l = local(w, pr);
          return world({ x: Math.max(-pr.r, Math.min(pr.r, l.x)), y: 0 }, pr);
        },
      };
    }
  }
  const r = guides.ruler;
  if (r) {
    const q = local(p, r);
    const along = Math.abs(q.x) <= r.length / 2 + snap;
    const top = -r.width / 2,
      bottom = r.width / 2;
    if (along && Math.abs(q.y) <= r.width / 2 + snap) {
      const edge = Math.abs(q.y - top) <= Math.abs(q.y - bottom) ? top : bottom;
      // only from near an edge, or anywhere on the ruler itself
      if (Math.abs(q.y - edge) <= snap || Math.abs(q.y) <= r.width / 2) {
        return {
          of: "ruler",
          project: (w) => {
            const l = local(w, r);
            return world({ x: l.x, y: edge }, r);
          },
        };
      }
    }
  }
  return null;
}

/** The angle (degrees, 0–180) of `p` around a protractor, from its right-hand end; null when it's below the base. */
export function protractorAngle(pr: Protractor, p: Point): number | null {
  const q = local(p, pr);
  if (q.y > 0) return null;
  return Math.round((Math.atan2(-q.y, q.x) * 180) / Math.PI);
}

/** Turning by `delta` radians, landing on 15° steps when within 2° of one. */
export function turnTo(angle: number): number {
  const step = Math.PI / 12;
  const near = Math.round(angle / step) * step;
  return Math.abs(angle - near) < (2 * Math.PI) / 180 ? near : angle;
}

type Ctx = CanvasRenderingContext2D;

/**
 * Draw the guides in world space. `pointer` (world) gives the protractor's
 * angle readout; `measure` is the length (world units) of a line being
 * drawn along the ruler, shown in its units.
 */
export function drawGuides(
  ctx: Ctx,
  guides: Guides,
  px: number,
  pointer: Point | null,
  measure: number | null,
) {
  const font = (size: number, weight = 600) =>
    `${weight} ${size * px}px "Public Sans", ui-sans-serif, system-ui, sans-serif`;
  const r = guides.ruler;
  if (r) {
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(r.angle);
    const L = r.length,
      W = r.width;
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.strokeStyle = "rgba(39, 124, 120, 0.9)";
    ctx.lineWidth = 1.5 * px;
    ctx.beginPath();
    ctx.roundRect(-L / 2, -W / 2, L, W, 6 * px);
    ctx.fill();
    ctx.stroke();
    // ticks on both long edges: tenths, halves and whole units
    ctx.strokeStyle = "rgba(32, 31, 36, 0.7)";
    ctx.lineWidth = px;
    const tenth = RULER_UNIT / 10;
    const showTenths = tenth / px >= 4;
    ctx.beginPath();
    for (let x = 0, i = 0; x <= L; x += tenth, i++) {
      if (!showTenths && i % 5 !== 0) continue;
      const len = (i % 10 === 0 ? 14 : i % 5 === 0 ? 9 : 5) * px;
      const X = -L / 2 + x;
      ctx.moveTo(X, -W / 2);
      ctx.lineTo(X, -W / 2 + len);
      ctx.moveTo(X, W / 2);
      ctx.lineTo(X, W / 2 - len);
    }
    ctx.stroke();
    ctx.fillStyle = "rgba(32, 31, 36, 0.75)";
    ctx.font = font(10);
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const every = Math.max(1, Math.ceil((24 * px) / RULER_UNIT));
    for (let n = 0; n * RULER_UNIT <= L; n += every)
      ctx.fillText(String(n), -L / 2 + n * RULER_UNIT, -W / 2 + 16 * px);
    if (measure !== null) {
      ctx.fillStyle = "#277c78";
      ctx.font = font(13, 700);
      ctx.textBaseline = "middle";
      ctx.fillText(`${(measure / RULER_UNIT).toFixed(1)}`, 0, 8 * px);
    }
    ctx.restore();
    knob(ctx, turnKnob("ruler", r, px), px);
  }
  const pr = guides.protractor;
  if (pr) {
    ctx.save();
    ctx.translate(pr.x, pr.y);
    ctx.rotate(pr.angle);
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.strokeStyle = "rgba(39, 124, 120, 0.9)";
    ctx.lineWidth = 1.5 * px;
    ctx.beginPath();
    ctx.arc(0, 0, pr.r, Math.PI, 2 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // degree ticks: every degree, longer every 5 and 10
    ctx.strokeStyle = "rgba(32, 31, 36, 0.7)";
    ctx.lineWidth = px;
    const showDegrees = (pr.r * Math.PI) / 180 / px >= 3;
    ctx.beginPath();
    for (let d = 0; d <= 180; d++) {
      if (!showDegrees && d % 5) continue;
      const a = Math.PI + (d * Math.PI) / 180;
      const len = (d % 10 === 0 ? 14 : d % 5 === 0 ? 9 : 5) * px;
      ctx.moveTo(Math.cos(a) * pr.r, Math.sin(a) * pr.r);
      ctx.lineTo(Math.cos(a) * (pr.r - len), Math.sin(a) * (pr.r - len));
    }
    ctx.stroke();
    ctx.fillStyle = "rgba(32, 31, 36, 0.75)";
    ctx.font = font(10);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let d = 0; d <= 180; d += 30) {
      const a = (d * Math.PI) / 180;
      const rr = pr.r - 26 * px;
      ctx.fillText(String(d), Math.cos(a) * rr, -Math.sin(a) * rr);
    }
    // the centre mark
    ctx.beginPath();
    ctx.moveTo(-8 * px, 0);
    ctx.lineTo(8 * px, 0);
    ctx.moveTo(0, -8 * px);
    ctx.lineTo(0, 0);
    ctx.stroke();
    // the angle under the pointer
    if (pointer) {
      const q = local(pointer, pr);
      const angle = protractorAngle(pr, pointer);
      if (angle !== null && Math.hypot(q.x, q.y) <= pr.r * 1.6) {
        const a = Math.atan2(q.y, q.x);
        ctx.strokeStyle = "rgba(201, 71, 54, 0.85)";
        ctx.setLineDash([5 * px, 4 * px]);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * pr.r, Math.sin(a) * pr.r);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#c94736";
        ctx.font = font(14, 700);
        ctx.fillText(`${angle}°`, 0, -pr.r * 0.42);
      }
    }
    ctx.restore();
    knob(ctx, turnKnob("protractor", pr, px), px);
  }
}

function knob(ctx: Ctx, at: Point, px: number) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(at.x, at.y, TURN_KNOB * px, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "rgba(39, 124, 120, 0.9)";
  ctx.lineWidth = 1.5 * px;
  ctx.fill();
  ctx.stroke();
  // a turning arrow
  ctx.beginPath();
  ctx.arc(at.x, at.y, 6 * px, -Math.PI * 0.9, Math.PI * 0.55);
  ctx.stroke();
  ctx.restore();
}
