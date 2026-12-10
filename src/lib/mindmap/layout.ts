import { plainText } from "@/lib/text/plain";
import { colorOf, type MapLayoutKind, type MapNode, type MindMap, type NodeShape } from "./orbit";
import { onPaper, styleOf, type MapStyle } from "./styles";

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
  /** How many ideas are folded away inside it (0 if it's open). */
  hidden: number;
  /** Where its fold button goes (for a node with a branch to fold), or null. */
  knob: P | null;
  /**
   * The line from its parent, for layouts that draw their own (org chart,
   * radial, timeline, fishbone); the mind map and tree draw curves.
   */
  edge: P[] | null;
};

/** A line the layout draws besides the edges: a timeline's axis or a fishbone's spine (with an arrowhead at `to`). */
export type MapDeco = { from: P; to: P; color: string; width: number; dots?: P[] };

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
  /** How it looks (paper, ink, lettering). */
  style: MapStyle;
  /** Some equations weren't typeset yet, so their sizes are guesses. */
  pending: boolean;
  root: LaidNode;
  nodes: LaidNode[];
  links: LaidLink[];
  deco: MapDeco[];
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

type Ctx = { measure: Measure; math: MathMeasure; pending: boolean; mode: MapLayoutKind; style: MapStyle };
/** A colour named in the code, as it shows in this style. */
const named = (cx: Ctx, c: string | null | undefined) => {
  const hex = colorOf(c);
  return hex ? onPaper(cx.style, hex) : null;
};

function size(cx: Ctx, node: MapNode, parent: LaidNode | null, branch: string): LaidNode {
  const measure = cx.measure;
  // A Hasse diagram's elements all look alike: no big centre.
  const look = cx.mode === "hasse" ? 1 : node.depth;
  const d = Math.min(look, 2);
  const shape: NodeShape = node.shape ?? defaultShape(cx.mode, look);
  const color = named(cx, node.color) ?? branch;
  const fontSize = Math.round(SIZE[d] * cx.style.scale);
  const weight = node.bold || look <= 1 ? 700 : 500;
  const font = `${weight} ${fontSize}px ${cx.style.font}`;
  const noteSize = Math.max(11, Math.round((SIZE[d] - 4) * cx.style.scale));
  const noteFont = `400 ${noteSize}px ${cx.style.font}`;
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
    hidden: 0,
    knob: null,
    edge: null,
  };
}

/** Each layout's usual shape for a node at this depth. */
function defaultShape(mode: MapLayoutKind, depth: number): NodeShape {
  switch (mode) {
    case "hasse":
    case "org":
      return "box";
    case "radial":
      return depth <= 1 ? "pill" : "box";
    case "timeline":
      return depth === 0 ? "pill" : depth === 1 ? "box" : "plain";
    case "fishbone":
      return depth <= 1 ? "box" : "plain";
    case "tree":
      return depth <= 1 ? "pill" : "box";
    default:
      return depth <= 1 ? "pill" : "plain";
  }
}

const countAll = (n: MapNode): number => n.children.reduce((t, c) => t + 1 + countAll(c), 0);

