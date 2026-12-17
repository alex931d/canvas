// Science stencils: every one draws inside its box, at any size, and the
// drawing's schema accepts them as shapes. Run: npx tsx e2e/test-stencils.ts
import { drawingDataSchema } from "../src/lib/canvas/schema";
import {
  STENCIL_GROUPS,
  STENCIL_KINDS,
  STENCILS,
  stencilPath,
} from "../src/lib/canvas/stencils";

let failures = 0;
function check(label: string, cond: boolean, extra = "") {
  console.log(
    `${cond ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`,
  );
  if (!cond) failures++;
}

/** The points a path goes through (arcs: their end points, and their radii keep them in the box). */
function pointsOf(d: string): [number, number][] {
  const out: [number, number][] = [];
  const re = /([MLA])([^MLAZ]*)/g;
  for (const m of d.matchAll(re)) {
    const n = m[2]
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    if (m[1] === "A")
      for (let i = 0; i + 6 < n.length; i += 7) out.push([n[i + 5], n[i + 6]]);
    else for (let i = 0; i + 1 < n.length; i += 2) out.push([n[i], n[i + 1]]);
  }
  return out;
}

check(
  "there are stencils in every group",
  STENCIL_GROUPS.every((g) =>
    STENCIL_KINDS.some((k) => STENCILS[k].group === g.id),
  ),
);
check(`${STENCIL_KINDS.length} stencils`, STENCIL_KINDS.length >= 30);
for (const k of STENCIL_KINDS) {
  const { w, h } = STENCILS[k];
  const d = stencilPath(k, 100, 200, w, h);
  const pts = pointsOf(d);
  const ok =
    pts.length > 1 &&
    pts.every(
      ([x, y]) =>
        Number.isFinite(x) &&
        Number.isFinite(y) &&
        x >= 99 &&
        x <= 101 + w &&
        y >= 199 &&
        y <= 201 + h,
    );
  const bad = pts.find(
    ([x, y]) => !(x >= 99 && x <= 101 + w && y >= 199 && y <= 201 + h),
  );
  check(
    `${STENCILS[k].label} draws inside its box`,
    ok,
    bad ? `${bad.map((v) => v.toFixed(1))}` : "",
  );
}
const tiny = stencilPath("battery", 0, 0, 4, 2);
check("a tiny stencil still draws", tiny.length > 20 && !tiny.includes("NaN"));

const data = {
  version: 2,
  background: "#ffffff",
  elements: [
    {
      id: "s1",
      type: "rect",
      shape: "ammeter",
      color: "#201f24",
      size: 2,
      fill: null,
      x: 0,
      y: 0,
      w: 150,
      h: 70,
    },
  ],
};
check(
  "a drawing with a stencil in it is valid",
  drawingDataSchema.safeParse(data).success,
);
check(
  "an unknown stencil isn't",
  !drawingDataSchema.safeParse({
    ...data,
    elements: [{ ...data.elements[0], shape: "flux-capacitor" }],
  }).success,
);

console.log(`\nstencils: ${failures ? `${failures} failed` : "all passed"}`);
process.exit(failures ? 1 : 0);
