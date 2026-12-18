import type { Point } from "@/lib/canvas/geometry";

/*
 * A ruler, a protractor, a set square and a compass lying on the board,
 * like real ones on paper: in world units (they zoom with the drawing),
 * moved by dragging them with a finger or the mouse, turned with two
 * fingers or their round handle. A pen stroke that starts on an edge runs
 * along it: straight along the ruler or any side of the set square, around
 * the protractor's arc or along its base, and around the compass's circle
 * (an arc as long as you draw). The compass's needle is moved by dragging
 * it; its pencil end sets the radius.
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
/** A set square: (x, y) is its right angle; one side runs along `angle`, the other at right angles to it. */
export type SetSquare = { x: number; y: number; angle: number; size: number; shape: "45" | "30-60" };
/** A compass: its needle at (x, y), its pencil `r` away in the direction `angle`. */
export type Compass = { x: number; y: number; angle: number; r: number };
export type Guides = { ruler: Ruler | null; protractor: Protractor | null; setSquare: SetSquare | null; compass: Compass | null };
export type GuideKind = keyof Guides;
export type AnyGuide = Ruler | Protractor | SetSquare | Compass;
/**
 * body: move it; turn: turn it; radius: the compass's radius knob; pencil:
 * the compass's pencil tip (a pen there draws, anything else sets the
 * radius); swap: the set square's 45° / 30°–60° button.
 */
export type GuidePart = "body" | "turn" | "radius" | "pencil" | "swap";
export type GuideHit = { kind: GuideKind; part: GuidePart };

export const NO_GUIDES: Guides = { ruler: null, protractor: null, setSquare: null, compass: null };
export const hasGuides = (g: Guides) => !!(g.ruler || g.protractor || g.setSquare || g.compass);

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
export function placeSetSquare(center: Point, viewW: number, z: number): SetSquare {
  const size = Math.min(viewW * 0.3, 360) / z;
  // Its right angle down and to the left of the middle, so it sits in the middle.
  return { x: center.x - size / 3, y: center.y + size / 3, angle: 0, size, shape: "45" };
}
export function placeCompass(center: Point, z: number): Compass {
  // Three of the ruler's units, unless that's tiny or huge on screen; then about 140 px, to a tenth.
  const tenth = RULER_UNIT / 10;
  const r = 3 * RULER_UNIT * z >= 60 && 3 * RULER_UNIT * z <= 400 ? 3 * RULER_UNIT : Math.max(tenth, Math.round(140 / z / tenth) * tenth);
  // Beside the middle, so it doesn't land on a set square taken out with it.
  return { x: center.x + 160 / z, y: center.y, angle: 0, r };
}

/** The set square's corners in its own frame: the right angle, the end of the side along it, the end of the upright side. */
export function setSquareCorners(s: SetSquare): { a: Point; b: Point; c: Point } {
  const up = s.shape === "45" ? s.size : s.size / Math.sqrt(3);
  return { a: { x: 0, y: 0 }, b: { x: s.size, y: 0 }, c: { x: 0, y: -up } };
}

/** Where the compass's pencil is. */
export function compassPencil(c: Compass): Point {
  return { x: c.x + Math.cos(c.angle) * c.r, y: c.y + Math.sin(c.angle) * c.r };
}

/** Where the compass's arms meet: off to the side of the line from needle to pencil. */
function compassHinge(c: Compass, px: number): Point {
  const lift = Math.max(c.r * 0.42, 34 * px);
  return world({ x: c.r / 2, y: -lift }, c);
}

/** The nearest point to `p` on the segment from `a` to `b`, and how far away it is. */
function onSegment(p: Point, a: Point, b: Point): { q: Point; d: number } {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  const q = { x: a.x + dx * t, y: a.y + dy * t };
  return { q, d: Math.hypot(p.x - q.x, p.y - q.y) };
}

/**
 * A guide's knob, in world units: the ruler's turning knob (at its right
 * end), the protractor's (at the top of the arc), the set square's (out
 * from its long side), and the compass's radius knob (past the pencil).
 */
