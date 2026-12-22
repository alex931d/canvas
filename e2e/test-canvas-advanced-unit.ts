// Unit checks for paint fill (flooding and tracing), the mirror pen's copies,
// smart guides, aligning and spacing, and the board map's outline.
//   npx tsx e2e/test-canvas-advanced-unit.ts
import { alignOffsets, distributeOffsets, snapBox } from "../src/lib/canvas/align";
import { dilate, fillArea, flood, ringsToWorld, simplifyRing, traceRings } from "../src/lib/canvas/fill";
import { insideRings } from "../src/lib/canvas/geometry";
import { mirrorCopies, symmetryAxes } from "../src/lib/canvas/symmetry";
import { boardOutline } from "../src/components/editor/board/board-map";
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
const near = (a: number, b: number, tol = 0.11) => Math.abs(a - b) <= tol;

// ---------------------------------------------------------------- fill

/** A w×h picture with a square outline (walls) from (a, a) to (b, b), `t` thick. */
function box(w: number, h: number, a: number, b: number, t = 1, gapAt = -1, gapLen = 0): Uint8Array {
  const m = new Uint8Array(w * h);
  for (let y = a; y <= b; y++)
    for (let x = a; x <= b; x++) {
      const edge = x < a + t || x > b - t || y < a + t || y > b - t;
      const inGap = gapAt >= 0 && y < a + t && x >= gapAt && x < gapAt + gapLen;
      if (edge && !inGap) m[y * w + x] = 1;
    }
  return m;
}

const W = 60;
const closed = box(W, W, 10, 40, 2);
const inside = flood(closed, W, W, 25, 25);
check("flooding inside a closed square fills it", !!inside && inside[25 * W + 25] === 1 && inside[5 * W + 5] === 0);
check("flooding stops at the walls", !!inside && inside[10 * W + 10] === 0 && inside[11 * W + 25] === 0);
check("flooding outside the square reaches the edge: not closed", flood(closed, W, W, 5, 5) === null);
check("flooding from a wall gives nothing", flood(closed, W, W, 10, 10) === null);
const count = (m: Uint8Array) => m.reduce((s, v) => s + v, 0);
check("the inside of a 31-pixel box with 2-pixel walls is 27×27", !!inside && count(inside) === 27 * 27, `${inside && count(inside)}`);

check("thickening grows walls by a pixel each side", count(dilate(new Uint8Array([0, 0, 0, 0, 1, 0, 0, 0, 0]), 3, 3, 1)) === 5);

const gappy = box(W, W, 10, 40, 2, 24, 3);
check("a 3-pixel gap lets the flood out with no bridging", fillArea(gappy, W, W, 25, 25, 0, 0).ok === false);
const bridged = fillArea(gappy, W, W, 25, 25, 2, 2);
check("bridging 2 pixels each side closes a 3-pixel gap", bridged.ok);

const filled = fillArea(closed, W, W, 25, 25, 2, 2);
check("a closed square fills", filled.ok);
if (filled.ok) {
  check("its outline is one ring", filled.rings.length === 1, `${filled.rings.length}`);
  const r = filled.rings[0];
  // Growing back rounds the corners off a little: 4 corners, each cut by one short side.
  check("a square's ring simplifies to a few points", r.length >= 4 && r.length <= 8, `${r.length}`);
  const xs = r.map((p) => p.x);
  // The inside is pixels 12–38; bridged, the flood stops 2 short each side, and grows back 4: 2 under the ink.
  check("the fill reaches back under the ink", Math.min(...xs) === 10 && Math.max(...xs) === 41, `${Math.min(...xs)}..${Math.max(...xs)}`);
}
check(
  "clicking on the ink itself says so",
  (() => {
    const r = fillArea(closed, W, W, 10.5, 25, 2, 2);
    return !r.ok && r.reason === "wall";
  })(),
);
check(
  "clicking outside a shape says it's open",
  (() => {
    const r = fillArea(closed, W, W, 3, 3, 2, 2);
    return !r.ok && r.reason === "open";
  })(),
);

