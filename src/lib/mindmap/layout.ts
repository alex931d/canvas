import { plainText } from "@/lib/text/plain";
import { colorOf, type MapLayoutKind, type MapNode, type MindMap, type NodeShape } from "./orbit";

/*
 * Where everything in a mind map goes: the centre in the middle, its
 * branches shared out to the right and the left (or the side asked for),
 * each subtree stacked so nothing overlaps, and each top-level branch in its
 * own colour, which its children keep unless they ask for another.
 * Units are "map units", about a CSS pixel at 100%.
 */

export type Measure = (text: string, font: string) => number;
/** An equation's size in em, or null while it is still being typeset. */
export type MathMeasure = (tex: string) => { w: number; h: number } | null;

/** A piece of a label: words, or an equation written between $ signs. */
export type Seg = { math: boolean; text: string; w: number; h: number };

export const MINDMAP_FONT = '"Public Sans Variable", ui-sans-serif, system-ui, sans-serif';
export const MAP_INK = "#201f24";
export const MAP_PAPER = "#fbfaf7";
export const MAP_EDGE = "#e4e1da";
/** Top-level branches take these in turn. */
export const BRANCH_COLORS = ["#3f6fc4", "#c94736", "#277c78", "#d27a2c", "#7c5cc4", "#c4508a", "#2a9d9a", "#b8962e"];

export type LaidNode = {
  node: MapNode;
  key: number;
  depth: number;
  /** Box, in map units. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** 1 right of the centre, -1 left, 0 the centre. */
  side: 1 | -1 | 0;
  shape: NodeShape;
  /** The branch colour (edges, outlines, underline). */
  color: string;
  font: string;
  size: number;
  lines: string[];
  noteFont: string;
  noteSize: number;
  noteLines: string[];
  /** When the label has $math$ in it: its pieces, on one line (and `lines` is empty). */
  segs: Seg[] | null;
  padX: number;
  padY: number;
  parent: LaidNode | null;
  children: LaidNode[];
  /** Subtree height, while laying out. */
  span: number;
};

export type LaidLink = {
  from: LaidNode;
  to: LaidNode;
  label: string | null;
  color: string;
  /** Where its link(…) call is in the code. */
  src: { from: number; to: number };
};
export type MapLayout = {
  mode: MapLayoutKind;
  /** Some equations weren't typeset yet, so their sizes are guesses. */
  pending: boolean;
  root: LaidNode;
  nodes: LaidNode[];
  links: LaidLink[];
  /** Everything, padded: x, y can be negative (the centre is at 0, 0). */
  bounds: { x: number; y: number; w: number; h: number };
};

const MAX_W = [240, 210, 190];
const SIZE = [21, 16, 14];
const H_GAP = [56, 44, 34];
const V_GAP = [18, 12, 8];
const LINE = 1.28;

function wrap(measure: Measure, font: string, text: string, max: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (!line || measure(next, font) <= max) line = next;
      else {
        out.push(line);
        line = word;
      }
    }
    if (line || out.length === 0) out.push(line);
  }
  return out.slice(0, 8);
}