export function turnKnob(kind: GuideKind, g: AnyGuide, px: number): Point {
  if (kind === "ruler") {
    const r = g as Ruler;
    return world({ x: r.length / 2 + 22 * px, y: 0 }, r);
  }
  if (kind === "setSquare") {
    const s = g as SetSquare;
    const { b, c } = setSquareCorners(s);
    // Out from the middle of the long side.
    const mx = (b.x + c.x) / 2,
      my = (b.y + c.y) / 2;
    const nx = -c.y,
      ny = b.x; // perpendicular, pointing away from the right angle
    const n = Math.hypot(nx, ny) || 1;
    return world({ x: mx + (nx / n) * 24 * px, y: my - (ny / n) * 24 * px }, s);
  }
  if (kind === "compass") {
    const c = g as Compass;
    return world({ x: c.r + 24 * px, y: 0 }, c);
  }
  const p = g as Protractor;
  return world({ x: 0, y: -p.r - 22 * px }, p);
}

/** The set square's 45° / 30°–60° button: its middle, in its own frame. */
function swapButton(s: SetSquare): Point {
  const { b, c } = setSquareCorners(s);
  return { x: b.x / 3.2, y: c.y / 3.2 };
}

/** What part of a guide is at `p` (`px`: one CSS pixel in world units). The protractor lies on top. */
export function hitGuide(
  guides: Guides,
  p: Point,
  px: number,
): GuideHit | null {
  for (const kind of ["compass", "setSquare", "protractor", "ruler"] as const) {
    const g = guides[kind];
    if (!g) continue;
    const k = turnKnob(kind, g, px);
    if (Math.hypot(p.x - k.x, p.y - k.y) <= (TURN_KNOB + 6) * px)
      return { kind, part: kind === "compass" ? "radius" : "turn" };
    const q = local(p, g);
    if (kind === "compass") {
      const c = g as Compass;
      // The needle, the pencil, and the arms between them.
      const hinge = compassHinge(c, px);
      const pencil = compassPencil(c);
      if (Math.hypot(p.x - c.x, p.y - c.y) <= 16 * px) return { kind, part: "body" };
      if (Math.hypot(p.x - pencil.x, p.y - pencil.y) <= 12 * px) return { kind, part: "pencil" };
      if (onSegment(p, c, hinge).d <= 9 * px || onSegment(p, hinge, pencil).d <= 9 * px) return { kind, part: "body" };
      continue;
    }
    if (kind === "setSquare") {
      const s = g as SetSquare;
      const { b, c } = setSquareCorners(s);
      const w = swapButton(s);
      if (Math.abs(q.x - w.x) <= 38 * px && Math.abs(q.y - w.y) <= 13 * px) return { kind, part: "swap" };
      if (q.x >= 0 && q.y <= 0 && q.x / b.x + q.y / c.y <= 1) return { kind, part: "body" };
      continue;
    }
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
  const cp = guides.compass;
  if (cp) {
    // Around the compass's circle: the pencil goes round the needle.
    const d = Math.hypot(p.x - cp.x, p.y - cp.y);
    if (Math.abs(d - cp.r) <= snap) {
      return {
        of: "compass",
        project: (w) => {
          const a = Math.atan2(w.y - cp.y, w.x - cp.x);
          return { x: cp.x + Math.cos(a) * cp.r, y: cp.y + Math.sin(a) * cp.r };
        },
      };
    }
  }
  const sq = guides.setSquare;
  if (sq) {
    // Along whichever side it starts at (from inside it, the nearest side).
    const { a, b, c } = setSquareCorners(sq);
    const q = local(p, sq);
    const sides: [Point, Point][] = [
      [a, b],
      [a, c],
      [b, c],
    ];
    const near = sides.map(([u, v]) => ({ u, v, ...onSegment(q, u, v) })).sort((m, n) => m.d - n.d)[0];
    const insideIt = q.x >= 0 && q.y <= 0 && q.x / b.x + q.y / c.y <= 1;
    if (near.d <= snap || insideIt) {
      return {
        of: "setSquare",
        project: (w) => world(onSegment(local(w, sq), near.u, near.v).q, sq),
      };
    }
  }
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
  if (guides.setSquare) drawSetSquare(ctx, guides.setSquare, px, font);
  if (guides.compass) drawCompass(ctx, guides.compass, px, font);
}

type Font = (size: number, weight?: number) => string;

function drawSetSquare(ctx: Ctx, sq: SetSquare, px: number, font: Font) {
  const { b, c } = setSquareCorners(sq);
  ctx.save();
  ctx.translate(sq.x, sq.y);
  ctx.rotate(sq.angle);
  ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
  ctx.strokeStyle = "rgba(39, 124, 120, 0.9)";
  ctx.lineWidth = 1.5 * px;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(b.x, 0);
  ctx.lineTo(0, c.y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // A cut-out in the middle, like a real one.
  ctx.beginPath();
  ctx.moveTo(b.x * 0.22, c.y * 0.12);
  ctx.lineTo(b.x * 0.62, c.y * 0.12);
  ctx.lineTo(b.x * 0.22, c.y * 0.52);
  ctx.closePath();
  ctx.strokeStyle = "rgba(39, 124, 120, 0.45)";
  ctx.stroke();
  // Ruler ticks along both short sides, numbered along the bottom.
  ctx.strokeStyle = "rgba(32, 31, 36, 0.7)";
  ctx.lineWidth = px;
  const tenth = RULER_UNIT / 10;
  const showTenths = tenth / px >= 4;
  ctx.beginPath();
  for (let x = 0, i = 0; x <= b.x; x += tenth, i++) {
    if (!showTenths && i % 5 !== 0) continue;
    const len = (i % 10 === 0 ? 12 : i % 5 === 0 ? 8 : 4) * px;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, -len);
  }
  for (let y = 0, i = 0; y <= -c.y; y += tenth, i++) {
    if (!showTenths && i % 5 !== 0) continue;
    const len = (i % 10 === 0 ? 12 : i % 5 === 0 ? 8 : 4) * px;
    ctx.moveTo(0, -y);
    ctx.lineTo(len, -y);
  }
  ctx.stroke();
  ctx.fillStyle = "rgba(32, 31, 36, 0.75)";
  ctx.font = font(10);
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  const every = Math.max(1, Math.ceil((24 * px) / RULER_UNIT));
  for (let n = every; n * RULER_UNIT <= b.x - 30 * px; n += every) ctx.fillText(String(n), n * RULER_UNIT, -14 * px);
  // The angles in the corners.
  ctx.font = font(11, 700);
  ctx.fillStyle = "rgba(39, 124, 120, 0.95)";
  const [atB, atC] = sq.shape === "45" ? ["45°", "45°"] : ["30°", "60°"];
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText(atB, b.x - 34 * px, -4 * px);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(atC, 4 * px, c.y + 30 * px);
  ctx.fillText("90°", 16 * px, -30 * px);
  // The button that swaps its shape.
  const w = swapButton(sq);
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "rgba(39, 124, 120, 0.9)";
  ctx.beginPath();
  ctx.roundRect(w.x - 38 * px, w.y - 12 * px, 76 * px, 24 * px, 12 * px);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#277c78";
  ctx.font = font(11, 700);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // What a tap turns it into.
  ctx.fillText(sq.shape === "45" ? "30°–60°" : "45°", w.x, w.y, 70 * px);
  ctx.restore();
  knob(ctx, turnKnob("setSquare", sq, px), px);
}

function drawCompass(ctx: Ctx, cp: Compass, px: number, font: Font) {
  const pencil = compassPencil(cp);
  const hinge = compassHinge(cp, px);
  ctx.save();
  // Where it will draw: the whole circle, faint.
  ctx.strokeStyle = "rgba(39, 124, 120, 0.45)";
  ctx.lineWidth = px;
  ctx.setLineDash([6 * px, 6 * px]);
  ctx.beginPath();
  ctx.arc(cp.x, cp.y, cp.r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // The arms.
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(39, 124, 120, 0.95)";
  ctx.lineWidth = 7 * px;
  ctx.beginPath();
  ctx.moveTo(cp.x, cp.y);
  ctx.lineTo(hinge.x, hinge.y);
  ctx.lineTo(pencil.x, pencil.y);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
  ctx.lineWidth = 3 * px;
  ctx.stroke();
  // The hinge, the needle and the pencil's tip.
  ctx.fillStyle = "#277c78";
  ctx.beginPath();
  ctx.arc(hinge.x, hinge.y, 8 * px, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#277c78";
  ctx.lineWidth = 2 * px;
  ctx.beginPath();
  ctx.arc(cp.x, cp.y, 7 * px, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#201f24";
  ctx.beginPath();
  ctx.arc(cp.x, cp.y, 2 * px, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#c94736";
  ctx.beginPath();
  ctx.arc(pencil.x, pencil.y, 5 * px, 0, Math.PI * 2);
  ctx.fill();
  // The radius, in the ruler's units, on a pill above the hinge.
  ctx.font = font(12, 700);
  const label = `r = ${(cp.r / RULER_UNIT).toFixed(1)}`;
  const lw = ctx.measureText(label).width + 14 * px;
  const lx = hinge.x - lw / 2;
  const ly = hinge.y - 34 * px;
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "rgba(39, 124, 120, 0.9)";
  ctx.lineWidth = px;
  ctx.beginPath();
  ctx.roundRect(lx, ly, lw, 20 * px, 10 * px);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#277c78";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, hinge.x, ly + 10 * px);
  ctx.restore();
  knob(ctx, turnKnob("compass", cp, px), px, "radius");
}

/** Snapped points on graph paper, and what to label them (their coordinates). */
export type GridReadout = { points: { at: Point; label: string }[] };

/** A small cross at each snapped point with its coordinates beside it. */
export function drawGridReadout(ctx: Ctx, r: GridReadout, px: number, dark: boolean) {
  ctx.save();
  ctx.font = `700 ${12 * px}px "Public Sans", ui-sans-serif, system-ui, sans-serif`;
  ctx.textBaseline = "middle";
  for (const { at, label } of r.points) {
    ctx.strokeStyle = "#c94736";
    ctx.lineWidth = 1.5 * px;
    ctx.beginPath();
    ctx.moveTo(at.x - 6 * px, at.y);
    ctx.lineTo(at.x + 6 * px, at.y);
    ctx.moveTo(at.x, at.y - 6 * px);
    ctx.lineTo(at.x, at.y + 6 * px);
    ctx.stroke();
    const w = ctx.measureText(label).width + 12 * px;
    const x = at.x + 10 * px;
    const y = at.y - 16 * px;
    ctx.fillStyle = dark ? "rgba(20, 28, 25, 0.88)" : "rgba(255, 255, 255, 0.92)";
    ctx.strokeStyle = "rgba(201, 71, 54, 0.6)";
    ctx.lineWidth = px;
    ctx.beginPath();
    ctx.roundRect(x, y - 10 * px, w, 20 * px, 10 * px);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = dark ? "#f1eee4" : "#201f24";
    ctx.fillText(label, x + 6 * px, y);
  }
  ctx.restore();
}

function knob(ctx: Ctx, at: Point, px: number, kind: "turn" | "radius" = "turn") {
  ctx.save();
  ctx.beginPath();
  ctx.arc(at.x, at.y, TURN_KNOB * px, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "rgba(39, 124, 120, 0.9)";
  ctx.lineWidth = 1.5 * px;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  if (kind === "radius") {
    // in and out arrows: drag to change the radius
    ctx.moveTo(at.x - 6 * px, at.y);
    ctx.lineTo(at.x + 6 * px, at.y);
    ctx.moveTo(at.x - 3 * px, at.y - 3 * px);
    ctx.lineTo(at.x - 6 * px, at.y);
    ctx.lineTo(at.x - 3 * px, at.y + 3 * px);
    ctx.moveTo(at.x + 3 * px, at.y - 3 * px);
    ctx.lineTo(at.x + 6 * px, at.y);
    ctx.lineTo(at.x + 3 * px, at.y + 3 * px);
  } else {
    // a turning arrow
    ctx.arc(at.x, at.y, 6 * px, -Math.PI * 0.9, Math.PI * 0.55);
  }
  ctx.stroke();
  ctx.restore();
}
