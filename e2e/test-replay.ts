// Unit checks for replaying how something was written
// (src/lib/canvas/replay.ts): the order and pace, strokes drawn bit by bit,
// long pauses shortened, and the lines of writing Check math numbers.
//   npx tsx e2e/test-replay.ts
import {
  buildTimeline,
  lineStart,
  sceneAt,
  stepAt,
  writingLines,
} from "../src/lib/canvas/replay";
import type { CanvasElement } from "../src/lib/canvas/schema";

let passed = 0;
let failed = 0;
function check(label: string, cond: boolean, extra = "") {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL  ${label}${extra ? `  (${extra})` : ""}`);
  }
}

const stroke = (
  id: string,
  y: number,
  ts?: number,
  dur?: number,
  x = 0,
): CanvasElement =>
  ({
    id,
    type: "stroke",
    color: "#000000",
    size: 3,
    points: [x, y, x + 40, y + 10, x + 80, y],
    ...(ts ? { ts, dur } : {}),
  }) as CanvasElement;
const T = 1_800_000_000_000;
const els: CanvasElement[] = [
  {
    id: "f",
    type: "frame",
    x: -10,
    y: -10,
    w: 500,
    h: 400,
    title: "Q1",
    order: 1,
  } as CanvasElement,
  stroke("a", 0, T, 600),
  stroke("b", 0, T + 700, 400, 100),
  // A minute later: the pause is shortened.
  stroke("c", 60, T + 61_100, 1000),
  {
    id: "t",
    type: "text",
    x: 0,
    y: 120,
    text: "x = 4",
    color: "#000000",
    fontSize: 20,
    font: "sans",
  } as CanvasElement,
];
const tl = buildTimeline(els);
check(
  "one step per written thing, frames aren't steps",
  tl.steps.length === 4 && !tl.byId.has("f"),
);
check(
  "a stroke takes as long as it did",
  tl.steps[0].end - tl.steps[0].start === 600 &&
    tl.steps[1].end - tl.steps[1].start === 400,
);
check("a short real pause stays", tl.steps[1].start - tl.steps[0].end === 100);
check("a long pause is shortened", tl.steps[2].start - tl.steps[1].end === 900);
check(
  "typed text appears in turn",
  !tl.steps[3].draws && tl.steps[3].start > tl.steps[2].end,
);
check("the total is the end of the last", tl.total === tl.steps[3].end);

check(
  "before anything, only the frame",
  sceneAt(els, tl, 0)
    .map((e) => e.id)
    .join() === "f",
);
const mid = sceneAt(els, tl, 300);
const a = mid.find((e) => e.id === "a");
check(
  "halfway through a stroke, part of it",
  !!a && a.type === "stroke" && a.points.length === 4,
  JSON.stringify(a),
);
check(
  "everything at the end",
  sceneAt(els, tl, tl.total).length === els.length,
);
check(
  "the step being written",
  stepAt(tl, 300) === 0 &&
    stepAt(tl, tl.steps[2].start + 1) === 2 &&
    stepAt(tl, -1) === -1,
);

const untimed = buildTimeline([stroke("x", 0), stroke("y", 50)]);
check(
  "old strokes without timing still replay, evenly",
  untimed.steps.length === 2 &&
    untimed.steps[1].start - untimed.steps[0].end === 180,
);

const lines = writingLines(els);
check(
  "three lines of writing, top to bottom",
  lines.length === 3 &&
    lines[0].ids.sort().join() === "a,b" &&
    lines[1].ids.join() === "c" &&
    lines[2].ids.join() === "t",
  JSON.stringify(lines.map((l) => l.ids)),
);
check(
  "a line starts where its first stroke does",
  lineStart(tl, lines[1]) === tl.steps[2].start,
);

console.log(`replay: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
