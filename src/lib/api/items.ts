import "server-only";
import { SHAPE_KINDS } from "@/lib/canvas/shapes";
import { STENCIL_KINDS } from "@/lib/canvas/stencils";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { contentBounds, elementBounds, measureText, translateElement, type Rect } from "@/lib/canvas/geometry";
import { kanbanMinWidth } from "@/lib/canvas/kanban";
import {
  elementSchema,
  graphFunctionSchema,
  type GraphInterval,
  type GraphPoint,
  THEOREM_KIND_NAMES,
  CODE_LANG_NAMES,
  graphParamSchema,
  type GraphFunction,
  type CanvasElement,
  type FrameElement,
  type KanbanElement,
  type MathElement,
  type TextElement,
} from "@/lib/canvas/schema";
import { fnError, fnOfX, kindOf } from "@/lib/canvas/graph-render";
import { canvasTextMeasure, theoremHeight } from "@/lib/canvas/theorem-render";
import { inequalityText, parseInequality } from "@/lib/canvas/plot-render";
import { codeHeight } from "@/lib/canvas/code-render";
import { mindmapSize } from "@/lib/mindmap/draw";
import { run as runOrbit } from "@/lib/mindmap/orbit";
import { errorMessage, texSource, typesetMath } from "@/lib/math/layout";
import { plainToTex } from "@/lib/math/plain";

/**
 * The REST API's way of putting things on a canvas (POST
 * /api/v1/drawings/:id/items): short "items" that become the canvas's own
 * elements. There's no new language to learn: equations are LaTeX,
 * chemistry is mhchem ("2H2 + O2 -> 2H2O"), graphs are functions of x as
 * typed into the graph tool ("sin(2x)"), and everything else is a few
 * fields. The server does the fiddly parts: it typesets equations to know
 * their size, wraps sticky notes, picks graph ranges and lays items out.
 *
 * Layout: the items form a group, placed below what's already on the
 * canvas (or to its right, or at a given point). Inside the group, an item
 * with x and y goes exactly there (relative to the group's top-left);
 * the others stack top to bottom. Lines, arrows and pen strokes use their
 * own coordinates, also relative to the group.
 */

const num = z.number().finite().min(-1e6).max(1e6);
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Colors are #rrggbb, like #2a62c9");
const point = z.tuple([num, num]);
const at = { x: num.optional(), y: num.optional() };

