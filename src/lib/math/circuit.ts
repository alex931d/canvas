/*
 * DC circuits from a netlist, solved exactly by modified nodal analysis:
 *
 *   V1 a 0 12     a battery: node a is 12 V above node 0
 *   R1 a b 4      a 4 Ω resistor between a and b
 *   R2 b 0 6
 *   I1 0 b 2      a current source pushing 2 A from 0 to b, through itself
 *
 * Node 0 (or gnd) is ground. Values take k, M, m and u (4k = 4000).
 * Results: every node's voltage, and each part's voltage, current and power.
 */

import { Frac } from "./linalg";

export type PartKind = "R" | "V" | "I";
export type Part = { name: string; kind: PartKind; a: string; b: string; value: Frac; line: number };
export type Circuit = { parts: Part[]; nodes: string[] };

const SUFFIX: Record<string, Frac> = {
  k: new Frac(1000n),
  K: new Frac(1000n),
  M: new Frac(1_000_000n),
  m: new Frac(1n, 1000n),
  u: new Frac(1n, 1_000_000n),
  µ: new Frac(1n, 1_000_000n),
};

function parseValue(t: string): Frac | null {
  const m = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:\/\d+)?)([kKMmuµ]?)(?:Ω|ohms?|V|A|v|a)?$/.exec(t.trim());
  if (!m) return null;
  let v: Frac;
  if (m[1].includes("/")) {
    const [p, q] = m[1].split("/");
    if (/^0+$/.test(q)) return null;
    v = new Frac(BigInt(p), BigInt(q));
  } else {
    const [w, f = ""] = m[1].replace(/^\+/, "").split(".");
    const neg = w.startsWith("-");
    const digits = `${w.replace("-", "") || "0"}${f}`;
    v = new Frac(BigInt(`${neg ? "-" : ""}${digits}`), 10n ** BigInt(f.length));
  }
  return m[2] ? v.mul(SUFFIX[m[2]]) : v;
}

export const isGround = (n: string) => n === "0" || n.toLowerCase() === "gnd";

export function parseNetlist(text: string): Circuit | { error: string } {
  const parts: Part[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].replace(/(#|\/\/|;).*$/, "").trim();
    if (!raw) continue;
    const bits = raw.split(/[\s,]+/);
    const where = `Line ${i + 1}`;
    if (bits.length !== 4) return { error: `${where}: write a part as name, two nodes and a value, like “R1 a b 4”.` };
    const [name, a, b, val] = bits;
    const kind = name[0].toUpperCase() as PartKind;
    if (!["R", "V", "I"].includes(kind)) return { error: `${where}: names start with R (resistor), V (voltage source) or I (current source).` };
    if (parts.some((p) => p.name.toLowerCase() === name.toLowerCase())) return { error: `${where}: there's already a part called ${name}.` };
    if (a === b) return { error: `${where}: ${name} has both ends on node ${a}.` };
    const value = parseValue(val);
    if (!value) return { error: `${where}: “${val}” isn't a value. Use numbers like 4, 2.2k or 1/3.` };
    if (kind === "R" && value.sign() <= 0) return { error: `${where}: a resistance has to be more than 0.` };
    parts.push({ name, kind, a: isGround(a) ? "0" : a, b: isGround(b) ? "0" : b, value, line: i + 1 });
  }
  if (!parts.length) return { error: "Type the circuit, one part per line, like “R1 a b 4”." };
  if (parts.length > 24) return { error: "Keep it to 24 parts." };
  const nodes = [...new Set(parts.flatMap((p) => [p.a, p.b]))];
  if (!nodes.includes("0")) return { error: "Connect something to ground, node 0." };
  // Everything has to hang together.
  const seen = new Set(["0"]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const p of parts)
      if (seen.has(p.a) !== seen.has(p.b)) {
        seen.add(p.a);
        seen.add(p.b);
        grew = true;
      }
  }
  const loose = nodes.filter((n) => !seen.has(n));
  if (loose.length) return { error: `Node ${loose[0]} isn't connected to the rest of the circuit.` };
  return { parts, nodes: ["0", ...nodes.filter((n) => n !== "0").sort()] };
}

