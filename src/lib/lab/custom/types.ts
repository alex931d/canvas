import type { Run } from "../physics";

/*
 * A custom experiment: Lua code (ExperimentTemplates.reference in ./templates.ts lists what
 * it can say) run into the same kind of table of samples as the built-in
 * experiments, plus what the 3D view needs to draw it: the bodies, the
 * springs and rods between them, and the ground.
 */

export type Shape = "ball" | "box";

/** A body as made: by a toolbox, the code's top level, or the running code. */
export type BodyInfo = {
  name: string;
  shape: Shape;
  /** Width and height (a ball's are its diameter). */
  w: number;
  h: number;
  color: string;
  /** Pinned in place (or moving at a steady velocity): it doesn't fall or get pushed. */
  fixed: boolean;
  mass: number;
  /** The sample it appeared at (0 unless the running code made it). */
  born: number;
  /** Made by the code's own top level (not inside a function or loop): the toolbox can edit it. */
  top: boolean;
};

export type JointInfo = {
  kind: "spring" | "rod";
  a: string;
  /** The other body, or null when it's tied to a point. */
  b: string | null;
  /** The point it's tied to when b is null. */
  x: number;
  y: number;
  /** Natural length. */
  length: number;
};

export type LabError = {
  message: string;
  /** The line of the code it happened on, if known. */
  line: number | null;
  /** When in the run it happened (null: before the run started). */
  t: number | null;
};

export type CustomRun = Run & {
  sim: "custom";
  bodies: BodyInfo[];
  joints: JointInfo[];
  ground: boolean;
  gravity: number;
  /** What print() wrote. */
  output: string[];
  error: LabError | null;
};

/** Colours a body can be: the lab's palette. */
export const BODY_COLORS = {
  teal: "#277c78",
  orange: "#e0823a",
  red: "#c9502f",
  blue: "#3f6fc4",
  green: "#2f8f5a",
  gold: "#d9a531",
  purple: "#7b5ea7",
  grey: "#8b8f98",
  ink: "#2a2a30",
  wood: "#b98a5a",
} as const;
export type BodyColor = keyof typeof BODY_COLORS;

export const colorHex = (c: string) =>
  c in BODY_COLORS
    ? BODY_COLORS[c as BodyColor]
    : /^#[0-9a-fA-F]{6}$/.test(c)
      ? c
      : BODY_COLORS.teal;

/** Most of everything an experiment can have. */
export const LAB_LIMITS = {
  bodies: 80,
  joints: 80,
  forces: 80,
  duration: 60,
  output: 200,
  plots: 12,
  readouts: 16,
};

/** Steps of the physics per second, and how many of them make one sample. */
export const STEPS_PER_SECOND = 120;
export const STEPS_PER_SAMPLE = 2;

/** A run of nothing, with an error: what a lab shows when its code can't run at all. */
export function emptyRun(error: LabError | null): CustomRun {
  return {
    sim: "custom",
    params: {},
    t: [0],
    ch: { "total.ke": [0], "total.pe": [0], "total.energy": [0] },
    duration: 0,
    readouts: [],
    events: [],
    extent: { minX: -2, maxX: 2, minY: 0, maxY: 2 },
    quantities: [],
    timeScale: 1,
    timeUnit: "s",
    bodies: [],
    joints: [],
    ground: true,
    gravity: 9.81,
    output: [],
    error,
  };
}
