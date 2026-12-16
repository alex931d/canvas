import {
  contentBounds,
  elementBounds,
  padRect,
  type Rect,
} from "@/lib/canvas/geometry";
import type { CanvasElement, DrawingData } from "@/lib/canvas/schema";

/*
 * What a public board shows: a snapshot of the whole board, one mind map,
 * or one frame (a study guide), with the part of the world to look at; and
 * the words on it, for search engines and screen readers.
 */

export type PublishKind = "board" | "mindmap" | "frame";

/** A published snapshot: the elements, the background, and the area to show. */
export type BoardSnapshot = {
  version: 2;
  background: string;
  elements: CanvasElement[];
  view: Rect;
};

const touches = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** The snapshot for a kind of publication, or null if its element isn't on the board (or the board is empty). */
export function snapshotOf(
  data: DrawingData,
  kind: PublishKind,
  elementId?: string | null,
): BoardSnapshot | null {
  const { background, elements } = data;
  if (kind === "board") {
    const box = contentBounds(elements);
    return box
      ? {
          version: 2,
          background,
          elements: [...elements],
          view: padRect(box, 48),
        }
      : null;
  }
  const el = elements.find((e) => e.id === elementId);
  if (!el || el.type !== kind) return null;
  if (el.type === "mindmap")
    return {
      version: 2,
      background,
      elements: [el],
      view: padRect(elementBounds(el), 32),
    };
  if (el.type !== "frame") return null;
  // A frame: everything drawn over it (erasers too, which cut what's under them).
  const view = { x: el.x, y: el.y, w: el.w, h: el.h };
  return {
    version: 2,
    background,
    elements: elements.filter(
      (e) => e.id === el.id || touches(view, elementBounds(e)),
    ),
    view,
  };
}

/** Mind map ideas from its Orbit code: the quoted names after map and node. */
const mindmapWords = (source: string) =>
  [...source.matchAll(/\b(?:map|node)\s+"((?:[^"\\]|\\.)*)"/g)].map((m) =>
    m[1].replace(/\\"/g, '"'),
  );

/** The words on a board, in reading order (top to bottom, left to right), grouped under frame titles. */
export function boardText(
  elements: readonly CanvasElement[],
): { heading: string | null; lines: string[] }[] {
  const words = (e: CanvasElement): string[] => {
    switch (e.type) {
      case "text":
        return [e.text];
      case "math":
        return [e.source];
      case "theorem":
        return [`${e.title}`, e.body].filter(Boolean);
      case "flashcard":
        return [e.front, e.back].filter(Boolean);
      case "kanban":
        return [
          e.title,
          ...e.columns.flatMap((c) =>
            c.cards.map((k) => `${c.title}: ${k.text}`),
          ),
        ];
      case "mindmap":
        return mindmapWords(e.source);
      case "graph":
        return e.fns.map((f) => f.expr);
      default:
        return [];
    }
  };
  const byPlace = (a: CanvasElement, b: CanvasElement) => {
    const ra = elementBounds(a);
    const rb = elementBounds(b);
    return Math.abs(ra.y - rb.y) > 20 ? ra.y - rb.y : ra.x - rb.x;
  };
  const frames = elements
    .filter((e) => e.type === "frame")
    .sort((a, b) =>
      a.type === "frame" && b.type === "frame" ? a.order - b.order : 0,
    );
  const used = new Set<string>();
  const groups: { heading: string | null; lines: string[] }[] = [];
  for (const f of frames) {
    if (f.type !== "frame") continue;
    const box = { x: f.x, y: f.y, w: f.w, h: f.h };
    const inside = elements
      .filter(
        (e) =>
          e.type !== "frame" &&
          !used.has(e.id) &&
          touches(box, elementBounds(e)),
      )
      .sort(byPlace);
    inside.forEach((e) => used.add(e.id));
    groups.push({ heading: f.title, lines: inside.flatMap(words) });
  }
  const rest = elements
    .filter((e) => e.type !== "frame" && !used.has(e.id))
    .sort(byPlace)
    .flatMap(words);
  if (rest.length) groups.push({ heading: null, lines: rest });
  return groups
    .map((g) => ({ ...g, lines: g.lines.map((l) => l.trim()).filter(Boolean) }))
    .filter((g) => g.heading || g.lines.length);
}

/** A description for search results when the owner didn't write one: the first words on the board. */
export function autoDescription(
  elements: readonly CanvasElement[],
  most = 160,
) {
  const all = boardText(elements)
    .flatMap((g) => [g.heading, ...g.lines])
    .filter(Boolean)
    .join(" · ")
    .replace(/\s+/g, " ");
  return all.length > most ? `${all.slice(0, most - 1).trimEnd()}…` : all;
}
