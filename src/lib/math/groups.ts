/*
 * Small finite groups for the group explorer, as multiplication tables:
 * cyclic groups, units mod n, dihedral, symmetric and alternating groups,
 * the quaternions, the Klein four-group and products of cyclic groups.
 * From a table: orders, inverses, the centre, conjugacy classes, every
 * subgroup (and which are normal), cosets, and the subgroup lattice.
 */

import { allPerms, compose, cycleTex, cycleText, permEq, sign, type Perm } from "./perm";

export type Group = {
  /** Short name like "D_4", in TeX. */
  tex: string;
  /** Plain name, like "D4". */
  name: string;
  /** Element names: plain, and TeX. */
  names: string[];
  texNames: string[];
  /** table[a][b] is the index of a·b. */
  table: number[][];
  /** "+" for additive groups, "·" otherwise. */
  op: "+" | "·" | "∘";
};

export const MAX_ORDER = 24;

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

function fromOp<T>(tex: string, name: string, op: Group["op"], els: T[], mul: (a: T, b: T) => T, eq: (a: T, b: T) => boolean, names: string[], texNames = names): Group {
  const table = els.map((a) => els.map((b) => {
    const c = mul(a, b);
    const i = els.findIndex((e) => eq(e, c));
    if (i < 0) throw new Error(`${name} isn't closed`);
    return i;
  }));
  return { tex, name, names, texNames, table, op };
}

export function cyclic(n: number): Group {
  const els = Array.from({ length: n }, (_, i) => i);
  return fromOp(`\\mathbb{Z}_{${n}}`, `Z${n}`, "+", els, (a, b) => (a + b) % n, (a, b) => a === b, els.map(String));
}

export function units(n: number): Group {
  const els = Array.from({ length: n }, (_, i) => i).filter((k) => k > 0 && gcd(k, n) === 1);
  return fromOp(`\\mathbb{Z}_{${n}}^{\\times}`, `U(${n})`, "·", els, (a, b) => (a * b) % n, (a, b) => a === b, els.map(String));
}

/** Dⁿ, the symmetries of a regular n-gon, as sᶠrᵏ. */
export function dihedral(n: number): Group {
  const els: [number, number][] = [];
  for (const f of [0, 1]) for (let k = 0; k < n; k++) els.push([f, k]);
  // (sᵃrᵇ)(sᶜrᵈ) = s^(a+c) r^((−1)ᶜ b + d)
  const mul = ([a, b]: [number, number], [c, d]: [number, number]): [number, number] => [(a + c) % 2, (((c ? -b : b) + d) % n + n) % n];
  const name = ([f, k]: [number, number], tex: boolean) => {
    const r = k === 0 ? "" : k === 1 ? "r" : tex ? `r^{${k}}` : `r${k}`;
    const s = f ? "s" : "";
    return s + r || "e";
  };
  return fromOp(`D_{${n}}`, `D${n}`, "·", els, mul, (x, y) => x[0] === y[0] && x[1] === y[1], els.map((e) => name(e, false)), els.map((e) => name(e, true)));
}

function permGroup(tex: string, name: string, perms: Perm[]): Group {
  return fromOp(tex, name, "∘", perms, compose, permEq, perms.map(cycleText), perms.map(cycleTex));
}

export function symmetric(n: number): Group {
  return permGroup(`S_{${n}}`, `S${n}`, allPerms(n));
}

export function alternating(n: number): Group {
  return permGroup(`A_{${n}}`, `A${n}`, allPerms(n).filter((p) => sign(p) === 1));
}

export function quaternion(): Group {
  // Units ±1, ±i, ±j, ±k as [sign, unit] with unit 0..3 = 1, i, j, k.
  const unitsTable: [number, number][][] = [
    [[1, 0], [1, 1], [1, 2], [1, 3]],
    [[1, 1], [-1, 0], [1, 3], [-1, 2]],
    [[1, 2], [-1, 3], [-1, 0], [1, 1]],
    [[1, 3], [1, 2], [-1, 1], [-1, 0]],
  ];
  const els: [number, number][] = [];
  for (let u = 0; u < 4; u++) for (const s of [1, -1]) els.push([s, u]);
  const mul = ([s1, u1]: [number, number], [s2, u2]: [number, number]): [number, number] => {
    const [s, u] = unitsTable[u1][u2];
    return [s1 * s2 * s, u];
  };
  const letters = ["1", "i", "j", "k"];
  const names = els.map(([s, u]) => `${s < 0 ? "-" : ""}${letters[u]}`);
  return fromOp("Q_{8}", "Q8", "·", els, mul, (a, b) => a[0] === b[0] && a[1] === b[1], names);
}

