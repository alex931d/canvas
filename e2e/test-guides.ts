// The ruler and protractor's geometry: picking them up, running a pen along
// their edges, and reading angles. Run: npx tsx e2e/test-guides.ts
import {
  edgeAt,
  NO_GUIDES,
  hitGuide,
  protractorAngle,
  turnTo,
  turnKnob,
  type Guides,
} from "../src/components/editor/board/guides";

let failures = 0;
function check(label: string, cond: boolean, extra = "") {
  console.log(
    `${cond ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`,
  );
  if (!cond) failures++;
}
const near = (a: number, b: number, eps = 0.01) => Math.abs(a - b) < eps;

const ruler = { x: 0, y: 0, angle: 0, length: 400, width: 80 };
const g: Guides = { ...NO_GUIDES, ruler };
check(
  "the ruler's body is picked up",
  hitGuide(g, { x: 100, y: 10 }, 1)?.part === "body",
);
check(
  "its knob turns it",
  hitGuide(g, turnKnob("ruler", ruler, 1), 1)?.part === "turn",
);
check("off the ruler, nothing", hitGuide(g, { x: 0, y: 200 }, 1) === null);

let e = edgeAt(g, { x: 50, y: -45 }, 1);
check("a pen just above the top edge runs along it", e?.of === "ruler");
let q = e!.project({ x: 120, y: -70 });
check(
  "…every point lands on that edge",
  near(q.y, -40) && near(q.x, 120),
  `${q.x},${q.y}`,
);
e = edgeAt(g, { x: 50, y: 30 }, 1);
q = e!.project({ x: -80, y: 0 });
check(
  "a pen on the lower half runs along the bottom edge",
  near(q.y, 40) && near(q.x, -80),
);
check("far from the ruler, no edge", edgeAt(g, { x: 0, y: 300 }, 1) === null);

// Turned 90°: the edges are upright.
const turned: Guides = {
  ...NO_GUIDES,
  ruler: { ...ruler, angle: Math.PI / 2 },
  protractor: null,
};
e = edgeAt(turned, { x: 42, y: 0 }, 1);
q = e!.project({ x: 70, y: 120 });
check(
  "a turned ruler's edge is turned too",
  near(q.x, -40) || near(q.x, 40),
  `${q.x.toFixed(2)},${q.y.toFixed(2)}`,
);
check("…and the point slides along it", near(q.y, 120));

// Protractor
const pr = { x: 0, y: 0, angle: 0, r: 200 };
const gp: Guides = { ...NO_GUIDES, protractor: pr };
check(
  "the right end of the base reads 0°",
  protractorAngle(pr, { x: 100, y: 0 }) === 0,
);
check("straight up reads 90°", protractorAngle(pr, { x: 0, y: -100 }) === 90);
check(
  "up and to the left reads 135°",
  protractorAngle(pr, { x: -100, y: -100 }) === 135,
);
check(
  "below the base: no angle",
  protractorAngle(pr, { x: 0, y: 50 }) === null,
);
e = edgeAt(gp, { x: 0, y: -198 }, 1);
check("a pen on the arc runs around it", e?.of === "protractor");
q = e!.project({ x: 300, y: -300 });
check("…pulled onto the circle", near(Math.hypot(q.x, q.y), 200, 0.1));
e = edgeAt(gp, { x: 50, y: 3 }, 1);
q = e!.project({ x: 500, y: 40 });
check(
  "a pen on the base runs along it, no further than its ends",
  near(q.y, 0) && near(q.x, 200),
);
check(
  "the protractor sits on top of the ruler",
  hitGuide({ ...NO_GUIDES, ruler, protractor: pr }, { x: 0, y: -10 }, 1)?.kind ===
    "protractor",
);

// Turning snaps to 15° steps when close
check(
  "1° off 45° lands on 45°",
  near(turnTo((46 * Math.PI) / 180), Math.PI / 4),
);
check(
  "7° off a step stays where it is",
  near(turnTo((52 * Math.PI) / 180), (52 * Math.PI) / 180),
);

console.log(`\nguides: ${failures ? `${failures} failed` : "all passed"}`);
process.exit(failures ? 1 : 0);