// A ring (donut): a square inside a square, filled between them, leaves a hole.
const donut = box(80, 80, 5, 70, 2);
const innerWalls = box(80, 80, 30, 45, 2);
for (let i = 0; i < donut.length; i++) donut[i] |= innerWalls[i];
const ring = fillArea(donut, 80, 80, 15, 15, 1, 1);
check(
  "filling between two squares gives an outline and a hole",
  ring.ok && ring.rings.length === 2,
  ring.ok ? `${ring.rings.length}` : ring.reason,
);
if (ring.ok) {
  const world = ringsToWorld(ring.rings, { x: 100, y: 200, w: 40, h: 40 }, 2);
  check("rings become world points, with where the second starts", world.rings.length === 2 && world.rings[0] === 0 && world.rings[1] > 0);
  check(
    "world points are offset and scaled",
    world.points.every((v, i) => (i % 2 ? v >= 200 && v <= 240 : v >= 100 && v <= 140)),
  );
  const holeStarts = world.rings.slice(1);
  check("inside the fill counts as inside", insideRings(world.points, holeStarts, { x: 100 + 15 / 2, y: 200 + 15 / 2 }));
  check("inside the hole counts as outside", !insideRings(world.points, holeStarts, { x: 100 + 38 / 2, y: 200 + 38 / 2 }));
  check("outside it all is outside", !insideRings(world.points, holeStarts, { x: 90, y: 190 }));
}

// Tracing one pixel gives its four corners; simplifying a straight run keeps its ends.
const one = new Uint8Array(9);
one[4] = 1;
const px = traceRings(one, 3, 3);
check("one pixel traces to a 4-corner ring", px.length === 1 && px[0].length === 4);
const line = Array.from({ length: 20 }, (_, i) => ({ x: i, y: 0 })).concat(Array.from({ length: 20 }, (_, i) => ({ x: 19 - i, y: 1 })));
check("a long thin ring simplifies to a few points", simplifyRing(line, 0.75).length <= 4, `${simplifyRing(line, 0.75).length}`);

// ---------------------------------------------------------------- mirror

const stroke = [10, 0, 20, 5];
const c = { x: 0, y: 0 };
check("off: no copies", mirrorCopies(stroke, "off", c).length === 0);
const lr = mirrorCopies(stroke, "x", c);
check(
  "left and right: one copy flipped across the upright line",
  lr.length === 1 && lr[0][0] === -10 && lr[0][1] === 0 && lr[0][2] === -20 && lr[0][3] === 5,
);
const tb = mirrorCopies(stroke, "y", { x: 0, y: 10 });
check("top and bottom: flipped across the level line through the centre", tb[0][1] === 20 && tb[0][3] === 15);
check("four ways: three copies", mirrorCopies(stroke, "xy", c).length === 3);
const r6 = mirrorCopies([10, 0], "r6", c);
check("round 6: five copies", r6.length === 5);
check("round 6: the first copy is turned 60°", near(r6[0][0], 5) && near(r6[0][1], 8.7), r6[0].join(","));
check("round 8: seven copies, the fourth turned half way round", mirrorCopies([10, 0], "r8", c)[3][0] === -10);
check("axes: four ways shows two lines, round 8 four", symmetryAxes("xy").length === 2 && symmetryAxes("r8").length === 4);

// ---------------------------------------------------------------- smart guides

