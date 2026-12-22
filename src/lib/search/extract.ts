import { createHash } from "node:crypto";
import { layerOf, type Layer } from "@/lib/canvas/layers";
import type { CanvasElement } from "@/lib/canvas/schema";
import { latexToExpr } from "@/lib/math/tex-plain";

/*
 * What can be searched on a board (src/lib/search/indexer.ts):
 *
 *  - typed things, read straight from the elements: text, maths (as typed,
 *    and in plain form), mind maps, to-do cards, code, flashcards, graphs'
 *    equations, frame titles;
 *  - patches of handwriting (and the shapes drawn with it), to be read by the
 *    AI: strokes close together are one patch, each on its own layer, known
 *    by a hash of what's in it.
 *
 * Runs on the server, where text can't be measured, so boxes are estimated.
 */

export type Box = { x: number; y: number; w: number; h: number };
export type Entry = { kind: "text" | "math" | "title"; layer: Layer; elementId: string | null; text: string; box: Box | null };

/** Where an element is, without measuring text (the server has no canvas). */
export function roughBounds(el: CanvasElement): Box | null {
  switch (el.type) {
    case "stroke":
    case "eraser": {
      const p = el.points;
      if (p.length < 2) return null;
      let x0 = Infinity,
        y0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity;
      for (let i = 0; i + 1 < p.length; i += 2) {
        x0 = Math.min(x0, p[i]);
        x1 = Math.max(x1, p[i]);
        y0 = Math.min(y0, p[i + 1]);
        y1 = Math.max(y1, p[i + 1]);
      }
      const r = el.size / 2;
      return { x: x0 - r, y: y0 - r, w: x1 - x0 + 2 * r, h: y1 - y0 + 2 * r };
    }
    case "line":
      return { x: Math.min(el.x1, el.x2), y: Math.min(el.y1, el.y2), w: Math.abs(el.x2 - el.x1), h: Math.abs(el.y2 - el.y1) };
    case "text": {
      const lines = el.text.split("\n");
      const longest = Math.max(...lines.map((l) => l.length));
      return { x: el.x, y: el.y, w: Math.max(el.fontSize, longest * el.fontSize * 0.55), h: lines.length * el.fontSize * 1.25 };
    }
    default: {
      const e = el as unknown as { x?: number; y?: number; w?: number; h?: number };
      if (typeof e.x !== "number" || typeof e.y !== "number") return null;
      const w = e.w ?? 0;
      const h = e.h ?? 0;
      return { x: Math.min(e.x, e.x + w), y: Math.min(e.y, e.y + h), w: Math.abs(w), h: Math.abs(h) };
    }
  }
}

const WORDY = new Set([
  "text",
  "title",
  "label",
  "front",
  "back",
  "question",
  "answer",
  "note",
  "body",
  "name",
  "caption",
  "statement",
  "proof",
]);

function words(v: unknown, out: string[], depth = 0) {
  if (depth > 6 || out.length > 400) return;
  if (Array.isArray(v)) for (const x of v) words(x, out, depth + 1);
  else if (v && typeof v === "object") {
    for (const [k, x] of Object.entries(v)) {
      if (typeof x === "string") {
        if (WORDY.has(k) && x.trim() && !/^(data:|https?:)/.test(x)) out.push(x.trim());
      } else words(x, out, depth + 1);
    }
  }
}

