import type { CircuitModel, CircuitPart } from "./model";

/*
 * A DC circuit solved by modified nodal analysis: every junction gets a
 * voltage and every battery a current. Resistors and bulbs obey Ohm's law;
 * wires, closed switches and ammeters have (almost) no resistance; an open
 * switch and a voltmeter carry nothing. A battery whose ends are joined by
 * next to no resistance is a short circuit. Junctions joined to nothing
 * (a broken circuit) sit at 0 V with no current. Pure, for the unit tests.
 */

export type PartResult = {
  id: string;
  /** Current from `a` to `b` through the part (amps); for a battery, out of its + end. */
  current: number;
  /** Voltage across it: V(a) − V(b); for a battery, V(+) − V(−). */
  voltage: number;
  /** Power used (a battery gives it out). */
  power: number;
};

export type CircuitResult =
  | { ok: true; parts: Map<string, PartResult>; nodes: Map<string, number>; /** current out of the batteries */ total: number }
  | { ok: false; reason: "short" | "empty"; message: string };

/** Parts with no resistance to speak of. */
const zeroOhm = (p: CircuitPart) => p.kind === "wire" || p.kind === "ammeter" || (p.kind === "switch" && p.closed);
/** The resistance a wire, ammeter or closed switch is taken to have. */
const WIRE_R = 1e-6;
/** More current than this out of a battery means its ends are shorted. */
const SHORT_AMPS = 1e3;

/** Smallest resistance a resistor or bulb is taken to have. */
const MIN_R = 1e-3;
/** A tiny leak from every junction to ground, so floating parts of a circuit still solve. */
const LEAK = 1e-12;

export function solveCircuit(model: CircuitModel): CircuitResult {
  const parts = model.parts;
  const batteries = parts.filter((p) => p.kind === "battery");
  if (!batteries.length) return { ok: false, reason: "empty", message: "There's no battery or cell, so nothing flows." };

  // Junctions, with the first battery's negative end as 0 V.
  const names = new Set<string>();
  for (const p of parts) {
    names.add(p.a);
    names.add(p.b);
  }
  const ground = batteries[0].a;
  const nodes = [...names].filter((n) => n !== ground);
  const nodeIndex = new Map(nodes.map((n, i) => [n, i]));
  const sources = batteries;
  const n = nodes.length;
  const m = sources.length;
  const size = n + m;
  const A = Array.from({ length: size }, () => new Float64Array(size));
  const z = new Float64Array(size);
  const at = (name: string) => (name === ground ? -1 : nodeIndex.get(name)!);

  for (let i = 0; i < n; i++) A[i][i] += LEAK;
  for (const p of parts) {
    if (p.kind !== "resistor" && p.kind !== "bulb" && !zeroOhm(p)) continue;
    const g = 1 / resistance(p);
    const i = at(p.a);
    const j = at(p.b);
    if (i >= 0) A[i][i] += g;
    if (j >= 0) A[j][j] += g;
    if (i >= 0 && j >= 0) {
      A[i][j] -= g;
      A[j][i] -= g;
    }
  }
  sources.forEach((p, k) => {
    // Unknown k: the current through the source from a to b. V(b) − V(a) = emf.
    const row = n + k;
    const i = at(p.a);
    const j = at(p.b);
    if (i >= 0) {
      A[i][row] += 1;
      A[row][i] -= 1;
    }
    if (j >= 0) {
      A[j][row] -= 1;
      A[row][j] += 1;
    }
    z[row] = p.value;
  });

  const x = solve(A, z);
  if (!x) {
    return {
      ok: false,
      reason: "short",
      message: "Those batteries can't be solved side by side. Give each its own resistor, or join them end to end.",
    };
  }
  const volts = (name: string) => (name === ground ? 0 : x[nodeIndex.get(name)!]);
  const out = new Map<string, PartResult>();
  const sourceCurrent = new Map(sources.map((p, k) => [p.id, x[n + k]]));
  let total = 0;
  for (const p of parts) {
    const v = volts(p.a) - volts(p.b);
    let current = 0;
    let voltage = v;
    if (p.kind === "resistor" || p.kind === "bulb" || zeroOhm(p)) current = v / resistance(p);
    else if (p.kind === "battery") {
      // The unknown runs from − to + inside the battery: out of its + end.
      current = sourceCurrent.get(p.id)!;
      voltage = -v;
    }
    // Anything this small is only the leak (or rounding): none.
    const clean = (q: number) => (Math.abs(q) < 1e-9 ? 0 : q);
    current = clean(current);
    voltage = clean(voltage);
    out.set(p.id, { id: p.id, current, voltage, power: clean(Math.abs(current * voltage)) });
    if (p.kind === "battery") total += current;
  }
  if ([...out.values()].some((r) => Math.abs(r.current) > SHORT_AMPS)) {
    return {
      ok: false,
      reason: "short",
      message: "That's a short circuit: a battery's ends are joined with nothing to resist the current.",
    };
  }
  return { ok: true, parts: out, nodes: new Map([...names].map((nm) => [nm, volts(nm)])), total };
}

const resistance = (p: CircuitPart) => (zeroOhm(p) ? WIRE_R : Math.max(MIN_R, p.value));

/** Gaussian elimination with partial pivoting; null when the system has no single answer. */
function solve(A: Float64Array[], b: Float64Array): Float64Array | null {
  const n = b.length;
  const M = A.map((row, i) => {
    const r = new Float64Array(n + 1);
    r.set(row);
    r[n] = b[i];
    return r;
  });
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    if (Math.abs(M[pivot][col]) < 1e-12) return null;
    [M[col], M[pivot]] = [M[pivot], M[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r][col] / M[col][col];
      if (f === 0) continue;
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) x[i] = M[i][n] / M[i][i];
  return x.every(Number.isFinite) ? x : null;
}

/** How bright each bulb glows (0–1): its power against the brightest bulb's, or a bulb's rating of 1 W. */
export function bulbGlow(model: CircuitModel, result: CircuitResult): Map<string, number> {
  const glow = new Map<string, number>();
  if (!result.ok) return glow;
  const bulbs = model.parts.filter((p) => p.kind === "bulb");
  const top = Math.max(1, ...bulbs.map((b) => result.parts.get(b.id)?.power ?? 0));
  for (const b of bulbs) glow.set(b.id, Math.min(1, (result.parts.get(b.id)?.power ?? 0) / top));
  return glow;
}