const others = [
  { x: 0, y: 0, w: 100, h: 50 },
  { x: 300, y: 200, w: 60, h: 60 },
];
const s1 = snapBox({ x: 3, y: 120, w: 40, h: 40 }, others, 6);
check("a box near another's left edge snaps to it", s1.dx === -3 && s1.lines.some((l) => l.axis === "x" && l.at === 0));
check(
  "the guide runs from the other box down past this one",
  s1.lines.some((l) => l.axis === "x" && l.from === 0 && l.to === 160),
);
const s2 = snapBox({ x: 500, y: 207, w: 40, h: 40 }, others, 6);
check("middles line up across", s2.dy === 3 && s2.lines.some((l) => l.axis === "y" && l.at === 230), `${s2.dy}`);
const s3 = snapBox({ x: 500, y: 500, w: 40, h: 40 }, others, 6);
check("far from everything: no snap", s3.dx === 0 && s3.dy === 0 && s3.lines.length === 0);
// Equal gaps: two boxes in a row 40 apart; a third dragged near 40 past the second.
const row = [
  { x: 0, y: 0, w: 50, h: 50 },
  { x: 90, y: 0, w: 50, h: 50 },
];
const s4 = snapBox({ x: 183, y: 10, w: 30, h: 30 }, row, 6);
check("an even gap after a row snaps (dx −3)", s4.dx === -3 && s4.gaps.length === 1 && s4.gaps[0].spans.length === 2, `${s4.dx}`);
check(
  "the two gaps marked are both 40",
  s4.gaps[0]?.spans.every((sp) => sp.to - sp.from === 40),
);

// ---------------------------------------------------------------- align and spread

const boxes = [
  { x: 10, y: 0, w: 20, h: 10 },
  { x: 50, y: 30, w: 40, h: 20 },
  { x: 0, y: 70, w: 10, h: 10 },
];
const left = alignOffsets(boxes, "left");
check(
  "align left: everything to the left-most edge",
  left.every((o, i) => boxes[i].x + o.dx === 0 && o.dy === 0),
);
const right = alignOffsets(boxes, "right");
check(
  "align right: to the right-most edge",
  right.every((o, i) => boxes[i].x + boxes[i].w + o.dx === 90),
);
const mid = alignOffsets(boxes, "middle");
check(
  "align middles: one shared middle",
  mid.every((o, i) => boxes[i].y + boxes[i].h / 2 + o.dy === 40),
);
check("align with one thing does nothing", alignOffsets([boxes[0]], "left")[0].dx === 0);
const spread = distributeOffsets(
  [
    { x: 0, y: 0, w: 10, h: 10 },
    { x: 15, y: 0, w: 20, h: 10 },
    { x: 100, y: 0, w: 10, h: 10 },
  ],
  "x",
);
// 110 across, boxes 40 wide: two gaps of 35. The middle one starts at 10 + 35 = 45.
check(
  "space evenly: the ends stay, the middle moves to even gaps",
  spread[0].dx === 0 && spread[2].dx === 0 && spread[1].dx === 30,
  `${spread[1].dx}`,
);
check(
  "space evenly needs three",
  distributeOffsets(boxes.slice(0, 2), "y").every((o) => o.dx === 0 && o.dy === 0),
);

// ---------------------------------------------------------------- outline

const els = [
  { id: "f2", type: "frame", x: 0, y: 500, w: 100, h: 100, title: "Second", order: 2 },
  { id: "t1", type: "text", x: 300, y: 10, text: "Forces\nmore", fontSize: 60, font: "hand", color: "#000" },
  { id: "f1", type: "frame", x: 0, y: 0, w: 100, h: 100, title: "First", order: 1 },
  { id: "t2", type: "text", x: 0, y: 900, text: "small note", fontSize: 24, font: "hand", color: "#000" },
  { id: "t3", type: "text", x: 100, y: 12, text: "Energy", fontSize: 72, font: "sans", color: "#000" },
] as unknown as CanvasElement[];
const outline = boardOutline(els);
check(
  "the outline lists frames in slide order, then big headings",
  outline.map((o) => o.id).join(",") === "f1,f2,t3,t1",
  outline.map((o) => o.id).join(","),
);
check("a heading is named by its first line", outline.find((o) => o.id === "t1")?.label === "Forces");
check("small text isn't a heading", !outline.some((o) => o.id === "t2"));

console.log(`canvas advanced: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
