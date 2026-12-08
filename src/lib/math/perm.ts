/*
 * Permutations of {1, …, n}: reading cycle notation ("(1 2 3)(4 5)", a
 * product of cycles that need not be disjoint) or one-line notation
 * ("[2 3 1]"), and everything a course asks about them — disjoint cycles,
 * two-line form, order, sign, inverse, a product of transpositions,
 * composition and powers.
 *
 * Products are composed right to left, like functions: in στ, τ acts first.
 */

/** p[i] is the image of i + 1, minus 1. */
export type Perm = number[];
export const MAX_N = 12;

export const identityPerm = (n: number): Perm => Array.from({ length: n }, (_, i) => i);

/** (a ∘ b)(x) = a(b(x)); the result moves the larger of the two sizes. */
export function compose(a: Perm, b: Perm): Perm {
  const n = Math.max(a.length, b.length);
  const at = (p: Perm, i: number) => (i < p.length ? p[i] : i);
  return Array.from({ length: n }, (_, i) => at(a, at(b, i)));
}

export function invert(p: Perm): Perm {
  const out: Perm = new Array(p.length);
  p.forEach((v, i) => (out[v] = i));
  return out;
}

export function power(p: Perm, k: number): Perm {
  let base = k < 0 ? invert(p) : p;
  let e = Math.abs(k);
  let out = identityPerm(p.length);
  while (e) {
    if (e & 1) out = compose(out, base);
    base = compose(base, base);
    e >>= 1;
  }
  return out;
}

/** Reads a permutation, or says what's wrong. `n` pads it to a size (at least its largest point). */
export function parsePerm(text: string, n = 0): { p: Perm } | { error: string } {
  const s = text.trim().replace(/[−–]/g, "-");
  if (!s || s === "e" || s === "id" || s === "()" || s === "1") return { p: identityPerm(Math.max(1, n)) };
  if (/^\[.*\]$/.test(s) || /^[\d\s,]+$/.test(s)) {
    // One-line notation.
    const vals = s
      .replace(/[[\]]/g, "")
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    if (vals.length > MAX_N) return { error: `Keep it to ${MAX_N} points.` };
    const seen = new Set(vals);
    if (vals.some((v) => !Number.isInteger(v) || v < 1 || v > vals.length) || seen.size !== vals.length)
      return { error: `One-line notation lists where 1, 2, …, ${vals.length} go, each number once, like [2 3 1].` };
    const p = vals.map((v) => v - 1);
    while (p.length < n) p.push(p.length);
    return { p };
  }
  if (!/^(\(\s*\d+(?:[\s,]+\d+)*\s*\)\s*)+$/.test(s)) return { error: "Write cycles like (1 2 3)(4 5), or one-line notation like [2 3 1]." };
  const cyclesText = [...s.matchAll(/\(([^)]*)\)/g)].map((m) => m[1].split(/[\s,]+/).filter(Boolean).map(Number));
  let size = n;
  for (const c of cyclesText) {
    if (new Set(c).size !== c.length) return { error: `(${c.join(" ")}) repeats a number.` };
    for (const v of c) {
      if (v < 1) return { error: "Points start at 1." };
      size = Math.max(size, v);
    }
  }
  if (size > MAX_N) return { error: `Keep it to ${MAX_N} points.` };
  let p = identityPerm(size);
  // Right to left: the last cycle acts first.
  for (const c of cyclesText) {
    const q = identityPerm(size);
    c.forEach((v, i) => (q[v - 1] = c[(i + 1) % c.length] - 1));
    p = compose(p, q);
  }
  return { p };
}

/** Disjoint cycles, fixed points left out. */
export function cycles(p: Perm): number[][] {
  const seen = new Array(p.length).fill(false);
  const out: number[][] = [];
  for (let i = 0; i < p.length; i++) {
    if (seen[i] || p[i] === i) continue;
    const c: number[] = [];
    let j = i;
    while (!seen[j]) {
      seen[j] = true;
      c.push(j + 1);
      j = p[j];
    }
    out.push(c);
  }
  return out;
}

export function cycleText(p: Perm): string {
  const cs = cycles(p);
  return cs.length ? cs.map((c) => `(${c.join(" ")})`).join("") : "e";
}

export function cycleTex(p: Perm): string {
  const cs = cycles(p);
  return cs.length ? cs.map((c) => `(${c.join("\\;")})`).join("") : "e";
}

export function twoLineTex(p: Perm): string {
  return `\\begin{pmatrix} ${p.map((_, i) => i + 1).join(" & ")} \\\\ ${p.map((v) => v + 1).join(" & ")} \\end{pmatrix}`;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

export function order(p: Perm): number {
  return cycles(p).reduce((l, c) => (l * c.length) / gcd(l, c.length), 1);
}

/** +1 for even, −1 for odd. */
export function sign(p: Perm): 1 | -1 {
  return cycles(p).reduce<number>((s, c) => (c.length % 2 ? s : -s), 1) as 1 | -1;
}

/** Cycle lengths, longest first, with fixed points as 1s: the cycle type. */
export function cycleType(p: Perm): number[] {
  const cs = cycles(p).map((c) => c.length);
  const fixed = p.length - cs.reduce((a, b) => a + b, 0);
  return [...cs.sort((a, b) => b - a), ...Array(fixed).fill(1)];
}

/** (a₁ a₂ … a_k) = (a₁ a_k)(a₁ a_{k−1})…(a₁ a₂), read right to left. */
export function transpositions(p: Perm): [number, number][] {
  const out: [number, number][] = [];
  for (const c of cycles(p)) for (let i = c.length - 1; i >= 1; i--) out.push([c[0], c[i]]);
  return out;
}

export const permEq = (a: Perm, b: Perm) => {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) if ((a[i] ?? i) !== (b[i] ?? i)) return false;
  return true;
};

/** Every permutation of n points, identity first (n ≤ 5). */
export function allPerms(n: number): Perm[] {
  const out: Perm[] = [];
  const rec = (pre: number[], rest: number[]) => {
    if (!rest.length) out.push(pre);
    rest.forEach((v, i) => rec([...pre, v], [...rest.slice(0, i), ...rest.slice(i + 1)]));
  };
  rec([], identityPerm(n));
  return out;
}
