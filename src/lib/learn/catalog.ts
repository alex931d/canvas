import { PRECALC } from "./courses/precalc";
import type { Course, Lesson } from "./types";

/** Every course you can buy, in the order they're shown. */
export const COURSES: Course[] = [PRECALC];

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
