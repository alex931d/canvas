import { quizScore } from "./score";
import type { Course } from "./types";

/*
 * How far someone is through a course: lessons done, and how each chapter
 * test went. A course is finished when every lesson is done (a chapter test
 * counts as done only once passed).
 */

export type TestStanding = {
  id: string;
  title: string;
  right: number;
  total: number;
  passed: boolean;
};

export function courseStanding(
  course: Course,
  progress: ReadonlyMap<
    string,
    { answers: Record<string, boolean>; done: boolean }
  >,
): { done: number; total: number; complete: boolean; tests: TestStanding[] } {
  const done = course.lessons.filter((l) => progress.get(l.id)?.done).length;
  const tests = course.lessons
    .filter((l) => l.test)
    .map((l) => {
      const p = progress.get(l.id);
      const s = quizScore(l, p?.answers ?? {});
      // Named for its chapter ("Functions"), not "Chapter 3 test".
      const unit = course.units?.find((u) => u.id === l.unit);
      return {
        id: l.id,
        title: unit?.title ?? l.title,
        right: s?.right ?? 0,
        total: s?.total ?? 0,
        passed: !!p?.done,
      };
    });
  return {
    done,
    total: course.lessons.length,
    complete: course.lessons.length > 0 && done === course.lessons.length,
    tests,
  };
}
