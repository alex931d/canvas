import { G, type PendulumModel, type ProjectileModel, type SlopeModel, type SpringModel } from "./model";

/*
 * Mechanics for Sketch to simulation: a block on a slope with friction, a
 * projectile, a mass on a spring and a pendulum. Each gives its results and
 * where the thing is at a time t (for playing the motion over the sketch).
 * Pure, for the unit tests. g = 9.8 m/s².
 */

const rad = (deg: number) => (deg * Math.PI) / 180;

// ------------------------------------------------------------ slope

export type SlopeResult = {
  weight: number;
  /** Weight's part down the slope, and into it (balanced by the normal reaction). */
  along: number;
  normal: number;
  /** The most friction can hold back, and what it actually is. */
  maxFriction: number;
  friction: number;
  slides: boolean;
  /** Resultant down the slope, and the acceleration it gives. */
  net: number;
  accel: number;
  /** Time to slide the length of the slope from rest, and speed at the bottom (null if it stays). */
  time: number | null;
  speed: number | null;
};

export function solveSlope(m: SlopeModel): SlopeResult {
  const weight = m.mass * G;
  const along = weight * Math.sin(rad(m.angle));
  const normal = weight * Math.cos(rad(m.angle));
  const maxFriction = m.mu * normal;
  const slides = along > maxFriction + 1e-9;
  const friction = slides ? maxFriction : along;
  const net = slides ? along - maxFriction : 0;
  const accel = net / m.mass;
  const time = slides ? Math.sqrt((2 * m.length) / accel) : null;
  return { weight, along, normal, maxFriction, friction, slides, net, accel, time, speed: time === null ? null : accel * time };
}

/** How far down the slope (m) the block has slid after t seconds from rest (stopping at the bottom). */
export function slopeAt(m: SlopeModel, r: SlopeResult, t: number): number {
  if (!r.slides) return 0;
  return Math.min(m.length, 0.5 * r.accel * t * t);
}

// ------------------------------------------------------------ projectile

export type ProjectileResult = {
  /** Launch velocity's parts: across and up (m/s). */
  ux: number;
  uy: number;
  /** Time in the air, how far it goes, its highest point above the ground, and its speed landing. */
  time: number;
  range: number;
  peak: number;
  /** When it's highest (s from launch). */
  peakTime: number;
  landing: number;
};

export function solveProjectile(m: ProjectileModel): ProjectileResult {
  const ux = m.speed * Math.cos(rad(m.angle));
  const uy = m.speed * Math.sin(rad(m.angle));
  // y(t) = h + uy t − ½ g t² = 0 → the later root.
  const time = (uy + Math.sqrt(uy * uy + 2 * G * m.height)) / G;
  const peakTime = Math.max(0, uy / G);
  const peak = m.height + (uy > 0 ? (uy * uy) / (2 * G) : 0);
  const vyLand = uy - G * time;
  return { ux, uy, time, range: ux * time, peak, peakTime, landing: Math.hypot(ux, vyLand) };
}

/** Where it is t seconds after launch (m): across from the launch, and height above the ground. */
export function projectileAt(m: ProjectileModel, r: ProjectileResult, t: number): { x: number; y: number } {
  const tt = Math.min(Math.max(0, t), r.time);
  return { x: r.ux * tt, y: Math.max(0, m.height + r.uy * tt - 0.5 * G * tt * tt) };
}

// ------------------------------------------------------------ spring

export type SpringResult = {
  /** Period (s), frequency (Hz) and angular frequency ω (rad/s). */
  period: number;
  frequency: number;
  omega: number;
  /** How far the spring stretches holding the mass still (m). */
  stretch: number;
  /** Fastest it goes (through the middle) and its biggest acceleration (at the ends). */
  maxSpeed: number;
  maxAccel: number;
};

export function solveSpring(m: SpringModel): SpringResult {
  const omega = Math.sqrt(m.k / m.mass);
  const period = (2 * Math.PI) / omega;
  return {
    period,
    frequency: 1 / period,
    omega,
    stretch: (m.mass * G) / m.k,
    maxSpeed: m.amplitude * omega,
    maxAccel: m.amplitude * omega * omega,
  };
}

/** How far from the middle it is at t (m, along the spring, + away from the anchor). Let go from the far end. */
export function springAt(m: SpringModel, r: SpringResult, t: number): number {
  return m.amplitude * Math.cos(r.omega * t);
}

// ------------------------------------------------------------ pendulum

export type PendulumResult = {
  /** The small-swing period 2π√(L/g), and that period corrected for how far it swings. */
  simple: number;
  period: number;
  frequency: number;
  /** How high the bob rises at the end of its swing, and its speed at the bottom. */
  rise: number;
  maxSpeed: number;
};

export function solvePendulum(m: PendulumModel): PendulumResult {
  const simple = 2 * Math.PI * Math.sqrt(m.length / G);
  const th = rad(m.angle);
  // The large-swing series: T ≈ T₀ (1 + θ²/16 + 11θ⁴/3072).
  const period = simple * (1 + (th * th) / 16 + (11 * th ** 4) / 3072);
  const rise = m.length * (1 - Math.cos(th));
  return { simple, period, frequency: 1 / period, rise, maxSpeed: Math.sqrt(2 * G * rise) };
}

/** Its angle at t (degrees from straight down), let go from +angle. */
export function pendulumAt(m: PendulumModel, r: PendulumResult, t: number): number {
  return m.angle * Math.cos((2 * Math.PI * t) / r.period);
}
