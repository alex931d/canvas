import type { LabSim } from "@/lib/canvas/schema";

/*
 * Learn: courses bought once ($13 each) and worked through lesson by
 * lesson. A lesson is a short run of steps shown one at a time: reading,
 * a worked example, something to try (a graph or a physics lab), and
 * practice questions that check themselves. All of it is written here, in
 * src/lib/learn/courses; the AI only helps (hints, marking written answers,
 * questions about the lesson, extra practice).
 *
 * Text is Markdown with math in $…$ and $$…$$ (typeset by KaTeX).
 */

export type GraphSpec = {
  /**
   * Up to four curves, as the canvas's graph draws them (src/lib/canvas/schema.ts):
   * y = f(x) by default; "param" x = expr(t), y = expr2(t); "polar" r = f(theta);
   * "xy" an equation or contours of f(x, y); "slope" dy/dx = f(x, y);
   * "vector" F = (expr, expr2); "surface" z = f(x, y), drawn in 3D.
   */
  fns: {
    expr: string;
    expr2?: string;
    kind?: "y" | "param" | "polar" | "xy" | "slope" | "vector" | "surface";
    color?: string;
    tangent?: number;
    derivative?: boolean;
    area?: { a: number; b: number };
    /** param and polar: the range of t or theta. */
    t?: [number, number];
    /** slope: where solution curves start. */
    seeds?: { x: number; y: number }[];
  }[];
  /** For a surface: how the 3D view is turned and tilted (degrees). */
  view?: { yaw: number; pitch: number };
  /** Sliders for constants used in fns. */
  params?: {
    name: "a" | "b" | "c" | "h" | "k" | "m" | "n";
    value: number;
    min: number;
    max: number;
  }[];
  x: [number, number];
  y: [number, number];
  points?: { x: number; y: number; label?: string }[];
};

export type LabSpec = {
  sim: LabSim;
  params?: Record<string, number>;
  graph?: string;
};

export type Answer =
  /** A number, right within `tol` (absolute; default 1% of the answer, at least 0.01). */
  | { type: "number"; value: number; tol?: number; unit?: string }
  /** One of a few choices. */
  | { type: "choice"; choices: string[]; correct: number }
  /**
   * An expression in `vars` (default x), right if it matches `value` at many
   * points; `upToConstant` also accepts it plus any constant (antiderivatives).
   */
  | {
      type: "expr";
      value: string;
      vars?: string[];
      upToConstant?: boolean;
      domain?: [number, number];
    }
  /** Words or working, marked by the AI against the model answer. */
  | { type: "written"; model: string };

export type Question = {
  prompt: string;
  answer: Answer;
  /** The worked solution, shown after an answer (Markdown). */
  solution: string;
};

export type LessonStep =
  | { kind: "read"; title: string; body: string }
  | { kind: "example"; title: string; problem: string; steps: string[] }
  | {
      kind: "graph";
      title: string;
      body: string;
      graph: GraphSpec;
      ask?: string;
    }
  | { kind: "lab"; title: string; body: string; lab: LabSpec; ask?: string }
  | { kind: "practice"; title: string; questions: Question[] };

export type Lesson = {
  id: string;
  title: string;
  /** What you'll be able to do afterwards, one line. */
  goal: string;
  steps: LessonStep[];
};

export type Course = {
  id: string;
  title: string;
  subject: string;
  blurb: string;
  /** Who it's for, and what to know first. */
  level: string;
  icon: string;
  /** The pixel-art cover (src/lib/space/shared.ts COVERS). */
  cover: string;
  /** The goal track with the same steps (src/lib/study/tracks.ts), if there is one. */
  track?: string;
  lessons: Lesson[];
};

export const COURSE_PRICE_CENTS = 1300;
export const COURSE_PRICE = "$13";

// ------------------------------------------------------------ helpers for writing courses

export const read = (title: string, body: string): LessonStep => ({
  kind: "read",
  title,
  body,
});
export const example = (
  title: string,
  problem: string,
  ...steps: string[]
): LessonStep => ({ kind: "example", title, problem, steps });
export const graph = (
  title: string,
  body: string,
  spec: GraphSpec,
  ask?: string,
): LessonStep => ({ kind: "graph", title, body, graph: spec, ask });
export const lab = (
  title: string,
  body: string,
  spec: LabSpec,
  ask?: string,
): LessonStep => ({ kind: "lab", title, body, lab: spec, ask });
export const practice = (...questions: Question[]): LessonStep => ({
  kind: "practice",
  title: "Practice",
  questions,
});

export const num = (
  prompt: string,
  value: number,
  solution: string,
  opts: { tol?: number; unit?: string } = {},
): Question => ({
  prompt,
  answer: { type: "number", value, ...opts },
  solution,
});
export const choose = (
  prompt: string,
  choices: string[],
  correct: number,
  solution: string,
): Question => ({
  prompt,
  answer: { type: "choice", choices, correct },
  solution,
});
export const expr = (
  prompt: string,
  value: string,
  solution: string,
  opts: {
    vars?: string[];
    upToConstant?: boolean;
    domain?: [number, number];
  } = {},
): Question => ({ prompt, answer: { type: "expr", value, ...opts }, solution });
export const written = (
  prompt: string,
  model: string,
  solution: string,
): Question => ({ prompt, answer: { type: "written", model }, solution });

export const lesson = (
  id: string,
  title: string,
  goal: string,
  ...steps: LessonStep[]
): Lesson => ({ id, title, goal, steps });
