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
  | { type: "written"; model: string }
  /**
   * A program to write: it starts from `starter`, and it's right when every
   * test passes. Each test is a JavaScript expression that should be true
   * after the code has run (`same(a, b)` compares arrays and objects), run
   * in a worker off the page (src/lib/code/tests.ts). `model` is a correct
   * program, which the course checks pass their own tests with.
   */
  | {
      type: "program";
      lang: "javascript";
      starter: string;
      tests: ProgramTest[];
      model: string;
    };

/** One check on a program: what it tests, in words, and the expression that must be true. */
export type ProgramTest = { name: string; check: string };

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
  /**
   * A code module like the canvas's code blocks: an example to run, change
   * and run again (and open on a canvas of your own).
   */
  | {
      kind: "code";
      title: string;
      body: string;
      code: { lang: "javascript"; source: string };
      ask?: string;
    }
  | { kind: "practice"; title: string; questions: Question[] }
  /**
   * Questions answered first and checked together, with a score: no hints
   * and no AI until they're checked. A lesson's closing quiz, or a chapter
   * test (a `test` lesson), which also has a pass mark.
   */
  | {
      kind: "quiz";
      title: string;
      questions: Question[];
      /** The share needed to pass (0–1); tests only. */
      passMark?: number;
    };

/** A chapter of a long course: lessons are grouped under these on the course page. */
export type Unit = { id: string; title: string; blurb: string };

export type Lesson = {
  id: string;
  title: string;
  /** What you'll be able to do afterwards, one line. */
  goal: string;
  steps: LessonStep[];
  /** The unit (chapter) it belongs to, if the course has units. */
  unit?: string;
  /** A chapter test: scored, no hints or AI help, done only once passed. */
  test?: boolean;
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
  /** Chapters, in order; every lesson then names one. */
  units?: Unit[];
  /** The book a course follows, credited on its page (topics and order only; the text is our own). */
  follows?: string;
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
/** A code example to run and tweak. */
export const code = (
  title: string,
  body: string,
  source: string,
  ask?: string,
): LessonStep => ({
  kind: "code",
  title,
  body,
  code: { lang: "javascript", source },
  ask,
});
export const practice = (...questions: Question[]): LessonStep => ({
  kind: "practice",
  title: "Practice",
  questions,
});

/** A lesson's closing quiz: checked together and scored. */
export const quiz = (...questions: Question[]): LessonStep => ({
  kind: "quiz",
  title: "Quiz",
  questions,
});

/** The share of a chapter test's questions needed to pass. */
export const TEST_PASS_MARK = 0.7;

/** A chapter test: what it covers, then the questions, scored with a pass mark. */
export const chapterTest = (
  id: string,
  title: string,
  covers: string,
  ...questions: Question[]
): Lesson => ({
  id,
  title,
  goal: `Show you've got the chapter: pass with ${Math.round(TEST_PASS_MARK * 100)}%.`,
  test: true,
  steps: [
    { kind: "read", title: "Before you start", body: covers },
    {
      kind: "quiz",
      title,
      questions,
      passMark: TEST_PASS_MARK,
    },
  ],
});

/** A chapter: its lessons (and test), tagged with the unit. */
export const chapter = (
  id: string,
  title: string,
  blurb: string,
  ...lessons: Lesson[]
): { unit: Unit; lessons: Lesson[] } => ({
  unit: { id, title, blurb },
  lessons: lessons.map((l) => ({ ...l, unit: id })),
});

/** Units and lessons, flattened in order, from chapters. */
export const chapters = (
  ...cs: { unit: Unit; lessons: Lesson[] }[]
): { units: Unit[]; lessons: Lesson[] } => ({
  units: cs.map((c) => c.unit),
  lessons: cs.flatMap((c) => c.lessons),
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

/**
 * Write a program: starting code, tests that must all pass, a model answer,
 * and how it works (the model is shown after it, as the solution).
 */
export const program = (
  prompt: string,
  starter: string,
  tests: ProgramTest[],
  model: string,
  explain: string,
): Question => ({
  prompt,
  answer: { type: "program", lang: "javascript", starter, tests, model },
  solution: `${explain}\n\n\`\`\`js\n${model.trim()}\n\`\`\``,
});
/** A test for program(): what it checks, and the expression that must be true. */
export const test = (name: string, check: string): ProgramTest => ({ name, check });

export const lesson = (
  id: string,
  title: string,
  goal: string,
  ...steps: LessonStep[]
): Lesson => ({ id, title, goal, steps });
