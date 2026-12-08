/*
 * Exact linear algebra for the matrix tool: fractions (bigint), parsing a
 * typed matrix, row reduction with every row operation recorded, the
 * determinant, inverse, rank and null space, products, and eigenvalues
 * (exact when they are rational or come from a quadratic, decimals
 * otherwise) with eigenvectors for the rational ones.
 */

// ------------------------------------------------------------ fractions

const babs = (a: bigint) => (a < 0n ? -a : a);
function gcd(a: bigint, b: bigint): bigint {
  a = babs(a);
  b = babs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

export class Frac {
  readonly n: bigint;
  readonly d: bigint;
  constructor(n: bigint, d: bigint = 1n) {
    if (d === 0n) throw new Error("Division by zero");
    if (d < 0n) {
      n = -n;
      d = -d;
    }
    const g = gcd(n, d) || 1n;
    this.n = n / g;
    this.d = d / g;
  }
  static of(v: number | bigint | Frac): Frac {
    if (v instanceof Frac) return v;
    if (typeof v === "bigint") return new Frac(v);
    if (Number.isInteger(v)) return new Frac(BigInt(v));
    // A decimal as typed: 0.25 is 1/4.
    const s = String(v);
    const m = /^(-?)(\d+)\.(\d+)$/.exec(s);
    if (!m) throw new Error(`Can't use ${s} exactly`);
    return new Frac(BigInt(m[1] + m[2] + m[3]), 10n ** BigInt(m[3].length));
  }
  static readonly ZERO = new Frac(0n);
  static readonly ONE = new Frac(1n);
  add(o: Frac) {
    return new Frac(this.n * o.d + o.n * this.d, this.d * o.d);
  }
  sub(o: Frac) {
    return new Frac(this.n * o.d - o.n * this.d, this.d * o.d);
  }
  mul(o: Frac) {
    return new Frac(this.n * o.n, this.d * o.d);
  }
  div(o: Frac) {
    return new Frac(this.n * o.d, this.d * o.n);
  }
  neg() {
    return new Frac(-this.n, this.d);
  }
  isZero() {
    return this.n === 0n;
  }
  isOne() {
    return this.n === 1n && this.d === 1n;
  }
  eq(o: Frac) {
    return this.n === o.n && this.d === o.d;
  }
  sign() {
    return this.n < 0n ? -1 : this.n > 0n ? 1 : 0;
  }
  valueOf() {
    return Number(this.n) / Number(this.d);
  }
  toString() {
    return this.d === 1n ? String(this.n) : `${this.n}/${this.d}`;
  }
  tex() {
    if (this.d === 1n) return String(this.n);
    return `${this.n < 0n ? "-" : ""}\\frac{${babs(this.n)}}{${this.d}}`;
  }
}

/** Reads "3", "-2", "1/2", "0.25", "-3/4". */
export function parseFrac(t: string): Frac | null {
  const s = t.trim().replace("−", "-");
  let m = /^([+-]?\d+)$/.exec(s);
  if (m) return new Frac(BigInt(m[1]));
  m = /^([+-]?\d+)\/(\d+)$/.exec(s);
  if (m) return m[2] === "0" || /^0+$/.test(m[2]) ? null : new Frac(BigInt(m[1]), BigInt(m[2]));
  m = /^([+-]?)(\d*)\.(\d+)$/.exec(s);
  if (m) return new Frac(BigInt(`${m[1]}${m[2] || "0"}${m[3]}`), 10n ** BigInt(m[3].length));
  return null;
}

// ------------------------------------------------------------ matrices

export type Matrix = Frac[][];
export const MAX_SIZE = 6;

/**
 * Reads a matrix typed one row per line (or rows split by ";"), entries
 * split by spaces or commas. Brackets are ignored.
 */
export function parseMatrix(text: string): { m: Matrix } | { error: string } {
  const rows = text
    .replace(/[[\]{}()|]/g, " ")
    .split(/[;\n]/)
    .map((r) => r.trim())
    .filter(Boolean);
  if (!rows.length) return { error: "Type a matrix, one row per line." };
  if (rows.length > MAX_SIZE) return { error: `Keep it to ${MAX_SIZE} rows.` };
  const m: Matrix = [];
  for (let i = 0; i < rows.length; i++) {
    const cells = rows[i].split(/[\s,]+/).filter(Boolean);
    if (cells.length > MAX_SIZE + 1) return { error: `Keep it to ${MAX_SIZE + 1} columns.` };
    const row: Frac[] = [];
    for (const c of cells) {
      const f = parseFrac(c);
      if (!f) return { error: `Row ${i + 1}: “${c}” isn't a number. Use whole numbers, decimals or fractions like 1/2.` };
      row.push(f);
    }
    m.push(row);
  }
  const w = m[0].length;
  const bad = m.findIndex((r) => r.length !== w);
  if (bad >= 0) return { error: `Row ${bad + 1} has ${m[bad].length} entries but row 1 has ${w}.` };
  return { m };
}

export const rows = (m: Matrix) => m.length;
export const cols = (m: Matrix) => m[0]?.length ?? 0;
const clone = (m: Matrix): Matrix => m.map((r) => [...r]);
export const identity = (n: number): Matrix => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? Frac.ONE : Frac.ZERO)));

