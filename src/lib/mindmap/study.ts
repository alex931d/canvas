import { quote } from "./edit";
import type { MapNode, MindMap } from "./orbit";

/*
 * Studying from a mind map: flashcards from its branches and notes, and
 * the map as an outline (a nested list) to copy out, or an outline pasted
 * in to make a map.
 */

export type MapCard = { front: string; back: string };

const path = (trail: MapNode[]) => trail.map((n) => n.label).join(" › ");

/**
 * Cards from a map: one per idea with ideas under it ("what's under it?"),
 * one per note (the idea's note on the back), and one per labelled link.
 * Folded branches count too: folding only hides them.
 */
export function mapCards(map: MindMap): MapCard[] {
  const cards: MapCard[] = [];
  const walk = (n: MapNode, trail: MapNode[]) => {
    const here = [...trail, n];
    const where = trail.length > 1 ? ` (in ${path(trail.slice(1))})` : "";
    if (n.children.length) {
      cards.push({
        front: n.depth === 0 ? `${n.label}: what are its main parts?` : `${n.label}${where}: what comes under it?`,
        back: n.children.map((c) => `• ${c.label}`).join("\n"),
      });
    }
    if (n.note) cards.push({ front: `${n.label}${where}`, back: n.note });
    for (const c of n.children) walk(c, here);
  };
  walk(map.root, []);
  for (const l of map.links) if (l.label) cards.push({ front: `How is ${l.from.label} linked to ${l.to.label}?`, back: l.label });
  // The same card twice (a label used in two places) is one card.
  const seen = new Set<string>();
  return cards.filter((c) => {
    const k = `${c.front}\n${c.back}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return c.front.length <= 2000 && c.back.length <= 2000;
  });
}

/** The map as a Markdown outline: the centre as a heading, then a nested list (notes after a dash). */
export function toOutline(map: MindMap): string {
  const lines = [`# ${map.root.label}`, ""];
  if (map.root.note) lines.push(map.root.note, "");
  const walk = (n: MapNode, depth: number) => {
    lines.push(`${"  ".repeat(depth)}- ${n.label}${n.note ? ` — ${n.note}` : ""}`);
    for (const c of n.children) walk(c, depth + 1);
  };
  for (const c of map.root.children) walk(c, 0);
  return `${lines.join("\n")}\n`;
}

type Item = { label: string; note: string | null; children: Item[] };

/**
 * Orbit code from an outline: a nested list (with -, *, + or numbers, or
 * just indented lines) and Markdown headings. The first heading, or the
 * only top-level line, is the centre; otherwise the centre is `title`.
 */
export function fromOutline(text: string, title = "My topic"): string {
  const rows: { level: number; label: string; note: string | null }[] = [];
  let centre: string | null = null;
  let centreDepth = 1;
  // List items go under the heading above them.
  let base = 0;
  for (const raw of text.replace(/\t/g, "    ").split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const h = /^\s*(#{1,6})\s+(.*)$/.exec(raw);
    if (h) {
      const depth = h[1].length;
      if (centre === null && !rows.length) {
        centre = h[2].trim();
        centreDepth = depth;
        continue;
      }
      const level = Math.max(0, depth - centreDepth - 1) * 1000;
      rows.push({ level, label: h[2].trim(), note: null });
      base = level + 1;
      continue;
    }
    const m = /^(\s*)(?:[-*+•]|\d+[.)])?\s*(.*)$/.exec(raw)!;
    const body = m[2].trim();
    if (!body) continue;
    const dash = /^(.*?)\s+[—–]\s+(.+)$/.exec(body);
    rows.push({ level: base + m[1].length, label: dash ? dash[1] : body, note: dash ? dash[2] : null });
  }
  // Indents to a tree: deeper than the line above means under it.
  const top: Item[] = [];
  const stack: { level: number; item: Item }[] = [];
  for (const r of rows) {
    const item: Item = { label: r.label.slice(0, 300), note: r.note?.slice(0, 300) ?? null, children: [] };
    while (stack.length && stack[stack.length - 1].level >= r.level) stack.pop();
    if (stack.length) stack[stack.length - 1].item.children.push(item);
    else top.push(item);
    stack.push({ level: r.level, item });
  }
  let branches = top;
  if (centre === null && top.length === 1) {
    centre = top[0].label;
    branches = top[0].children;
  }
  const out = [`map ${quote(centre ?? title)} do`];
  const write = (it: Item, depth: number) => {
    const pad = "  ".repeat(depth);
    const opts = it.note ? ` { note = ${quote(it.note)} }` : "";
    if (!it.children.length) out.push(`${pad}node ${quote(it.label)}${opts}`);
    else {
      out.push(`${pad}node ${quote(it.label)}${opts} do`);
      for (const c of it.children) write(c, depth + 1);
      out.push(`${pad}end`);
    }
  };
  for (const b of branches) write(b, 1);
  out.push("end");
  return `${out.join("\n")}\n`;
}

/** Cards for some ideas: the cards of the ideas they sit under, and their own notes (for what you missed in practice). */
export function cardsAbout(map: MindMap, keys: Set<number>): MapCard[] {
  const all = mapCards(map);
  const wanted = new Set<string>();
  const walk = (n: MapNode, trail: MapNode[]) => {
    for (const c of n.children) {
      if (keys.has(c.key)) {
        const where = trail.length > 1 ? ` (in ${path(trail.slice(1))})` : "";
        wanted.add(n.depth === 0 ? `${n.label}: what are its main parts?` : `${n.label}${where}: what comes under it?`);
        if (c.note) wanted.add(`${c.label}${trail.length > 0 ? ` (in ${path([...trail, n].slice(1))})` : ""}`);
      }
      walk(c, [...trail, n]);
    }
  };
  walk(map.root, []);
  return all.filter((c) => wanted.has(c.front));
}

/** A slide in a presentation of a map: what to frame, and how strongly to draw each idea. */
export type MapStep = { title: string; note: string | null; frame: number[]; strength: Map<number, number> };

type Tree = { key: number; label: string; note: string | null; children: Tree[] };

/**
 * A map as a talk: the big picture (the centre and its branches), then
 * each branch in turn (and, in a big branch, each part with parts of its
 * own), with what's been covered kept half drawn and what's to come
 * faint, then the whole map.
 */
export function presentSteps(root: Tree): MapStep[] {
  const all: Tree[] = [];
  const collect = (t: Tree) => {
    all.push(t);
    t.children.forEach(collect);
  };
  collect(root);
  const branch = (t: Tree): number[] => [t.key, ...t.children.flatMap(branch)];
  const steps: MapStep[] = [];
  const covered = new Set<number>([root.key, ...root.children.map((c) => c.key)]);
  const strength = (now: Set<number>) => new Map(all.map((t) => [t.key, now.has(t.key) ? 1 : covered.has(t.key) ? 0.45 : 0.08]));
  steps.push({ title: root.label, note: root.note, frame: [], strength: strength(new Set([root.key, ...root.children.map((c) => c.key)])) });
  for (const c of root.children) {
    const keys = branch(c);
    steps.push({ title: c.label, note: c.note, frame: keys, strength: strength(new Set([root.key, ...keys])) });
    for (const k of keys) covered.add(k);
    const parts = c.children.filter((g) => g.children.length);
    if (parts.length >= 2)
      for (const g of parts) {
        const gk = branch(g);
        steps.push({ title: `${c.label} › ${g.label}`, note: g.note, frame: gk, strength: strength(new Set([root.key, c.key, ...gk])) });
      }
  }
  steps.push({ title: `${root.label}: the whole map`, note: null, frame: [], strength: new Map(all.map((t) => [t.key, 1])) });
  return steps;
}
