// Unit checks for the new-board templates: each one is a valid drawing,
// with unique ids, frames in slide order, and nothing overlapping frames
// it doesn't belong to.
//   npx tsx e2e/test-templates.ts
import { drawingDataSchema } from "../src/lib/canvas/schema";
import { TEMPLATES, templateById } from "../src/lib/canvas/templates";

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
  "six templates, blank first",
  TEMPLATES.length === 6 && TEMPLATES[0].id === "blank",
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

console.log(`templates: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
