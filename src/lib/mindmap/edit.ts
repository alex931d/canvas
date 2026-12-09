import type { MapNode, NodeSyntax } from "./orbit";

/*
 * Editing Orbit code from the map: renaming, adding, deleting and
 * recolouring nodes rewrites the code at the node's own statement (from
 * the last run's NodeSyntax), keeping everything else as it was written.
 * A node made more than once (by a loop or a function) or whose label is
 * worked out (like "Step " .. i) can't be edited this way: change the code.
 */

export type EditResult = { ok: true; code: string; /** Where the edited label is now, to select it. */ at: number } | { ok: false; error: string };

/** Text as an Orbit string literal ("…"), keeping LaTeX backslashes. */
export function quote(text: string) {
  return `"${text.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, "\\n")}"`;
}

/** Why a node can't be edited from the map, or null if it can. */
export function lockedReason(node: MapNode, what: "label" | "structure"): string | null {
  if (node.runs > 1) return "This node is made by a loop or a function, so change it in the code.";
  if (what === "label" && !node.src.label) return "This node's label is worked out in the code, so change it there.";
  return null;
}

const lineStart = (code: string, at: number) => code.lastIndexOf("\n", at - 1) + 1;
const lineEnd = (code: string, at: number) => {
  const n = code.indexOf("\n", at);
  return n < 0 ? code.length : n;
};
const indentAt = (code: string, at: number) => /^[ \t]*/.exec(code.slice(lineStart(code, at)))![0];
/** The indent step the code uses: a tab, or the smallest run of spaces at the start of a line (2 by default). */
function indentUnit(code: string) {
  if (/^\t/m.test(code)) return "\t";
  const sizes = [...code.matchAll(/^( +)\S/gm)].map((m) => m[1].length);
  const min = sizes.length ? Math.min(...sizes) : 2;
  return " ".repeat(Math.min(Math.max(min, 2), 8));
}
const splice = (code: string, from: number, to: number, text: string) => code.slice(0, from) + text + code.slice(to);

export function renameNode(code: string, node: MapNode, label: string): EditResult {
  const why = lockedReason(node, "label");
  if (why) return { ok: false, error: why };
  const { from, to } = node.src.label!;
  const text = quote(label.slice(0, 300));
  return { ok: true, code: splice(code, from, to, text), at: from };
}

/** A new child at the end of the node's block (making the block if it has none). */
export function addChild(code: string, node: MapNode, label: string): EditResult {
  const why = lockedReason(node, "structure");
  if (why) return { ok: false, error: why };
  const src: NodeSyntax = node.src;
  const unit = indentUnit(code);
  const text = `node ${quote(label)}`;
  if (src.blockEnd !== null) {
    const endIndent = indentAt(code, src.blockEnd);
    const onOwnLine = code.slice(lineStart(code, src.blockEnd), src.blockEnd).trim() === "";
    if (onOwnLine) {
      const at = lineStart(code, src.blockEnd);
      const line = `${endIndent}${unit}${text}\n`;
      return { ok: true, code: splice(code, at, at, line), at: at + endIndent.length + unit.length + 5 };
    }
    // `do … end` on one line: put the new child just before `end`.
    return { ok: true, code: splice(code, src.blockEnd, src.blockEnd, `${text} `), at: src.blockEnd + 5 };
  }
  // No block yet: give it one.
  const indent = indentAt(code, src.from);
  const insert = ` do\n${indent}${unit}${text}\n${indent}end`;
  return { ok: true, code: splice(code, src.to, src.to, insert), at: src.to + 4 + indent.length + unit.length + 5 };
}

/** A new node right after this one, at the same level. */
export function addSibling(code: string, node: MapNode, label: string): EditResult {
  if (node.depth === 0) return { ok: false, error: "The centre can't have a sibling: add a branch to it instead." };
  const why = lockedReason(node, "structure");
  if (why) return { ok: false, error: why };
  const indent = indentAt(code, node.src.from);
  const insert = `\n${indent}node ${quote(label)}`;
  return { ok: true, code: splice(code, node.src.to, node.src.to, insert), at: node.src.to + 1 + indent.length + 5 };
}

