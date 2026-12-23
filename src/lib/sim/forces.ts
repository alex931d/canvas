import type { ForcesModel } from "./model";

/*
 * The forces on one object: added up into the resultant (net) force, its
 * size and direction, the acceleration it gives (F = ma), and where the
 * object would be after some time starting from rest. Angles in degrees,
 * 0 pointing right and 90 up. Pure, for the unit tests.
 */

export type ForcesResult = {
  /** The resultant's parts: right is +x, up is +y (newtons). */
  fx: number;
  fy: number;
  size: number;
  /** Its direction in degrees (0 right, 90 up), or null when balanced. */
  angle: number | null;
  /** Acceleration (m/s²), in the resultant's direction. */
  accel: number;
  /** Balanced: the forces cancel, so it stays still or keeps moving steadily. */
  balanced: boolean;
};

const BALANCED = 1e-6;
const clean = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);

export function solveForces(model: ForcesModel): ForcesResult {
  let fx = 0;
  let fy = 0;
  for (const f of model.forces) {
    const a = (f.angle * Math.PI) / 180;
    fx += f.size * Math.cos(a);
    fy += f.size * Math.sin(a);
  }
  fx = clean(fx);
  fy = clean(fy);
  const size = Math.hypot(fx, fy);
  const balanced = size < BALANCED * Math.max(1, ...model.forces.map((f) => f.size));
  const angle = balanced ? null : clean(((Math.atan2(fy, fx) * 180) / Math.PI + 360) % 360);
  return { fx, fy, size: balanced ? 0 : size, angle, accel: balanced ? 0 : size / model.body.mass, balanced };
}

/** Where the object is `t` seconds after starting from rest (metres, +y up), and how fast it's going. */
export function motionAt(result: ForcesResult, mass: number, t: number): { x: number; y: number; speed: number } {
  if (result.balanced) return { x: 0, y: 0, speed: 0 };
  const ax = result.fx / mass;
  const ay = result.fy / mass;
  return { x: 0.5 * ax * t * t, y: 0.5 * ay * t * t, speed: Math.hypot(ax, ay) * t };
}

/** A compass word for a direction: "right", "up and to the left", … */
export function directionWord(angle: number | null): string {
  if (angle === null) return "balanced";
  const names = [
    "right",
    "up and to the right",
    "up",
    "up and to the left",
    "left",
    "down and to the left",
    "down",
    "down and to the right",
  ];
  return names[Math.round((((angle % 360) + 360) % 360) / 45) % 8];
}