/** A light tint of a #rrggbb colour (t of the colour over white). */
export function tint(hex: string, t: number) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (v: number) => Math.round(255 + (v - 255) * t);
  return `rgb(${mix((n >> 16) & 255)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
}

/** Splits "Area is $\\pi r^2$" into words and equations; null when there's no math. */
export function mathSegments(label: string): { math: boolean; text: string }[] | null {
  if (!/\$[^$\n]+\$/.test(label)) return null;
  const out: { math: boolean; text: string }[] = [];
  let last = 0;
  for (const m of label.matchAll(/\$([^$\n]+)\$/g)) {
    if (m.index > last) out.push({ math: false, text: label.slice(last, m.index) });
    out.push({ math: true, text: m[1].trim() });
    last = m.index + m[0].length;
  }
  if (last < label.length) out.push({ math: false, text: label.slice(last) });
  return out.filter((p) => p.text.trim() || !p.math).filter((p) => p.text !== "");
}

type Ctx = { measure: Measure; math: MathMeasure; pending: boolean; mode: MapLayoutKind };

function size(cx: Ctx, node: MapNode, parent: LaidNode | null, branch: string): LaidNode {
  const measure = cx.measure;
  // A Hasse diagram's elements all look alike: no big centre.
  const look = cx.mode === "hasse" ? 1 : node.depth;
  const d = Math.min(look, 2);
  const shape: NodeShape = node.shape ?? (look === 0 ? "pill" : look === 1 ? (cx.mode === "hasse" ? "box" : "pill") : cx.mode === "tree" ? "box" : "plain");
  const color = colorOf(node.color) ?? branch;
  const fontSize = SIZE[d];
  const weight = node.bold || look <= 1 ? 700 : 500;
  const font = `${weight} ${fontSize}px ${MINDMAP_FONT}`;
  const noteSize = Math.max(11, fontSize - 4);
  const noteFont = `400 ${noteSize}px ${MINDMAP_FONT}`;
  const pieces = mathSegments(node.label);
  let segs: Seg[] | null = null;
  let lines: string[] = [];
  let labelW: number;
  let labelH: number;
  if (pieces) {
    segs = pieces.map((p) => {
      if (!p.math) {
        const text = plainText(p.text.replace(/^\s+|\s+$/g, " ")) || " ";
        return { math: false, text, w: measure(text, font), h: fontSize };
      }
      const m = cx.math(p.text);
      if (!m) cx.pending = true;
      // A guess until it's typeset: about half an em a character.
      const em = m ?? { w: Math.max(1, p.text.replace(/\\[a-zA-Z]+/g, "x").length * 0.5), h: 1.2 };
      return { math: true, text: p.text, w: em.w * fontSize * 1.05, h: em.h * fontSize * 1.05 };
    });
    labelW = segs.reduce((t, sg) => t + sg.w, 0);
    labelH = Math.max(fontSize * LINE, ...segs.map((sg) => sg.h + 4));
  } else {
    const label = plainText(node.label) || " ";
    lines = wrap(measure, font, label, MAX_W[d]);
    labelW = Math.max(...lines.map((l) => measure(l, font)));
    labelH = lines.length * fontSize * LINE;
  }
  const noteLines = node.note ? wrap(measure, noteFont, plainText(node.note), MAX_W[d] + 20) : [];
  const padX = shape === "plain" ? 4 : look === 0 ? 22 : 14;
  const padY = shape === "plain" ? 4 : look === 0 ? 13 : 8;
  const textW = Math.max(labelW, ...noteLines.map((l) => measure(l, noteFont)), 8);
  const textH = labelH + (noteLines.length ? 4 + noteLines.length * noteSize * LINE : 0);
  let w = textW + padX * 2;
  let h = textH + padY * 2;
  if (shape === "circle") {
    // An ellipse round the text box.
    w = Math.max(w * 1.3, h * 1.3);
    h = Math.max(h * 1.35, w * 0.55);
  }
  return {
    node,
    key: node.key,
    depth: node.depth,
    x: 0,
    y: 0,
    w,
    h,
    side: 0,
    shape,
    color,
    font,
    size: fontSize,
    lines,
    noteFont,
    noteSize,
    noteLines,
    segs,
    padX: shape === "circle" ? (w - textW) / 2 : padX,
    padY: shape === "circle" ? (h - textH) / 2 : padY,
    parent,
    children: [],
    span: 0,
  };
}

function build(cx: Ctx, node: MapNode, parent: LaidNode | null, branch: string, out: LaidNode[]): LaidNode {
  const laid = size(cx, node, parent, branch);
  out.push(laid);
  node.children.forEach((c, i) => {
    // The centre's children each start a branch colour; deeper ones keep their parent's.
    const own =
      cx.mode === "hasse" ? (colorOf(c.color) ?? HASSE_INK) : node.depth === 0 ? (colorOf(c.color) ?? BRANCH_COLORS[i % BRANCH_COLORS.length]) : laid.color;
    laid.children.push(build(cx, c, laid, own, out));
  });
  return laid;
}

function span(n: LaidNode): number {
  const gap = V_GAP[Math.min(n.depth + 1, 2)];
  const kids = n.children.reduce((s, c) => s + span(c), 0) + gap * Math.max(0, n.children.length - 1);
  n.span = Math.max(n.h, kids);
  return n.span;
}

/** Place a subtree whose node's middle is at (anchorX, cy); anchorX is its near edge. */
function place(n: LaidNode, anchorX: number, cy: number, side: 1 | -1) {
  n.side = side;
  n.x = side === 1 ? anchorX : anchorX - n.w;
  n.y = cy - n.h / 2;
  if (!n.children.length) return;
  const gap = V_GAP[Math.min(n.depth + 1, 2)];
  const total = n.children.reduce((s, c) => s + c.span, 0) + gap * (n.children.length - 1);
  let y = cy - total / 2;
  const next = side === 1 ? n.x + n.w + H_GAP[Math.min(n.depth, 2)] : n.x - H_GAP[Math.min(n.depth, 2)];
  for (const c of n.children) {
    place(c, next, y + c.span / 2, side);
    y += c.span + gap;
  }
}

const HASSE_INK = "#4d4b52";
const noMath: MathMeasure = () => null;

export function layoutMap(map: MindMap, measure: Measure, math: MathMeasure = noMath): MapLayout {
  const mode = map.layout ?? "mind";
  const cx: Ctx = { measure, math, pending: false, mode };
  const nodes: LaidNode[] = [];
  const root = build(cx, map.root, null, MAP_INK, nodes);
  root.color = colorOf(map.root.color) ?? (mode === "hasse" ? HASSE_INK : MAP_INK);
  const byKey = new Map(nodes.map((n) => [n.key, n]));
  const links: LaidLink[] = map.links.flatMap((l) => {
    const from = byKey.get(l.from.key);
    const to = byKey.get(l.to.key);
    return from && to && from !== to ? [{ from, to, label: l.label ? plainText(l.label) : null, color: colorOf(l.color) ?? "#6b6a72", src: { from: l.at.from, to: l.at.to } }] : [];
  });
  if (mode === "tree") placeTree(root);
  else if (mode === "hasse") placeHasse(nodes, links);
  else placeMind(root);
  return finish(mode, cx.pending, root, nodes, links);
}

function placeMind(root: LaidNode) {
  span(root);
  root.x = -root.w / 2;
  root.y = -root.h / 2;

  // Share the branches out: ones that ask for a side get it; the rest fill
  // the right until it holds about half, then go left.
  const kids = root.children;
  const gap = V_GAP[1];
  const total = kids.reduce((s, c) => s + c.span + gap, 0);
  const right: LaidNode[] = [];
  const left: LaidNode[] = [];
  let rightH = kids.filter((c) => c.node.side === "right").reduce((s, c) => s + c.span + gap, 0);
  for (const c of kids) {
    if (c.node.side === "right") right.push(c);
    else if (c.node.side === "left") left.push(c);
    else if (kids.length === 1 || rightH + c.span / 2 <= total / 2 + 1) {
      right.push(c);
      rightH += c.span + gap;
    } else left.push(c);
  }
  for (const [list, side] of [
    [right, 1],
    [left, -1],
  ] as const) {
    const height = list.reduce((s, c) => s + c.span, 0) + gap * Math.max(0, list.length - 1);
    let y = -height / 2;
    const anchor = side === 1 ? root.x + root.w + H_GAP[0] : root.x - H_GAP[0];
    for (const c of list) {
      place(c, anchor, y + c.span / 2, side);
      y += c.span + gap;
    }
  }

}

const TREE_GAP_X = 22;
const TREE_GAP_Y = 54;

/** A tree growing down: each subtree as wide as its children side by side, parents centred over them. */
function placeTree(root: LaidNode) {
  const width = (n: LaidNode): number => {
    const kids = n.children.reduce((t, c) => t + width(c), 0) + TREE_GAP_X * Math.max(0, n.children.length - 1);
    n.span = Math.max(n.w, kids);
    return n.span;
  };
  width(root);
  const put = (n: LaidNode, cx: number, top: number) => {
    n.side = 0;
    n.x = cx - n.w / 2;
    n.y = top;
    const kids = n.children.reduce((t, c) => t + c.span, 0) + TREE_GAP_X * Math.max(0, n.children.length - 1);
    let x = cx - kids / 2;
    const rowH = Math.max(0, ...n.children.map((c) => c.h));
    for (const c of n.children) {
      put(c, x + c.span / 2, top + n.h + TREE_GAP_Y + (rowH - c.h) / 2);
      x += c.span + TREE_GAP_X;
    }
  };
  put(root, 0, -root.h / 2);
}

/**
 * A Hasse diagram: every node is an element; a node sits under its parent
 * and under whatever links to it. Each goes one row below the lowest thing
 * above it, and rows are ordered (a few sweeps) so lines cross less.
 */
function placeHasse(nodes: LaidNode[], links: LaidLink[]) {
  const ups = new Map<LaidNode, LaidNode[]>(nodes.map((n) => [n, n.parent ? [n.parent] : []]));
  const downs = new Map<LaidNode, LaidNode[]>(nodes.map((n) => [n, [...n.children]]));
  for (const l of links) {
    if (!ups.get(l.to)!.includes(l.from)) ups.get(l.to)!.push(l.from);
    if (!downs.get(l.from)!.includes(l.to)) downs.get(l.from)!.push(l.to);
  }
  // Longest path from the top; a cycle (a link back up) is cut off after n rounds.
  const level = new Map<LaidNode, number>(nodes.map((n) => [n, 0]));
  for (let round = 0; round < nodes.length; round++) {
    let moved = false;
    for (const n of nodes)
      for (const u of ups.get(n)!) {
        const want = level.get(u)! + 1;
        if (want > level.get(n)! && want < nodes.length) {
          level.set(n, want);
          moved = true;
        }
      }
    if (!moved) break;
  }
  const rows: LaidNode[][] = [];
  for (const n of nodes) (rows[level.get(n)!] ??= []).push(n);
  const dense = rows.filter(Boolean);
  const rowH = dense.map((r) => Math.max(...r.map((n) => n.h)));
  const GAP_X = 34;
  const GAP_Y = 70;
  const lay = (row: LaidNode[]) => {
    const total = row.reduce((t, n) => t + n.w, 0) + GAP_X * (row.length - 1);
    let x = -total / 2;
    for (const n of row) {
      n.x = x;
      x += n.w + GAP_X;
    }
  };
  const mid = (n: LaidNode) => n.x + n.w / 2;
  dense.forEach(lay);
  for (let sweep = 0; sweep < 4; sweep++) {
    const down = sweep % 2 === 0;
    const order = down ? dense.slice(1) : dense.slice(0, -1).reverse();
    for (const row of order) {
      const bary = (n: LaidNode) => {
        const near = (down ? ups : downs).get(n)!;
        return near.length ? near.reduce((t, m) => t + mid(m), 0) / near.length : mid(n);
      };
      const at = new Map(row.map((n) => [n, bary(n)]));
      row.sort((a, b) => at.get(a)! - at.get(b)!);
      lay(row);
    }
  }
  let y = 0;
  dense.forEach((row, i) => {
    for (const n of row) {
      n.side = 0;
      n.y = y + (rowH[i] - n.h) / 2;
    }
    y += rowH[i] + GAP_Y;
  });
}

function finish(mode: MapLayoutKind, pending: boolean, root: LaidNode, nodes: LaidNode[], links: LaidLink[]): MapLayout {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const n of nodes) {
    x0 = Math.min(x0, n.x);
    y0 = Math.min(y0, n.y);
    x1 = Math.max(x1, n.x + n.w);
    y1 = Math.max(y1, n.y + n.h);
  }
  for (const l of mode === "hasse" ? [] : links) {
    // Cross-links bow outwards: leave room for them.
    const [, , c] = linkCurve(l);
    x0 = Math.min(x0, c.x - 40);
    x1 = Math.max(x1, c.x + 40);
    y0 = Math.min(y0, c.y - 20);
    y1 = Math.max(y1, c.y + 20);
  }
  const pad = 28;
  return { mode, pending, root, nodes, links, bounds: { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 } };
}

type P = { x: number; y: number };
const mid = (n: LaidNode): P => ({ x: n.x + n.w / 2, y: n.y + n.h / 2 });

/** Where the edge from a node's parent meets it, and where its own children's edges leave it. */
export function edgeEnds(n: LaidNode): { into: P; out: P } {
  const near = n.side === 1 ? n.x : n.x + n.w;
  const far = n.side === 1 ? n.x + n.w : n.x;
  // Plain nodes sit on an underline: edges run into and out of it.
  const y = n.shape === "plain" ? n.y + n.h : n.y + n.h / 2;
  return { into: { x: near, y }, out: { x: far, y } };
}

/** The start of a root-to-branch edge: the side of the centre facing the branch. */
export function rootOut(root: LaidNode, child: LaidNode): P {
  const x = child.side === 1 ? root.x + root.w - Math.min(root.h / 2, 18) : root.x + Math.min(root.h / 2, 18);
  return { x, y: root.y + root.h / 2 };
}

/** A cross-link as a curve: start, end and its quadratic control point (bowed to one side). */
export function linkCurve(l: { from: LaidNode; to: LaidNode }): [P, P, P] {
  const a = mid(l.from);
  const b = mid(l.to);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const bow = Math.min(120, len * 0.3);
  const c = { x: (a.x + b.x) / 2 - (dy / len) * bow, y: (a.y + b.y) / 2 + (dx / len) * bow };
  return [a, b, c];
}

/** The topmost node at a point (map units), or null. */
export function nodeAt(layout: MapLayout, p: P): LaidNode | null {
  for (let i = layout.nodes.length - 1; i >= 0; i--) {
    const n = layout.nodes[i];
    if (p.x >= n.x - 4 && p.x <= n.x + n.w + 4 && p.y >= n.y - 4 && p.y <= n.y + n.h + 4) return n;
  }
  return null;
}
