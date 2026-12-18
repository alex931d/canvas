// The set square and compass, snapping to graph paper, and chalkboard ink.
// Run: npx tsx e2e/test-geometry-tools.ts
import {
  compassPencil,
  edgeAt,
  hitGuide,
  NO_GUIDES,
  placeCompass,
  setSquareCorners,
  turnKnob,
  type Compass,
  type SetSquare,
} from "../src/components/editor/board/guides";
import { CHALK_WHITE, CHALKBOARD, boardBackground, chalkColor, chalkElement, luminance } from "../src/lib/canvas/chalk";
import { coordLabel, formatCoord, graphGridAt, GRAPH_UNIT, gridCoords, snapLength, snapToGrid } from "../src/lib/canvas/grid-snap";
import { SQUARE } from "../src/lib/canvas/paper";
import type { CanvasElement, FrameElement } from "../src/lib/canvas/schema";

let failures = 0;
function check(label: string, cond: boolean, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`);
  if (!cond) failures++;
}
const near = (a: number, b: number, t = 1e-6) => Math.abs(a - b) <= t;

// ---------------------------------------------------------------- set square
const sq: SetSquare = { x: 100, y: 300, angle: 0, size: 300, shape: "45" };
const gs = { ...NO_GUIDES, setSquare: sq };
{
  const { b, c } = setSquareCorners(sq);
  check("a 45° set square has equal short sides", b.x === 300 && near(-c.y, 300));
  const s60 = setSquareCorners({ ...sq, shape: "30-60" });
  check("a 30°–60° one has sides in the ratio √3 : 1", near(s60.b.x / -s60.c.y, Math.sqrt(3)));
}
check("its body is picked up", hitGuide(gs, { x: 150, y: 250 }, 1)?.part === "body");
check("outside its long side isn't", hitGuide(gs, { x: 330, y: 50 }, 1) === null);
check("its knob turns it", hitGuide(gs, turnKnob("setSquare", sq, 1), 1)?.part === "turn");
{
  // Along the bottom side: every point lands on y = 300, between its ends.
  const e = edgeAt(gs, { x: 200, y: 306 }, 1);
  const q = e?.project({ x: 250, y: 330 });
  check("a pen at its bottom edge runs along it", e?.of === "setSquare" && !!q && near(q.y, 300) && near(q.x, 250));
  const end = e?.project({ x: 900, y: 290 });
  check("and stops at its corner", !!end && near(end.x, 400));
  // Along the upright side.
  const up = edgeAt(gs, { x: 95, y: 150 }, 1)?.project({ x: 140, y: 120 });
  check("a pen at its upright edge draws a perpendicular", !!up && near(up.x, 100) && near(up.y, 120));
  // Along the long side: points stay on the 45° line.
  const hyp = edgeAt(gs, { x: 255, y: 150 }, 1)?.project({ x: 300, y: 120 });
  check("its long side draws at 45°", !!hyp && near(hyp.x - 100, 300 - (300 - hyp.y), 1e-6));
}
{
  // Turned a quarter: its bottom side is upright.
  const turned = { ...NO_GUIDES, setSquare: { ...sq, angle: Math.PI / 2 } };
  const q = edgeAt(turned, { x: 106, y: 400 }, 1)?.project({ x: 130, y: 450 });
  check("turned, its edges turn too", !!q && near(q.x, 100) && near(q.y, 450));
}

// ---------------------------------------------------------------- compass
const cp: Compass = { x: 0, y: 0, angle: 0, r: 120 };
const gc = { ...NO_GUIDES, compass: cp };
check("the pencil is r from the needle", near(compassPencil(cp).x, 120) && near(compassPencil({ ...cp, angle: Math.PI / 2 }).y, 120));
check("its needle moves it", hitGuide(gc, { x: 3, y: -2 }, 1)?.part === "body");
check("its knob sets the radius", hitGuide(gc, turnKnob("compass", cp, 1), 1)?.part === "radius");
{
  const e = edgeAt(gc, { x: 0, y: 125 }, 1);
  const pts = [
    { x: 300, y: 10 },
    { x: -5, y: -400 },
    { x: -80, y: 80 },
  ].map((w) => e!.project(w));
  check("a pen on its circle draws round the needle", e?.of === "compass" && pts.every((q) => near(Math.hypot(q.x, q.y), 120)));
  check("far from the circle it doesn't", edgeAt(gc, { x: 0, y: 60 }, 1) === null);
}
check(
  "a new compass is a sensible size on screen",
  (() => {
    const a = placeCompass({ x: 0, y: 0 }, 1).r;
    const b = placeCompass({ x: 0, y: 0 }, 0.1).r * 0.1;
    return a === 120 && b >= 60 && b <= 400;
  })(),
);

// ---------------------------------------------------------------- snapping to graph paper
const frame = { id: "f", type: "frame", title: "Axes", order: 1, x: 1000, y: 1000, w: 480, h: 480, paper: "graph" } as FrameElement;
const lined = { ...frame, id: "g", x: 2000, paper: "lined" } as FrameElement;
check("no graph paper, no grid", graphGridAt({ x: 5, y: 5 }, "dots", []) === null);
check("the board's graph paper has its axes at 0, 0", graphGridAt({ x: 5, y: 5 }, "graph", [])?.origin.x === 0);
{
  const g = graphGridAt({ x: 1100, y: 1100 }, "dots", [frame]);
  check("a graph-paper frame has its axes in its middle", g?.origin.x === 1240 && g?.origin.y === 1240);
  check("a frame with other paper hides the board's graph paper", graphGridAt({ x: 2100, y: 1100 }, "graph", [frame, lined]) === null);
}
{
  const g = graphGridAt({ x: 0, y: 0 }, "graph", [])!;
  const s = snapToGrid({ x: 37, y: -13 }, g);
  check("points snap to the nearest corner of the squares", s.x === SQUARE * 2 && s.y === -SQUARE, `${s.x}, ${s.y}`);
  const c = gridCoords({ x: GRAPH_UNIT * 2, y: -GRAPH_UNIT * 1.4 }, g);
  check("coordinates are in the paper's units, y up", near(c.x, 2) && near(c.y, 1.4), `${c.x}, ${c.y}`);
  check(
    "labels read like a maths book",
    coordLabel({ x: -GRAPH_UNIT, y: GRAPH_UNIT * 0.6 }, g) === "(−1, −0.6)",
    coordLabel({ x: -GRAPH_UNIT, y: GRAPH_UNIT * 0.6 }, g),
  );
  check("whole numbers have no decimals", formatCoord(3) === "3" && formatCoord(-0.2) === "−0.2" && formatCoord(0) === "0");
  check("a radius snaps to whole squares", snapLength(50) === 48 && snapLength(5) === SQUARE);
}

// ---------------------------------------------------------------- chalkboard
check(
  "chalkboard paper is slate",
  boardBackground("#ffffff", "chalkboard") === CHALKBOARD && boardBackground("#ffffff", "graph") === "#ffffff",
);
check("black ink is chalk white", chalkColor("#201f24") === CHALK_WHITE);
check(
  "coloured ink is lightened, keeping its hue",
  (() => {
    const blue = chalkColor("#2f5fb3");
    return luminance(blue) > luminance("#2f5fb3") && parseInt(blue.slice(5, 7), 16) > parseInt(blue.slice(1, 3), 16);
  })(),
);
check("light ink stays as it is", chalkColor("#f6e39b") === "#f6e39b");
{
  const stroke = { id: "s", type: "stroke", color: "#201f24", size: 3, points: [0, 0, 1, 1] } as CanvasElement;
  const shown = chalkElement(stroke) as { color: string };
  check("the drawing itself isn't changed", (stroke as { color: string }).color === "#201f24" && shown.color === CHALK_WHITE);
  check("it's worked out once per element", chalkElement(stroke) === chalkElement(stroke));
  const rect = { id: "r", type: "rect", color: "#201f24", size: 2, fill: "#fff3c4", x: 0, y: 0, w: 10, h: 10 } as CanvasElement;
  check("a light fill becomes a faint wash", /^rgba\(255, 243, 196, 0\.22\)$/.test((chalkElement(rect) as { fill: string }).fill));
  const img = { id: "i", type: "image", assetId: "a", x: 0, y: 0, w: 1, h: 1 } as unknown as CanvasElement;
  check("pictures keep their own colours", chalkElement(img) === img);
}

console.log(`\ngeometry tools: ${failures ? `${failures} failed` : "all passed"}`);
process.exit(failures ? 1 : 0);
