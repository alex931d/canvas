import { elementBounds, unionRects, type Rect } from "./geometry";
import type { CanvasElement } from "./schema";

/*
 * A worked solution as steps: the selected writing split into lines, top
 * to bottom, for showing one line at a time (src/components/editor/step-through.tsx).
 * Everything selected counts, not only the writing: a fraction bar or an
 * arrow joins the line it sits in, and something much taller than a line of
 * writing (a diagram, a graph) is a step of its own.
 */

export type Step = { ids: string[]; box: Rect };

export function stepLines(elements: readonly CanvasElement[]): Step[] {
  const items = elements
    .filter((e) => e.type !== "frame")
    .map((e) => ({ id: e.id, box: elementBounds(e) }))
    .filter((i) => Number.isFinite(i.box.y) && Number.isFinite(i.box.h));
  if (!items.length) return [];
  // A line's usual height, from the writing-sized things.
  const heights = items.map((i) => i.box.h).sort((a, b) => a - b);
  const typical = Math.max(8, heights[Math.floor(heights.length / 2)]);
  const tall = (h: number) => h > typical * 3.2;

  const lines: { ids: string[]; top: number; bottom: number; alone: boolean }[] = [];
  const ordered = [...items].sort((a, b) => a.box.y + a.box.h / 2 - (b.box.y + b.box.h / 2));
  for (const it of ordered) {
    const top = it.box.y;
    const bottom = it.box.y + it.box.h;
    if (tall(it.box.h)) {
      lines.push({ ids: [it.id], top, bottom, alone: true });
      continue;
    }
    // Thin things (a fraction bar, an underline) belong to the line their middle is in.
    const thin = it.box.h < typical * 0.25;
    const mid = top + it.box.h / 2;
    const line = lines.find((l) => {
      if (l.alone) return false;
      if (thin) return mid >= l.top - typical * 0.5 && mid <= l.bottom + typical * 0.5;
      const overlap = Math.min(bottom, l.bottom) - Math.max(top, l.top);
      return overlap > 0.4 * Math.min(bottom - top || 1, l.bottom - l.top || 1);
    });
    if (line) {
      line.ids.push(it.id);
      line.top = Math.min(line.top, top);
      line.bottom = Math.max(line.bottom, bottom);
    } else lines.push({ ids: [it.id], top, bottom, alone: false });
  }
  // A line that has grown into the next (a tall fraction) takes it in.
  lines.sort((a, b) => a.top - b.top);
  const merged: typeof lines = [];
  for (const l of lines) {
    const prev = merged[merged.length - 1];
    if (
      prev &&
      !prev.alone &&
      !l.alone &&
      l.top + l.bottom - (prev.top + prev.bottom) < 0.5 * Math.min(prev.bottom - prev.top, l.bottom - l.top)
    ) {
      prev.ids.push(...l.ids);
      prev.top = Math.min(prev.top, l.top);
      prev.bottom = Math.max(prev.bottom, l.bottom);
    } else merged.push({ ...l, ids: [...l.ids] });
  }
  const byId = new Map(items.map((i) => [i.id, i.box]));
  return merged.map((l) => ({ ids: l.ids, box: unionRects(l.ids.map((id) => byId.get(id)!))! }));
}
