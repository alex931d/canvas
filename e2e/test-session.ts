// Unit checks for the study-together timer (src/lib/collab/session.ts):
// rolling from focus to break to the next round, pausing, resuming,
// skipping, and a timer left running for days.
//   npx tsx e2e/test-session.ts
import {
  applySession,
  clock,
  MIN,
  sessionAt,
  type SessionState,
} from "../src/lib/collab/session";

let passed = 0;
let failed = 0;
function check(label: string, cond: boolean, extra = "") {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL  ${label}${extra ? `  (${extra})` : ""}`);
  }
}

const t0 = 1_800_000_000_000;
const s = applySession(
  null,
  { action: "start", focusMinutes: 25, breakMinutes: 5 },
  t0,
  "u1",
)!;
check(
  "starting is focus, round 1, for 25 minutes",
  s.phase === "focus" &&
    s.round === 1 &&
    s.endsAt === t0 + 25 * MIN &&
    s.startedBy === "u1",
);
let at = sessionAt(s, t0 + 10 * MIN);
check(
  "10 minutes in: 15 left",
  at.phase === "focus" && at.left === 15 * MIN && !at.paused,
);
at = sessionAt(s, t0 + 26 * MIN);
check(
  "26 minutes in: the break, 4 minutes left",
  at.phase === "break" && at.round === 1 && at.left === 4 * MIN,
);
at = sessionAt(s, t0 + 31 * MIN);
check(
  "31 minutes in: round 2's focus",
  at.phase === "focus" && at.round === 2 && at.left === 24 * MIN,
);
at = sessionAt(s, t0 + 3 * 24 * 60 * MIN + 7 * MIN);
check(
  "three days later it still knows (round 145, 7 min into focus)",
  at.phase === "focus" && at.round === 145 && at.left === 18 * MIN,
  JSON.stringify(at),
);

const paused = applySession(s, { action: "pause" }, t0 + 10 * MIN, null)!;
check(
  "pausing keeps the time left",
  paused.endsAt === null && paused.pausedLeft === 15 * MIN,
);
at = sessionAt(paused, t0 + 99 * MIN);
check(
  "paused, time stands still",
  at.paused && at.left === 15 * MIN && at.phase === "focus",
);
const resumed = applySession(
  paused,
  { action: "resume" },
  t0 + 60 * MIN,
  null,
)!;
check(
  "resuming carries on from there",
  sessionAt(resumed, t0 + 60 * MIN).left === 15 * MIN &&
    resumed.endsAt === t0 + 75 * MIN,
);

const skipped = applySession(s, { action: "skip" }, t0 + 5 * MIN, null)!;
at = sessionAt(skipped, t0 + 5 * MIN);
check(
  "skipping focus starts the break",
  at.phase === "break" && at.round === 1 && at.left === 5 * MIN,
);
const skipped2 = applySession(skipped, { action: "skip" }, t0 + 6 * MIN, null)!;
at = sessionAt(skipped2, t0 + 6 * MIN);
check(
  "skipping the break starts the next round",
  at.phase === "focus" && at.round === 2 && at.left === 25 * MIN,
);
const skipPaused = applySession(
  paused,
  { action: "skip" },
  t0 + 12 * MIN,
  null,
)!;
check(
  "skipping while paused stays paused",
  sessionAt(skipPaused, t0 + 40 * MIN).paused &&
    sessionAt(skipPaused, t0 + 40 * MIN).phase === "break",
);
check(
  "stopping ends it",
  applySession(s, { action: "stop" }, t0, null) === null,
);
check(
  "pause with no session is nothing",
  applySession(null, { action: "pause" }, t0, null) === null,
);

check(
  "clock shows minutes and seconds",
  clock(25 * MIN) === "25:00" &&
    clock(61_000) === "1:01" &&
    clock(500) === "0:01",
);
check("and hours past an hour", clock(65 * MIN) === "1:05:00");

console.log(`session: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
