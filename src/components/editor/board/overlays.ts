import { elementBounds, padRect, rectFromPoints, unionRects, type Point, type Rect } from "@/lib/canvas/geometry";
import { findCard, kanbanLayout } from "@/lib/canvas/kanban";
import { drawCard } from "@/lib/canvas/kanban-render";
import type { CanvasElement } from "@/lib/canvas/schema";
import type { Peer, Spot } from "@/lib/collab/peers";
import type { GapMark, SnapLine } from "@/lib/canvas/align";
import type { SymmetryMode } from "@/lib/canvas/symmetry";
import { drawSnapGuides, drawSpotlights, drawSymmetry, type LaserTrails } from "./pointer-fx";
import { initials } from "./avatars";
import type { Interaction } from "./types";

/*
 * What's drawn over the drawing itself, the same thickness at any zoom:
 * selection boxes and handles, the lasso, the marquee, the eraser's ring,
 * a to-do card being dragged, and other people's selections and cursors.
 * Everything here is in world coordinates under the camera's transform;
 * `px` is one screen pixel.
 */

const ACCENT = "#277c78";

export function corners(b: Rect): [number, number][] {
  return [
    [b.x, b.y],
    [b.x + b.w, b.y],
    [b.x, b.y + b.h],
    [b.x + b.w, b.y + b.h],
  ];
}

export function tracePolygon(ctx: CanvasRenderingContext2D, poly: readonly Point[]) {
  ctx.beginPath();
  ctx.moveTo(poly[0].x, poly[0].y);
  for (const p of poly.slice(1)) ctx.lineTo(p.x, p.y);
  ctx.closePath();
}

export type OverlayInput = {
  px: number;
  interaction: Interaction;
  /** Elements as shown (with a move or resize in progress applied). */
  elements: readonly CanvasElement[];
  /** Elements as committed (for a dragged card's board). */
  committed: readonly CanvasElement[];
  selected: readonly string[];
  selectionBox: Rect | null;
  lassoRegion: Point[] | null;
  /** The pixel eraser's ring, where the pointer is. */
  eraser: { at: Point; size: number } | null;
  peers: readonly Peer[];
  /** Where each peer's cursor is drawn this frame (see PeerCursors). */
  cursors: ReadonlyMap<string, Point>;
  /** A peer's profile picture, if it has loaded. */
  avatar: (peer: Peer) => HTMLImageElement | null;
  /** A search result's spot, pulsing for a moment (t from 0 to 1). */
  found?: { rect: Rect; t: number } | null;
  /** The world shown, and the time (for fading laser trails). */
  view?: Rect;
  now?: number;
  /** Spotlights on (yours and other people's): the rest of the board is dimmed. */
  spots?: readonly Spot[];
  laser?: LaserTrails | null;
  /** The mirror pen's lines, while it's on. */
  symmetry?: { mode: SymmetryMode; center: Point } | null;
  /** Smart guides while dragging. */
  snap?: { lines: readonly SnapLine[]; gaps: readonly GapMark[] } | null;
};