export const itemSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("text"),
    text: z.string().min(1).max(10_000),
    size: z.number().min(8).max(400).optional(),
    font: z.enum(["sans", "hand", "mono"]).optional(),
    color: hex.optional(),
    ...at,
  }),
  z.object({
    type: z.literal("math"),
    latex: z.string().trim().min(1).max(2000),
    size: z.number().min(8).max(400).optional(),
    color: hex.optional(),
    ...at,
  }),
  z.object({
    type: z.literal("chem"),
    formula: z.string().trim().min(1).max(2000),
    size: z.number().min(8).max(400).optional(),
    color: hex.optional(),
    ...at,
  }),
  z.object({
    type: z.literal("rect"),
    w: z.number().min(1).max(1e5),
    h: z.number().min(1).max(1e5),
    color: hex.optional(),
    fill: hex.nullable().optional(),
    width: z.number().min(0.5).max(60).optional(),
    sketchy: z.boolean().optional(),
    /** Another shape in the box: triangle, diamond, star, hexagon, cloud, speech, arrow-right… */
    shape: z.enum([...SHAPE_KINDS, ...STENCIL_KINDS]).optional(),
    ...at,
  }),
  z.object({
    type: z.literal("ellipse"),
    w: z.number().min(1).max(1e5),
    h: z.number().min(1).max(1e5),
    color: hex.optional(),
    fill: hex.nullable().optional(),
    width: z.number().min(0.5).max(60).optional(),
    sketchy: z.boolean().optional(),
    ...at,
  }),
  z.object({
    type: z.literal("line"),
    from: point,
    to: point,
    color: hex.optional(),
    width: z.number().min(0.5).max(60).optional(),
    sketchy: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("arrow"),
    from: point,
    to: point,
    color: hex.optional(),
    width: z.number().min(0.5).max(60).optional(),
    sketchy: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("pen"),
    points: z.array(point).min(2).max(5000),
    color: hex.optional(),
    width: z.number().min(0.5).max(60).optional(),
    brush: z.enum(["ink", "marker", "highlighter"]).optional(),
  }),
  z.object({
    type: z.literal("graph"),
    functions: z
      .array(z.union([z.string().trim().min(1).max(200), graphFunctionSchema.extend({ color: hex.optional() })]))
      .max(6)
      .default([]),
    /** "numberline" for a number line (x only); a coordinate plane otherwise. */
    mode: z.enum(["plane", "numberline"]).optional(),
    /** Plotted points, like { x: 2, y: 3, label: "A" }; open: true for a hollow dot. */
    points: z
      .array(z.object({ x: num, y: num.default(0), label: z.string().max(12).optional(), color: hex.optional(), open: z.boolean().optional() }))
      .max(40)
      .optional(),
    /** Join the points in order: "path" or "polygon". */
    join: z.enum(["path", "polygon"]).optional(),
    /** Number lines: inequalities to shade, like "-2 < x <= 3" or "x < 0 or x > 4". */
    intervals: z.array(z.string().trim().min(1).max(80)).max(6).optional(),
    /** Slider constants the functions can use, like { name: "a", value: 1, min: -5, max: 5 }. */
    params: z.array(graphParamSchema).max(5).optional(),
    /** For 3D surfaces: degrees turned round z, and tilted above the floor. */
    view: z.object({ yaw: z.number().min(-720).max(720), pitch: z.number().min(0).max(90) }).optional(),
    xRange: z.tuple([num, num]).optional(),
    yRange: z.tuple([num, num]).optional(),
    w: z.number().min(120).max(4000).optional(),
    h: z.number().min(120).max(4000).optional(),
    grid: z.boolean().optional(),
    ...at,
  }),
  z.object({
    type: z.literal("note"),
    text: z.string().trim().min(1).max(2000),
    w: z.number().min(120).max(1200).optional(),
    size: z.number().min(12).max(120).optional(),
    fill: hex.optional(),
    ...at,
  }),
  z.object({
    type: z.literal("todo"),
    title: z.string().trim().min(1).max(120),
    columns: z
      .array(
        z.object({
          title: z.string().trim().min(1).max(60),
          cards: z.array(z.string().trim().min(1).max(500)).max(100).optional(),
        }),
      )
      .min(1)
      .max(6),
    w: z.number().min(200).max(8000).optional(),
    ...at,
  }),
  z.object({
    type: z.literal("mindmap"),
    /** Orbit code: map "Title" do node "Idea" … end (see the mind map editor's reference). */
    code: z.string().trim().min(1).max(20_000),
    w: z.number().min(120).max(8000).optional(),
    ...at,
  }),
  z.object({
    type: z.literal("code"),
    /** python, javascript, typescript, java, c, cpp, csharp, sql, html, css or text. */
    lang: z.enum(CODE_LANG_NAMES).default("python"),
    source: z.string().min(1).max(20_000),
    title: z.string().trim().max(80).optional(),
    w: z.number().min(200).max(4000).optional(),
    ...at,
  }),
  z.object({
    type: z.literal("theorem"),
    /** definition, theorem, lemma, proposition, corollary, example, remark or proof; numbered on the board. */
    kind: z.enum(THEOREM_KIND_NAMES),
    title: z.string().trim().max(120).optional(),
    /** Words with $inline$ and $$display$$ LaTeX. */
    body: z.string().trim().min(1).max(4000),
    w: z.number().min(200).max(4000).optional(),
    ...at,
  }),
  z.object({
    type: z.literal("slide"),
    title: z.string().trim().min(1).max(80),
    w: z.number().min(100).max(20_000).optional(),
    h: z.number().min(100).max(20_000).optional(),
    ...at,
  }),
]);

