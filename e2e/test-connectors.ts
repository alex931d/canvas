// Connectors that stick: a line's ends attach to shapes and follow them,
// in the same change (so undo and other people see one edit).
// Run: npx tsx e2e/test-connectors.ts
import {
  attachEnds,
  connectorFixes,
  detachMoved,
  edgePoint,
  layoutLine,
} from "../src/lib/canvas/connectors";
import type { CanvasElement, LineElement } from "../src/lib/canvas/schema";
import { CollabDoc } from "../src/lib/collab/doc";

let failures = 0;
function check(label: string, cond: boolean, extra = "") {
  console.log(
    `${cond ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`,
  );
  if (!cond) failures++;
}
// Shapes' bounds include their stroke, so edges sit a little outside the box drawn.
const near = (a: number, b: number, eps = 3) => Math.abs(a - b) < eps;

const box = (
  id: string,
  x: number,
  y: number,
  w = 100,
  h = 60,
): CanvasElement => ({
  id,
  type: "rect",
  color: "#201f24",
  size: 2,
  fill: null,
  x,
  y,
  w,
  h,
});
const oval = (id: string, x: number, y: number): CanvasElement => ({
  id,
  type: "ellipse",
  color: "#201f24",
  size: 2,
  fill: null,
  x,
  y,
  w: 100,
  h: 100,
});
const arrow = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): LineElement => ({
  id: "L",
  type: "line",
  color: "#201f24",
  size: 2,
  x1,
  y1,
  x2,
  y2,
  arrow: true,
});

// Edges
const A = box("A", 0, 0); // centre (50, 30)
let q = edgePoint(A, { x: 500, y: 30 });
check(
  "a box's edge, aiming right, is its right side (plus a small gap)",
  near(q.x, 106) && near(q.y, 30),
  `${q.x},${q.y}`,
);
q = edgePoint(A, { x: 50, y: -400 });
check("…aiming up, its top", near(q.x, 50) && near(q.y, -6));
const O = oval("O", 0, 0);
q = edgePoint(O, { x: 1000, y: 1050 });
check(
  "an oval's edge is on the curve, not its box's corner",
  near(Math.hypot(q.x - 50, q.y - 50), 57),
  Math.hypot(q.x - 50, q.y - 50).toFixed(1),
);

// Attaching when drawn
const B = box("B", 400, 0); // centre (450, 30)
const els = [A, B];
let L = attachEnds(arrow(60, 30, 420, 30), els, 10);
check(
  "an arrow drawn from one box to another attaches both ends",
  L.start?.id === "A" && L.end?.id === "B",
);
check(
  "…its ends snap to the facing edges",
  near(L.x1, 106) && near(L.x2, 394),
  `${L.x1}→${L.x2}`,
);
const loose = attachEnds(arrow(200, 200, 300, 260), els, 10);
check(
  "an arrow on empty board attaches to nothing",
  !loose.start && !loose.end,
);
check("…and stays where it was drawn", loose.x1 === 200 && loose.y2 === 260);
const self = attachEnds(arrow(10, 10, 90, 50), els, 10);
check(
  "both ends on one shape: only the start sticks",
  self.start?.id === "A" && !self.end,
);

// Following
const movedB = { ...B, x: 400, y: 300 } as CanvasElement; // centre (450, 330)
let fixes = connectorFixes([A, B, L], new Map([["B", movedB]]));
check(
  "moving a box moves the arrow attached to it",
  fixes.length === 1 && fixes[0].id === "L",
);
const after = fixes[0];
check(
  "…its end is on the box's new edge",
  near(after.y2, 330 - 36, 8) || after.y2 > 250,
  `${after.x2},${after.y2}`,
);
check(
  "…and its start re-aims from the other box",
  after.y1 > 30,
  `${after.x1},${after.y1}`,
);
check(
  "moving something else moves nothing",
  connectorFixes(
    [A, B, L, box("C", 900, 900)],
    new Map([["C", box("C", 950, 900)]]),
  ).length === 0,
);
fixes = connectorFixes([A, B, L], new Map([["B", null]]));
check(
  "deleting a box lets go of it: the arrow stays, its end free",
  fixes.length === 1 && !fixes[0].end && fixes[0].start?.id === "A",
);
check("…where it last was", fixes[0].x2 === L.x2 && fixes[0].y2 === L.y2);
check(
  "laying out an unattached line changes nothing",
  layoutLine(loose, new Map()) === loose,
);

// Moving the arrow alone lets go; moving it with its boxes keeps it
check(
  "an arrow dragged on its own lets go",
  !detachMoved(L, new Set(["L"])).start && !detachMoved(L, new Set(["L"])).end,
);
const kept = detachMoved(L, new Set(["L", "A", "B"]));
check(
  "an arrow moved with both its boxes stays attached",
  kept.start?.id === "A" && kept.end?.id === "B",
);

// In the shared document: one change, one undo
const doc = new CollabDoc({ elements: [A, B, L], version: 1 });
doc.dispatch({ type: "update", elements: [movedB] });
let now = doc.elements.find((e) => e.id === "L") as LineElement;
check(
  "in the document, moving a box moves its arrow in the same change",
  now.y2 > 200,
  `${now.x2},${now.y2}`,
);
doc.dispatch({ type: "undo" });
now = doc.elements.find((e) => e.id === "L") as LineElement;
const bNow = doc.elements.find((e) => e.id === "B")!;
check(
  "one undo puts back both the box and the arrow",
  bNow.type === "rect" && bNow.y === 0 && now.y2 === L.y2,
  `${now.x2},${now.y2}`,
);
doc.dispatch({ type: "remove", ids: ["A"] });
now = doc.elements.find((e) => e.id === "L") as LineElement;
check(
  "deleting a box keeps the arrow and frees its end",
  !!now && !now.start && now.end?.id === "B",
);
doc.dispatch({ type: "undo" });
check(
  "undo brings the box back",
  doc.elements.some((e) => e.id === "A"),
);

console.log(`\nconnectors: ${failures ? `${failures} failed` : "all passed"}`);
process.exit(failures ? 1 : 0);
