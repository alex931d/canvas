import type { CanvasElement, DrawingData } from "./schema";

/*
 * Templates for a new board: the page laid out, with frames (so each part
 * can be presented, exported as a PDF page or studied on its own), headings
 * and ruled boxes, all ordinary elements that can be moved and edited.
 */

export type TemplateId =
  "blank" | "cornell" | "lab-report" | "proof" | "week-planner" | "problem-set";

export type Template = {
  id: TemplateId;
  title: string;
  /** What it's for, one line. */
  blurb: string;
  build: () => DrawingData;
};

const INK = "#201f24";
const GREY = "#9a988f";
const RULE = "#d9d5cb";

let counter = 0;
/** A fresh id for each element (unique across builds, like the editor's own). */
const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `t${Date.now().toString(36)}${(counter++).toString(36)}`;

const text = (
  x: number,
  y: number,
  t: string,
  fontSize = 22,
  color = INK,
  font: "sans" | "hand" | "mono" = "sans",
): CanvasElement =>
  ({
    id: uid(),
    type: "text",
    x,
    y,
    text: t,
    fontSize,
    color,
    font,
  }) as CanvasElement;
const box = (
  x: number,
  y: number,
  w: number,
  h: number,
  color = RULE,
  fill: string | null = null,
): CanvasElement =>
  ({
    id: uid(),
    type: "rect",
    x,
    y,
    w,
    h,
    color,
    size: 2,
    fill,
  }) as CanvasElement;
const line = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color = RULE,
): CanvasElement =>
  ({
    id: uid(),
    type: "line",
    x1,
    y1,
    x2,
    y2,
    color,
    size: 2,
  }) as CanvasElement;
const frame = (
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  order: number,
): CanvasElement =>
  ({ id: uid(), type: "frame", x, y, w, h, title, order }) as CanvasElement;

const page = (
  elements: CanvasElement[],
  background = "#ffffff",
): DrawingData => ({ version: 2, background, elements });

/** Cornell notes: cues on the left, notes on the right, a summary under both. */
function cornell(): DrawingData {
  const W = 1100;
  const H = 1400;
  return page([
    frame(0, 0, W, H, "Cornell notes", 1),
    text(40, 36, "Topic:", 30),
    text(W - 260, 44, "Date:", 22, GREY),
    line(40, 96, W - 40, 96, INK),
    text(40, 120, "Cues and questions", 20, GREY),
    text(360, 120, "Notes", 20, GREY),
    line(330, 110, 330, 1060),
    ...Array.from({ length: 16 }, (_, i) =>
      line(360, 200 + i * 54, W - 40, 200 + i * 54),
    ),
    line(40, 1080, W - 40, 1080, INK),
    text(40, 1100, "Summary: the main ideas in your own words", 20, GREY),
    ...Array.from({ length: 4 }, (_, i) =>
      line(40, 1180 + i * 54, W - 40, 1180 + i * 54),
    ),
  ]);
}

/** A lab report: one frame per section, in the order they're written up. */
function labReport(): DrawingData {
  const W = 1100;
  const sections: [string, string, number][] = [
    ["Aim", "What are you finding out?", 260],
    ["Hypothesis", "What do you expect, and why?", 260],
    ["Equipment and method", "List what you used, then number the steps.", 520],
    [
      "Results",
      "A table of measurements, then a graph. Add a graph from the dock.",
      620,
    ],
    [
      "Analysis",
      "What do the results show? Patterns, calculations, uncertainty.",
      420,
    ],
    [
      "Conclusion",
      "Answer the aim. Was the hypothesis right? What would you change?",
      320,
    ],
  ];
  const out: CanvasElement[] = [
    text(0, -90, "Lab report:", 40),
    text(W - 300, -78, "Name and date:", 22, GREY),
  ];
  let y = 0;
  sections.forEach(([title, hint, h], i) => {
    out.push(
      frame(0, y, W, h, title, i + 1),
      text(40, y + 30, title, 30),
      text(40, y + 80, hint, 20, GREY),
    );
    if (title === "Results") {
      // A ruled table: four columns, six rows.
      const tx = 40;
      const ty = y + 130;
      const cw = 240;
      const rh = 56;
      out.push(box(tx, ty, cw * 4, rh * 7, INK));
      for (let c = 1; c < 4; c++)
        out.push(line(tx + c * cw, ty, tx + c * cw, ty + rh * 7));
      for (let r = 1; r < 7; r++)
        out.push(
          line(tx, ty + r * rh, tx + cw * 4, ty + r * rh, r === 1 ? INK : RULE),
        );
      ["Variable", "Trial 1", "Trial 2", "Mean"].forEach((t, c) =>
        out.push(text(tx + 16 + c * cw, ty + 14, t, 20)),
      );
    }
    y += h + 60;
  });
  return page(out);
}

