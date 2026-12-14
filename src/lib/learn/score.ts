import type { Lesson } from "./types";

/** A quiz's score from saved answers ("step.question" → right). */
export function quizScore(
  lesson: Lesson,
  answers: Record<string, boolean>,
): { right: number; total: number; passMark: number } | null {
  const at = lesson.steps.findIndex((s) => s.kind === "quiz");
  const step = lesson.steps[at];
  if (!step || step.kind !== "quiz") return null;
  const total = step.questions.length;
  let right = 0;
  for (let i = 0; i < total; i++) if (answers[`${at}.${i}`] === true) right++;
  return { right, total, passMark: step.passMark ?? 0 };
}

/** Whether a chapter test's answers reach its pass mark. */
export function passedTest(lesson: Lesson, answers: Record<string, boolean>) {
  const s = quizScore(lesson, answers);
  return !!s && s.total > 0 && s.right / s.total >= s.passMark;
}
