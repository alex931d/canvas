import type { CanvasElement, DrawingData } from "./schema";
import { CATEGORY_LABELS, ELEMENTS, formatWeight, type ElementCategory } from "@/lib/chem/elements";
import { CATEGORY_COLORS, tablePosition } from "@/lib/chem/table";

/*
 * Templates for a new board: the page laid out, with frames (so each part
 * can be presented, exported as a PDF page or studied on its own), headings
 * and ruled boxes, all ordinary elements that can be moved and edited.
 */

export type TemplateId =
  | "blank"
  | "cornell"
  | "lab-report"
  | "proof"
  | "week-planner"
  | "problem-set"
  | "axes"
  | "unit-circle"
  | "periodic-table";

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
  paper?: "graph",
): CanvasElement =>
  ({ id: uid(), type: "frame", x, y, w, h, title, order, ...(paper ? { paper } : {}) }) as CanvasElement;
const arrow = (x1: number, y1: number, x2: number, y2: number, color = INK): CanvasElement =>
  ({ id: uid(), type: "line", x1, y1, x2, y2, color, size: 2.5, arrow: true }) as CanvasElement;
const dot = (x: number, y: number, r: number, color = INK): CanvasElement =>
  ({ id: uid(), type: "ellipse", x: x - r, y: y - r, w: r * 2, h: r * 2, color, size: 1, fill: color }) as CanvasElement;
/** Roughly how wide a line of the sans font is: for placing labels by their right edge or middle. */
const width = (t: string, fontSize: number) => Math.max(...t.split("\n").map((l) => l.length)) * fontSize * 0.55;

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
    ["Equipment and method", "List what you used, then number the steps. Draw the setup in the box: science stencils (X) have the glassware.", 620],
    ["Risks and safety", "What could go wrong, and what you did to stay safe.", 240],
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
    if (title === "Equipment and method") {
      // Room for a diagram of the setup on the right.
      out.push(box(W - 460, y + 130, 420, 440, RULE), text(W - 440, y + 146, "Diagram of the setup", 18, GREY));
    }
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

/**
 * Coordinate axes: a frame on graph paper, its axes crossing in the middle
 * (5 units each way). Lines, shapes and dots drawn in it snap to the
 * squares and show their coordinates (src/lib/canvas/grid-snap.ts).
 */
function axes(): DrawingData {
  const S = 1200; // 10 units of 5 squares of 24
  return page([
    text(-S / 2, -S / 2 - 150, "Coordinate axes", 40),
    text(-S / 2, -S / 2 - 96, "Lines and shapes snap to the squares and show their coordinates. Hold Alt to draw freely.", 20, GREY),
    frame(-S / 2, -S / 2, S, S, "Coordinate axes", 1, "graph"),
    text(S / 2 - 34, 14, "x", 26, INK, "hand"),
    text(12, -S / 2 + 6, "y", 26, INK, "hand"),
  ]);
}

/** The unit circle: the special angles in degrees and radians, with their coordinates. */
function unitCircle(): DrawingData {
  const R = 360;
  const out: CanvasElement[] = [
    text(-580, -670, "The unit circle", 40),
    text(-580, -616, "Each point is (cos θ, sin θ). tan θ = sin θ ÷ cos θ.", 20, GREY),
    frame(-580, -520, 1160, 1080, "Unit circle", 1),
    arrow(-470, 0, 480, 0),
    arrow(0, 470, 0, -480),
    text(470, 10, "x", 24, INK, "hand"),
    text(12, -500, "y", 24, INK, "hand"),
    {
      id: uid(),
      type: "ellipse",
      x: -R,
      y: -R,
      w: 2 * R,
      h: 2 * R,
      color: INK,
      size: 2.5,
      fill: null,
    } as CanvasElement,
  ];
  // [degrees, radians, cos, sin] for the sixteen special angles.
  const r3 = "√3/2";
  const r2 = "√2/2";
  const angles: [number, string, string, string][] = [
    [0, "0", "1", "0"],
    [30, "π/6", r3, "1/2"],
    [45, "π/4", r2, r2],
    [60, "π/3", "1/2", r3],
    [90, "π/2", "0", "1"],
    [120, "2π/3", "−1/2", r3],
    [135, "3π/4", `−${r2}`, r2],
    [150, "5π/6", `−${r3}`, "1/2"],
    [180, "π", "−1", "0"],
    [210, "7π/6", `−${r3}`, "−1/2"],
    [225, "5π/4", `−${r2}`, `−${r2}`],
    [240, "4π/3", "−1/2", `−${r3}`],
    [270, "3π/2", "0", "−1"],
    [300, "5π/3", "1/2", `−${r3}`],
    [315, "7π/4", r2, `−${r2}`],
    [330, "11π/6", r3, "−1/2"],
  ];
  for (const [deg, rad, cos, sin] of angles) {
    const a = (deg * Math.PI) / 180;
    const px = Math.round(Math.cos(a) * R * 10) / 10;
    const py = Math.round(-Math.sin(a) * R * 10) / 10;
    if (deg % 90) out.push(line(0, 0, px, py));
    out.push(dot(px, py, 6));
    // The label sits outside the circle, on the side the point is on.
    const label = `(${cos}, ${sin})\n${deg}°  ${rad}`;
    const fs = 17;
    const w = width(label, fs);
    const h = fs * 1.25 * 2;
    const ox = Math.cos(a) * 22;
    const oy = -Math.sin(a) * 22;
    const lx = Math.abs(Math.cos(a)) < 0.01 ? px - w / 2 + 34 : Math.cos(a) > 0 ? px + ox : px + ox - w;
    const ly = Math.abs(Math.sin(a)) < 0.01 ? py - h - 8 : Math.sin(a) > 0 ? py + oy - h : py + oy;
    out.push(text(Math.round(lx), Math.round(ly), label, fs));
  }
  return page(out);
}

