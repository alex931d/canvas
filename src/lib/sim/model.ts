import { z } from "zod";

/*
 * What a hand-drawn diagram becomes when it's simulated (Sketch to
 * simulation): a DC circuit or the forces on one object. Positions are
 * fractions (0–1) of the box the sketch sits in, so the results are shown
 * on top of the student's own drawing. Shared by the board element, the
 * AI's reply and the solvers.
 */

const frac = z.number().min(-0.2).max(1.2);
const label = z.string().trim().max(24);

export const PART_KINDS = ["battery", "resistor", "bulb", "switch", "ammeter", "voltmeter", "wire"] as const;
export type PartKind = (typeof PART_KINDS)[number];

export const PART_LABELS: Record<PartKind, string> = {
  battery: "Battery",
  resistor: "Resistor",
  bulb: "Bulb",
  switch: "Switch",
  ammeter: "Ammeter",
  voltmeter: "Voltmeter",
  wire: "Wire",
};

/**
 * One part between two junctions (`a` and `b`, named by the AI or the
 * student). A battery's `b` is its positive end. `value` is volts for a
 * battery and ohms for a resistor or bulb.
 */
export const circuitPartSchema = z.object({
  id: z.string().min(1).max(16),
  kind: z.enum(PART_KINDS),
  label: label.default(""),
  value: z.number().finite().min(0).max(1e6).default(0),
  /** A switch: closed lets current through. */
  closed: z.boolean().default(true),
  a: z.string().min(1).max(16),
  b: z.string().min(1).max(16),
  x: frac,
  y: frac,
});
export type CircuitPart = z.infer<typeof circuitPartSchema>;

export const circuitModelSchema = z.object({
  kind: z.literal("circuit"),
  parts: z.array(circuitPartSchema).min(1).max(24),
});
export type CircuitModel = z.infer<typeof circuitModelSchema>;

/** A force: newtons, and its direction in degrees (0 points right, 90 up). */
export const forceSchema = z.object({
  id: z.string().min(1).max(16),
  label: label.default(""),
  size: z.number().finite().min(0).max(1e7),
  angle: z.number().finite().min(-360).max(360),
});
export type Force = z.infer<typeof forceSchema>;

export const forcesModelSchema = z.object({
  kind: z.literal("forces"),
  /** The object the forces act on: its name, mass (kg) and where it's drawn. */
  body: z.object({ label: label.default("object"), mass: z.number().finite().min(0.001).max(1e7).default(1), x: frac, y: frac }),
  forces: z.array(forceSchema).min(1).max(12),
});
export type ForcesModel = z.infer<typeof forcesModelSchema>;

export const simModelSchema = z.discriminatedUnion("kind", [circuitModelSchema, forcesModelSchema]);
export type SimModel = z.infer<typeof simModelSchema>;

/** 0.5 A, 12 mA, 3 V, 1.2 kΩ: a value to 3 significant figures, with a unit prefix. */
export function si(value: number, unit: string): string {
  if (!Number.isFinite(value)) return `∞ ${unit}`;
  const v = Math.abs(value);
  if (v < 1e-9) return `0 ${unit}`;
  const steps: [number, string][] = [
    [1e6, "M"],
    [1e3, "k"],
    [1, ""],
    [1e-3, "m"],
    [1e-6, "µ"],
  ];
  const [k, p] = steps.find(([k]) => v >= k * 0.9995) ?? steps[steps.length - 1];
  return `${Number((value / k).toPrecision(3))} ${p}${unit}`;
}