/** The typed things on a board, and its title. */
export function typedEntries(title: string, elements: readonly CanvasElement[]): Entry[] {
  const out: Entry[] = [];
  if (title.trim()) out.push({ kind: "title", layer: "sketch", elementId: null, text: title.trim().slice(0, 500), box: null });
  for (const el of elements) {
    const layer = layerOf(el);
    const box = roughBounds(el);
    const push = (kind: Entry["kind"], text: string) => {
      const t = text.replace(/\s+/g, " ").trim();
      if (t) out.push({ kind, layer, elementId: el.id, text: t.slice(0, 4000), box });
    };
    switch (el.type) {
      case "stroke":
      case "eraser":
      case "line":
      case "rect":
      case "ellipse":
      case "image":
        break;
      case "math": {
        const plain = el.syntax === "tex" ? latexToExpr(el.source) : "";
        push("math", plain && plain !== el.source ? `${el.source} ${plain}` : el.source);
        break;
      }
      case "graph":
        push(
          "math",
          el.fns.map((f) => (f.kind === "polar" ? `r = ${f.expr}` : f.kind && f.kind !== "y" ? f.expr : `y = ${f.expr}`)).join("; "),
        );
        break;
      case "code":
        push("text", `${el.title ?? ""} ${el.source}`);
        break;
      case "mindmap":
        // Its words, without the Orbit layout syntax.
        push("text", el.source.replace(/[{}[\]()<>:=#*|\\-]+/g, " "));
        break;
      default: {
        const found: string[] = [];
        words(el, found);
        push(el.type === "frame" ? "title" : "text", found.join(" · "));
      }
    }
  }
  return out;
}

export type InkRegion = { hash: string; layer: Layer; box: Box; elements: CanvasElement[] };

const INKY = new Set(["stroke", "line", "rect", "ellipse"]);
const GAP = 36;
const MAX_REGIONS = 30;

/** Patches of handwriting (with the lines and shapes drawn among it), biggest first. */
export function inkRegions(elements: readonly CanvasElement[]): InkRegion[] {
  const items = elements
    .filter((e) => INKY.has(e.type) && !(e.type === "stroke" && (e.brush === "highlighter" || e.fill)))
    .map((e) => ({ el: e, box: roughBounds(e)!, layer: layerOf(e) }))
    .filter((i) => i.box && Number.isFinite(i.box.x));
  // Union-find over things whose boxes (grown by GAP) touch, on the same layer.
  const parent = items.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const order = items.map((_, i) => i).sort((a, b) => items[a].box.x - items[b].box.x);
  for (let a = 0; a < order.length; a++) {
    const A = items[order[a]];
    for (let b = a + 1; b < order.length; b++) {
      const B = items[order[b]];
      if (B.box.x > A.box.x + A.box.w + GAP) break;
      if (A.layer !== B.layer) continue;
      if (B.box.y <= A.box.y + A.box.h + GAP && A.box.y <= B.box.y + B.box.h + GAP) parent[find(order[a])] = find(order[b]);
    }
  }
  const groups = new Map<number, typeof items>();
  items.forEach((it, i) => {
    const r = find(i);
    groups.set(r, [...(groups.get(r) ?? []), it]);
  });
  const regions: (InkRegion & { ink: number })[] = [];
  for (const g of groups.values()) {
    const strokes = g.filter((i) => i.el.type === "stroke");
    const ink = strokes.reduce((n, i) => n + (i.el as { points: number[] }).points.length / 2, 0);
    if (!strokes.length || ink < 12) continue;
    const x = Math.min(...g.map((i) => i.box.x));
    const y = Math.min(...g.map((i) => i.box.y));
    const box = { x, y, w: Math.max(...g.map((i) => i.box.x + i.box.w)) - x, h: Math.max(...g.map((i) => i.box.y + i.box.h)) - y };
    const els = g.map((i) => i.el).sort((a, b) => (a.id < b.id ? -1 : 1));
    const hash = createHash("sha1").update(JSON.stringify(els)).digest("hex").slice(0, 24);
    regions.push({ hash, layer: g[0].layer, box, elements: els, ink });
  }
  return regions
    .sort((a, b) => b.ink - a.ink)
    .slice(0, MAX_REGIONS)
    .map(({ ink: _ink, ...r }) => (void _ink, r));
}

/** A patch as an SVG picture: ink on white, light colours (chalk) darkened so it reads. */
export function regionSvg(region: InkRegion, maxSide = 1100): { svg: string; width: number; height: number } {
  const pad = 16;
  const b = { x: region.box.x - pad, y: region.box.y - pad, w: region.box.w + 2 * pad, h: region.box.h + 2 * pad };
  const scale = Math.min(3, maxSide / Math.max(b.w, b.h));
  const width = Math.max(1, Math.round(b.w * scale));
  const height = Math.max(1, Math.round(b.h * scale));
  const ink = (c: string) => {
    const n = parseInt(c.slice(1), 16);
    const luma = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
    return luma > 190 ? "#333333" : c;
  };
  const parts: string[] = [];
  for (const el of region.elements) {
    if (el.type === "stroke") {
      const p = el.points;
      let d = `M${p[0]} ${p[1]}`;
      for (let i = 2; i + 1 < p.length; i += 2) d += `L${p[i]} ${p[i + 1]}`;
      if (p.length === 2) d += `l0.1 0`;
      parts.push(
        `<path d="${d}" stroke="${ink(el.color)}" stroke-width="${el.size}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
      );
    } else if (el.type === "line") {
      parts.push(
        `<line x1="${el.x1}" y1="${el.y1}" x2="${el.x2}" y2="${el.y2}" stroke="${ink(el.color)}" stroke-width="${el.size}" stroke-linecap="round"/>`,
      );
    } else if (el.type === "rect") {
      const x = Math.min(el.x, el.x + el.w);
      const y = Math.min(el.y, el.y + el.h);
      parts.push(
        `<rect x="${x}" y="${y}" width="${Math.abs(el.w)}" height="${Math.abs(el.h)}" stroke="${ink(el.color)}" stroke-width="${el.size}" fill="none"/>`,
      );
    } else if (el.type === "ellipse") {
      parts.push(
        `<ellipse cx="${el.x + el.w / 2}" cy="${el.y + el.h / 2}" rx="${Math.abs(el.w / 2)}" ry="${Math.abs(el.h / 2)}" stroke="${ink(el.color)}" stroke-width="${el.size}" fill="none"/>`,
      );
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${b.x} ${b.y} ${b.w} ${b.h}"><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="#ffffff"/>${parts.join("")}</svg>`;
  return { svg, width, height };
}
