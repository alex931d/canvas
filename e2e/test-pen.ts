// Unit checks for pen, finger and palm on a tablet
// (src/components/editor/board/pen-input.ts).
//   npx tsx e2e/test-pen.ts
import { PenInput } from "../src/components/editor/board/pen-input";

let passed = 0;
let failed = 0;
function check(label: string, cond: boolean, extra = "") {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL  ${label}${extra ? `  (${extra})` : ""}`);
  }
}
const finger = (id: number, size = 20) => ({
  pointerId: id,
  pointerType: "touch",
  width: size,
  height: size,
});
const pencil = (id: number) => ({
  pointerId: id,
  pointerType: "pen",
  width: 1,
  height: 1,
});

// Automatic, before any pen: fingers draw, as on a phone.
let p = new PenInput("auto", false);
check(
  "before a pen is used, a finger draws",
  p.down(finger(1), true, 0).verdict === "normal" && !p.penOnly,
);
p.up(finger(1), 10);
let seen = false;
p.onPenSeen = () => (seen = true);
check("a pen draws", p.down(pencil(2), true, 100).verdict === "normal");
check("and turns pen-only on (and says so)", p.penOnly && seen);
check(
  "a palm while the pen is down is ignored",
  p.down(finger(3, 20), true, 150).verdict === "ignore" && p.isIgnored(3),
);
p.up(finger(3), 160);
check("its lifting forgets it", !p.isIgnored(3));
p.up(pencil(2), 500);
check(
  "a touch just after the pen lifts is the hand settling: ignored",
  p.down(finger(4), true, 600).verdict === "ignore",
);
p.up(finger(4), 610);
check(
  "a finger later, with a drawing tool, moves the board",
  p.down(finger(5), true, 2000).verdict === "pan",
);
p.up(finger(5), 2010);
check(
  "with the select tool it selects",
  p.down(finger(6), false, 3000).verdict === "normal",
);
p.up(finger(6), 3010);
check(
  "a big contact (a palm) is ignored",
  p.down(finger(7, 80), false, 4000).verdict === "ignore",
);
p.up(finger(7), 4010);

// A palm lands first, then the pen: the palm's touch is dropped.
p = new PenInput("on", false);
check("pen only from the start", p.penOnly);
p.down(finger(10), true, 0);
const d = p.down(pencil(11), true, 50);
check(
  "a pen on a resting palm drops the palm",
  d.drop.join() === "10" && p.isIgnored(10),
);

// Off: fingers always draw, nothing is dropped.
p = new PenInput("off", true);
check(
  "off: fingers draw even with a pen around",
  !p.penOnly && p.down(finger(20), true, 0).verdict === "normal",
);
check(
  "and a pen doesn't drop them",
  p.down(pencil(21), true, 10).drop.length === 0,
);
check(
  "a mouse is always just a mouse",
  new PenInput("on").down({ pointerId: 1, pointerType: "mouse" }, true, 0)
    .verdict === "normal",
);

console.log(`pen: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