export function product(m: number, n: number): Group {
  const els: [number, number][] = [];
  for (let a = 0; a < m; a++) for (let b = 0; b < n; b++) els.push([a, b]);
  const names = els.map(([a, b]) => `(${a},${b})`);
  return fromOp(`\\mathbb{Z}_{${m}} \\times \\mathbb{Z}_{${n}}`, `Z${m}×Z${n}`, "+", els, ([a, b], [c, d]): [number, number] => [(a + c) % m, (b + d) % n], (x, y) => x[0] === y[0] && x[1] === y[1], names);
}

export function klein(): Group {
  const g = product(2, 2);
  return { ...g, tex: "V_{4}", name: "V4", names: ["e", "a", "b", "c"], texNames: ["e", "a", "b", "c"], op: "·" };
}

export type GroupKind = "cyclic" | "units" | "dihedral" | "symmetric" | "alternating" | "quaternion" | "klein" | "product";

export const GROUP_KINDS: { kind: GroupKind; label: string; param: null | { label: string; min: number; max: number; def: number }; param2?: { label: string; min: number; max: number; def: number } }[] = [
  { kind: "cyclic", label: "Cyclic ℤₙ", param: { label: "n", min: 1, max: 24, def: 6 } },
  { kind: "units", label: "Units ℤₙ×", param: { label: "n", min: 2, max: 60, def: 12 } },
  { kind: "dihedral", label: "Dihedral Dₙ", param: { label: "n (sides)", min: 3, max: 12, def: 4 } },
  { kind: "symmetric", label: "Symmetric Sₙ", param: { label: "n", min: 1, max: 4, def: 3 } },
  { kind: "alternating", label: "Alternating Aₙ", param: { label: "n", min: 2, max: 4, def: 4 } },
  { kind: "quaternion", label: "Quaternions Q₈", param: null },
  { kind: "klein", label: "Klein V₄", param: null },
  { kind: "product", label: "ℤₘ × ℤₙ", param: { label: "m", min: 1, max: 12, def: 2 }, param2: { label: "n", min: 1, max: 12, def: 4 } },
];

export function makeGroup(kind: GroupKind, a = 0, b = 0): Group | { error: string } {
  const meta = GROUP_KINDS.find((k) => k.kind === kind)!;
  const check = (v: number, p: { label: string; min: number; max: number }) =>
    Number.isInteger(v) && v >= p.min && v <= p.max ? null : `${p.label} goes from ${p.min} to ${p.max}.`;
  const e1 = meta.param && check(a, meta.param);
  if (e1) return { error: e1 };
  const e2 = meta.param2 && check(b, meta.param2);
  if (e2) return { error: e2 };
  switch (kind) {
    case "cyclic":
      return cyclic(a);
    case "units":
      return units(a);
    case "dihedral":
      return dihedral(a);
    case "symmetric":
      return symmetric(a);
    case "alternating":
      return alternating(a);
    case "quaternion":
      return quaternion();
    case "klein":
      return klein();
    case "product":
      return a * b > MAX_ORDER ? { error: `Keep m × n at most ${MAX_ORDER}.` } : product(a, b);
  }
}

// ------------------------------------------------------------ structure

export const orderOf = (g: Group) => g.names.length;
export const identityOf = (g: Group) => g.table.findIndex((row, i) => row.every((v, j) => v === j) && i >= 0);

export function inverseOf(g: Group, a: number): number {
  const e = identityOf(g);
  return g.table[a].findIndex((v) => v === e);
}

export function elementOrder(g: Group, a: number): number {
  const e = identityOf(g);
  let x = a;
  let k = 1;
  while (x !== e) {
    x = g.table[x][a];
    k++;
  }
  return k;
}

export function isAbelian(g: Group): boolean {
  return g.table.every((row, i) => row.every((v, j) => v === g.table[j][i]));
}

export function center(g: Group): number[] {
  return g.names.map((_, i) => i).filter((a) => g.names.every((_, b) => g.table[a][b] === g.table[b][a]));
}

export function conjugacyClasses(g: Group): number[][] {
  const seen = new Set<number>();
  const out: number[][] = [];
  for (let a = 0; a < orderOf(g); a++) {
    if (seen.has(a)) continue;
    const cls = new Set<number>();
    for (let x = 0; x < orderOf(g); x++) cls.add(g.table[g.table[x][a]][inverseOf(g, x)]);
    cls.forEach((c) => seen.add(c));
    out.push([...cls].sort((p, q) => p - q));
  }
  return out;
}

