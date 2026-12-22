import type { Point, Rect } from "@/lib/canvas/geometry";
import type { GapMark, SnapLine } from "@/lib/canvas/align";
import { symmetryAxes, type SymmetryMode } from "@/lib/canvas/symmetry";
import type { Peer, Spot } from "@/lib/collab/peers";

/*
 * Things drawn over the board for pointing and lining up, in world units
 * under the camera (`px` is one screen pixel): the laser's fading trail
 * (yours and other people's), spotlights dimming the rest of the board,
 * the lines a mirror pen draws across, and smart guides while dragging.
 */

/** How long a laser trail takes to fade, in ms. */
export const LASER_MS = 700;
const LASER_RED = "#ff2d2d";

type TrailPoint = { x: number; y: number; t: number };

/** Laser trails: this tab's, and each pointing peer's (from where their cursor is drawn). */
export class LaserTrails {
  private own: TrailPoint[] = [];
  private readonly peers = new Map<string, { color: string; points: TrailPoint[] }>();

  addOwn(p: Point, now: number) {
    const last = this.own[this.own.length - 1];
    if (last && Math.hypot(last.x - p.x, last.y - p.y) < 1e-6) {
      last.t = now;
      return;
    }
    this.own.push({ x: p.x, y: p.y, t: now });
  }

  /** Follow each laser-pointing peer's cursor as it's drawn this frame. */
  notePeers(peers: readonly Peer[], cursors: ReadonlyMap<string, Point>, now: number) {
    for (const peer of peers) {
      const at = cursors.get(peer.clientId);
      if (!peer.laser || !at) continue;
      let trail = this.peers.get(peer.clientId);
      if (!trail) this.peers.set(peer.clientId, (trail = { color: peer.color, points: [] }));
      const last = trail.points[trail.points.length - 1];
      if (!last || Math.hypot(last.x - at.x, last.y - at.y) > 1e-6) trail.points.push({ x: at.x, y: at.y, t: now });
      else last.t = now;
    }
  }

  private prune(now: number) {
    const fresh = (p: TrailPoint) => now - p.t < LASER_MS;
    this.own = this.own.filter(fresh);
    for (const [id, trail] of this.peers) {
      trail.points = trail.points.filter(fresh);
      if (!trail.points.length) this.peers.delete(id);
    }
  }

  /** Anything still fading (keep painting). */
  busy(now: number): boolean {
    this.prune(now);
    return this.own.length > 0 || this.peers.size > 0;
  }

  draw(ctx: CanvasRenderingContext2D, px: number, now: number) {
    this.prune(now);
    drawTrail(ctx, this.own, LASER_RED, px, now);
    for (const trail of this.peers.values()) drawTrail(ctx, trail.points, trail.color, px, now);
  }
}

function drawTrail(ctx: CanvasRenderingContext2D, pts: readonly TrailPoint[], color: string, px: number, now: number) {
  if (!pts.length) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // A soft glow under a bright core; each piece thins and fades with age.
  for (const [width, alpha, stroke] of [
    [12, 0.18, color],
    [4, 0.95, color],
    [1.6, 0.9, "#ffffff"],
  ] as const) {
    for (let i = 1; i < pts.length; i++) {
      const life = 1 - (now - pts[i].t) / LASER_MS;
      if (life <= 0) continue;
      ctx.globalAlpha = alpha * life;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width * px * (0.35 + 0.65 * life);
      ctx.beginPath();
      ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
      ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }
  }
  // The dot where it points now.
  const head = pts[pts.length - 1];
  const life = 1 - (now - head.t) / LASER_MS;
  if (life > 0) {
    ctx.globalAlpha = life;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(head.x, head.y, 5 * px, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(head.x, head.y, 2 * px, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Dim everything outside the spotlights, with a soft bright edge round each. */
export function drawSpotlights(ctx: CanvasRenderingContext2D, spots: readonly Spot[], view: Rect, px: number) {
  if (!spots.length) return;
  const pad = 40 * px;
  const outer = { x: view.x - pad, y: view.y - pad, w: view.w + 2 * pad, h: view.h + 2 * pad };
  ctx.save();
  // Outside every circle: clip to "outside this one" for each in turn.
  for (const s of spots) {
    const path = new Path2D();
    path.rect(outer.x, outer.y, outer.w, outer.h);
    path.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.clip(path, "evenodd");
  }
  ctx.fillStyle = "rgba(14, 13, 18, 0.62)";
  ctx.fillRect(outer.x, outer.y, outer.w, outer.h);
  ctx.restore();
  ctx.save();
  for (const s of spots) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.lineWidth = 2 * px;
    ctx.strokeStyle = "rgba(255, 244, 214, 0.9)";
    ctx.shadowColor = "rgba(255, 236, 170, 0.9)";
    ctx.shadowBlur = 18;
    ctx.stroke();
  }
  ctx.restore();
}

/** The lines a mirror pen copies across, through the centre, and a dot on the centre. */
export function drawSymmetry(ctx: CanvasRenderingContext2D, mode: SymmetryMode, c: Point, view: Rect, px: number) {
  const axes = symmetryAxes(mode);
  if (!axes.length) return;
  const reach = Math.hypot(view.w, view.h) + Math.hypot(c.x - (view.x + view.w / 2), c.y - (view.y + view.h / 2));
  ctx.save();
  ctx.setLineDash([8 * px, 6 * px]);
  ctx.lineWidth = 1.25 * px;
  ctx.strokeStyle = "rgba(130, 108, 176, 0.75)";
  for (const a of axes) {
    const dx = Math.cos(a) * reach;
    const dy = Math.sin(a) * reach;
    ctx.beginPath();
    ctx.moveTo(c.x - dx, c.y - dy);
    ctx.lineTo(c.x + dx, c.y + dy);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.fillStyle = "#826cb0";
  ctx.beginPath();
  ctx.arc(c.x, c.y, 4 * px, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

const GUIDE = "#e2468a";

/** Smart guides: a line along what lined up, and arrows over equal gaps. */
export function drawSnapGuides(ctx: CanvasRenderingContext2D, lines: readonly SnapLine[], gaps: readonly GapMark[], px: number) {
  if (!lines.length && !gaps.length) return;
  ctx.save();
  ctx.strokeStyle = GUIDE;
  ctx.fillStyle = GUIDE;
  ctx.lineWidth = 1 * px;
  for (const l of lines) {
    ctx.beginPath();
    if (l.axis === "x") {
      ctx.moveTo(l.at, l.from - 6 * px);
      ctx.lineTo(l.at, l.to + 6 * px);
    } else {
      ctx.moveTo(l.from - 6 * px, l.at);
      ctx.lineTo(l.to + 6 * px, l.at);
    }
    ctx.stroke();
  }
  for (const g of gaps) {
    for (const s of g.spans) {
      const a = g.axis === "x" ? { x: s.from, y: s.at } : { x: s.at, y: s.from };
      const b = g.axis === "x" ? { x: s.to, y: s.at } : { x: s.at, y: s.to };
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      // little end bars
      const n = g.axis === "x" ? { x: 0, y: 5 * px } : { x: 5 * px, y: 0 };
      for (const e of [a, b]) {
        ctx.beginPath();
        ctx.moveTo(e.x - n.x, e.y - n.y);
        ctx.lineTo(e.x + n.x, e.y + n.y);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}