/** Remove the node's statement (and its children), and its line if nothing else is on it. */
export function deleteNode(code: string, node: MapNode): EditResult {
  if (node.depth === 0) return { ok: false, error: "The centre can't be deleted." };
  const why = lockedReason(node, "structure");
  if (why) return { ok: false, error: why };
  let from = node.src.from;
  let to = node.src.to;
  const ls = lineStart(code, from);
  const le = lineEnd(code, to);
  if (code.slice(ls, from).trim() === "" && code.slice(to, le).trim() === "") {
    from = ls;
    to = Math.min(code.length, le + 1);
  }
  return { ok: true, code: splice(code, from, to, ""), at: from };
}

/**
 * Set (or with null, remove) one of the node's options: color, shape, note,
 * id, side or bold. `value` is written as Orbit code ("blue", true).
 */
export function setOption(code: string, node: MapNode, key: string, value: string | null): EditResult {
  const why = lockedReason(node, "structure");
  if (why) return { ok: false, error: why };
  const table = node.src.table;
  const field = table?.fields.find((f) => f.name === key);
  if (field) {
    if (value !== null) return { ok: true, code: splice(code, field.valueFrom, field.valueTo, value), at: field.valueFrom };
    // Remove the field and one comma next to it.
    let from = field.from;
    let to = field.to;
    const after = /^\s*[,;]\s*/.exec(code.slice(to));
    if (after) to += after[0].length;
    else {
      const before = /[,;]\s*$/.exec(code.slice(table!.from + 1, from));
      if (before) from -= before[0].length;
    }
    let next = splice(code, from, to, "");
    // An options table left empty goes too.
    const tFrom = table!.from;
    const tTo = table!.to - (to - from);
    if (next.slice(tFrom + 1, tTo - 1).trim() === "") {
      const lead = /\s*$/.exec(next.slice(0, tFrom))![0].length;
      next = splice(next, tFrom - lead, tTo, "");
    }
    return { ok: true, code: next, at: from };
  }
  if (value === null) return { ok: true, code, at: node.src.from };
  if (table) {
    const inner = code.slice(table.from + 1, table.to - 1);
    const sep = inner.trim() === "" ? " " : /[,;]\s*$/.test(inner) ? " " : ", ";
    const closing = table.to - 1;
    const trimmed = inner.replace(/\s*$/, "");
    const at = table.from + 1 + trimmed.length;
    return { ok: true, code: splice(code, at, closing, `${sep}${key} = ${value} `), at };
  }
  const at = node.src.argsEnd;
  return { ok: true, code: splice(code, at, at, ` { ${key} = ${value} }`), at };
}

/** How link(…) can name a node: its id, or its label if no other node has it; null if neither works. */
export function linkName(node: MapNode, nodes: MapNode[]): string | null {
  if (node.id) return node.id;
  return nodes.filter((n) => n.label === node.label).length === 1 ? node.label : null;
}

