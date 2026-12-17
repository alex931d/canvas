// Hold to straighten: strokes drawn by hand (a little wobble, uneven
// spacing) are read as the shape they look like, and scribbles aren't.
// Run: npx tsx e2e/test-straighten.ts
import {
  straighten,
  simplify,
  toPoints,
  polygonPoints,
} from "../src/lib/canvas/straighten";

let failures = 0;
function check(label: string, cond: boolean, extra = "") {
  console.log(
    `${cond ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`,
  );
  if (!cond) failures++;
}

type P = { x: number; y: number };
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
/** A hand-drawn path through `pts`: steps of about `step`, with wobble. */
function hand(pts: P[], wobble = 2, step = 6): P[] {
  const out: P[] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i],
      b = pts[i + 1];
    const n = Math.max(2, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push({
        x: a.x + (b.x - a.x) * t + rand() * wobble,
        y: a.y + (b.y - a.y) * t + rand() * wobble,
      });
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
function loop(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  wobble = 2,
  n = 60,
  overshoot = 0.06,
): P[] {
  const out: P[] = [];
  for (let i = 0; i <= n * (1 + overshoot); i++) {
    const a = (i / n) * Math.PI * 2 - 0.4;
    out.push({
      x: cx + rx * Math.cos(a) + rand() * wobble,
      y: cy + ry * Math.sin(a) + rand() * wobble,
    });
  }
  return out;
}

// Lines
let r = straighten(
  hand(
    [
      { x: 0, y: 0 },
      { x: 300, y: 40 },
    ],
    2.5,
  ),
);
check("a wobbly line → line", r?.kind === "line");
if (r?.kind === "line")
  check(
    "…from where it started to where it ended",
    Math.abs(r.a.x) < 5 &&
      Math.abs(r.b.x - 300) < 5 &&
      Math.abs(r.b.y - 40) < 5,
  );
r = straighten(
  hand(
    [
      { x: 10, y: 10 },
      { x: 12, y: 200 },
    ],
    2,
  ),
);
check("an upright line → line", r?.kind === "line");
check(
  "a tiny tick isn't anything",
  straighten(
    hand(
      [
        { x: 0, y: 0 },
        { x: 3, y: 2 },
      ],
      0.3,
      1,
    ),
  ) === null,
);

// Arrows: shaft, then a hook back at the tip
r = straighten(
  hand(
    [
      { x: 0, y: 0 },
      { x: 260, y: 0 },
      { x: 225, y: -26 },
    ],
    2,
  ),
);
check("shaft + one barb → arrow", r?.kind === "arrow");
if (r?.kind === "arrow")
  check(
    "…pointing at the far end",
    Math.abs(r.b.x - 260) < 8 && Math.abs(r.a.x) < 5,
  );
r = straighten(
  hand(
    [
      { x: 0, y: 0 },
      { x: 0, y: 220 },
      { x: -24, y: 190 },
      { x: 0, y: 220 },
      { x: 24, y: 190 },
    ],
    1.5,
  ),
);
check("shaft + both barbs (down) → arrow", r?.kind === "arrow");
r = straighten(
  hand(
    [
      { x: 0, y: 0 },
      { x: 200, y: 0 },
      { x: 200, y: 180 },
    ],
    2,
  ),
);
check(
  "an L (a long second leg) isn't an arrow",
  r?.kind !== "arrow" && r?.kind !== "line",
);

// Round things
r = straighten(loop(100, 100, 80, 80, 3));
check("a wobbly circle → ellipse", r?.kind === "ellipse");
if (r?.kind === "ellipse")
  check(
    "…made perfectly round",
    Math.abs(r.rect.w - r.rect.h) < 0.01,
    `${r.rect.w.toFixed(1)}×${r.rect.h.toFixed(1)}`,
  );
r = straighten(loop(0, 0, 160, 70, 3));
check(
  "an oval → ellipse, kept oval",
  r?.kind === "ellipse" && r.rect.w > r.rect.h * 1.8,
);
r = straighten(loop(0, 0, 90, 90, 2, 60, -0.06)); // stops a little short of closing
check("a circle that doesn't quite close → ellipse", r?.kind === "ellipse");

// Boxes and polygons
r = straighten(
  hand(
    [
      { x: 0, y: 0 },
      { x: 240, y: 0 },
      { x: 240, y: 150 },
      { x: 0, y: 150 },
      { x: 0, y: 4 },
    ],
    2.5,
  ),
);
check("a box → rect", r?.kind === "rect");
if (r?.kind === "rect")
  check(
    "…the size drawn",
    Math.abs(r.rect.w - 240) < 12 && Math.abs(r.rect.h - 150) < 12,
    `${r.rect.w.toFixed(0)}×${r.rect.h.toFixed(0)}`,
  );
r = straighten(
  hand(
    [
      { x: 0, y: 150 },
      { x: 90, y: 0 },
      { x: 190, y: 150 },
      { x: 4, y: 148 },
    ],
    2,
  ),
);
check(
  "a triangle → polygon with 3 corners",
  r?.kind === "polygon" && r.points.length === 3,
  r?.kind === "polygon" ? String(r.points.length) : (r?.kind ?? "null"),
);
r = straighten(
  hand(
    [
      { x: 100, y: 0 },
      { x: 200, y: 100 },
      { x: 100, y: 200 },
      { x: 0, y: 100 },
      { x: 98, y: 3 },
    ],
    2,
  ),
);
check(
  "a diamond (a tilted square) → polygon with 4 corners",
  r?.kind === "polygon" && r.points.length === 4,
  r?.kind === "polygon" ? String(r.points.length) : (r?.kind ?? "null"),
);
r = straighten(
  hand(
    [
      { x: 0, y: 0 },
      { x: 120, y: 0 },
      { x: 160, y: 90 },
      { x: 60, y: 160 },
      { x: -40, y: 90 },
      { x: 2, y: 2 },
    ],
    2,
  ),
);
check(
  "a pentagon → polygon with 5 corners",
  r?.kind === "polygon" && r.points.length === 5,
  r?.kind === "polygon" ? String(r.points.length) : (r?.kind ?? "null"),
);

// Left alone
const scribble: P[] = [];
for (let i = 0; i < 80; i++)
  scribble.push({ x: i * 4, y: (i % 2 ? 40 : 0) + rand() * 6 });
check("a zigzag scribble stays as drawn", straighten(scribble) === null);
const cee: P[] = [];
for (let i = 0; i <= 40; i++) {
  const a = Math.PI * 0.3 + (i / 40) * Math.PI * 1.4;
  cee.push({ x: 100 * Math.cos(a), y: 100 * Math.sin(a) });
}
check("an open curve (a C) stays as drawn", straighten(cee) === null);
const word: P[] = hand(
  [
    { x: 0, y: 30 },
    { x: 10, y: 0 },
    { x: 20, y: 30 },
    { x: 30, y: 5 },
    { x: 40, y: 30 },
    { x: 55, y: 0 },
    { x: 60, y: 28 },
  ],
  1,
  3,
);
check("handwriting stays as drawn", straighten(word) === null);

// Helpers
check(
  "toPoints reads a flat list",
  JSON.stringify(toPoints([1, 2, 3, 4])) ===
    JSON.stringify([
      { x: 1, y: 2 },
      { x: 3, y: 4 },
    ]),
);
check(
  "simplify keeps the corners of an L",
  simplify(
    hand(
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
      ],
      0.5,
    ),
    5,
  ).length === 3,
);
check(
  "a polygon's outline closes back on its first corner",
  polygonPoints([
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 5, y: 9 },
  ])
    .slice(-2)
    .join() === "0,0",
);

{
  // A shaky hand: a zigzag of ±6 every few points along a 260-long line.
  const shaky = Array.from({ length: 25 }, (_, i) => ({
    x: 40 + (260 * i) / 24,
    y: 60 + (30 * i) / 24 + (i < 24 ? Math.sin(i * 1.7) * 6 : 0),
  }));
  const r = straighten(shaky);
  check("a shaky line is still a line", r?.kind === "line", r?.kind ?? "null");
}

console.log(`\nstraighten: ${failures ? `${failures} failed` : "all passed"}`);
process.exit(failures ? 1 : 0);