/** A proof: the claim, then statements and reasons in two columns. */
function proof(): DrawingData {
  const W = 1100;
  const rows = 9;
  const rh = 64;
  const top = 330;
  return page([
    frame(0, 0, W, top + rows * rh + 160, "Proof", 1),
    text(40, 36, "Claim:", 30),
    line(40, 96, W - 40, 96),
    text(40, 120, "Given:", 22, GREY),
    text(40, 180, "To show:", 22, GREY),
    text(40, 240, "Method (direct, contradiction, induction, …):", 20, GREY),
    box(40, top, W - 80, rows * rh, INK),
    line(110, top, 110, top + rows * rh),
    line(660, top, 660, top + rows * rh),
    text(56, top + 18, "#", 20),
    text(130, top + 18, "Statement", 20),
    text(680, top + 18, "Reason", 20),
    ...Array.from({ length: rows - 1 }, (_, i) =>
      line(
        40,
        top + (i + 1) * rh,
        W - 40,
        top + (i + 1) * rh,
        i === 0 ? INK : RULE,
      ),
    ),
    ...Array.from({ length: rows - 1 }, (_, i) =>
      text(62, top + (i + 1) * rh + 18, String(i + 1), 20, GREY),
    ),
    text(W - 90, top + rows * rh + 40, "∎", 40),
  ]);
}

/** A week planner: this week's goals, then a to-do board with a column a day. */
function weekPlanner(): DrawingData {
  const colors = [
    "#277c78",
    "#3e7cb1",
    "#8a63b4",
    "#c94736",
    "#d27a2c",
    "#b99a2e",
    "#6b6a72",
  ];
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  // To-do boards hold up to six columns: the weekdays on one, the weekend on another.
  const board = (
    x: number,
    title: string,
    from: number,
    to: number,
    w: number,
  ): CanvasElement =>
    ({
      id: uid(),
      type: "kanban",
      x,
      y: 260,
      w,
      scale: 1,
      title,
      columns: days.slice(from, to).map((d, i) => ({
        id: uid(),
        title: d,
        color: colors[from + i],
        cards: d === "Mon" ? [{ id: uid(), text: "Plan the week" }] : [],
      })),
    }) as CanvasElement;
  return page([
    frame(0, 0, 2140, 900, "This week", 1),
    text(40, 36, "Week of:", 34),
    text(40, 110, "Goals this week", 22, GREY),
    line(40, 200, 1300, 200),
    text(1400, 110, "Exams and deadlines", 22, GREY),
    line(1400, 200, 2100, 200),
    board(40, "Weekdays", 0, 5, 1500),
    board(1580, "Weekend", 5, 7, 520),
  ]);
}

/** A problem set: a frame per problem, each with the same parts. */
function problemSet(): DrawingData {
  const W = 1100;
  const H = 760;
  const out: CanvasElement[] = [
    text(0, -100, "Problem set:", 40),
    text(W - 320, -88, "Name, class, due:", 22, GREY),
  ];
  for (let i = 0; i < 5; i++) {
    const y = i * (H + 60);
    out.push(
      frame(0, y, W, H, `Problem ${i + 1}`, i + 1),
      text(40, y + 30, `Problem ${i + 1}`, 30),
      text(40, y + 84, "The question", 20, GREY),
      line(40, y + 170, W - 40, y + 170),
      text(40, y + 190, "Working", 20, GREY),
      box(40, y + H - 120, 420, 80, INK),
      text(56, y + H - 104, "Answer:", 22),
    );
  }
  return page(out);
}

export const TEMPLATES: readonly Template[] = [
  {
    id: "blank",
    title: "Blank",
    blurb: "An empty board.",
    build: () => page([]),
  },
  {
    id: "cornell",
    title: "Cornell notes",
    blurb: "Cues, notes and a summary: notes you can quiz yourself from.",
    build: cornell,
  },
  {
    id: "problem-set",
    title: "Problem set",
    blurb: "Five problems, each with room to work and a boxed answer.",
    build: problemSet,
  },
  {
    id: "proof",
    title: "Proof",
    blurb: "Claim, given, to show, then statements and reasons.",
    build: proof,
  },
  {
    id: "lab-report",
    title: "Lab report",
    blurb: "Aim to conclusion, with a results table ready to fill.",
    build: labReport,
  },
  {
    id: "week-planner",
    title: "Week planner",
    blurb: "This week's goals and a to-do column for every day.",
    build: weekPlanner,
  },
];

export const templateById = (
  id: string | null | undefined,
): Template | undefined => TEMPLATES.find((t) => t.id === id);