export type Item = z.infer<typeof itemSchema>;

export const addItemsSchema = z.object({
  items: z.array(itemSchema).min(1).max(200),
  /** Where the group goes: below what's there (the default), to its right, or at a point. */
  place: z.union([z.enum(["below", "right"]), z.object({ x: num, y: num })]).optional(),
  /** Space between stacked items. */
  gap: z.number().min(0).max(2000).optional(),
});

export type AddItems = z.infer<typeof addItemsSchema>;

/** A problem with one item, reported with its index so it can be fixed. */
export class ItemError extends Error {
  constructor(
    readonly index: number,
    message: string,
    list: "items" | "changes" = "items",
  ) {
    super(`${list}[${index}]: ${message}`);
  }
}

const INK = "#201f24";
const GRAPH_COLORS = ["#2a62c9", "#c2362f", "#1f7a4c", "#9a5bd6", "#d9822b", "#201f24"];
const COLUMN_COLORS = ["#9a9590", "#2a62c9", "#d9822b", "#1f7a4c", "#9a5bd6", "#c2362f"];
const NOTE_FILL = "#fff1a8";
const r1 = (n: number) => Math.round(n * 10) / 10;
const id = () => randomUUID();
const seed = () => 1 + Math.floor(Math.random() * (2 ** 31 - 2));
const sketch = (on: boolean | undefined) => (on ? { sketch: { seed: seed(), roughness: 1.2, fillStyle: "hachure" as const } } : {});

type Built = { elements: CanvasElement[]; positioned: boolean };

/** Orbit code that runs, or the first mistake in it, with its line. */
function orbitOrThrow(index: number, code: string, list: "items" | "changes" = "items") {
  const r = runOrbit(code);
  if (!r.ok) throw new ItemError(index, `The mind map's code has a mistake on line ${r.error.line}: ${r.error.message}`, list);
}

async function typeset(index: number, source: string, syntax: "tex" | "chem" | "plain", size: number, list: "items" | "changes" = "items") {
  try {
    const layout = await typesetMath(texSource({ source, syntax }));
    return { w: r1(Math.max(0.1, layout.width * size)), h: r1(Math.max(0.1, layout.height * size)) };
  } catch (err) {
    const what = syntax === "chem" ? "That formula" : "That LaTeX";
    throw new ItemError(index, `${what} can't be typeset: ${errorMessage(err)}`, list);
  }
}

/** Greedy word wrap to roughly `width`, for sticky notes (the canvas doesn't wrap text itself). */
function wrap(text: string, width: number, size: number) {
  const perLine = Math.max(4, Math.floor(width / (size * 0.48)));
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      if (!line) line = word;
      else if ((line + " " + word).length <= perLine) line += " " + word;
      else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  return lines.join("\n");
}

/** A sensible y range for the functions over [x0, x1]: where they actually go, with some room. */
function autoRange(fns: ((x: number) => number)[], x0: number, x1: number): [number, number] {
  const ys: number[] = [];
  for (const f of fns) {
    for (let i = 0; i <= 200; i++) {
      const y = f(x0 + ((x1 - x0) * i) / 200);
      if (Number.isFinite(y) && Math.abs(y) < 1e6) ys.push(y);
    }
  }
  if (ys.length < 2) return [-10, 10];
  ys.sort((a, b) => a - b);
  // Ignore the extremes of things like tan(x) and 1/x.
  let lo = ys[Math.floor(ys.length * 0.02)];
  let hi = ys[Math.ceil(ys.length * 0.98) - 1];
  if (hi - lo < 1e-6) {
    lo -= 1;
    hi += 1;
  }
  const pad = (hi - lo) * 0.12;
  return [r1(Math.min(lo - pad, 0)), r1(Math.max(hi + pad, 0))];
}

