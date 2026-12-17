/*
 * Science stencils: circuit symbols, lab glassware, forces and mechanics,
 * and cell parts, each drawn as lines in a box. On the board a stencil is a
 * shape (a rect element whose `shape` is the stencil's id), so it's drawn
 * crisp or sketchy like every other shape, in the shape's colour and line
 * width, and moved, resized and coloured the same way. Nothing is filled.
 */

export type StencilGroup = "circuits" | "lab" | "forces" | "cells";

export const STENCIL_GROUPS: { id: StencilGroup; label: string }[] = [
  { id: "circuits", label: "Circuits" },
  { id: "lab", label: "Lab glassware" },
  { id: "forces", label: "Forces and mechanics" },
  { id: "cells", label: "Cells" },
];

type Def = {
  label: string;
  group: StencilGroup;
  w: number;
  h: number;
  draw: (d: Pen) => void;
};

/** Drawing in fractions of the box: (0, 0) top-left, (1, 1) bottom-right. */
class Pen {
  out: string[] = [];
  constructor(
    private x: number,
    private y: number,
    private w: number,
    private h: number,
  ) {}
  private X = (u: number) => r(this.x + u * this.w);
  private Y = (v: number) => r(this.y + v * this.h);
  /** A line through points. */
  line(...pts: [number, number][]) {
    this.out.push(
      `M${pts.map(([u, v]) => `${this.X(u)} ${this.Y(v)}`).join(" L")}`,
    );
    return this;
  }
  /** A closed outline through points. */
  shape(...pts: [number, number][]) {
    this.line(...pts);
    this.out[this.out.length - 1] += " Z";
    return this;
  }
  /** An ellipse centred at (u, v) with radii as fractions of the width and height. */
  oval(u: number, v: number, ru: number, rv: number) {
    const cx = this.X(u),
      cy = this.Y(v),
      rx = r(ru * this.w),
      ry = r(rv * this.h);
    this.out.push(
      `M${r(cx - rx)} ${cy} A${rx} ${ry} 0 1 0 ${r(cx + rx)} ${cy} A${rx} ${ry} 0 1 0 ${r(cx - rx)} ${cy}`,
    );
    return this;
  }
  /** A circle of radius `rr` (a fraction of the height), centred at (u, v). */
  circle(u: number, v: number, rr: number) {
    return this.oval(u, v, (rr * this.h) / this.w, rr);
  }
  /** An arc of an ellipse from angle a0 to a1 (radians, 0 = right, clockwise on screen). */
  arc(
    u: number,
    v: number,
    ru: number,
    rv: number,
    a0: number,
    a1: number,
    steps = 16,
  ) {
    const pts: [number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const a = a0 + ((a1 - a0) * i) / steps;
      pts.push([u + ru * Math.cos(a), v + rv * Math.sin(a)]);
    }
    return this.line(...pts);
  }
  /** A zigzag from (u0, v) to (u1, v), `n` peaks of height `amp`. */
  zigzag(u0: number, u1: number, v: number, amp: number, n: number) {
    const pts: [number, number][] = [[u0, v]];
    const step = (u1 - u0) / (n * 2);
    for (let i = 0; i < n * 2; i++)
      pts.push([u0 + step * (i + 0.5), v + (i % 2 ? amp : -amp)]);
    pts.push([u1, v]);
    return this.line(...pts);
  }
  /** An arrow from a to b with a head. */
  arrow(a: [number, number], b: [number, number], head = 0.08) {
    this.line(a, b);
    const ang = Math.atan2((b[1] - a[1]) * this.h, (b[0] - a[0]) * this.w);
    const hx = (k: number) =>
      b[0] - (head * Math.min(this.w, this.h) * Math.cos(ang + k)) / this.w;
    const hy = (k: number) =>
      b[1] - (head * Math.min(this.w, this.h) * Math.sin(ang + k)) / this.h;
    return this.line([hx(0.45), hy(0.45)], b, [hx(-0.45), hy(-0.45)]);
  }
  /** A capital letter (A, V, N, S, M, F, W) drawn in strokes, centred at (u, v), `s` tall. */
  letter(ch: string, u: number, v: number, s: number) {
    const k = (s * this.h) / this.w; // a square cell
    const L = (pts: [number, number][]) =>
      this.line(
        ...pts.map(
          ([a, b]) =>
            [u + (a - 0.5) * k * 0.8, v + (b - 0.5) * s] as [number, number],
        ),
      );
    switch (ch) {
      case "A":
        L([
          [0, 1],
          [0.5, 0],
          [1, 1],
        ]);
        L([
          [0.22, 0.6],
          [0.78, 0.6],
        ]);
        break;
      case "V":
        L([
          [0, 0],
          [0.5, 1],
          [1, 0],
        ]);
        break;
      case "N":
        L([
          [0, 1],
          [0, 0],
          [1, 1],
          [1, 0],
        ]);
        break;
      case "S":
        L([
          [1, 0.1],
          [0.75, 0],
          [0.25, 0],
          [0, 0.2],
          [0.2, 0.45],
          [0.8, 0.55],
          [1, 0.8],
          [0.75, 1],
          [0.2, 1],
          [0, 0.9],
        ]);
        break;
      case "M":
        L([
          [0, 1],
          [0, 0],
          [0.5, 0.6],
          [1, 0],
          [1, 1],
        ]);
        break;
      case "F":
        L([
          [1, 0],
          [0, 0],
          [0, 1],
        ]);
        L([
          [0, 0.5],
          [0.7, 0.5],
        ]);
        break;
      case "W":
        L([
          [0, 0],
          [0.25, 1],
          [0.5, 0.35],
          [0.75, 1],
          [1, 0],
        ]);
        break;
    }
    return this;
  }
  path() {
    return this.out.join(" ");
  }
}
const r = (n: number) => Math.round(n * 100) / 100;

