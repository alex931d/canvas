import { CALC1 } from "./courses/calc1";
import { CALC2 } from "./courses/calc2";
import { CALC3 } from "./courses/calc3";
import { PHYSICS1 } from "./courses/physics1";
import { LINALG } from "./courses/linalg";
import { CIRCUITS } from "./courses/circuits";
import { PRECALC } from "./courses/precalc";
import { JAVASCRIPT } from "./courses/javascript";
import type { Course, Lesson } from "./types";

/** Every course you can buy, in the order they're shown. */
export const COURSES: Course[] = [PRECALC, CALC1, CALC2, CALC3, PHYSICS1, LINALG, CIRCUITS, JAVASCRIPT];

export const courseById = (id: string): Course | undefined =>
  COURSES.find((c) => c.id === id);

export function lessonOf(
  courseId: string,
  lessonId: string,
): { course: Course; lesson: Lesson; index: number } | null {
  const course = courseById(courseId);
  if (!course) return null;
  const index = course.lessons.findIndex((l) => l.id === lessonId);
  return index === -1 ? null : { course, lesson: course.lessons[index], index };
}

/** The first lesson of every course is free to try. */
export const isPreview = (course: Course, lessonId: string) =>
  course.lessons[0]?.id === lessonId;

/** "40 lessons and 11 chapter tests", or "12 lessons". */
export function courseSize(course: Course) {
  const tests = course.lessons.filter((l) => l.test).length;
  const lessons = course.lessons.length - tests;
  return tests
    ? `${lessons} lessons and ${tests} chapter test${tests === 1 ? "" : "s"}`
    : `${lessons} lessons`;
}

export { passedTest, quizScore } from "./score";
