// Unit checks for the new-board templates: each one is a valid drawing,
// with unique ids, frames in slide order, and nothing overlapping frames
// it doesn't belong to.
//   npx tsx e2e/test-templates.ts
import { graphGridAt } from "../src/lib/canvas/grid-snap";
import { drawingDataSchema, type CanvasElement } from "../src/lib/canvas/schema";
import { TEMPLATES, templateById } from "../src/lib/canvas/templates";
import { ELEMENTS } from "../src/lib/chem/elements";

let passed = 0;
let failed = 0;
function check(label: string, cond: boolean, extra = "") {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL  ${label}${extra ? `  (${extra})` : ""}`);
  }
}

check(
  "nine templates, blank first",
  TEMPLATES.length === 9 && TEMPLATES[0].id === "blank",
);
check(
  "found by id",
  templateById("cornell")?.title === "Cornell notes" &&
    templateById("nope") === undefined,
);
for (const t of TEMPLATES) {
  const data = t.build();
  const parsed = drawingDataSchema.safeParse(data);
  check(
    `${t.id}: a valid drawing`,
    parsed.success,
    parsed.success ? "" : JSON.stringify(parsed.error.issues.slice(0, 2)),
  );
  const ids = data.elements.map((e) => e.id);
  check(`${t.id}: every id is unique`, new Set(ids).size === ids.length);
  check(
    `${t.id}: a fresh copy each time`,
    t.id === "blank" || t.build().elements[0].id !== data.elements[0].id,
  );
  const frames = data.elements.filter((e) => e.type === "frame");
  check(
    `${t.id}: frames numbered 1, 2, 3…`,
    frames.every((f, i) => f.type === "frame" && f.order === i + 1),
  );
  if (t.id !== "blank") check(`${t.id}: has a frame`, frames.length > 0);
  // Frames side by side or stacked, never on top of each other.
  const overlap = frames.some((a, i) =>
    frames
      .slice(i + 1)
      .some(
        (b) =>
          a.type === "frame" &&
          b.type === "frame" &&
          a.x < b.x + b.w &&
          b.x < a.x + a.w &&
          a.y < b.y + b.h &&
          b.y < a.y + a.h,
      ),
  );
  check(`${t.id}: frames don't overlap`, !overlap);
}
check(
  "the problem set has five problems",
  templateById("problem-set")!
    .build()
    .elements.filter((e) => e.type === "frame").length === 5,
);
check(
  "the week planner has a column for every day",
  templateById("week-planner")!
    .build()
    .elements.flatMap((e) =>
      e.type === "kanban" ? e.columns.map((c) => c.title) : [],
    )
    .join() === "Mon,Tue,Wed,Thu,Fri,Sat,Sun",
);

// The periodic table, unit circle and coordinate axes, and the lab report's extra parts.
const texts = (els: CanvasElement[]) => els.flatMap((e) => (e.type === "text" ? [e.text] : []));
{
  const els = templateById("periodic-table")!.build().elements;
  const t = new Set(texts(els));
  check("the periodic table has all 118 elements", ELEMENTS.length === 118 && ELEMENTS.every((e) => t.has(e.symbol) && t.has(e.name)));
  check("with their atomic weights", t.has("1.008") && t.has("196.967") && t.has("[294]"));
  check("and a key", t.has("Noble gas") && t.has("Halogen"));
  const tiles = els.flatMap((e) => (e.type === "rect" && e.w > 30 ? [e] : []));
  const overlap = tiles.some((a, i) => tiles.slice(i + 1).some((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h));
  check("no two tiles overlap", !overlap);
}
{
  const els = templateById("unit-circle")!.build().elements;
  const t = texts(els);
  check("the unit circle labels all 16 special angles", t.filter((x) => /°/.test(x) && x.includes("\n")).length === 16);
  check("in degrees and radians, with coordinates", t.some((x) => x.startsWith("(√3/2, 1/2)") && x.includes("30°") && x.includes("π/6")));
  check("and points on the circle", els.filter((e) => e.type === "ellipse").length === 17);
}
{
  const els = templateById("axes")!.build().elements;
  const f = els.find((e) => e.type === "frame");
  check("the axes are a frame on graph paper", f?.type === "frame" && f.paper === "graph");
  const g = f?.type === "frame" ? graphGridAt({ x: 10, y: 10 }, "dots", [f]) : null;
  check("with the axes crossing at the board's origin", g?.origin.x === 0 && g?.origin.y === 0);
}
{
  const t = texts(templateById("lab-report")!.build().elements);
  check("the lab report has a setup diagram and safety", t.includes("Diagram of the setup") && t.includes("Risks and safety"));
}

console.log(`templates: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
