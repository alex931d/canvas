/*
 * Abstract algebra figures for the canvas, built from ordinary elements:
 * a coloured Cayley table, a Cayley graph, and the subgroup lattice (a
 * Hasse diagram). Like the other figures, they are drawn around (0, 0) and
 * the board moves them into view.
 */

import { figLine, figMath, figText, FIGURE_COLORS, type FigurePart, type Measure } from "./figures";
import { identityOf, latticeEdges, orderOf, subgroupTex, type Group, type Subgroup } from "./groups";

/** Soft colours for table cells, one per element. */
export const CELL_COLORS = [
  "#fde2e1", "#fdebd3", "#fdf6c9", "#e3f4d7", "#d5f0ea", "#d8eaf9", "#e2e0fb", "#f4ddf4",
  "#f9cfcb", "#f8d9b0", "#f1e69a", "#c9e8b3", "#b4e4d9", "#b9d7f4", "#cdc8f6", "#ebc2ea",
  "#f3b3ad", "#f2c389", "#e3d36d", "#aed994", "#8fd3c4", "#97c3ee", "#b5adf0", "#dda5dc",
];
/** Stronger colours for graph arrows, one per generator. */
export const GEN_COLORS = ["#2a62c9", "#c2362f", "#1f7a4c", "#9b4dca"];

const r1 = (n: number) => Math.round(n * 10) / 10;

export function cayleyTableFigure(g: Group, ink: string): FigurePart[] {
  const n = orderOf(g);
  const longest = Math.max(...g.names.map((s) => s.length));
  const cell = Math.max(40, Math.min(96, 16 + longest * 9));
  const font = Math.max(13, Math.min(20, cell / (longest * 0.62 + 1.2)));
  const parts: FigurePart[] = [];
  const label = (s: string, cx: number, cy: number, color = ink) => parts.push(figText(s, { x: cx, y: cy }, font, color, "center"));
  // Corner: the operation.
  label(g.op === "+" ? "+" : g.op, cell / 2, cell / 2, FIGURE_COLORS.muted);
  for (let i = 0; i < n; i++) {
    parts.push({ type: "rect", color: ink, size: 1, fill: FIGURE_COLORS.fill, x: r1(cell * (i + 1)), y: 0, w: cell, h: cell });
    label(g.names[i], cell * (i + 1.5), cell / 2);
    parts.push({ type: "rect", color: ink, size: 1, fill: FIGURE_COLORS.fill, x: 0, y: r1(cell * (i + 1)), w: cell, h: cell });
    label(g.names[i], cell / 2, cell * (i + 1.5));
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const v = g.table[i][j];
      parts.push({ type: "rect", color: ink, size: 1, fill: CELL_COLORS[v % CELL_COLORS.length], x: r1(cell * (j + 1)), y: r1(cell * (i + 1)), w: cell, h: cell });
      label(g.names[v], cell * (j + 1.5), cell * (i + 1.5));
    }
  // Thicker rules under the headings.
  parts.push(figLine(cell, 0, cell, cell * (n + 1), ink, 3), figLine(0, cell, cell * (n + 1), cell, ink, 3));
  return parts;
}

/** Where each element sits in a Cayley graph: dihedral groups as two rings, others round a circle. */
export function cayleyLayout(g: Group, radius: number): { x: number; y: number }[] {
  const n = orderOf(g);
  if (/^D\d+$/.test(g.name)) {
    const k = n / 2;
    return g.names.map((_, i) => {
      // Rotations rᵏ round the outside; srʲ inside at angle −j, so each s edge (rᵏ ↔ rᵏs = sr⁻ᵏ) runs straight in.
      const ring = i < k ? 1 : 0.55;
      const step = i < k ? i : (k - (i % k)) % k;
      const a = -Math.PI / 2 + (2 * Math.PI * step) / k;
      return { x: radius * ring * Math.cos(a), y: radius * ring * Math.sin(a) };
    });
  }
  return g.names.map((_, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return { x: radius * Math.cos(a), y: radius * Math.sin(a) };
  });
}

export function cayleyGraphFigure(g: Group, gens: number[], ink: string): FigurePart[] {
  const n = orderOf(g);
  const node = 40;
  const radius = Math.max(140, (n * (node + 24)) / (2 * Math.PI));
  const at = cayleyLayout(g, radius);
  const parts: FigurePart[] = [];
  gens.forEach((s, gi) => {
    const color = GEN_COLORS[gi % GEN_COLORS.length];
    const involution = g.table[s][s] === identityOf(g);
    for (let x = 0; x < n; x++) {
      const y = g.table[x][s];
      if (y === x || (involution && y < x)) continue;
      const a = at[x];
      const b = at[y];
      const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const ux = (b.x - a.x) / d;
      const uy = (b.y - a.y) / d;
      const pad = node / 2 + 4;
      parts.push(figLine(a.x + ux * pad, a.y + uy * pad, b.x - ux * pad, b.y - uy * pad, color, 3, !involution));
    }
  });
  g.names.forEach((name, i) => {
    parts.push({ type: "ellipse", color: ink, size: 2, fill: "#ffffff", x: r1(at[i].x - node / 2), y: r1(at[i].y - node / 2), w: node, h: node });
    parts.push(figText(name, at[i], name.length > 4 ? 11 : 15, ink, "center"));
  });
  // Key.
  gens.forEach((s, gi) => {
    const y = radius + 50 + gi * 30;
    parts.push(figLine(-radius, y, -radius + 40, y, GEN_COLORS[gi % GEN_COLORS.length], 3, true));
    parts.push(figText(`× ${g.names[s]}`, { x: -radius + 50, y: y - 11 }, 16, ink));
  });
  return parts;
}