function build(cx: Ctx, node: MapNode, parent: LaidNode | null, branch: string, out: LaidNode[]): LaidNode {
  const laid = size(cx, node, parent, branch);
  out.push(laid);
  if (node.folded && node.children.length && node.depth > 0) {
    // Folded: its branch isn't laid out, only counted.
    laid.hidden = countAll(node);
    return laid;
  }
  node.children.forEach((c, i) => {
    // The centre's children each start a branch colour; deeper ones keep their parent's.
    const own =
      cx.mode === "hasse"
        ? (named(cx, c.color) ?? cx.style.hasse)
        : node.depth === 0
          ? (named(cx, c.color) ?? cx.style.palette[i % cx.style.palette.length])
          : laid.color;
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

const noMath: MathMeasure = () => null;

export function layoutMap(map: MindMap, measure: Measure, math: MathMeasure = noMath): MapLayout {
  const mode = map.layout ?? "mind";
  const style = styleOf(map.style);
  const cx: Ctx = { measure, math, pending: false, mode, style };
  const nodes: LaidNode[] = [];
  const root = build(cx, map.root, null, style.ink, nodes);
  root.color = named(cx, map.root.color) ?? (mode === "hasse" ? style.hasse : style.centre);
  const byKey = new Map(nodes.map((n) => [n.key, n]));
  const links: LaidLink[] = map.links.flatMap((l) => {
    const from = byKey.get(l.from.key);
    const to = byKey.get(l.to.key);
    return from && to && from !== to ? [{ from, to, label: l.label ? plainText(l.label) : null, color: named(cx, l.color) ?? (style.dark ? style.muted : "#6b6a72"), src: { from: l.at.from, to: l.at.to } }] : [];
  });
  const deco: MapDeco[] = [];
  if (mode === "tree") placeTree(root);
  else if (mode === "hasse") placeHasse(nodes, links);
  else if (mode === "org") placeOrg(root);
  else if (mode === "radial") placeRadial(root, nodes);
  else if (mode === "timeline") placeTimeline(root, deco);
  else if (mode === "fishbone") placeFishbone(root, deco);
  else placeMind(root);
  for (const n of nodes) if (!n.knob) n.knob = knobOf(mode, n);
  return finish(mode, style, cx.pending, root, nodes, links, deco);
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

const KNOB = 13;

/** Where a node's fold button goes when its layout didn't say: past the side its branch grows from. */
function knobOf(mode: MapLayoutKind, n: LaidNode): P | null {
  if (n.depth === 0 || mode === "hasse" || (!n.children.length && !n.hidden)) return null;
  const lineY = n.shape === "plain" ? n.y + n.h : n.y + n.h / 2;
  if (mode === "tree" || mode === "org") {
    // An org chart's list hangs from the left: the button goes below, off to the right.
    return { x: n.x + n.w / 2, y: n.y + n.h + KNOB };
  }
  if (n.side === 1) return { x: n.x + n.w + KNOB, y: lineY };
  if (n.side === -1) return { x: n.x - KNOB, y: lineY };
  return { x: n.x + n.w / 2, y: n.y + n.h + KNOB };
}

const ORG_GAP_X = 26;
const ORG_GAP_Y = 46;
const ORG_INDENT = 26;
const ORG_LIST_GAP = 10;

/**
 * An org chart: a tree growing down with square connectors. A node (not
 * the top) whose children are all leaves lists them under itself instead of
 * spreading them out, which keeps wide charts narrow.
 */
function placeOrg(root: LaidNode) {
  const listed = (n: LaidNode) => n.depth > 0 && n.children.length > 1 && n.children.every((c) => !c.children.length);
  const width = (n: LaidNode): number => {
    if (listed(n)) {
      for (const c of n.children) width(c);
      n.span = Math.max(n.w, ORG_INDENT + Math.max(...n.children.map((c) => c.w)));
      return n.span;
    }
    const kids = n.children.reduce((t, c) => t + width(c), 0) + ORG_GAP_X * Math.max(0, n.children.length - 1);
    n.span = Math.max(n.w, kids);
    return n.span;
  };
  width(root);
  const put = (n: LaidNode, left: number, top: number) => {
    n.side = 0;
    if (listed(n)) {
      n.x = left;
      n.y = top;
      let y = top + n.h + ORG_LIST_GAP;
      const railX = n.x + ORG_INDENT / 2;
      for (const c of n.children) {
        c.side = 0;
        c.x = n.x + ORG_INDENT;
        c.y = y;
        c.edge = [
          { x: railX, y: n.y + n.h },
          { x: railX, y: c.y + c.h / 2 },
          { x: c.x, y: c.y + c.h / 2 },
        ];
        y += c.h + ORG_LIST_GAP;
      }
      return;
    }
    n.x = left + (n.span - n.w) / 2;
    n.y = top;
    const kids = n.children.reduce((t, c) => t + c.span, 0) + ORG_GAP_X * Math.max(0, n.children.length - 1);
    let x = left + (n.span - kids) / 2;
    const below = n.y + n.h + ORG_GAP_Y;
    for (const c of n.children) {
      put(c, x, below);
      x += c.span + ORG_GAP_X;
      const from = { x: n.x + n.w / 2, y: n.y + n.h };
      const to = { x: c.x + c.w / 2, y: c.y };
      const midY = n.y + n.h + ORG_GAP_Y / 2;
      c.edge = [from, { x: from.x, y: midY }, { x: to.x, y: midY }, to];
    }
  };
  put(root, -root.span / 2, -root.h / 2);
}

/**
 * Radial: the centre in the middle and each level on a ring round it. Every
 * branch gets a slice of the circle as big as the number of ideas at its
 * tips, and a ring is pushed out until its ideas have room side by side.
 */
function placeRadial(root: LaidNode, nodes: LaidNode[]) {
  const leaves = (n: LaidNode): number => (n.span = n.children.length ? n.children.reduce((t, c) => t + leaves(c), 0) : 1);
  leaves(root);
  const wedge = new Map<LaidNode, [number, number]>();
  const share = (n: LaidNode, a0: number, a1: number) => {
    wedge.set(n, [a0, a1]);
    let a = a0;
    for (const c of n.children) {
      const da = ((a1 - a0) * c.span) / n.span;
      share(c, a, a + da);
      a += da;
    }
  };
  share(root, -Math.PI / 2, (Math.PI * 3) / 2);
  const depthMax = Math.max(...nodes.map((n) => n.depth));
  const diag = (n: LaidNode) => Math.hypot(n.w, n.h);
  const radius: number[] = [0];
  for (let d = 1; d <= depthMax; d++) {
    const ring = nodes.filter((n) => n.depth === d);
    const prev = nodes.filter((n) => n.depth === d - 1);
    let r = radius[d - 1] + Math.max(...prev.map(diag)) / 2 + Math.max(...ring.map(diag)) / 2 + 36;
    // Room for each idea along its slice of the ring.
    for (const n of ring) {
      const [a0, a1] = wedge.get(n)!;
      r = Math.max(r, (Math.max(n.w, n.h) + 18) / Math.max(1e-3, a1 - a0));
    }
    radius[d] = Math.min(r, radius[d - 1] + 900);
  }
  for (const n of nodes) {
    const [a0, a1] = wedge.get(n)!;
    const a = n.depth === 0 ? 0 : (a0 + a1) / 2;
    const r = radius[n.depth];
    const cx = r * Math.cos(a);
    const cy = r * Math.sin(a);
    n.x = cx - n.w / 2;
    n.y = cy - n.h / 2;
    n.side = n.depth === 0 ? 0 : cx < -1 ? -1 : 1;
  }
  for (const n of nodes) {
    if (!n.parent) continue;
    n.edge = [mid(n.parent), mid(n)];
    if (n.children.length || n.hidden) {
      const c = mid(n);
      const len = Math.hypot(c.x, c.y) || 1;
      const ux = c.x / len;
      const uy = c.y / len;
      const t = Math.min(Math.abs(ux) > 1e-6 ? (n.w / 2 + KNOB) / Math.abs(ux) : Infinity, Math.abs(uy) > 1e-6 ? (n.h / 2 + KNOB) / Math.abs(uy) : Infinity);
      n.knob = { x: c.x + ux * t, y: c.y + uy * t };
    }
  }
}

/** Lay a node's descendants out as an indented list, top to bottom from `top`; returns the bottom. */
function placeList(n: LaidNode, left: number, top: number, indent: number, gap: number): number {
  let y = top;
  for (const c of n.children) {
    c.side = 1;
    c.x = left;
    c.y = y;
    const railX = n.shape === "plain" ? n.x + 6 : Math.min(n.x + 14, left - 8);
    const railTop = n.shape === "plain" ? n.y + n.h : n.y + n.h;
    const lineY = c.shape === "plain" ? c.y + c.h : c.y + c.h / 2;
    c.edge = [
      { x: railX, y: railTop },
      { x: railX, y: lineY },
      { x: c.x, y: lineY },
    ];
    y = placeList(c, left + indent, y + c.h + gap, indent, gap);
  }
  return y;
}
/** How tall an indented list of a node's descendants is. */
function listHeight(n: LaidNode, gap: number): number {
  return n.children.reduce((t, c) => t + c.h + gap + listHeight(c, gap), 0);
}
function listWidth(n: LaidNode, indent: number, at = 0): number {
  return Math.max(0, ...n.children.map((c) => Math.max(at + c.w, listWidth(c, indent, at + indent))));
}

const AXIS_GAP = 34;
const EVENT_GAP = 30;

/**
 * A timeline: the centre at the start of a line, and its children (the
 * events, in order) along it, above and below by turns. What's under an
 * event is listed on its far side from the line.
 */
function placeTimeline(root: LaidNode, deco: MapDeco[]) {
  root.side = 0;
  root.x = -root.w;
  root.y = -root.h / 2;
  const gap = 6;
  let x = 40;
  const dots: P[] = [];
  root.children.forEach((e, i) => {
    const up = i % 2 === 0;
    const listW = listWidth(e, 18);
    const colW = Math.max(e.w, 20 + listW);
    e.side = 0;
    e.x = x;
    e.y = up ? -AXIS_GAP - e.h : AXIS_GAP;
    const tick = { x: e.x + Math.min(e.w / 2, 40), y: 0 };
    dots.push(tick);
    e.edge = [tick, { x: tick.x, y: up ? e.y + e.h : e.y }];
    const h = listHeight(e, gap);
    if (h) {
      // Listed away from the line: above an event over it, below one under it.
      const top = up ? e.y - 10 - h : e.y + e.h + 10;
      placeList(e, e.x + 20, top, 18, gap);
      if (up) {
        // The rail runs up from the event's top edge.
        for (const c of e.children) c.edge![0] = { x: c.edge![0].x, y: e.y };
      }
    }
    e.knob = e.children.length || e.hidden ? { x: e.x + e.w + KNOB, y: e.y + e.h / 2 } : null;
    x += colW + EVENT_GAP;
  });
  deco.push({ from: { x: root.x + root.w, y: 0 }, to: { x: Math.max(x, 120), y: 0 }, color: root.color, width: 3, dots });
}

const BONE_SLOPE = 0.55;
const RIB_GAP = 10;

/**
 * A fishbone (Ishikawa) diagram: the centre is the effect, at the head of a
 * spine; its children are causes on bones off the spine, above and below by
 * turns; their children are ribs along the bone, and anything deeper is
 * listed under its rib.
 */
function placeFishbone(root: LaidNode, deco: MapDeco[]) {
  root.side = 0;
  root.x = 0;
  root.y = -root.h / 2;
  const cursor = { top: -50, bottom: -50 };
  let leftmost = -120;
  root.children.forEach((cause, i) => {
    const top = i % 2 === 0;
    cause.side = 0;
    // The ribs, and what's under them, from the cause's end of the bone to the spine.
    const ribs = cause.children;
    const blocks = ribs.map((r) => r.h + listHeight(r, 4));
    const inner = blocks.reduce((t, b) => t + b + RIB_GAP, 0);
    const H = Math.max(60, inner + 34);
    const atSpine = cursor[top ? "top" : "bottom"];
    const end = atSpine - H * BONE_SLOPE; // x where the bone meets the cause
    const boneX = (y: number) => end + (H - Math.abs(y)) * BONE_SLOPE;
    cause.x = end - cause.w / 2;
    cause.y = top ? -H - cause.h : H;
    cause.edge = [
      { x: end, y: top ? -H : H },
      { x: atSpine, y: 0 },
    ];
    // Ribs: their underline ends on the bone.
    let y = top ? -H + 16 : 24;
    ribs.forEach((rib, k) => {
      rib.side = -1;
      const lineY = y + rib.h;
      // Clear of the bone along the whole height of its text.
      const right = Math.min(boneX(y), boneX(lineY)) - 6;
      rib.x = right - rib.w;
      rib.y = y;
      rib.edge = [
        { x: right, y: lineY },
        { x: boneX(lineY), y: lineY },
      ];
      let yy = y + rib.h + 4;
      const list = (n: LaidNode, rail: number) => {
        for (const c of n.children) {
          c.side = -1;
          const r = Math.min(rail - 8, boneX(yy) - 14, boneX(yy + c.h) - 14);
          c.x = r - c.w;
          c.y = yy;
          c.edge = [
            { x: rail, y: n.y + n.h },
            { x: rail, y: c.y + c.h },
            { x: r, y: c.y + c.h },
          ];
          yy += c.h + 4;
          list(c, r - 10);
        }
      };
      list(rib, right - 10);
      y += blocks[k] + RIB_GAP;
      leftmost = Math.min(leftmost, rib.x - 10, ...collect(rib).map((c) => c.x - 10));
    });
    cause.knob = cause.children.length || cause.hidden ? { x: cause.x + cause.w + KNOB, y: cause.y + cause.h / 2 } : null;
    const widest = Math.max(cause.w / 2, ...ribs.map((r) => r.w + 20), ...ribs.flatMap((r) => collect(r).map((c) => c.w + 40)));
    cursor[top ? "top" : "bottom"] = Math.min(end - widest + H * BONE_SLOPE * 0.2, atSpine - 90) - 30;
    leftmost = Math.min(leftmost, cause.x - 20, end - widest);
  });
  deco.push({ from: { x: leftmost, y: 0 }, to: { x: root.x, y: 0 }, color: root.color, width: 4 });
}
const collect = (n: LaidNode): LaidNode[] => n.children.flatMap((c) => [c, ...collect(c)]);

function finish(mode: MapLayoutKind, style: MapStyle, pending: boolean, root: LaidNode, nodes: LaidNode[], links: LaidLink[], deco: MapDeco[]): MapLayout {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const n of nodes) {
    x0 = Math.min(x0, n.x);
    y0 = Math.min(y0, n.y);
    x1 = Math.max(x1, n.x + n.w);
    y1 = Math.max(y1, n.y + n.h);
    if (n.knob) {
      x0 = Math.min(x0, n.knob.x - 14);
      x1 = Math.max(x1, n.knob.x + 14);
      y0 = Math.min(y0, n.knob.y - 14);
      y1 = Math.max(y1, n.knob.y + 14);
    }
  }
  for (const d of deco)
    for (const p of [d.from, d.to]) {
      x0 = Math.min(x0, p.x - 12);
      x1 = Math.max(x1, p.x + 12);
      y0 = Math.min(y0, p.y - 12);
      y1 = Math.max(y1, p.y + 12);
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
  return { mode, style, pending, root, nodes, links, deco, bounds: { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 } };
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