export function matrixTex(m: Matrix, augmentAt?: number): string {
  const c = cols(m);
  const spec = augmentAt ? `${"c".repeat(augmentAt)}|${"c".repeat(c - augmentAt)}` : "c".repeat(c);
  const body = m.map((r) => r.map((x) => x.tex()).join(" & ")).join(" \\\\ ");
  return augmentAt ? `\\left[\\begin{array}{${spec}} ${body} \\end{array}\\right]` : `\\begin{bmatrix} ${body} \\end{bmatrix}`;
}

export function transpose(m: Matrix): Matrix {
  return Array.from({ length: cols(m) }, (_, j) => m.map((r) => r[j]));
}

export function multiply(a: Matrix, b: Matrix): Matrix | null {
  if (cols(a) !== rows(b)) return null;
  return a.map((r) => Array.from({ length: cols(b) }, (_, j) => r.reduce((s, x, k) => s.add(x.mul(b[k][j])), Frac.ZERO)));
}

export type RowStep = { op: string; m: Matrix };

const R = (i: number) => `R_{${i + 1}}`;

/** Gauss–Jordan elimination, recording each row operation. `stopAt` columns are reduced (all by default). */
export function rref(input: Matrix, stopAt = cols(input)): { m: Matrix; steps: RowStep[]; pivots: number[]; swaps: number; scale: Frac } {
  const m = clone(input);
  const steps: RowStep[] = [];
  const pivots: number[] = [];
  let swaps = 0;
  // The product of the factors rows were divided by, for the determinant.
  let scale = Frac.ONE;
  let r = 0;
  for (let c = 0; c < stopAt && r < rows(m); c++) {
    let p = r;
    while (p < rows(m) && m[p][c].isZero()) p++;
    if (p === rows(m)) continue;
    if (p !== r) {
      [m[p], m[r]] = [m[r], m[p]];
      swaps++;
      steps.push({ op: `${R(r)} \\leftrightarrow ${R(p)}`, m: clone(m) });
    }
    const piv = m[r][c];
    if (!piv.isOne()) {
      scale = scale.mul(piv);
      m[r] = m[r].map((x) => x.div(piv));
      const k = Frac.ONE.div(piv);
      steps.push({ op: `${R(r)} \\to ${k.n === -1n && k.d === 1n ? "-" : k.tex()}${R(r)}`, m: clone(m) });
    }
    for (let i = 0; i < rows(m); i++) {
      if (i === r || m[i][c].isZero()) continue;
      const f = m[i][c];
      m[i] = m[i].map((x, j) => x.sub(f.mul(m[r][j])));
      const mag = f.sign() > 0 ? f : f.neg();
      const coef = mag.isOne() ? "" : mag.tex();
      steps.push({ op: `${R(i)} \\to ${R(i)} ${f.sign() > 0 ? "-" : "+"} ${coef}${R(r)}`, m: clone(m) });
    }
    pivots.push(c);
    r++;
  }
  return { m, steps, pivots, swaps, scale };
}

export function rank(m: Matrix): number {
  return rref(m).pivots.length;
}

export function det(m: Matrix): Frac | null {
  if (rows(m) !== cols(m)) return null;
  const { m: reduced, swaps, scale } = rref(m);
  for (let i = 0; i < rows(m); i++) if (!reduced[i][i].isOne()) return Frac.ZERO;
  return swaps % 2 ? scale.neg() : scale;
}

export function inverse(m: Matrix): { inv: Matrix; steps: RowStep[] } | null {
  const n = rows(m);
  if (n !== cols(m)) return null;
  const aug = m.map((r, i) => [...r, ...identity(n)[i]]);
  const { m: red, steps } = rref(aug, n);
  for (let i = 0; i < n; i++) if (!red[i][i].isOne()) return null;
  return { inv: red.map((r) => r.slice(n)), steps };
}

