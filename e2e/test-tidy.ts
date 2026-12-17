// Tidy up: rows, columns and grids line up with even gaps, handwriting
// stays in one piece, stuck connectors are left to follow.
// Run: npx tsx e2e/test-tidy.ts
import { elementBounds } from "../src/lib/canvas/geometry";
import type { CanvasElement } from "../src/lib/canvas/schema";
import { MIN_GAP, tidy } from "../src/lib/canvas/tidy";

let failures = 0;
function check(label: string, cond: boolean, extra = "") {
  console.log(
    `${cond ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`,
  );
  if (!cond) failures++;
}
const box = (
  id: string,
  x: number,
  y: number,
  w = 100,
  h = 60,
): CanvasElement =>
  ({
    id,
    type: "rect",
    color: "#000",
    size: 2,
    fill: null,
    x,
    y,
    w,
    h,
  }) as CanvasElement;
const stroke = (id: string, x: number, y: number): CanvasElement =>
  ({
    id,
    type: "stroke",
    tool: "pen",
    color: "#000",
    size: 3,
    points: [x, y, x + 20, y + 10, x + 30, y],
  }) as unknown as CanvasElement;

function apply(els: CanvasElement[]) {
  const plan = tidy(els, elementBounds);
  const after = new Map(
    els.map((el) => {
      const m = plan?.moves.get(el.id);
      const b = elementBounds(el);
      return [el.id, m ? { ...b, x: b.x + m.dx, y: b.y + m.dy } : b];
    }),
  );
  return { plan, after };
}
const near = (a: number, b: number, t = 0.6) => Math.abs(a - b) <= t;

{
  const { plan, after } = apply([
    box("a", 0, 10),
    box("b", 130, -8),
    box("c", 400, 4),
  ]);
  check("a rough row is a row", plan?.layout === "row", plan?.layout);
  const [a, b, c] = ["a", "b", "c"].map((k) => after.get(k)!);
  check(
    "row middles line up",
    near(a.y + a.h / 2, b.y + b.h / 2) && near(b.y + b.h / 2, c.y + c.h / 2),
  );
  const g1 = b.x - (a.x + a.w),
    g2 = c.x - (b.x + b.w);
  check("row gaps are equal", near(g1, g2), `${g1} ${g2}`);
  check(
    "the row keeps its left end",
    near(a.x, elementBounds(box("a", 0, 10)).x),
  );
}
{
  const { plan, after } = apply([
    box("a", 5, 0),
    box("b", -10, 90),
    box("c", 12, 300),
  ]);
  check("a rough column is a column", plan?.layout === "column", plan?.layout);
  const [a, b, c] = ["a", "b", "c"].map((k) => after.get(k)!);
  check("column left edges line up", near(a.x, b.x) && near(b.x, c.x));
  check("column gaps are equal", near(b.y - (a.y + a.h), c.y - (b.y + b.h)));
}
{
  const { after } = apply([box("a", 0, 0), box("b", 110, 0), box("c", 240, 5)]);
  const [a, b] = ["a", "b"].map((k) => after.get(k)!);
  check(
    "boxes too close are spaced to the smallest gap",
    b.x - (a.x + a.w) >= MIN_GAP - 0.6,
    `${b.x - (a.x + a.w)}`,
  );
}
{
  const label = {
    id: "t",
    type: "text",
    text: "Q",
    color: "#000",
    fontSize: 20,
    font: "sans",
    x: 20,
    y: 20,
  } as unknown as CanvasElement;
  const { plan } = apply([box("a", 0, 0), label, box("b", 300, 0)]);
  check(
    "a label on a box moves with it",
    JSON.stringify(plan?.moves.get("a")) ===
      JSON.stringify(plan?.moves.get("t")),
  );
}
{
  const els = [
    box("a", 0, 0),
    box("b", 160, 20),
    box("c", 330, -10),
    box("d", 10, 140),
    box("e", 180, 150),
  ];
  const { plan, after } = apply(els);
  check("two rows make a grid", plan?.layout === "grid", plan?.layout);
  const [a, b, c, d, e] = ["a", "b", "c", "d", "e"].map((k) => after.get(k)!);
  check(
    "grid rows share a top",
    near(a.y, b.y) && near(b.y, c.y) && near(d.y, e.y),
  );
  check("grid columns line up", near(a.x, d.x) && near(b.x, e.x));
  check(
    "grid gaps are equal across and down",
    near(b.x - (a.x + a.w), c.x - (b.x + b.w)) &&
      near(d.y - (a.y + a.h), b.x - (a.x + a.w)),
  );
}
{
  // A handwritten word (three touching strokes) next to a box: two pieces.
  const word = [stroke("s1", 0, 0), stroke("s2", 25, 2), stroke("s3", 50, 0)];
  const { plan } = apply([...word, box("x", 300, 40)]);
  const m = word.map((s) => plan?.moves.get(s.id));
  check(
    "a handwritten word moves as one",
    m.every((v) => JSON.stringify(v) === JSON.stringify(m[0])),
  );
}
{
  const line = {
    id: "l",
    type: "line",
    color: "#000",
    size: 2,
    x1: 100,
    y1: 30,
    x2: 130,
    y2: 30,
    start: { id: "a" },
    end: { id: "b" },
  } as unknown as CanvasElement;
  const { plan } = apply([box("a", 0, 0), box("b", 180, 30), line]);
  check("a stuck connector is left to follow", !plan?.moves.has("l"));
}
check(
  "one thing has nothing to tidy",
  tidy([box("a", 0, 0)], elementBounds) === null,
);
{
  const first = apply([box("a", 0, 10), box("b", 130, -8), box("c", 400, 4)]);
  const moved = [box("a", 0, 10), box("b", 130, -8), box("c", 400, 4)].map(
    (el) => {
      const m = first.plan!.moves.get(el.id);
      return m
        ? ({
            ...el,
            x: (el as { x: number }).x + m.dx,
            y: (el as { y: number }).y + m.dy,
          } as CanvasElement)
        : el;
    },
  );
  const again = tidy(moved, elementBounds);
  check(
    "tidying twice changes nothing",
    (again?.moves.size ?? 0) === 0,
    `${again?.moves.size}`,
  );
}

console.log(`\ntidy: ${failures ? `${failures} failed` : "all passed"}`);
process.exit(failures ? 1 : 0);