/** The subgroup generated by some elements, sorted. */
export function generated(g: Group, gens: number[]): number[] {
  const e = identityOf(g);
  const set = new Set([e]);
  const queue = [e];
  while (queue.length) {
    const x = queue.pop()!;
    for (const s of gens) {
      const y = g.table[x][s];
      if (!set.has(y)) {
        set.add(y);
        queue.push(y);
      }
    }
  }
  return [...set].sort((a, b) => a - b);
}

export function isCyclic(g: Group): boolean {
  return g.names.some((_, a) => elementOrder(g, a) === orderOf(g));
}

export type Subgroup = { els: number[]; normal: boolean; gens: number[] };

/** Every subgroup, smallest first: joins of cyclic subgroups until nothing new turns up. */
export function subgroups(g: Group): Subgroup[] {
  const key = (s: number[]) => s.join(",");
  const found = new Map<string, number[]>();
  const gensOf = new Map<string, number[]>();
  const cyclicSubs: [number[], number][] = [];
  for (let a = 0; a < orderOf(g); a++) {
    const s = generated(g, [a]);
    if (!found.has(key(s))) {
      found.set(key(s), s);
      gensOf.set(key(s), s.length === 1 ? [] : [a]);
      cyclicSubs.push([s, a]);
    }
  }
  let frontier = [...found.values()];
  while (frontier.length) {
    const next: number[][] = [];
    for (const h of frontier)
      for (const [, a] of cyclicSubs) {
        if (h.includes(a)) continue;
        const gens = [...(gensOf.get(key(h)) ?? []), a];
        const s = generated(g, gens);
        if (!found.has(key(s))) {
          found.set(key(s), s);
          gensOf.set(key(s), gens);
          next.push(s);
        }
      }
    frontier = next;
  }
  return [...found.values()]
    .sort((a, b) => a.length - b.length || key(a).localeCompare(key(b)))
    .map((els) => ({ els, normal: isNormal(g, els), gens: gensOf.get(key(els)) ?? [] }));
}

export function isNormal(g: Group, h: number[]): boolean {
  const set = new Set(h);
  for (let x = 0; x < orderOf(g); x++) {
    const xi = inverseOf(g, x);
    for (const a of h) if (!set.has(g.table[g.table[x][a]][xi])) return false;
  }
  return true;
}

/** Left cosets gH (or right cosets Hg), each listed once, starting with H. */
export function cosets(g: Group, h: number[], side: "left" | "right" = "left"): { rep: number; els: number[] }[] {
  const seen = new Set<number>();
  const out: { rep: number; els: number[] }[] = [];
  for (let x = 0; x < orderOf(g); x++) {
    if (seen.has(x)) continue;
    const els = h.map((a) => (side === "left" ? g.table[x][a] : g.table[a][x])).sort((p, q) => p - q);
    els.forEach((y) => seen.add(y));
    out.push({ rep: x, els });
  }
  return out;
}

/** The covering relation of the subgroup lattice: pairs [smaller, bigger] by index into `subs`. */
export function latticeEdges(subs: Subgroup[]): [number, number][] {
  const sets = subs.map((s) => new Set(s.els));
  const contains = (big: number, small: number) => subs[small].els.length < subs[big].els.length && subs[small].els.every((x) => sets[big].has(x));
  const out: [number, number][] = [];
  for (let i = 0; i < subs.length; i++)
    for (let j = 0; j < subs.length; j++) {
      if (!contains(j, i)) continue;
      if (subs.some((_, k) => k !== i && k !== j && contains(k, i) && contains(j, k))) continue;
      out.push([i, j]);
    }
  return out;
}

/** A subgroup's name: a familiar one where it is the whole group or trivial, else ⟨generators⟩. */
export function subgroupTex(g: Group, s: Subgroup): string {
  if (s.els.length === 1) return `\\{${g.texNames[identityOf(g)]}\\}`;
  if (s.els.length === orderOf(g)) return g.tex;
  return `\\langle ${s.gens.map((i) => g.texNames[i]).join(", ")} \\rangle`;
}
export function subgroupText(g: Group, s: Subgroup): string {
  if (s.els.length === 1) return `{${g.names[identityOf(g)]}}`;
  if (s.els.length === orderOf(g)) return g.name;
  return `⟨${s.gens.map((i) => g.names[i]).join(", ")}⟩`;
}