/** A basis of the null space, from the reduced form's free columns. */
export function nullSpace(m: Matrix): Matrix[] {
  const { m: red, pivots } = rref(m);
  const n = cols(m);
  const free = Array.from({ length: n }, (_, j) => j).filter((j) => !pivots.includes(j));
  return free.map((f) => {
    const v = Array.from({ length: n }, (_, j) => (j === f ? Frac.ONE : Frac.ZERO));
    pivots.forEach((pc, row) => (v[pc] = red[row][f].neg()));
    // Clear denominators so the vector reads cleanly.
    const l = v.reduce((acc, x) => (acc * x.d) / gcd(acc, x.d), 1n);
    return v.map((x) => [x.mul(new Frac(l))]);
  });
}

// ------------------------------------------------------------ eigenvalues

/** Coefficients of det(λI − A), highest power first (Faddeev–LeVerrier, exact). */
export function charPoly(a: Matrix): Frac[] {
  const n = rows(a);
  const coeffs: Frac[] = [Frac.ONE];
  let M = identity(n);
  for (let k = 1; k <= n; k++) {
    const AM = multiply(a, M)!;
    const tr = AM.reduce((s, r, i) => s.add(r[i]), Frac.ZERO);
    const c = tr.div(new Frac(BigInt(k))).neg();
    coeffs.push(c);
    M = AM.map((r, i) => r.map((x, j) => (i === j ? x.add(c) : x)));
  }
  return coeffs;
}

export function polyTex(c: Frac[], v = "\\lambda"): string {
  const deg = c.length - 1;
  let out = "";
  c.forEach((k, i) => {
    if (k.isZero()) return;
    const p = deg - i;
    const mag = k.sign() < 0 ? k.neg() : k;
    const coef = p > 0 && mag.isOne() ? "" : mag.tex();
    const term = `${coef}${p === 0 ? "" : p === 1 ? v : `${v}^{${p}}`}`;
    out += out ? ` ${k.sign() < 0 ? "-" : "+"} ${term}` : `${k.sign() < 0 ? "-" : ""}${term}`;
  });
  return out || "0";
}

function evalPoly(c: Frac[], x: Frac): Frac {
  return c.reduce((s, k) => s.mul(x).add(k), Frac.ZERO);
}

/** Divide by (λ − r). */
function deflate(c: Frac[], r: Frac): Frac[] {
  const out: Frac[] = [];
  let acc = Frac.ZERO;
  for (let i = 0; i < c.length - 1; i++) {
    acc = acc.mul(r).add(c[i]);
    out.push(acc);
  }
  return out;
}

function divisors(n: bigint): bigint[] {
  n = babs(n);
  if (n === 0n) return [0n];
  const out: bigint[] = [];
  for (let i = 1n; i * i <= n && i < 100000n; i++)
    if (n % i === 0n) {
      out.push(i);
      if (i * i !== n) out.push(n / i);
    }
  return out;
}

/** Rational roots of a polynomial with rational coefficients (with multiplicity), and what's left. */
function rationalRoots(c: Frac[]): { roots: Frac[]; rest: Frac[] } {
  let p = c;
  const roots: Frac[] = [];
  // Zero roots first.
  while (p.length > 1 && p[p.length - 1].isZero()) {
    roots.push(Frac.ZERO);
    p = p.slice(0, -1);
  }
  let found = true;
  while (found && p.length > 1) {
    found = false;
    // Scale to integers.
    const l = p.reduce((acc, x) => (acc * x.d) / gcd(acc, x.d), 1n);
    const ints = p.map((x) => (x.n * l) / x.d);
    for (const q of divisors(ints[0])) {
      for (const pp of divisors(ints[ints.length - 1])) {
        for (const s of [1n, -1n]) {
          const r = new Frac(s * pp, q);
          if (evalPoly(p, r).isZero()) {
            roots.push(r);
            p = deflate(p, r);
            found = true;
            break;
          }
        }
        if (found) break;
      }
      if (found) break;
    }
  }
  return { roots, rest: p };
}

/** √n simplified: k√m. */
function surd(n: bigint): { k: bigint; m: bigint } {
  let k = 1n;
  let m = n;
  for (let f = 2n; f * f <= m; f++) while (m % (f * f) === 0n) {
    m /= f * f;
    k *= f;
  }
  return { k, m };
}