export function drawOverlays(ctx: CanvasRenderingContext2D, o: OverlayInput) {
  const { px, interaction: inter } = o;
  ctx.save();
  if (o.view && o.spots?.length) drawSpotlights(ctx, o.spots, o.view, px);
  if (o.view && o.symmetry) drawSymmetry(ctx, o.symmetry.mode, o.symmetry.center, o.view, px);
  if (o.found) {
    const { rect: r, t } = o.found;
    const pad = 10 * px;
    const fade = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
    const pulse = 1 + 0.5 * Math.sin(t * Math.PI * 5);
    ctx.globalAlpha = Math.max(0, fade);
    ctx.beginPath();
    ctx.roundRect(r.x - pad, r.y - pad, r.w + 2 * pad, r.h + 2 * pad, 10 * px);
    ctx.fillStyle = "rgba(245,197,66,0.18)";
    ctx.fill();
    ctx.lineWidth = 3 * px * pulse;
    ctx.strokeStyle = "#e0a91e";
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (o.lassoRegion && o.lassoRegion.length > 2) {
    tracePolygon(ctx, o.lassoRegion);
    ctx.fillStyle = "rgba(39,124,120,0.06)";
    ctx.fill();
    ctx.setLineDash([6 * px, 5 * px]);
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 1.5 * px;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const oneLine = o.selected.length === 1 ? o.elements.find((e) => e.id === o.selected[0] && e.type === "line") : undefined;
  if (oneLine?.type === "line" && inter.kind !== "lasso" && inter.kind !== "marquee") {
    // A line: a round handle on each end, filled when that end is attached to something.
    const target = inter.kind === "lineEnd" && inter.target ? o.elements.find((e) => e.id === inter.target) : null;
    if (target) {
      const tb = padRect(elementBounds(target), 6 * px);
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 2 * px;
      ctx.setLineDash([5 * px, 4 * px]);
      ctx.strokeRect(tb.x, tb.y, tb.w, tb.h);
      ctx.setLineDash([]);
    }
    for (const [x, y, on] of [
      [oneLine.x1, oneLine.y1, !!oneLine.start],
      [oneLine.x2, oneLine.y2, !!oneLine.end],
    ] as const) {
      ctx.beginPath();
      ctx.arc(x, y, 6 * px, 0, Math.PI * 2);
      ctx.fillStyle = on ? ACCENT : "#ffffff";
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 1.5 * px;
      ctx.fill();
      ctx.stroke();
    }
  } else if (o.selectionBox && inter.kind !== "lasso" && inter.kind !== "marquee") {
    drawSelection(ctx, o.selectionBox, o.selected, o.elements, !o.lassoRegion, px);
  }
  if (inter.kind === "card" && inter.active) drawDraggedCard(ctx, inter, o.committed);
  if (inter.kind === "marquee") {
    const r = rectFromPoints(inter.start, inter.current);
    ctx.fillStyle = "rgba(39,124,120,0.08)";
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 1 * px;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
  }
  if (inter.kind === "lasso" && inter.points.length > 1) {
    ctx.beginPath();
    ctx.moveTo(inter.points[0].x, inter.points[0].y);
    for (const q of inter.points) ctx.lineTo(q.x, q.y);
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 2 * px;
    ctx.setLineDash([6 * px, 5 * px]);
    ctx.stroke();
  }
  if (o.eraser) {
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(o.eraser.at.x, o.eraser.at.y, o.eraser.size / 2, 0, Math.PI * 2);
    // A light halo under a dark ring, so it shows on white paper and the chalkboard alike.
    ctx.lineWidth = 4 * px;
    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.stroke();
    ctx.lineWidth = 1.5 * px;
    ctx.strokeStyle = "rgba(32,31,36,0.8)";
    ctx.stroke();
  }
  if (o.snap) drawSnapGuides(ctx, o.snap.lines, o.snap.gaps, px);
  if (o.peers.length) drawPeers(ctx, o.peers, o.elements, o.cursors, o.avatar, px);
  if (o.laser) o.laser.draw(ctx, px, o.now ?? performance.now());
  ctx.restore();
}

/** The selection's box with its corner handles; with several things, a dashed box round each. */
function drawSelection(
  ctx: CanvasRenderingContext2D,
  box: Rect,
  selected: readonly string[],
  elements: readonly CanvasElement[],
  eachBox: boolean,
  px: number,
) {
  const b = padRect(box, 4 * px);
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 1.5 * px;
  ctx.strokeRect(b.x, b.y, b.w, b.h);
  if (selected.length > 1 && eachBox) {
    const set = new Set(selected);
    ctx.setLineDash([3 * px, 3 * px]);
    for (const el of elements) {
      if (!set.has(el.id)) continue;
      const eb = elementBounds(el);
      ctx.strokeRect(eb.x, eb.y, eb.w, eb.h);
    }
    ctx.setLineDash([]);
  }
  const hs = 9 * px;
  ctx.fillStyle = "#ffffff";
  for (const [hx, hy] of corners(b)) {
    ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs);
    ctx.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs);
  }
}

/** Other people: what they have selected (dashed, in their colour), then their cursors on top. */
function drawPeers(
  ctx: CanvasRenderingContext2D,
  peers: readonly Peer[],
  elements: readonly CanvasElement[],
  cursors: ReadonlyMap<string, Point>,
  avatar: (peer: Peer) => HTMLImageElement | null,
  px: number,
) {
  const byId = new Map(elements.map((e) => [e.id, e]));
  ctx.setLineDash([5 * px, 4 * px]);
  ctx.lineWidth = 1.5 * px;
  for (const peer of peers) {
    const b = unionRects(peer.selection.flatMap((id) => (byId.has(id) ? [elementBounds(byId.get(id)!)] : [])));
    if (!b) continue;
    const r = padRect(b, 6 * px);
    ctx.strokeStyle = peer.color;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
  }
  ctx.setLineDash([]);
  for (const peer of peers) {
    const at = cursors.get(peer.clientId);
    if (at) drawPeerCursor(ctx, at, peer, avatar(peer), px);
  }
}