const DEFS = {
  // ------------------------------------------------------------ circuits
  resistor: {
    label: "Resistor",
    group: "circuits",
    w: 180,
    h: 50,
    draw: (d) =>
      d
        .line([0, 0.5], [0.25, 0.5])
        .shape([0.25, 0.25], [0.75, 0.25], [0.75, 0.75], [0.25, 0.75])
        .line([0.75, 0.5], [1, 0.5]),
  },
  "resistor-zigzag": {
    label: "Resistor (zigzag)",
    group: "circuits",
    w: 180,
    h: 50,
    draw: (d) =>
      d
        .line([0, 0.5], [0.2, 0.5])
        .zigzag(0.2, 0.8, 0.5, 0.32, 4)
        .line([0.8, 0.5], [1, 0.5]),
  },
  "variable-resistor": {
    label: "Variable resistor",
    group: "circuits",
    w: 180,
    h: 70,
    draw: (d) =>
      d
        .line([0, 0.5], [0.25, 0.5])
        .shape([0.25, 0.32], [0.75, 0.32], [0.75, 0.68], [0.25, 0.68])
        .line([0.75, 0.5], [1, 0.5])
        .arrow([0.22, 0.92], [0.8, 0.08], 0.22),
  },
  cell: {
    label: "Cell",
    group: "circuits",
    w: 140,
    h: 70,
    draw: (d) =>
      d
        .line([0, 0.5], [0.45, 0.5])
        .line([0.45, 0.08], [0.45, 0.92])
        .line([0.55, 0.3], [0.55, 0.7])
        .line([0.55, 0.5], [1, 0.5]),
  },
  battery: {
    label: "Battery",
    group: "circuits",
    w: 180,
    h: 70,
    draw: (d) =>
      d
        .line([0, 0.5], [0.34, 0.5])
        .line([0.34, 0.08], [0.34, 0.92])
        .line([0.42, 0.3], [0.42, 0.7])
        .line([0.42, 0.5], [0.58, 0.5])
        .line([0.58, 0.08], [0.58, 0.92])
        .line([0.66, 0.3], [0.66, 0.7])
        .line([0.66, 0.5], [1, 0.5]),
  },
  lamp: {
    label: "Lamp",
    group: "circuits",
    w: 160,
    h: 70,
    draw: (d) =>
      d
        .line([0, 0.5], [0.28, 0.5])
        .circle(0.5, 0.5, 0.4)
        .line([0.72, 0.5], [1, 0.5])
        .line([0.38, 0.22], [0.62, 0.78])
        .line([0.38, 0.78], [0.62, 0.22]),
  },
  switch: {
    label: "Switch",
    group: "circuits",
    w: 160,
    h: 60,
    draw: (d) =>
      d
        .line([0, 0.7], [0.3, 0.7])
        .circle(0.32, 0.7, 0.06)
        .line([0.34, 0.66], [0.68, 0.18])
        .circle(0.7, 0.7, 0.06)
        .line([0.72, 0.7], [1, 0.7]),
  },
  capacitor: {
    label: "Capacitor",
    group: "circuits",
    w: 140,
    h: 70,
    draw: (d) =>
      d
        .line([0, 0.5], [0.44, 0.5])
        .line([0.44, 0.12], [0.44, 0.88])
        .line([0.56, 0.12], [0.56, 0.88])
        .line([0.56, 0.5], [1, 0.5]),
  },
  diode: {
    label: "Diode",
    group: "circuits",
    w: 160,
    h: 60,
    draw: (d) =>
      d
        .line([0, 0.5], [0.36, 0.5])
        .shape([0.36, 0.15], [0.36, 0.85], [0.62, 0.5])
        .line([0.62, 0.15], [0.62, 0.85])
        .line([0.62, 0.5], [1, 0.5]),
  },
  ammeter: {
    label: "Ammeter",
    group: "circuits",
    w: 150,
    h: 70,
    draw: (d) =>
      d
        .line([0, 0.5], [0.27, 0.5])
        .circle(0.5, 0.5, 0.42)
        .line([0.73, 0.5], [1, 0.5])
        .letter("A", 0.5, 0.5, 0.36),
  },
  voltmeter: {
    label: "Voltmeter",
    group: "circuits",
    w: 150,
    h: 70,
    draw: (d) =>
      d
        .line([0, 0.5], [0.27, 0.5])
        .circle(0.5, 0.5, 0.42)
        .line([0.73, 0.5], [1, 0.5])
        .letter("V", 0.5, 0.5, 0.36),
  },
  fuse: {
    label: "Fuse",
    group: "circuits",
    w: 160,
    h: 50,
    draw: (d) =>
      d
        .line([0, 0.5], [1, 0.5])
        .shape([0.28, 0.28], [0.72, 0.28], [0.72, 0.72], [0.28, 0.72]),
  },
  earth: {
    label: "Earth",
    group: "circuits",
    w: 80,
    h: 90,
    draw: (d) =>
      d
        .line([0.5, 0], [0.5, 0.5])
        .line([0.1, 0.5], [0.9, 0.5])
        .line([0.25, 0.68], [0.75, 0.68])
        .line([0.4, 0.86], [0.6, 0.86]),
  },
  // ------------------------------------------------------------ lab glassware
  beaker: {
    label: "Beaker",
    group: "lab",
    w: 110,
    h: 130,
    draw: (d) =>
      d
        .line([0.02, 0.04], [0.1, 0.1], [0.1, 0.96], [0.9, 0.96], [0.9, 0.04])
        .line([0.9, 0.3], [0.78, 0.3])
        .line([0.9, 0.5], [0.72, 0.5])
        .line([0.9, 0.7], [0.78, 0.7]),
  },
  "conical-flask": {
    label: "Conical flask",
    group: "lab",
    w: 120,
    h: 140,
    draw: (d) =>
      d
        .line(
          [0.38, 0],
          [0.38, 0.34],
          [0.04, 0.96],
          [0.96, 0.96],
          [0.62, 0.34],
          [0.62, 0],
        )
        .line([0.33, 0], [0.43, 0])
        .line([0.57, 0], [0.67, 0]),
  },
  "round-flask": {
    label: "Round-bottom flask",
    group: "lab",
    w: 120,
    h: 150,
    // The neck meets the bulb where the bulb is as wide as the neck.
    draw: (d) => {
      const a = Math.acos(0.1 / 0.46); // from the middle to the neck's side
      const top = 0.68 - 0.3 * Math.sin(a);
      d.line([0.4, 0], [0.4, top])
        .arc(0.5, 0.68, 0.46, 0.3, -Math.PI + a + 2 * Math.PI, -a, 28)
        .line([0.6, top], [0.6, 0]);
    },
  },
  "test-tube": {
    label: "Test tube",
    group: "lab",
    w: 40,
    h: 150,
    draw: (d) =>
      d
        .line([0.1, 0], [0.1, 0.86])
        .arc(0.5, 0.86, 0.4, 0.11, Math.PI, 0, 12)
        .line([0.9, 0.86], [0.9, 0])
        .line([0, 0], [0.2, 0])
        .line([0.8, 0], [1, 0]),
  },
  "measuring-cylinder": {
    label: "Measuring cylinder",
    group: "lab",
    w: 60,
    h: 170,
    draw: (d) => {
      d.line([0.12, 0.04], [0.2, 0.08], [0.2, 0.9], [0.8, 0.9], [0.8, 0.04])
        .line([0, 0.97], [1, 0.97])
        .line([0.08, 0.9], [0.08, 0.97])
        .line([0.92, 0.9], [0.92, 0.97]);
      for (let i = 0; i < 7; i++)
        d.line([0.8, 0.2 + i * 0.1], [i % 2 ? 0.66 : 0.56, 0.2 + i * 0.1]);
    },
  },
  burette: {
    label: "Burette",
    group: "lab",
    w: 50,
    h: 190,
    draw: (d) => {
      d.line([0.3, 0], [0.3, 0.76], [0.45, 0.82], [0.45, 1]).line(
        [0.7, 0],
        [0.7, 0.76],
        [0.55, 0.82],
        [0.55, 1],
      );
      d.line([0.05, 0.8], [0.95, 0.8]);
      for (let i = 0; i < 6; i++)
        d.line([0.7, 0.08 + i * 0.11], [0.52, 0.08 + i * 0.11]);
    },
  },
  funnel: {
    label: "Funnel",
    group: "lab",
    w: 110,
    h: 120,
    draw: (d) =>
      d
        .line([0, 0], [0.42, 0.55], [0.42, 1])
        .line([1, 0], [0.58, 0.55], [0.58, 1])
        .line([0, 0], [1, 0]),
  },
  "bunsen-burner": {
    label: "Bunsen burner",
    group: "lab",
    w: 90,
    h: 150,
    draw: (d) =>
      d
        .line([0.38, 0.32], [0.38, 0.86])
        .line([0.62, 0.32], [0.62, 0.86])
        .line([0.38, 0.32], [0.62, 0.32])
        .shape([0.1, 0.86], [0.9, 0.86], [0.9, 1], [0.1, 1])
        .line([0.62, 0.72], [1, 0.72])
        .line([0.38, 0.62], [0.46, 0.62])
        // the flame
        .line(
          [0.5, 0.29],
          [0.38, 0.16],
          [0.5, 0.01],
          [0.62, 0.16],
          [0.5, 0.29],
        ),
  },
  tripod: {
    label: "Tripod and gauze",
    group: "lab",
    w: 130,
    h: 110,
    draw: (d) =>
      d
        .line([0, 0.06], [1, 0.06])
        .line([0.1, 0.06], [0.02, 1])
        .line([0.9, 0.06], [0.98, 1])
        .line([0.5, 0.06], [0.5, 0.94]),
  },
  // ------------------------------------------------------------ forces and mechanics
  "free-body": {
    label: "Free-body diagram",
    group: "forces",
    w: 160,
    h: 160,
    draw: (d) =>
      d
        .shape([0.38, 0.38], [0.62, 0.38], [0.62, 0.62], [0.38, 0.62])
        .arrow([0.5, 0.38], [0.5, 0.02], 0.08)
        .arrow([0.5, 0.62], [0.5, 0.98], 0.08)
        .arrow([0.38, 0.5], [0.04, 0.5], 0.08)
        .arrow([0.62, 0.5], [0.96, 0.5], 0.08),
  },
  "force-arrow": {
    label: "Force arrow",
    group: "forces",
    w: 160,
    h: 50,
    draw: (d) =>
      d.line(
        [0, 0.38],
        [0.72, 0.38],
        [0.72, 0.1],
        [1, 0.5],
        [0.72, 0.9],
        [0.72, 0.62],
        [0, 0.62],
        [0, 0.38],
      ),
  },
  spring: {
    label: "Spring",
    group: "forces",
    w: 60,
    h: 170,
    draw: (d) => {
      d.line([0.1, 0], [0.9, 0]).line([0.5, 0], [0.5, 0.1]);
      const pts: [number, number][] = [[0.5, 0.1]];
      for (let i = 0; i < 9; i++)
        pts.push([i % 2 ? 0.15 : 0.85, 0.15 + i * 0.075]);
      pts.push([0.5, 0.82], [0.5, 0.86]);
      d.line(...pts).shape([0.25, 0.86], [0.75, 0.86], [0.75, 1], [0.25, 1]);
    },
  },
  pulley: {
    label: "Pulley",
    group: "forces",
    w: 120,
    h: 170,
    draw: (d) =>
      d
        .line([0.1, 0], [0.9, 0])
        .line([0.5, 0], [0.5, 0.25])
        .circle(0.5, 0.25, 0.14)
        .circle(0.5, 0.25, 0.02)
        .line([0.17, 0.25], [0.17, 0.8])
        .line([0.83, 0.25], [0.83, 0.66])
        .shape([0.05, 0.8], [0.29, 0.8], [0.29, 0.95], [0.05, 0.95])
        .shape([0.71, 0.66], [0.95, 0.66], [0.95, 0.84], [0.71, 0.84]),
  },
  ramp: {
    label: "Inclined plane",
    group: "forces",
    w: 200,
    h: 120,
    draw: (d) =>
      d
        .shape([0, 1], [1, 1], [1, 0.1])
        .shape([0.42, 0.62], [0.6, 0.52], [0.67, 0.68], [0.5, 0.78])
        .arc(0.02, 1, 0.16, 0.25, -0.5, 0, 6),
  },
  "bar-magnet": {
    label: "Bar magnet",
    group: "forces",
    w: 200,
    h: 60,
    draw: (d) =>
      d
        .shape([0, 0.1], [1, 0.1], [1, 0.9], [0, 0.9])
        .line([0.5, 0.1], [0.5, 0.9])
        .letter("N", 0.25, 0.5, 0.4)
        .letter("S", 0.75, 0.5, 0.4),
  },
  pendulum: {
    label: "Pendulum",
    group: "forces",
    w: 110,
    h: 170,
    draw: (d) =>
      d
        .line([0.1, 0], [0.9, 0])
        .line([0.5, 0], [0.75, 0.8])
        .circle(0.75, 0.86, 0.07)
        .line([0.5, 0], [0.5, 0.9])
        .arc(0.5, 0, 0.3, 0.2, Math.PI / 2, 1.24, 6),
  },
  // ------------------------------------------------------------ cells
  "animal-cell": {
    label: "Animal cell",
    group: "cells",
    w: 200,
    h: 150,
    draw: (d) =>
      d
        .line(
          [0.08, 0.45],
          [0.15, 0.15],
          [0.45, 0.04],
          [0.8, 0.1],
          [0.96, 0.4],
          [0.9, 0.8],
          [0.6, 0.96],
          [0.25, 0.92],
          [0.05, 0.72],
          [0.08, 0.45],
        )
        .circle(0.45, 0.48, 0.2)
        .circle(0.47, 0.46, 0.06)
        .oval(0.75, 0.7, 0.08, 0.06)
        .zigzag(0.69, 0.81, 0.7, 0.03, 3)
        .oval(0.25, 0.75, 0.07, 0.05)
        .circle(0.75, 0.3, 0.03),
  },
  "plant-cell": {
    label: "Plant cell",
    group: "cells",
    w: 200,
    h: 140,
    draw: (d) =>
      d
        .shape([0.02, 0.03], [0.98, 0.03], [0.98, 0.97], [0.02, 0.97])
        .shape([0.06, 0.09], [0.94, 0.09], [0.94, 0.91], [0.06, 0.91])
        .shape([0.3, 0.25], [0.78, 0.25], [0.78, 0.75], [0.3, 0.75])
        .circle(0.17, 0.3, 0.1)
        .circle(0.17, 0.3, 0.03)
        .oval(0.16, 0.72, 0.06, 0.06)
        .line([0.12, 0.72], [0.2, 0.72])
        .oval(0.87, 0.5, 0.04, 0.1),
  },
  nucleus: {
    label: "Nucleus",
    group: "cells",
    w: 120,
    h: 120,
    draw: (d) =>
      d.circle(0.5, 0.5, 0.46).circle(0.5, 0.5, 0.4).circle(0.58, 0.44, 0.12),
  },
  mitochondrion: {
    label: "Mitochondrion",
    group: "cells",
    w: 180,
    h: 90,
    draw: (d) =>
      d
        .oval(0.5, 0.5, 0.48, 0.44)
        .oval(0.5, 0.5, 0.42, 0.34)
        .zigzag(0.2, 0.8, 0.5, 0.2, 5),
  },
  chloroplast: {
    label: "Chloroplast",
    group: "cells",
    w: 180,
    h: 90,
    draw: (d) => {
      d.oval(0.5, 0.5, 0.48, 0.44);
      for (const u of [0.28, 0.5, 0.72])
        for (const v of [0.34, 0.5, 0.66]) d.line([u - 0.07, v], [u + 0.07, v]);
      d.line([0.35, 0.5], [0.43, 0.5]).line([0.57, 0.5], [0.65, 0.5]);
    },
  },
  bacterium: {
    label: "Bacterium",
    group: "cells",
    w: 200,
    h: 80,
    draw: (d) =>
      d
        .line([0.2, 0.15], [0.62, 0.15])
        .arc(0.62, 0.5, 0.12, 0.35, -Math.PI / 2, Math.PI / 2, 10)
        .line([0.62, 0.85], [0.2, 0.85])
        .arc(0.2, 0.5, 0.12, 0.35, Math.PI / 2, Math.PI * 1.5, 10)
        .oval(0.4, 0.5, 0.12, 0.16)
        .line([0.74, 0.5], [0.8, 0.35], [0.86, 0.6], [0.92, 0.38], [1, 0.55]),
  },
} satisfies Record<string, Def>;

export type StencilKind = keyof typeof DEFS;
export const STENCIL_KINDS = Object.keys(DEFS) as [
  StencilKind,
  ...StencilKind[],
];
export const STENCILS: Record<StencilKind, Def> = DEFS;

export const isStencil = (kind: string): kind is StencilKind => kind in DEFS;

/** A stencil's lines filling the box (x, y is the top-left; w, h positive), as SVG path data. */
export function stencilPath(
  kind: StencilKind,
  x: number,
  y: number,
  w: number,
  h: number,
): string {
  const pen = new Pen(x, y, w, h);
  DEFS[kind].draw(pen);
  return pen.path();
}