/** The periodic table: every element with its number, symbol, name and atomic weight, coloured by kind. */
function periodicTable(): DrawingData {
  const TW = 76;
  const TH = 88;
  const G = 4;
  const at = (col: number, row: number) => ({ x: (col - 1) * (TW + G), y: (row - 1) * (TH + G) });
  const total = { w: 18 * (TW + G) - G, h: 10 * (TH + G) - G };
  const out: CanvasElement[] = [
    text(-40, -190, "The periodic table", 40),
    text(-40, -136, "Atomic number, symbol, name and standard atomic weight ([ ] for the longest-lived isotope).", 20, GREY),
    frame(-40, -40, total.w + 80, total.h + 200, "Periodic table", 1),
  ];
  const tile = (x: number, y: number, fill: string) => box(x, y, TW, TH, "#8f8b82", fill);
  for (const el of ELEMENTS) {
    const { col, row } = tablePosition(el);
    const { x, y } = at(col, row);
    out.push(
      tile(x, y, CATEGORY_COLORS[el.category]),
      text(x + 6, y + 5, String(el.z), 12),
      text(Math.round(x + TW / 2 - width(el.symbol, 26) / 2), y + 22, el.symbol, 26),
      text(Math.round(x + TW / 2 - width(el.name, 9.5) / 2), y + 54, el.name, 9.5),
      text(Math.round(x + TW / 2 - width(formatWeight(el, 3), 10) / 2), y + 69, formatWeight(el, 3), 10, "#55545a"),
    );
  }
  // Where the lanthanides and actinides go in the main table.
  for (const [row, range, cat] of [
    [6, "57–71", "lanthanide"],
    [7, "89–103", "actinide"],
  ] as const) {
    const { x, y } = at(3, row);
    out.push(tile(x, y, CATEGORY_COLORS[cat]), text(Math.round(x + TW / 2 - width(range, 14) / 2), y + 34, range, 14, "#55545a"));
  }
  // The key, under the table.
  const cats = Object.keys(CATEGORY_LABELS) as ElementCategory[];
  cats.forEach((c, i) => {
    const x = (i % 5) * 290;
    const y = total.h + 40 + Math.floor(i / 5) * 40;
    out.push(box(x, y, 26, 26, "#8f8b82", CATEGORY_COLORS[c]), text(x + 36, y + 2, CATEGORY_LABELS[c], 18));
  });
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
    blurb: "Aim to conclusion: a setup diagram, safety, and a results table to fill.",
    build: labReport,
  },
  {
    id: "axes",
    title: "Coordinate axes",
    blurb: "Graph paper with x and y axes; lines and points snap to it.",
    build: axes,
  },
  {
    id: "unit-circle",
    title: "Unit circle",
    blurb: "The special angles in degrees and radians, with (cos θ, sin θ).",
    build: unitCircle,
  },
  {
    id: "periodic-table",
    title: "Periodic table",
    blurb: "All 118 elements, coloured by kind, to annotate.",
    build: periodicTable,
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
