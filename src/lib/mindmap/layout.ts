import { plainText } from "@/lib/text/plain";
import { colorOf, type MapNode, type MindMap, type NodeShape } from "./orbit";

/*
 * Where everything in a mind map goes: the centre in the middle, its
 * branches shared out to the right and the left (or the side asked for),
 * each subtree stacked so nothing overlaps, and each top-level branch in its
 * own colour, which its children keep unless they ask for another.
 * Units are "map units", about a CSS pixel at 100%.
 */

export type Measure = (text: string, font: string) => number;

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
  padX: number;
  padY: number;
  parent: LaidNode | null;
  children: LaidNode[];
  /** Subtree height, while laying out. */
  span: number;
};

export type LaidLink = { from: LaidNode; to: LaidNode; label: string | null; color: string };
export type MapLayout = {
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

function size(measure: Measure, node: MapNode, parent: LaidNode | null, branch: string): LaidNode {
  const d = Math.min(node.depth, 2);
  const shape: NodeShape = node.shape ?? (node.depth === 0 ? "pill" : node.depth === 1 ? "pill" : "plain");
  const color = colorOf(node.color) ?? branch;
  const fontSize = SIZE[d];
  const weight = node.bold || node.depth <= 1 ? 700 : 500;
  const font = `${weight} ${fontSize}px ${MINDMAP_FONT}`;
  const noteSize = Math.max(11, fontSize - 4);
  const noteFont = `400 ${noteSize}px ${MINDMAP_FONT}`;
  const label = plainText(node.label) || " ";
  const lines = wrap(measure, font, label, MAX_W[d]);
  const noteLines = node.note ? wrap(measure, noteFont, plainText(node.note), MAX_W[d] + 20) : [];
  const padX = shape === "plain" ? 4 : node.depth === 0 ? 22 : 14;
  const padY = shape === "plain" ? 4 : node.depth === 0 ? 13 : 8;
  const textW = Math.max(...lines.map((l) => measure(l, font)), ...noteLines.map((l) => measure(l, noteFont)), 8);
  const textH = lines.length * fontSize * LINE + (noteLines.length ? 4 + noteLines.length * noteSize * LINE : 0);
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
    padX: shape === "circle" ? (w - textW) / 2 : padX,
    padY: shape === "circle" ? (h - textH) / 2 : padY,
    parent,
    children: [],
    span: 0,
  };
}

function build(measure: Measure, node: MapNode, parent: LaidNode | null, branch: string, out: LaidNode[]): LaidNode {
  const laid = size(measure, node, parent, branch);
  out.push(laid);
  node.children.forEach((c, i) => {
    // The centre's children each start a branch colour; deeper ones keep their parent's.
    const own = node.depth === 0 ? (colorOf(c.color) ?? BRANCH_COLORS[i % BRANCH_COLORS.length]) : laid.color;
    laid.children.push(build(measure, c, laid, own, out));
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

export function layoutMap(map: MindMap, measure: Measure): MapLayout {
  const nodes: LaidNode[] = [];
  const root = build(measure, map.root, null, MAP_INK, nodes);
  root.color = colorOf(map.root.color) ?? MAP_INK;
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

  const byKey = new Map(nodes.map((n) => [n.key, n]));
  const links: LaidLink[] = map.links.flatMap((l) => {
    const from = byKey.get(l.from.key);
    const to = byKey.get(l.to.key);
    return from && to && from !== to ? [{ from, to, label: l.label ? plainText(l.label) : null, color: colorOf(l.color) ?? "#6b6a72" }] : [];
  });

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
  for (const l of links) {
    // Cross-links bow outwards: leave room for them.
    const [, , c] = linkCurve(l);
    x0 = Math.min(x0, c.x - 40);
    x1 = Math.max(x1, c.x + 40);
    y0 = Math.min(y0, c.y - 20);
    y1 = Math.max(y1, c.y + 20);
  }
  const pad = 28;
  return { root, nodes, links, bounds: { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 } };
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