/** One item as elements at its place inside the group (the group's top-left is 0, 0). */
async function build(item: Item, index: number, nextOrder: () => number): Promise<Built> {
  const x = "x" in item ? (item.x ?? 0) : 0;
  const y = "y" in item ? (item.y ?? 0) : 0;
  const positioned = "x" in item && item.x !== undefined && item.y !== undefined;
  switch (item.type) {
    case "text": {
      const el: TextElement = {
        id: id(),
        type: "text",
        color: item.color ?? INK,
        x,
        y,
        text: item.text,
        fontSize: item.size ?? 28,
        font: item.font ?? "sans",
      };
      return { elements: [el], positioned };
    }
    case "math":
    case "chem": {
      const syntax = item.type === "chem" ? "chem" : "tex";
      const source = item.type === "chem" ? item.formula : item.latex;
      const size = item.size ?? 36;
      const { w, h } = await typeset(index, source, syntax, size);
      const el: MathElement = { id: id(), type: "math", syntax, source, color: item.color ?? INK, x, y, size, w, h };
      return { elements: [el], positioned };
    }
    case "rect":
    case "ellipse":
      return {
        elements: [
          {
            id: id(),
            type: item.type,
            color: item.color ?? INK,
            size: item.width ?? 3,
            fill: item.fill ?? null,
            x,
            y,
            w: item.w,
            h: item.h,
            ...sketch(item.sketchy),
            ...(item.type === "rect" && item.shape ? { shape: item.shape } : {}),
          },
        ],
        positioned,
      };
    case "line":
    case "arrow":
      return {
        elements: [
          {
            id: id(),
            type: "line",
            color: item.color ?? INK,
            size: item.width ?? 3,
            x1: item.from[0],
            y1: item.from[1],
            x2: item.to[0],
            y2: item.to[1],
            ...(item.type === "arrow" ? { arrow: true } : {}),
            ...sketch(item.sketchy),
          },
        ],
        positioned: true,
      };
    case "pen":
      return {
        elements: [
          {
            id: id(),
            type: "stroke",
            color: item.color ?? INK,
            size: item.width ?? 4,
            brush: item.brush ?? "marker",
            points: item.points.flat(),
          },
        ],
        positioned: true,
      };
    case "graph": {
      const fns: GraphFunction[] = item.functions.map((f, i) =>
        typeof f === "string" ? { expr: f, color: GRAPH_COLORS[i % GRAPH_COLORS.length] } : { ...f, color: f.color ?? GRAPH_COLORS[i % GRAPH_COLORS.length] },
      );
      const params = item.params?.length ? item.params : undefined;
      if (params && new Set(params.map((p) => p.name)).size !== params.length) throw new ItemError(index, "Each slider needs its own name.");
      for (const p of params ?? []) if (!(p.max > p.min)) throw new ItemError(index, `Slider ${p.name} must go from low to high.`);
      const line = item.mode === "numberline";
      if (!line && fns.length === 0 && !item.points?.length) throw new ItemError(index, "A graph needs a function or some points.");
      const points: GraphPoint[] = (item.points ?? []).map((p) => ({
        x: p.x,
        y: line ? 0 : p.y,
        color: p.color ?? GRAPH_COLORS[0],
        ...(p.label ? { label: p.label } : {}),
        ...(line && p.open ? { open: true } : {}),
      }));
      const intervals: GraphInterval[] = [];
      for (const [k, text] of (item.intervals ?? []).entries()) {
        const r = parseInequality(text, GRAPH_COLORS[(k + 1) % GRAPH_COLORS.length]);
        if ("error" in r) throw new ItemError(index, r.error);
        intervals.push(...r);
      }
      const compiled: ((x: number) => number)[] = [];
      for (const f of line ? [] : fns) {
        const err = fnError({ params }, f);
        if (err) throw new ItemError(index, `“${f.expr}” can't be graphed: ${err}`);
        if (kindOf(f) === "y") compiled.push(fnOfX({ params }, f) as (x: number) => number);
      }
      const [xMin, xMax] = item.xRange ?? [-10, 10];
      if (!(xMax > xMin)) throw new ItemError(index, "xRange must go from low to high, like [-10, 10].");
      const surface = fns.some((f) => f.kind === "surface");
      // A surface's window is x by y: square by default.
      const [yMin, yMax] = item.yRange ?? (line ? [-1, 1] : !compiled.length && points.length ? [xMin, xMax] : surface ? [xMin, xMax] : compiled.length ? autoRange(compiled, xMin, xMax) : [xMin * 0.75, xMax * 0.75]);
      if (!(yMax > yMin)) throw new ItemError(index, "yRange must go from low to high, like [-5, 5].");
      return {
        elements: [
          {
            id: id(),
            type: "graph",
            x,
            y,
            w: item.w ?? (line ? 640 : 480),
            h: item.h ?? (line ? 150 : 360),
            fns: line ? [] : fns,
            ...(line ? { mode: "numberline" as const } : {}),
            ...(points.length ? { points } : {}),
            ...(!line && item.join && points.length > 1 ? { join: item.join } : {}),
            ...(intervals.length ? { intervals: intervals.slice(0, 6) } : {}),
            ...(params ? { params } : {}),
            ...(surface ? { view: item.view ?? { yaw: -35, pitch: 28 } } : {}),
            xMin,
            xMax,
            yMin,
            yMax,
            grid: item.grid ?? true,
          },
        ],
        positioned,
      };
    }
    case "mindmap": {
      orbitOrThrow(index, item.code);
      const natural = mindmapSize(item.code);
      const w = item.w ?? natural.w;
      const h = r1((natural.h * w) / natural.w);
      return { elements: [{ id: id(), type: "mindmap", x, y, w, h, source: item.code }], positioned };
    }
    case "code": {
      const w = item.w ?? 560;
      const block = { lang: item.lang, source: item.source, ...(item.title ? { title: item.title } : {}), w };
      return { elements: [{ id: id(), type: "code", x, y, ...block, h: codeHeight(block) }], positioned };
    }
    case "theorem": {
      const w = item.w ?? 560;
      const card = { kind: item.kind, title: item.title ?? "", body: item.body, w };
      // Equations aren't typeset on the server: their sizes are guessed (the card can be resized).
      const h = theoremHeight(card, canvasTextMeasure, 1, () => null) + 8;
      return { elements: [{ id: id(), type: "theorem", x, y, ...card, h }], positioned };
    }
    case "note": {
      const w = item.w ?? 280;
      const size = item.size ?? 26;
      const text: TextElement = {
        id: id(),
        type: "text",
        color: INK,
        x: x + 18,
        y: y + 16,
        text: wrap(item.text, w - 36, size),
        fontSize: size,
        font: "hand",
      };
      const h = Math.max(w * 0.5, measureText(text).h + 32);
      const fill = item.fill ?? NOTE_FILL;
      return {
        elements: [{ id: id(), type: "rect", color: fill, size: 1, fill, x, y, w, h: r1(h) }, text],
        positioned,
      };
    }
    case "todo": {
      const columns = item.columns.map((c, i) => ({
        id: id(),
        title: c.title,
        color: COLUMN_COLORS[i % COLUMN_COLORS.length],
        cards: (c.cards ?? []).map((text) => ({ id: id(), text })),
      }));
      const el: KanbanElement = {
        id: id(),
        type: "kanban",
        x,
        y,
        w: Math.max(item.w ?? 260 * columns.length, kanbanMinWidth(columns.length, 1)),
        scale: 1,
        title: item.title,
        columns,
      };
      return { elements: [el], positioned };
    }
    case "slide": {
      const el: FrameElement = { id: id(), type: "frame", x, y, w: item.w ?? 1280, h: item.h ?? 720, title: item.title, order: nextOrder() };
      return { elements: [el], positioned };
    }
  }
}

