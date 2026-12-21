// Unit checks for step-through lines, graphs from equations, layers (and
// what viewers get of a change), and what search indexes on a board.
//   npx tsx e2e/test-canvas-extras-unit.ts
import { equationToFn, panGraph, windowFor, zoomGraph } from "../src/lib/canvas/graph-from-math";
import { forAudience, layerOf, mayReceive, withLayer } from "../src/lib/canvas/layers";
import type { CanvasElement } from "../src/lib/canvas/schema";
import { stepLines } from "../src/lib/canvas/steps";
import { opsForViewer, type DocOp } from "../src/lib/collab/ops";
import { inkRegions, regionSvg, typedEntries } from "../src/lib/search/extract";

let passed = 0;
let failed = 0;
function check(label: string, cond: boolean, extra = "") {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL  ${label}${extra ? `  (${extra})` : ""}`);
  }
}

const zig = (id: string, x: number, y: number, w: number, extra: Partial<CanvasElement> = {}): CanvasElement =>
  ({
    id,
    type: "stroke",
    color: "#201f24",
    size: 4,
    points: Array.from({ length: 31 }, (_, i) => [x + (i * w) / 30, y + (i % 2 ? 18 : 0)]).flat(),
    ...extra,
  }) as CanvasElement;

// ------------------------------------------------------------ steps
const lines = stepLines([
  zig("a1", 0, 0, 260),
  zig("a2", 290, 2, 100),
  zig("b1", 0, 80, 320),
  { id: "bar", type: "line", color: "#201f24", size: 3, x1: 0, y1: 110, x2: 300, y2: 110 } as CanvasElement,
  zig("c1", 0, 170, 200),
]);
check(
  "working splits into lines, top to bottom",
  lines.length === 3 && lines[0].ids.sort().join() === "a1,a2" && lines[2].ids.join() === "c1",
  JSON.stringify(lines.map((l) => l.ids)),
);
check("a bar under a line goes with it", lines[1].ids.includes("bar"));
const withDiagram = stepLines([
  zig("x", 0, 0, 200),
  { id: "g", type: "rect", color: "#201f24", size: 2, x: 0, y: 60, w: 300, h: 300 } as CanvasElement,
  zig("y", 0, 400, 200),
]);
check("a diagram much taller than a line is a step of its own", withDiagram.length === 3 && withDiagram[1].ids.join() === "g");
check("nothing selected, no steps", stepLines([]).length === 0);

// ------------------------------------------------------------ graphs from equations
const fn = (s: string, syntax: "plain" | "tex" = "plain") => equationToFn(s, syntax);
check("y = x² − 3", fn("y = x^2 − 3")?.expr === "x^2 - 3" && fn("y = x^2 − 3")?.kind === "y");
check("f(x) = …", fn("f(x) = sin(2x)")?.expr === "sin(2x)");
check("the other way round", fn("x^2 + 1 = y")?.expr === "x^2 + 1");
check("an expression in x", fn("2x + 1")?.kind === "y");
check("a circle is an x-y equation", fn("x^2 + y^2 = 25")?.kind === "xy");
check("polar, from LaTeX", fn("r = 1 + \\cos\\theta", "tex")?.kind === "polar", JSON.stringify(fn("r = 1 + \\cos\\theta", "tex")));
check("a LaTeX fraction", fn("y = \\frac{1}{x}", "tex")?.expr === "((1)/(x))", JSON.stringify(fn("y = \\frac{1}{x}", "tex")));
check("a flat line", fn("y = 3")?.expr === "3");
check("an equation to solve isn't a graph", fn("2x + 3 = 11") === null);
check("words aren't", fn("hello there") === null && fn("") === null);
const win = windowFor([fn("y = x^2 - 3")!]);
check("the window shows a parabola's shape", win.yMin < -3 && win.yMax >= 97 && win.xMin === -10, JSON.stringify(win));
check(
  "a flat line gets some room",
  (() => {
    const w = windowFor([fn("y = 3")!]);
    return w.yMin < 3 && w.yMax > 3;
  })(),
);
const g = { xMin: -10, xMax: 10, yMin: -10, yMax: 10 };
const plot = { x: 0, y: 0, w: 200, h: 200 };
const moved = panGraph(g, plot, 20, -20);
check(
  "dragging right and up shows more to the left and below",
  moved.xMin === -12 && moved.xMax === 8 && moved.yMin === -12 && moved.yMax === 8,
  JSON.stringify(moved),
);
const zoomed = zoomGraph(g, plot, { x: 100, y: 100 }, 2);
check(
  "zooming in about the middle halves the window",
  zoomed.xMin === -5 && zoomed.xMax === 5 && zoomed.yMin === -5 && zoomed.yMax === 5,
  JSON.stringify(zoomed),
);
const corner = zoomGraph(g, plot, { x: 0, y: 0 }, 2);
check("zooming about a corner keeps that corner", corner.xMin === -10 && corner.yMax === 10 && corner.xMax === 0, JSON.stringify(corner));

// ------------------------------------------------------------ layers
const sketch = zig("s", 0, 0, 10);
const answer = withLayer(zig("a", 0, 0, 10), "answers");
const note = withLayer(zig("n", 0, 0, 10), "notes");
check(
  "elements are on the sketch layer unless they say",
  layerOf(sketch) === "sketch" && layerOf(note) === "notes" && !("layer" in withLayer(note, "sketch")),
);
const viewer = { canEdit: false, answersHidden: false };
check(
  "viewers get sketch and answers, never notes",
  forAudience([sketch, answer, note], viewer)
    .map((e) => e.id)
    .join() === "s,a",
);
check(
  "and no answers when they're hidden",
  forAudience([sketch, answer, note], { canEdit: false, answersHidden: true })
    .map((e) => e.id)
    .join() === "s",
);
check(
  "editors get everything",
  forAudience([sketch, answer, note], { canEdit: true, answersHidden: true }).length === 3 &&
    mayReceive(note, { canEdit: true, answersHidden: true }),
);
const ops: DocOp[] = [
  { t: "add", el: note },
  { t: "add", el: sketch },
  { t: "set", el: answer },
  { t: "set", el: withLayer(zig("m", 0, 0, 10), "notes") },
  { t: "del", id: "z" },
];
const seen = opsForViewer(ops, true);
check(
  "a viewer's change: new notes left out, a sketch kept, what moved to a hidden layer deleted, deletions kept",
  JSON.stringify(seen.map((o) => (o.t === "del" ? `del:${o.id}` : `${o.t}:${o.el.id}`))) ===
    JSON.stringify(["add:s", "del:a", "del:m", "del:z"]),
  JSON.stringify(seen.map((o) => (o.t === "del" ? `del:${o.id}` : `${o.t}:${o.el.id}`))),
);
const shown = opsForViewer([{ t: "set", el: withLayer(note, "sketch") }], false);
check("something moved onto a layer they see comes as an add (they don't have it yet)", shown.length === 1 && shown[0].t === "add");

// ------------------------------------------------------------ search
const entries = typedEntries("Biology notes", [
  { id: "t", type: "text", color: "#201f24", x: 0, y: 0, text: "Photosynthesis   happens", fontSize: 20, font: "sans" } as CanvasElement,
  {
    id: "m",
    type: "math",
    syntax: "tex",
    source: "\\frac{1}{2}mv^{2}",
    color: "#201f24",
    x: 0,
    y: 50,
    size: 20,
    w: 60,
    h: 30,
  } as CanvasElement,
  {
    ...({ id: "n", type: "text", color: "#201f24", x: 0, y: 100, text: "secret", fontSize: 20, font: "sans" } as CanvasElement),
    layer: "notes",
  } as CanvasElement,
  zig("ink", 0, 200, 100),
]);
check(
  "the title is indexed",
  entries.some((e) => e.kind === "title" && e.text === "Biology notes"),
);
check(
  "typed text, tidied",
  entries.some((e) => e.kind === "text" && e.text === "Photosynthesis happens" && e.box && e.box.w > 100),
);
check(
  "maths as typed and in plain form",
  entries.some((e) => e.kind === "math" && e.text.includes("\\frac{1}{2}") && e.text.includes("((1)/(2))mv^(2)")),
  JSON.stringify(entries.find((e) => e.kind === "math")),
);
check("each with its layer", entries.find((e) => e.elementId === "n")?.layer === "notes");
check("handwriting isn't typed text", !entries.some((e) => e.elementId === "ink"));
const regions = inkRegions([
  zig("w1", 0, 0, 200),
  zig("w2", 0, 40, 180),
  zig("far", 2000, 0, 200),
  { ...zig("nb", 0, 80, 100), layer: "notes" } as CanvasElement,
]);
check(
  "strokes close together are one patch, far ones another, other layers apart",
  regions.length === 3 &&
    regions.some(
      (r) =>
        r.elements
          .map((e) => e.id)
          .sort()
          .join() === "w1,w2",
    ),
  JSON.stringify(regions.map((r) => r.elements.map((e) => e.id))),
);
const again = inkRegions([zig("w2", 0, 40, 180), zig("w1", 0, 0, 200)]);
check("a patch's hash doesn't depend on order", again[0].hash === regions.find((r) => r.elements.length === 2)!.hash);
check("and changes when the writing does", inkRegions([zig("w1", 0, 0, 200), zig("w2", 0, 40, 181)])[0].hash !== again[0].hash);
check(
  "a dot or two isn't a patch",
  inkRegions([{ id: "d", type: "stroke", color: "#000000", size: 4, points: [0, 0, 1, 1] } as CanvasElement]).length === 0,
);
const svg = regionSvg(inkRegions([{ ...zig("c", 0, 0, 200), color: "#f4f1e8" } as CanvasElement])[0]).svg;
check(
  "a patch draws as an SVG, chalk darkened to read on white",
  svg.startsWith("<svg") && svg.includes("<path") && svg.includes("#333333") && !svg.includes("#f4f1e8"),
);

console.log(`canvas extras: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