export type Eigen = { tex: string; value: number; im?: number; exact: Frac | null; mult: number };

/** Complex roots of a polynomial by Durand–Kerner. */
function numericRoots(c: Frac[]): { re: number; im: number }[] {
  const n = c.length - 1;
  const a = c.map((x) => x.valueOf() / c[0].valueOf());
  let z = Array.from({ length: n }, (_, k) => ({ re: Math.cos(0.4 + (2 * Math.PI * k) / n) * 1.3, im: Math.sin(0.4 + (2 * Math.PI * k) / n) * 1.3 }));
  const mul = (p: { re: number; im: number }, q: { re: number; im: number }) => ({ re: p.re * q.re - p.im * q.im, im: p.re * q.im + p.im * q.re });
  for (let it = 0; it < 500; it++) {
    let moved = 0;
    z = z.map((zi, i) => {
      let val = { re: 1, im: 0 };
      for (let k = 1; k <= n; k++) val = { re: mul(val, zi).re + a[k], im: mul(val, zi).im };
      let den = { re: 1, im: 0 };
      z.forEach((zj, j) => {
        if (j !== i) den = mul(den, { re: zi.re - zj.re, im: zi.im - zj.im });
      });
      const dd = den.re * den.re + den.im * den.im || 1e-300;
      const q = { re: (val.re * den.re + val.im * den.im) / dd, im: (val.im * den.re - val.re * den.im) / dd };
      moved = Math.max(moved, Math.hypot(q.re, q.im));
      return { re: zi.re - q.re, im: zi.im - q.im };
    });
    if (moved < 1e-14) break;
  }
  return z.map((v) => ({ re: Math.abs(v.re) < 1e-10 ? 0 : v.re, im: Math.abs(v.im) < 1e-9 ? 0 : v.im }));
}

const dec = (v: number) => String(Number(v.toPrecision(6)));

export function eigenvalues(a: Matrix): { poly: Frac[]; values: Eigen[] } | null {
  if (rows(a) !== cols(a)) return null;
  const poly = charPoly(a);
  const { roots, rest } = rationalRoots(poly);
  const values: Eigen[] = [];
  const addExact = (r: Frac) => {
    const same = values.find((v) => v.exact?.eq(r));
    if (same) same.mult++;
    else values.push({ tex: r.tex(), value: r.valueOf(), exact: r, mult: 1 });
  };
  roots.forEach(addExact);
  if (rest.length === 3) {
    // aλ² + bλ + c: (−b ± √(b² − 4ac)) / 2a, exactly.
    const [A, B, C] = rest;
    const D = B.mul(B).sub(new Frac(4n).mul(A).mul(C));
    const twoA = new Frac(2n).mul(A);
    const center = B.neg().div(twoA);
    // √D / 2A with D = p/q: √(pq)/(q·2A).
    const s = surd(babs(D.n * D.d));
    const coef = new Frac(s.k).div(new Frac(D.d).mul(twoA));
    const mag = coef.sign() < 0 ? coef.neg() : coef;
    const im = D.sign() < 0;
    const root = `${mag.isOne() ? "" : mag.tex()}${s.m === 1n ? "" : `\\sqrt{${s.m}}`}${im ? "\\,i" : ""}`;
    const rootVal = mag.valueOf() * Math.sqrt(Number(s.m));
    for (const sgn of [1, -1]) {
      values.push({
        tex: `${center.isZero() ? (sgn < 0 ? "-" : "") : `${center.tex()} ${sgn < 0 ? "-" : "+"} `}${root || "1"}`,
        value: im ? center.valueOf() : center.valueOf() + sgn * rootVal,
        im: im ? sgn * rootVal : undefined,
        exact: null,
        mult: 1,
      });
    }
  } else if (rest.length > 3) {
    for (const z of numericRoots(rest)) {
      values.push({
        tex: z.im ? `${dec(z.re)} ${z.im < 0 ? "-" : "+"} ${dec(Math.abs(z.im))}\\,i` : `\\approx ${dec(z.re)}`,
        value: z.re,
        im: z.im || undefined,
        exact: null,
        mult: 1,
      });
    }
  }
  return { poly, values };
}

/** Eigenvectors for a rational eigenvalue: the null space of A − λI. */
export function eigenvectors(a: Matrix, lambda: Frac): Matrix[] {
  return nullSpace(a.map((r, i) => r.map((x, j) => (i === j ? x.sub(lambda) : x))));
}
