import type { CircuitModel, ForcesModel, SimKind, SimModel } from "./model";

/*
 * Two things about a simulation's model that aren't physics: which numbers
 * a student can change in the panel (for the kinds without their own
 * controls), and keeping the student's changes when the sketch is read
 * again after it's been drawn on (a changed value stays changed). Pure.
 */

export type Field = { key: string; label: string; unit: string; min: number; max: number };

export const FIELDS: Partial<Record<SimKind, Field[]>> = {
  slope: [
    { key: "angle", label: "Slope angle", unit: "°", min: 0, max: 89 },
    { key: "mass", label: "Mass", unit: "kg", min: 0.001, max: 1e6 },
    { key: "mu", label: "Friction (μ)", unit: "", min: 0, max: 3 },
    { key: "length", label: "Slope length", unit: "m", min: 0.01, max: 1e4 },
  ],
  projectile: [
    { key: "speed", label: "Launch speed", unit: "m/s", min: 0, max: 1e4 },
    { key: "angle", label: "Angle up", unit: "°", min: -89, max: 89 },
    { key: "height", label: "Launch height", unit: "m", min: 0, max: 1e5 },
  ],
  spring: [
    { key: "k", label: "Spring constant", unit: "N/m", min: 0.001, max: 1e7 },
    { key: "mass", label: "Mass", unit: "kg", min: 0.001, max: 1e6 },
    { key: "amplitude", label: "Pulled down by", unit: "m", min: 0, max: 100 },
  ],
  pendulum: [
    { key: "length", label: "String length", unit: "m", min: 0.001, max: 1e4 },
    { key: "angle", label: "Let go from", unit: "°", min: 1, max: 85 },
    { key: "mass", label: "Mass", unit: "kg", min: 0.001, max: 1e6 },
  ],
  optics: [
    { key: "focal", label: "Focal length", unit: "cm", min: 0.01, max: 1e5 },
    { key: "distance", label: "Object distance", unit: "cm", min: 0.01, max: 1e5 },
    { key: "height", label: "Object height", unit: "cm", min: 0.01, max: 1e5 },
  ],
};

/** Kinds whose motion plays over the sketch. */
export const MOVES = new Set<SimKind>(["slope", "projectile", "spring", "pendulum"]);

/** A model with one more of the student's changes noted. */
export function noteEdit<M extends SimModel>(model: M, key: string): M {
  const edited = model.edited ?? [];
  return edited.includes(key) ? model : { ...model, edited: [...edited, key].slice(-80) };
}

/** A new reading of the sketch, with the student's own changes carried over from the old one. */
export function mergeRead(old: SimModel, fresh: SimModel): SimModel {
  const edited = old.edited ?? [];
  if (old.kind !== fresh.kind || !edited.length) return fresh;
  if (old.kind === "circuit" && fresh.kind === "circuit") return mergeCircuit(old, fresh, edited);
  if (old.kind === "forces" && fresh.kind === "forces") return mergeForces(old, fresh, edited);
  const out: Record<string, unknown> = { ...fresh };
  const from = old as unknown as Record<string, unknown>;
  for (const key of edited) if (key in from) out[key] = from[key];
  return { ...(out as SimModel), edited };
}

function mergeCircuit(old: CircuitModel, fresh: CircuitModel, edited: string[]): CircuitModel {
  const taken = new Set<string>();
  const keep: string[] = [];
  const parts = fresh.parts.map((p) => {
    // The same part: the same kind, drawn nearest where it was.
    const match = old.parts
      .filter((o) => o.kind === p.kind && !taken.has(o.id))
      .map((o) => ({ o, d: Math.hypot(o.x - p.x, o.y - p.y) }))
      .filter((m) => m.d < 0.2)
      .sort((a, b) => a.d - b.d)[0]?.o;
    if (!match) return p;
    taken.add(match.id);
    const next = { ...p };
    for (const field of ["value", "closed", "label"] as const) {
      if (!edited.includes(`${match.id}.${field}`)) continue;
      (next as Record<string, unknown>)[field] = match[field];
      keep.push(`${p.id}.${field}`);
    }
    return next;
  });
  return { ...fresh, parts, ...(keep.length ? { edited: keep } : {}) };
}

function mergeForces(old: ForcesModel, fresh: ForcesModel, edited: string[]): ForcesModel {
  const taken = new Set<string>();
  const keep: string[] = [];
  const turn = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
  const forces = fresh.forces.map((f) => {
    const match = old.forces
      .filter((o) => !taken.has(o.id) && (turn(o.angle, f.angle) < 25 || (o.label && o.label === f.label)))
      .sort((a, b) => turn(a.angle, f.angle) - turn(b.angle, f.angle))[0];
    if (!match) return f;
    taken.add(match.id);
    const next = { ...f };
    for (const field of ["size", "angle", "label"] as const) {
      if (!edited.includes(`${match.id}.${field}`)) continue;
      (next as Record<string, unknown>)[field] = match[field];
      keep.push(`${f.id}.${field}`);
    }
    return next;
  });
  const body = edited.includes("body.mass") ? { ...fresh.body, mass: old.body.mass } : fresh.body;
  if (edited.includes("body.mass")) keep.push("body.mass");
  return { ...fresh, body, forces, ...(keep.length ? { edited: keep } : {}) };
}