/**
 * The subgroup lattice as a Hasse diagram: each subgroup sits one level above
 * the highest subgroup it covers, rows ordered to keep lines from crossing,
 * with a line for each "is a maximal subgroup of".
 */
export async function latticeFigure(g: Group, subs: Subgroup[], ink: string, measure: Measure): Promise<FigurePart[]> {
  const edges = latticeEdges(subs);
  const below = subs.map((_, i) => edges.filter(([, b]) => b === i).map(([a]) => a));
  // Subgroups come smallest first, so every subgroup's covers are placed before it.
  const level: number[] = [];
  subs.forEach((_, i) => (level[i] = below[i].length ? Math.max(...below[i].map((j) => level[j])) + 1 : 0));
  const rowGap = 110;
  const size = 20;
  const labels = await Promise.all(subs.map((s) => figMath(measure, subgroupTex(g, s), { x: 0, y: 0 }, size, s.normal ? ink : FIGURE_COLORS.accent)));
  const pos: { x: number; y: number }[] = [];
  const top = Math.max(...level);
  for (let lv = 0; lv <= top; lv++) {
    const here = subs.map((_, i) => i).filter((i) => level[i] === lv);
    // Order by where the subgroups they cover sit (bigger orders to the right when tied).
    const bary = (i: number) => (below[i].length ? below[i].reduce((t, j) => t + pos[j].x, 0) / below[i].length : 0);
    here.sort((p, q) => bary(p) - bary(q) || subs[p].els.length - subs[q].els.length);
    const widths = here.map((i) => labels[i].w + 40);
    const total = widths.reduce((t, w) => t + w, 0);
    let x = -total / 2;
    here.forEach((i, k) => {
      pos[i] = { x: x + widths[k] / 2, y: -lv * rowGap };
      x += widths[k];
    });
  }
  const parts: FigurePart[] = [];
  for (const [a, b] of edges) {
    parts.push(figLine(pos[a].x, pos[a].y - labels[a].h / 2 - 6, pos[b].x, pos[b].y + labels[b].h / 2 + 6, FIGURE_COLORS.muted, 2));
  }
  subs.forEach((s, i) => {
    const l = labels[i];
    parts.push({ ...l, x: r1(pos[i].x - l.w / 2), y: r1(pos[i].y - l.h / 2) });
    // Its order, small, beside it.
    parts.push(figText(String(s.els.length), { x: r1(pos[i].x + l.w / 2 + 4), y: r1(pos[i].y - l.h / 2 - 6) }, 12, FIGURE_COLORS.muted));
  });
  const left = Math.min(...subs.map((_, i) => pos[i].x - labels[i].w / 2));
  parts.push(figText(`Subgroups of ${g.name}${subs.some((s) => !s.normal) ? " (blue: not normal)" : ""}; small numbers are orders`, { x: r1(left), y: r1(rowGap * 0.55) }, 14, FIGURE_COLORS.muted));
  return parts;
}

/** An Orbit string literal. */
const orbitStr = (s: string) => `"${s.replace(/\\(?=[nt"'\\r])/g, "\\\\").replace(/"/g, '\\"')}"`;

/**
 * The subgroup lattice as Orbit code for a Hasse-diagram mind map: the whole
 * group on top, each subgroup under one of the subgroups it is maximal in,
 * and links for the rest. Subgroups that aren't normal are blue.
 */
export function latticeOrbit(g: Group, subs: Subgroup[]): string {
  const edges = latticeEdges(subs);
  const top = subs.length - 1;
  const uppers = subs.map((_, i) => edges.filter(([a]) => a === i).map(([, b]) => b));
  // Each subgroup hangs under its first cover, the rest are links.
  const parent = subs.map((_, i) => (i === top ? -1 : uppers[i][0] ?? top));
  const label = (i: number) => `$${subgroupTex(g, subs[i])}$`;
  const lines: string[] = [`-- Subgroups of ${g.name}: each sits under the subgroups it is a maximal subgroup of.`];
  const write = (i: number, indent: string) => {
    const kids = subs.map((_, j) => j).filter((j) => parent[j] === i);
    const opts = [`id = "h${i}"`, `note = "order ${subs[i].els.length}"`, ...(subs[i].normal ? [] : ['color = "blue"'])].join(", ");
    const head = i === top ? `map ${orbitStr(label(i))} { layout = "hasse", ${opts} }` : `node ${orbitStr(label(i))} { ${opts} }`;
    if (!kids.length && i !== top) {
      lines.push(`${indent}${head}`);
      return;
    }
    lines.push(`${indent}${head} do`);
    for (const k of kids) write(k, `${indent}  `);
    if (i === top)
      for (const [a, b] of edges) if (parent[a] !== b) lines.push(`  link("h${b}", "h${a}")`);
    lines.push(`${indent}end`);
  };
  write(top, "");
  return `${lines.join("\n")}\n`;
}