/** An id for a node, from its label, that no other node has. */
export function freshId(node: MapNode, nodes: MapNode[]): string {
  const base =
    node.label
      .toLowerCase()
      .replace(/\$[^$]*\$/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 24) || "node";
  const taken = new Set(nodes.map((n) => n.id).filter(Boolean));
  let id = base;
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`;
  return id;
}

/**
 * A dashed arrow from one node to another: link("A", "B") on its own line
 * at the end of the map. Both must be nameable (see linkName).
 */
export function addLink(code: string, root: MapNode, from: string, to: string, existing: { from: string; to: string }[] = []): EditResult {
  if (from === to) return { ok: false, error: "A link joins two different ideas." };
  if (existing.some((l) => (l.from === from && l.to === to) || (l.from === to && l.to === from))) return { ok: false, error: "Those two are linked already." };
  const end = root.src.blockEnd;
  if (end === null) return { ok: false, error: "Links go inside the map's do … end: add a node first." };
  const unit = indentUnit(code);
  const text = `link(${quote(from)}, ${quote(to)})`;
  const onOwnLine = code.slice(lineStart(code, end), end).trim() === "";
  if (onOwnLine) {
    const at = lineStart(code, end);
    const indent = indentAt(code, end) + unit;
    return { ok: true, code: splice(code, at, at, `${indent}${text}\n`), at: at + indent.length };
  }
  return { ok: true, code: splice(code, end, end, `${text} `), at: end };
}

/** Remove a link(…) call (and its line, if nothing else is on it). */
export function deleteLink(code: string, at: { from: number; to: number }): EditResult {
  if (!/^link\s*\(/.test(code.slice(at.from, at.to))) return { ok: false, error: "This link is made by code that does more, so change it in the code." };
  let from = at.from;
  let to = at.to;
  const ls = lineStart(code, from);
  const le = lineEnd(code, to);
  if (code.slice(ls, from).trim() === "" && code.slice(to, le).trim() === "") {
    from = ls;
    to = Math.min(code.length, le + 1);
  }
  return { ok: true, code: splice(code, from, to, ""), at: from };
}

const within = (outer: MapNode, n: MapNode): boolean => outer === n || outer.children.some((c) => within(c, n));

/**
 * Move a node (and its branch) to a new place: under `target` (at the end
 * of its block), or just before or after it at its level. The node's code
 * is cut out and pasted there, re-indented; nothing else changes.
 */
export function moveNode(code: string, node: MapNode, target: MapNode, where: "inside" | "before" | "after"): EditResult {
  if (node.depth === 0) return { ok: false, error: "The centre stays where it is." };
  const why = lockedReason(node, "structure") ?? lockedReason(target, "structure");
  if (why) return { ok: false, error: why };
  if (within(node, target)) return { ok: false, error: "An idea can't go inside its own branch." };
  if (where !== "inside" && target.depth === 0) return { ok: false, error: "Ideas go under the centre, not beside it." };

  // What to move, and the range it leaves (its whole lines when it has them to itself).
  const src = node.src;
  const oldIndent = indentAt(code, src.from);
  const ownLines = code.slice(lineStart(code, src.from), src.from).trim() === "" && code.slice(src.to, lineEnd(code, src.to)).trim() === "";
  const cutFrom = ownLines ? lineStart(code, src.from) : src.from;
  const cutTo = ownLines ? Math.min(code.length, lineEnd(code, src.to) + 1) : src.to;
  const body = code.slice(src.from, src.to);
  const labelOffset = (src.label?.from ?? src.from) - src.from;
  const reindent = (indent: string) =>
    body
      .split("\n")
      .map((l, i) => (i === 0 ? l : l.startsWith(oldIndent) ? indent + l.slice(oldIndent.length) : l))
      .join("\n");

  // Where it goes, in the code as it is now.
  const unit = indentUnit(code);
  let at: number;
  let text: string;
  let lead: number; // where the moved text starts within `text`
  const t = target.src;
  if (where === "inside") {
    if (t.blockEnd !== null) {
      const endIndent = indentAt(code, t.blockEnd);
      if (code.slice(lineStart(code, t.blockEnd), t.blockEnd).trim() === "") {
        at = lineStart(code, t.blockEnd);
        const indent = endIndent + unit;
        text = `${indent}${reindent(indent)}\n`;
        lead = indent.length;
      } else {
        at = t.blockEnd;
        text = `${reindent(endIndent + unit)} `;
        lead = 0;
      }
    } else {
      const indent = indentAt(code, t.from);
      at = t.to;
      text = ` do\n${indent}${unit}${reindent(indent + unit)}\n${indent}end`;
      lead = 4 + indent.length + unit.length;
    }
  } else {
    const indent = indentAt(code, t.from);
    const startsLine = code.slice(lineStart(code, t.from), t.from).trim() === "";
    if (where === "before" && startsLine) {
      at = lineStart(code, t.from);
      text = `${indent}${reindent(indent)}\n`;
      lead = indent.length;
    } else if (where === "before") {
      at = t.from;
      text = `${reindent(indent)} `;
      lead = 0;
    } else {
      at = t.to;
      text = `\n${indent}${reindent(indent)}`;
      lead = 1 + indent.length;
    }
  }
  if (at > cutFrom && at < cutTo) return { ok: false, error: "It's there already." };

  let next: string;
  let start: number;
  if (at >= cutTo) {
    next = splice(splice(code, at, at, text), cutFrom, cutTo, "");
    start = at - (cutTo - cutFrom) + lead;
  } else {
    next = splice(splice(code, cutFrom, cutTo, ""), at, at, text);
    start = at + lead;
  }
  return { ok: true, code: next, at: start + labelOffset };
}
