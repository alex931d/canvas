import { z } from "zod";

/*
 * What a hand-drawn diagram becomes when it's simulated (Sketch to
 * simulation): a DC circuit, the forces on one object, a block on a slope,
 * a projectile, a spring or a pendulum, or light through a lens or off a
 * mirror. Positions are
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

/**
 * Values the student changed in the panel (keys like "R1.value" or "mass"),
 * kept when the sketch is read again (src/lib/sim/merge.ts).
 */
const edited = z.array(z.string().max(40)).max(80).optional();

export const circuitModelSchema = z.object({
  kind: z.literal("circuit"),
  parts: z.array(circuitPartSchema).min(1).max(24),
  edited,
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
  edited,
});
export type ForcesModel = z.infer<typeof forcesModelSchema>;

const point = z.object({ x: frac, y: frac });
const mass = z.number().finite().min(0.001).max(1e6).default(1);

/** A block on a slope: the slope's angle, the block's mass, and friction (μ). `low` and `high` are the slope's ends as drawn. */
export const slopeModelSchema = z.object({
  kind: z.literal("slope"),
  angle: z.number().finite().min(0).max(89),
  mass,
  /** Coefficient of friction between the block and the slope. */
  mu: z.number().finite().min(0).max(3).default(0),
  /** How long the slope is (metres), for how far and fast the block slides. */
  length: z.number().finite().min(0.01).max(1e4).default(2),
  low: point,
  high: point,
  block: point,
  edited,
});
export type SlopeModel = z.infer<typeof slopeModelSchema>;

/** Something thrown: launch speed (m/s) and angle above the horizontal, from a height (m) above the ground. */
export const projectileModelSchema = z.object({
  kind: z.literal("projectile"),
  speed: z.number().finite().min(0).max(1e4),
  angle: z.number().finite().min(-89).max(89),
  height: z.number().finite().min(0).max(1e5).default(0),
  launch: point,
  edited,
});
export type ProjectileModel = z.infer<typeof projectileModelSchema>;

/** A mass on a spring (stiffness k, N/m), hanging from `anchor` with the mass drawn at `end`; it's pulled `amplitude` metres and let go. */
export const springModelSchema = z.object({
  kind: z.literal("spring"),
  k: z.number().finite().min(0.001).max(1e7),
  mass,
  amplitude: z.number().finite().min(0).max(100).default(0.05),
  anchor: point,
  end: point,
  edited,
});
export type SpringModel = z.infer<typeof springModelSchema>;

/** A pendulum: string length (m), let go from `angle` degrees out; pivot and bob as drawn. */
export const pendulumModelSchema = z.object({
  kind: z.literal("pendulum"),
  length: z.number().finite().min(0.001).max(1e4),
  angle: z.number().finite().min(1).max(85).default(10),
  mass,
  pivot: point,
  bob: point,
  edited,
});
export type PendulumModel = z.infer<typeof pendulumModelSchema>;

export const OPTICS_DEVICES = ["convex lens", "concave lens", "concave mirror", "convex mirror"] as const;
export type OpticsDevice = (typeof OPTICS_DEVICES)[number];

/**
 * Light through a lens or off a mirror: focal length and the object's
 * distance and height (cm). As drawn: the axis's height, the lens (or
 * mirror) across it, and the object, all fractions of the box.
 */
export const opticsModelSchema = z.object({
  kind: z.literal("optics"),
  device: z.enum(OPTICS_DEVICES),
  focal: z.number().finite().min(0.01).max(1e5),
  distance: z.number().finite().min(0.01).max(1e5),
  height: z.number().finite().min(0.01).max(1e5).default(2),
  axis: frac,
  lens: frac,
  object: frac,
  edited,
});
export type OpticsModel = z.infer<typeof opticsModelSchema>;

export const simModelSchema = z.discriminatedUnion("kind", [
  circuitModelSchema,
  forcesModelSchema,
  slopeModelSchema,
  projectileModelSchema,
  springModelSchema,
  pendulumModelSchema,
  opticsModelSchema,
]);
export type SimModel = z.infer<typeof simModelSchema>;
export type SimKind = SimModel["kind"];

/** What each kind is called. */
export const SIM_NAMES: Record<SimKind, string> = {
  circuit: "Circuit",
  forces: "Forces",
  slope: "Block on a slope",
  projectile: "Projectile",
  spring: "Mass on a spring",
  pendulum: "Pendulum",
  optics: "Lens or mirror",
};

/** Gravity used throughout (m/s²). */
export const G = 9.8;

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
