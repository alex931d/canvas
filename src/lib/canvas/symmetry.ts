import type { Point } from "./geometry";

/*
 * Mirror drawing: each pen stroke is copied across one or two lines through
 * a centre, or turned round it like the spokes of a wheel. The copies are
 * ordinary strokes once drawn.
 */

export const SYMMETRY_MODES = ["off", "x", "y", "xy", "r6", "r8"] as const;
export type SymmetryMode = (typeof SYMMETRY_MODES)[number];

export const SYMMETRY_LABELS: Record<SymmetryMode, string> = {
  off: "Off",
  x: "Left and right",
  y: "Top and bottom",
  xy: "Four ways",
  r6: "Round, 6 times",
  r8: "Round, 8 times",
};

const r1 = (v: number) => Math.round(v * 10) / 10;

/** Each copy of a stroke's flat points [x0, y0, x1, y1, …] (not the stroke itself). */
export function mirrorCopies(points: readonly number[], mode: SymmetryMode, c: Point): number[][] {
  const map = (f: (x: number, y: number) => [number, number]) => {
    const out = new Array<number>(points.length);
    for (let i = 0; i < points.length; i += 2) {
      const [x, y] = f(points[i] - c.x, points[i + 1] - c.y);
      out[i] = r1(c.x + x);
      out[i + 1] = r1(c.y + y);
    }
    return out;
  };
  switch (mode) {
    case "off":
      return [];
    case "x":
      return [map((x, y) => [-x, y])];
    case "y":
      return [map((x, y) => [x, -y])];
    case "xy":
      return [map((x, y) => [-x, y]), map((x, y) => [x, -y]), map((x, y) => [-x, -y])];
    case "r6":
    case "r8": {
      const n = mode === "r6" ? 6 : 8;
      return Array.from({ length: n - 1 }, (_, k) => {
        const a = ((k + 1) * 2 * Math.PI) / n;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        return map((x, y) => [x * cos - y * sin, x * sin + y * cos]);
      });
    }
  }
}

/** The lines to show for a mode, as angles (radians) of lines through the centre. */
export function symmetryAxes(mode: SymmetryMode): number[] {
  switch (mode) {
    case "off":
      return [];
    case "x":
      return [Math.PI / 2];
    case "y":
      return [0];
    case "xy":
      return [0, Math.PI / 2];
    case "r6":
      return [0, 1, 2].map((k) => (k * Math.PI) / 3);
    case "r8":
      return [0, 1, 2, 3].map((k) => (k * Math.PI) / 4);
  }
}