export type Placed = { type: Item["type"]; ids: string[]; x: number; y: number; w: number; h: number };

/**
 * Builds the items into elements placed on the canvas next to what's there.
 * Throws ItemError for an item that can't be made (bad LaTeX, a function
 * that can't be graphed), so nothing half-made is added.
 */
export async function itemsToElements(
  existing: readonly CanvasElement[],
  request: AddItems,
): Promise<{ elements: CanvasElement[]; placed: Placed[]; group: Rect }> {
  const gap = request.gap ?? 40;
  let order = Math.max(0, ...existing.filter((e) => e.type === "frame").map((e) => (e as FrameElement).order));
  const nextOrder = () => (order += 1);

  // Each item at its place in the group, stacking the ones without x and y.
  const built: { item: Item; elements: CanvasElement[] }[] = [];
  let cursor = 0;
  for (const [i, item] of request.items.entries()) {
    const b = await build(item, i, nextOrder);
    let elements = b.elements;
    if (!b.positioned) {
      const box = contentBounds(elements)!;
      elements = elements.map((e) => translateElement(e, -box.x + (("x" in item && item.x) || 0), cursor - box.y));
      cursor += box.h + gap;
    }
    built.push({ item, elements });
  }
  const local = contentBounds(built.flatMap((b) => b.elements)) ?? { x: 0, y: 0, w: 0, h: 0 };

  // Then the group, next to what's already on the canvas.
  const content = contentBounds(existing.filter((e) => e.type !== "eraser"));
  const place = request.place ?? "below";
  let origin = { x: 0, y: 0 };
  if (typeof place === "object") origin = place;
  else if (content && place === "below") origin = { x: content.x, y: content.y + content.h + 100 };
  else if (content && place === "right") origin = { x: content.x + content.w + 150, y: content.y };
  // Lines and pen strokes may reach left of or above 0, 0: keep the whole group clear of what's there.
  const dx = r1(origin.x + (typeof place === "object" ? 0 : Math.max(0, -local.x)));
  const dy = r1(origin.y + (typeof place === "object" ? 0 : Math.max(0, -local.y)));

  const elements: CanvasElement[] = [];
  const placed: Placed[] = [];
  for (const b of built) {
    const moved = b.elements.map((e) => translateElement(e, dx, dy));
    for (const e of moved) {
      const ok = elementSchema.safeParse(e);
      if (!ok.success) throw new ItemError(built.indexOf(b), `can't be drawn: ${ok.error.issues[0]?.message ?? "invalid"}`);
    }
    elements.push(...moved);
    const box = contentBounds(moved)!;
    placed.push({ type: b.item.type, ids: moved.map((e) => e.id), x: r1(box.x), y: r1(box.y), w: r1(box.w), h: r1(box.h) });
  }
  const group = contentBounds(elements)!;
  return { elements, placed, group: { x: r1(group.x), y: r1(group.y), w: r1(group.w), h: r1(group.h) } };
}