export type PartResult = { part: Part; v: Frac; i: Frac; p: Frac };
export type Solution = { voltages: Map<string, Frac>; parts: PartResult[] };

/** Solve by modified nodal analysis, exactly. Errors for circuits with no single answer. */
export function solveCircuit(c: Circuit): Solution | { error: string } {
  const free = c.nodes.filter((n) => n !== "0");
  const idx = new Map(free.map((n, i) => [n, i]));
  const vs = c.parts.filter((p) => p.kind === "V");
  const size = free.length + vs.length;
  const A: Frac[][] = Array.from({ length: size }, () => Array.from({ length: size }, () => Frac.ZERO));
  const z: Frac[] = Array.from({ length: size }, () => Frac.ZERO);
  const add = (r: number | undefined, col: number | undefined, v: Frac) => {
    if (r === undefined || col === undefined) return;
    A[r][col] = A[r][col].add(v);
  };
  for (const p of c.parts) {
    const a = idx.get(p.a);
    const b = idx.get(p.b);
    if (p.kind === "R") {
      const g = Frac.ONE.div(p.value);
      add(a, a, g);
      add(b, b, g);
      add(a, b, g.neg());
      add(b, a, g.neg());
    } else if (p.kind === "I") {
      // Current leaves node a into the source and comes out at b.
      if (a !== undefined) z[a] = z[a].sub(p.value);
      if (b !== undefined) z[b] = z[b].add(p.value);
    } else {
      const k = free.length + vs.indexOf(p);
      add(a, k, Frac.ONE);
      add(b, k, Frac.ONE.neg());
      add(k, a, Frac.ONE);
      add(k, b, Frac.ONE.neg());
      z[k] = p.value;
    }
  }
  // Gaussian elimination with exact fractions.
  const M = A.map((r, i) => [...r, z[i]]);
  for (let col = 0; col < size; col++) {
    const piv = M.findIndex((r, i) => i >= col && !r[col].isZero());
    if (piv < 0)
      return {
        error:
          "This circuit has no single answer: look for a loop of only voltage sources, a current source with no other way round, or a node joined only through current sources.",
      };
    [M[col], M[piv]] = [M[piv], M[col]];
    const pv = M[col][col];
    M[col] = M[col].map((x) => x.div(pv));
    for (let r = 0; r < size; r++) {
      if (r === col || M[r][col].isZero()) continue;
      const f = M[r][col];
      M[r] = M[r].map((x, j) => x.sub(f.mul(M[col][j])));
    }
  }
  const x = M.map((r) => r[size]);
  const voltages = new Map<string, Frac>([["0", Frac.ZERO], ...free.map((n, i) => [n, x[i]] as [string, Frac])]);
  const parts = c.parts.map((p) => {
    const v = voltages.get(p.a)!.sub(voltages.get(p.b)!);
    let i: Frac;
    // Current from a to b through the part.
    if (p.kind === "R") i = v.div(p.value);
    else if (p.kind === "I") i = p.value;
    else i = x[free.length + vs.indexOf(p)];
    // Power taken in (negative: given out).
    return { part: p, v, i, p: v.mul(i) };
  });
  return { voltages, parts };
}

/** A value with its unit: exact when short, else a decimal (both when they differ). */
export function show(f: Frac, unit: string): string {
  const dec = Number(f.valueOf().toPrecision(5));
  const exact = f.d === 1n ? String(f.n) : `${f.n}/${f.d}`;
  const decimal = String(dec).replace("-", "−");
  return f.d === 1n || exact.length > 9 ? `${decimal} ${unit}` : `${exact.replace("-", "−")} ${unit} ≈ ${decimal} ${unit}`;
}
