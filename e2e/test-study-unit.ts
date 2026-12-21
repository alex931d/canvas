// Unit checks for the Study tab: judging typed answers, spacing cards for an
// exam, counting streaks in local days, and decks made from course lessons.
//   npx tsx e2e/test-study-unit.ts
import { COURSES } from "../src/lib/learn/catalog";
import { answerText, lessonCards } from "../src/lib/study/course-decks";
import { daysUntil, examLabel, forExam, schedule } from "../src/lib/study/schedule";
import { byDay, streakOf } from "../src/lib/study/streak";
import { judgeTyped, latexToExpr } from "../src/lib/study/typed";

let passed = 0;
let failed = 0;
function check(label: string, cond: boolean, extra = "") {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL  ${label}${extra ? `  (${extra})` : ""}`);
  }
}

// ------------------------------------------------------------ typed answers
const cases: [string, string, string][] = [
  ["The mitochondrion", "mitochondrion", "right"],
  ["The mitochondrion", "mitocondrion", "right"],
  ["Photosynthesis", "photosynthesys", "right"],
  ["The mitochondrion", "nucleus", "wrong"],
  ["Controls what goes in and out of the cell", "controls what goes in and out", "close"],
  ["$3x^2$", "3x^2", "right"],
  ["$3x^2$", "3*x*x", "right"],
  ["$3x^2$", "3x", "wrong"],
  ["$2(x+1)$", "2x+2", "right"],
  ["$\\frac{1}{2}$", "0.5", "right"],
  ["$\\frac{1}{2}$", "1/2", "right"],
  ["$x = 4$", "4", "right"],
  ["$x = 4$", "x=4", "right"],
  ["$1024$", "1,024", "right"],
  ["$\\sqrt{2}$", "1.41421356", "close"],
  ["$\\sqrt{2}$", "sqrt(2)", "right"],
  ["12 m/s", "12", "right"],
  ["**Paris**\n\nThe capital since 508.", "paris", "right"],
  ["Anything", "", "wrong"],
];
for (const [back, typed, want] of cases) {
  const got = judgeTyped(back, typed);
  check(`"${typed}" for ${JSON.stringify(back)} is ${want}`, got === want, got);
}
check(
  "LaTeX fractions and roots become expressions",
  latexToExpr("\\frac{a+1}{2}\\cdot\\sqrt{x}") === "((a+1)/(2))*sqrt(x)",
  latexToExpr("\\frac{a+1}{2}\\cdot\\sqrt{x}"),
);

// ------------------------------------------------------------ exam dates
const now = new Date("2026-12-01T12:00:00Z");
const far = schedule(5, "good", now).dueAt; // 75 days away
const exam = forExam(far, "2026-12-15", now);
check(
  "with an exam in 14 days, a card due in 75 comes back within half the time left",
  exam.getTime() <= now.getTime() + 7 * 86_400_000 + 1,
  exam.toISOString(),
);
check(
  "a card already due before the exam keeps its date",
  forExam(new Date("2026-12-03T00:00:00Z"), "2026-12-15", now).toISOString() === "2026-12-03T00:00:00.000Z",
);
check("an exam tomorrow still gives the card a few minutes", forExam(far, "2026-12-02", now).getTime() >= now.getTime() + 10 * 60_000);
check("after the exam, the usual gaps", forExam(far, "2026-11-20", now).getTime() === far.getTime());
check("no exam, no change", forExam(far, null, now).getTime() === far.getTime() && forExam(far, "soon", now).getTime() === far.getTime());
check(
  "days until an exam",
  daysUntil("2026-12-15", new Date(2026, 11, 1, 23, 0)) === 14 && daysUntil("2026-12-01", new Date(2026, 11, 1, 8)) === 0,
);
check(
  "exam labels",
  examLabel("2026-12-02", new Date(2026, 11, 1)) === "Exam tomorrow" && examLabel("2026-11-30", new Date(2026, 11, 1)) === "Exam passed",
);

// ------------------------------------------------------------ streaks (local days)
const at = (daysAgo: number, hour = 10) => {
  const d = new Date(2026, 11, 18, hour);
  d.setDate(d.getDate() - daysAgo);
  return d.getTime();
};
const nowLocal = at(0, 20);
const hours = (days: number[]): [number, number, number][] => days.map((d) => [at(d), 3, 60_000]);
check(
  "three days in a row up to today",
  streakOf(byDay(hours([0, 1, 2, 4])), nowLocal).days === 3 && streakOf(byDay(hours([0, 1, 2])), nowLocal).today,
);
check(
  "not studied yet today: the streak up to yesterday still counts",
  streakOf(byDay(hours([1, 2])), nowLocal).days === 2 && !streakOf(byDay(hours([1, 2])), nowLocal).today,
);
check("a missed day ends it", streakOf(byDay(hours([2, 3])), nowLocal).days === 0);
check(
  "two answers in one day add up",
  byDay([
    [at(0, 9), 2, 1000],
    [at(0, 15), 5, 2000],
  ]).get([...byDay([[at(0, 9), 1, 0]]).keys()][0])?.n === 7,
);
// Across the clocks going back (late October in Europe): still a run of days.
const dst = (daysAgo: number) => {
  const d = new Date(2026, 10, 1, 12);
  d.setDate(d.getDate() - daysAgo);
  return d.getTime();
};
check(
  "a streak across a daylight-saving change",
  streakOf(byDay([0, 1, 2, 3, 4, 5, 6, 7].map((d) => [dst(d), 1, 0] as [number, number, number])), dst(0) + 3_600_000).days === 8,
);

// ------------------------------------------------------------ course decks
let lessons = 0;
let made = 0;
const refs = new Set<string>();
for (const course of COURSES)
  for (const lesson of course.lessons) {
    const cards = lessonCards(course, lesson);
    if (cards.length) lessons++;
    made += cards.length;
    for (const c of cards) {
      check(`${c.sourceRef} has both sides`, !!c.front.trim() && !!c.back.trim());
      check(`${c.sourceRef} is unique`, !refs.has(c.sourceRef));
      refs.add(c.sourceRef);
    }
  }
check("most lessons give a deck", lessons > 50, `${lessons} lessons, ${made} cards`);
check("choice answers show the right choice", answerText({ type: "choice", choices: ["a", "b"], correct: 1 }) === "b");
check("program questions aren't cards", answerText({ type: "program", lang: "javascript", starter: "", tests: [], model: "" }) === null);
check("numbers keep their unit", answerText({ type: "number", value: 9.8, unit: "m/s²" }) === "9.8 m/s²");

console.log(`study: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