/** An element as the API shows it: what it is, where, and what it says. */
export function describeElement(el: CanvasElement) {
  const b = elementBounds(el);
  const base = { id: el.id, type: el.type as string, x: r1(b.x), y: r1(b.y), w: r1(b.w), h: r1(b.h) };
  switch (el.type) {
    case "text":
      return { ...base, text: el.text, size: el.fontSize, font: el.font, color: el.color };
    case "math":
      return el.syntax === "chem"
        ? { ...base, type: "chem", formula: el.source, size: el.size, color: el.color }
        : el.syntax === "plain"
          ? { ...base, latex: plainToTex(el.source), typed: el.source, size: el.size, color: el.color }
          : { ...base, latex: el.source, size: el.size, color: el.color };
    case "graph":
      return {
        ...base,
        functions: el.fns.map((f) => {
          const { color, ...rest } = f;
          return Object.keys(rest).length === 1 ? f.expr : { ...rest, color };
        }),
        ...(el.params?.length ? { params: el.params } : {}),
        ...(el.view ? { view: el.view } : {}),
        ...(el.mode === "numberline" ? { mode: "numberline" } : {}),
        ...(el.points?.length ? { points: el.points } : {}),
        ...(el.join ? { join: el.join } : {}),
        ...(el.intervals?.length ? { intervals: el.intervals.map(inequalityText) } : {}),
        xRange: [el.xMin, el.xMax],
        yRange: [el.yMin, el.yMax],
      };
    case "kanban":
      return { ...base, type: "todo", title: el.title, columns: el.columns.map((c) => ({ title: c.title, cards: c.cards.map((k) => k.text) })) };
    case "frame":
      return { ...base, type: "slide", title: el.title, order: el.order };
    case "flashcard":
      return { ...base, front: el.front, back: el.back, side: el.side };
    case "mindmap":
      return { ...base, code: el.source };
    case "theorem":
      return { ...base, kind: el.kind, title: el.title, body: el.body };
    case "code":
      return { ...base, lang: el.lang, title: el.title, source: el.source, ...(el.output !== undefined ? { output: el.output } : {}) };
    case "lab":
      return el.source !== undefined ? { ...base, code: el.source, graph: el.graph } : { ...base, sim: el.sim, params: el.params, graph: el.graph };
    case "line":
      return { ...base, type: el.arrow ? "arrow" : "line", from: [el.x1, el.y1], to: [el.x2, el.y2], color: el.color };
    case "rect":
    case "ellipse":
      return { ...base, color: el.color, fill: el.fill, ...(el.type === "rect" && el.shape ? { shape: el.shape } : {}) };
    case "stroke":
      return el.fill
        ? { ...base, type: "fill", color: el.fill }
        : { ...base, type: "pen", color: el.color, points: el.points.length / 2 };
    case "sim":
      return { ...base, type: "simulation", model: el.model };
    case "trace":
      return { ...base, type: "code-run", source: el.source, ...(el.pseudo ? { pseudocode: true } : {}), ...(el.inputs ? { inputs: el.inputs } : {}) };
    default:
      return base;
  }
}