/**
 * Other people's cursors glide toward where they really are, rather than
 * jumping with each update. One per board; `step` once per painted frame.
 */
export class PeerCursors {
  private readonly at = new Map<string, Point>();
  /** Some cursor hasn't arrived yet: keep painting. */
  moving = false;

  step(peers: readonly Peer[], z: number): ReadonlyMap<string, Point> {
    let moving = false;
    const live = new Set<string>();
    for (const peer of peers) {
      if (!peer.cursor) continue;
      live.add(peer.clientId);
      const target = peer.cursor;
      const prev = this.at.get(peer.clientId);
      let next = target;
      if (prev) {
        const dx = target.x - prev.x;
        const dy = target.y - prev.y;
        if (Math.hypot(dx, dy) * z > 0.5) {
          next = { x: prev.x + dx * 0.35, y: prev.y + dy * 0.35 };
          moving = true;
        }
      }
      this.at.set(peer.clientId, next);
    }
    for (const id of this.at.keys()) if (!live.has(id)) this.at.delete(id);
    this.moving = moving;
    return this.at;
  }
}

/**
 * Someone else's pointer, the same size at any zoom: an arrow in their
 * colour, their profile picture (or initials) in a ring of it, and their name.
 */
export function drawPeerCursor(
  ctx: CanvasRenderingContext2D,
  at: Point,
  peer: Pick<Peer, "name" | "color">,
  picture: HTMLImageElement | null,
  px: number,
) {
  const { name, color } = peer;
  const arrow = [
    [0, 0],
    [0, 17],
    [4.6, 12.6],
    [7.6, 19.4],
    [10.6, 18.1],
    [7.7, 11.6],
    [13.6, 11.6],
  ];
  ctx.beginPath();
  arrow.forEach(([x, y], i) => (i ? ctx.lineTo(at.x + x * px, at.y + y * px) : ctx.moveTo(at.x + x * px, at.y + y * px)));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 1.5 * px;
  ctx.strokeStyle = "#ffffff";
  ctx.stroke();

  // The picture: a circle below and right of the arrow's tip, ringed in their colour.
  const r = 12 * px;
  const cx = at.x + 12 * px + r;
  const cy = at.y + 19 * px + r;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 2 * px, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  if (picture) {
    // Cover the circle, cropping the longer side.
    const s = Math.min(picture.naturalWidth, picture.naturalHeight);
    const sx = (picture.naturalWidth - s) / 2;
    const sy = (picture.naturalHeight - s) / 2;
    ctx.drawImage(picture, sx, sy, s, s, cx - r, cy - r, r * 2, r * 2);
  } else {
    ctx.fillStyle = color;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 ${10 * px}px "Public Sans Variable", ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(initials(name), cx, cy + 0.5 * px);
  }
  ctx.restore();

  const label = name.length > 24 ? `${name.slice(0, 23)}…` : name;
  ctx.font = `700 ${12 * px}px "Public Sans Variable", ui-sans-serif, system-ui, sans-serif`;
  const w = ctx.measureText(label).width + 12 * px;
  const h = 20 * px;
  const x = cx + r + 6 * px;
  const y = cy - h / 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6 * px);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(label, x + 6 * px, y + h / 2 + 0.5 * px);
}

/** A to-do card following the pointer, tilted a little, with a shadow. */
export function drawDraggedCard(
  ctx: CanvasRenderingContext2D,
  inter: Extract<Interaction, { kind: "card" }>,
  elements: readonly CanvasElement[],
) {
  const board = elements.find((e) => e.id === inter.boardId);
  if (board?.type !== "kanban") return;
  const found = findCard(board, inter.cardId);
  if (!found) return;
  const box = kanbanLayout(board)
    .columns.find((c) => c.column.id === found.column.id)
    ?.cards.find((c) => c.card.id === inter.cardId);
  if (!box) return;
  const s = board.scale;
  const rect = { x: inter.at.x - inter.grab.x, y: inter.at.y - inter.grab.y, w: box.rect.w, h: box.rect.h };
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(0.035);
  ctx.translate(-cx, -cy);
  ctx.fillStyle = "rgba(32,31,36,0.14)";
  ctx.beginPath();
  ctx.roundRect(rect.x + 3 * s, rect.y + 7 * s, rect.w, rect.h, 8 * s);
  ctx.fill();
  drawCard(ctx, { card: box.card, rect, lines: box.lines }, s, found.column.color, false);
  ctx.restore();
}
