import { elementBounds, type Point, type Rect } from "./geometry";
import type { CanvasElement, LineElement } from "./schema";

/*
 * Connectors that stick: a line or arrow whose end was dropped on a shape,
 * note, equation, card, mind map… stays attached to it. The end sits on the
 * shape's edge, aimed at the line's other end, and follows when the shape
 * moves or changes size. Deleting the shape leaves the line where it was.
 *
 * Attached lines are recomputed wherever elements change, in the same
 * change (src/lib/collab/doc.ts), so undo and other people see one edit.
 */

/** What an end can be attached to. */
const BINDABLE = new Set<CanvasElement["type"]>([
  "rect",
  "ellipse",
  "text",
  "math",
  "image",
  "graph",
  "flashcard",
  "theorem",
  "code",
  "mindmap",
  "kanban",
  "gif",
  "video",
  "voice",
  "lab",
]);
export const canAttach = (el: CanvasElement) => BINDABLE.has(el.type);

/** The gap between an attached end and its shape's edge, in world units. */
const GAP = 6;

function centre(r: Rect): Point {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

/** Where a line from `toward` to the middle of `el` meets its edge (plus a small gap). */
export function edgePoint(el: CanvasElement, toward: Point): Point {
  const b = elementBounds(el);
  const c = centre(b);
  let dx = toward.x - c.x;
  let dy = toward.y - c.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return c;
  dx /= len;
  dy /= len;
  const hw = b.w / 2,
    hh = b.h / 2;
  let t: number;
  if (el.type === "ellipse") {
    t = 1 / Math.sqrt((dx * dx) / (hw * hw || 1) + (dy * dy) / (hh * hh || 1));
  } else {
    t = Math.min(
      Math.abs(dx) > 1e-9 ? hw / Math.abs(dx) : Infinity,
      Math.abs(dy) > 1e-9 ? hh / Math.abs(dy) : Infinity,
    );
  }
  t = Math.min(t + GAP, len); // never past the other end
  return { x: c.x + dx * t, y: c.y + dy * t };
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** A line laid out from what its ends are attached to (unchanged ends where they aren't, or the shape is gone). */
export function layoutLine(
  line: LineElement,
  byId: ReadonlyMap<string, CanvasElement>,
): LineElement {
  const a = line.start ? byId.get(line.start.id) : undefined;
  const b = line.end ? byId.get(line.end.id) : undefined;
  let next: LineElement = line;
  // Attachments to things that are gone are dropped.
  if ((line.start && !a) || (line.end && !b)) {
    const { start, end, ...rest } = line;
    next = {
      ...rest,
      ...(a ? { start } : {}),
      ...(b ? { end } : {}),
    } as LineElement;
  }
  if (!a && !b) return next;
  // Aim each end at the other end's shape (its middle), or at the free end.
  const freeA = { x: line.x1, y: line.y1 };
  const freeB = { x: line.x2, y: line.y2 };
  const aimA = b ? centre(elementBounds(b)) : freeB;
  const aimB = a ? centre(elementBounds(a)) : freeA;
  const p1 = a ? edgePoint(a, aimA) : freeA;
  const p2 = b ? edgePoint(b, aimB) : freeB;
  if (
    r1(p1.x) === line.x1 &&
    r1(p1.y) === line.y1 &&
    r1(p2.x) === line.x2 &&
    r1(p2.y) === line.y2 &&
    next === line
  )
    return line;
  return { ...next, x1: r1(p1.x), y1: r1(p1.y), x2: r1(p2.x), y2: r1(p2.y) };
}

/**
 * The attached lines a change moves: given the drawing before and the
 * elements changed (null: deleted), every line attached to one of them (or
 * itself changed) laid out again. Lines that come out the same are left out.
 */
export function connectorFixes(
  before: readonly CanvasElement[],
  changed: ReadonlyMap<string, CanvasElement | null>,
): LineElement[] {
  if (changed.size === 0) return [];
  const byId = new Map<string, CanvasElement>();
  for (const e of before) {
    const c = changed.has(e.id) ? changed.get(e.id) : e;
    if (c) byId.set(e.id, c);
  }
  for (const [id, c] of changed) if (c && !byId.has(id)) byId.set(id, c);
  const out: LineElement[] = [];
  for (const el of byId.values()) {
    if (el.type !== "line" || (!el.start && !el.end)) continue;
    const touched =
      changed.has(el.id) ||
      (el.start && changed.has(el.start.id)) ||
      (el.end && changed.has(el.end.id));
    if (!touched) continue;
    const laid = layoutLine(el, byId);
    if (laid !== el) out.push(laid);
  }
  return out;
}

/** The topmost thing an end could attach to at `p` (within `slop` world units), not the line itself. */
export function attachTarget(
  elements: readonly CanvasElement[],
  p: Point,
  slop: number,
  not: string,
): CanvasElement | null {
  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i];
    if (el.id === not || !canAttach(el)) continue;
    const b = elementBounds(el);
    if (
      p.x >= b.x - slop &&
      p.x <= b.x + b.w + slop &&
      p.y >= b.y - slop &&
      p.y <= b.y + b.h + slop
    )
      return el;
  }
  return null;
}

/**
 * Attach a line's ends to whatever they were dropped on (`which`: one end,
 * or both), detaching an end dropped on empty board, and lay it out.
 */
export function attachEnds(
  line: LineElement,
  elements: readonly CanvasElement[],
  slop: number,
  which: "start" | "end" | "both" = "both",
): LineElement {
  let next: LineElement = { ...line };
  if (which !== "end") {
    const t = attachTarget(elements, { x: line.x1, y: line.y1 }, slop, line.id);
    if (t) next.start = { id: t.id };
    else delete next.start;
  }
  if (which !== "start") {
    const t = attachTarget(elements, { x: line.x2, y: line.y2 }, slop, line.id);
    // both ends on one shape: only the start sticks
    if (t && t.id !== next.start?.id) next.end = { id: t.id };
    else delete next.end;
  }
  const byId = new Map(elements.map((e) => [e.id, e]));
  next = layoutLine(next, byId);
  return next;
}

/** A line moved on its own lets go of what its ends were attached to (unless those moved with it). */
export function detachMoved(
  line: LineElement,
  moved: ReadonlySet<string>,
): LineElement {
  if (!line.start && !line.end) return line;
  const keepStart = line.start && moved.has(line.start.id);
  const keepEnd = line.end && moved.has(line.end.id);
  if ((line.start && !keepStart) || (line.end && !keepEnd)) {
    const { start, end, ...rest } = line;
    return {
      ...rest,
      ...(keepStart ? { start } : {}),
      ...(keepEnd ? { end } : {}),
    } as LineElement;
  }
  return line;
}