/**
 * Changes to elements that exist (PATCH /api/v1/drawings/:id/elements):
 * move by dx/dy, and/or new values for the element's own fields. Equations
 * that change source or size are typeset again for their new size.
 */
export const patchSchema = z.object({
  changes: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        dx: num.optional(),
        dy: num.optional(),
        set: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .min(1)
    .max(500),
});

const FIXED = new Set(["id", "type"]);

export async function patchElements(
  existing: readonly CanvasElement[],
  changes: z.infer<typeof patchSchema>["changes"],
): Promise<{ elements: CanvasElement[]; missing: string[] }> {
  const byId = new Map(existing.map((e) => [e.id, e]));
  const out: CanvasElement[] = [];
  const missing: string[] = [];
  for (const [i, change] of changes.entries()) {
    const current = byId.get(change.id);
    if (!current) {
      missing.push(change.id);
      continue;
    }
    const fields = Object.fromEntries(Object.entries(change.set ?? {}).filter(([k]) => !FIXED.has(k)));
    // Friendly names for equations, as in items.
    if (current.type === "math") {
      if (typeof fields.latex === "string") fields.source = fields.latex;
      if (typeof fields.formula === "string") fields.source = fields.formula;
      delete fields.latex;
      delete fields.formula;
    }
    if (current.type === "mindmap" && typeof fields.code === "string") {
      orbitOrThrow(i, fields.code, "changes");
      fields.source = fields.code;
      delete fields.code;
    }
    let next = { ...current, ...fields } as CanvasElement;
    if (next.type === "math" && current.type === "math" && (next.source !== current.source || next.size !== current.size || next.syntax !== current.syntax)) {
      next = { ...next, ...(await typeset(i, next.source, next.syntax, next.size, "changes")) };
    }
    if (change.dx || change.dy) next = translateElement(next, change.dx ?? 0, change.dy ?? 0);
    const ok = elementSchema.safeParse(next);
    if (!ok.success) {
      const issue = ok.error.issues[0];
      throw new ItemError(i, `${issue?.path.join(".") || "element"}: ${issue?.message ?? "invalid"}`, "changes");
    }
    out.push(ok.data);
  }
  return { elements: out, missing };
}
