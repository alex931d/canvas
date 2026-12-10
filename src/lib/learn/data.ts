import "server-only";

import { and, eq, sql } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { coursePurchases, lessonProgress } from "@/db/schema";
import { courseById, isPreview } from "./catalog";

/*
 * Learn on the server: who owns which course, and how far they've got.
 */

/** The ids of the courses someone owns. */
export const ownedCourseIds = cache(
  async (userId: string): Promise<Set<string>> => {
    const rows = await db
      .select({ courseId: coursePurchases.courseId })
      .from(coursePurchases)
      .where(eq(coursePurchases.userId, userId));
    return new Set(rows.map((r) => r.courseId));
  },
);

export async function ownsCourse(userId: string, courseId: string) {
  return (await ownedCourseIds(userId)).has(courseId);
}

/** Can they open this lesson: they own the course, or it's the free first lesson. */
export async function canOpenLesson(
  userId: string,
  courseId: string,
  lessonId: string,
) {
  const course = courseById(courseId);
  if (!course) return false;
  return isPreview(course, lessonId) || (await ownsCourse(userId, courseId));
}

/**
 * Record a paid course. The unique keys (person + course, and the Stripe
 * session) make doing it twice (the return page and the webhook) harmless.
 */
export async function recordPurchase(p: {
  userId: string;
  courseId: string;
  amount: number;
  currency: string;
  sessionId: string | null;
}) {
  if (!courseById(p.courseId)) throw new Error(`No such course: ${p.courseId}`);
  await db
    .insert(coursePurchases)
    .values({
      userId: p.userId,
      courseId: p.courseId,
      amount: p.amount,
      currency: p.currency,
      stripeSessionId: p.sessionId,
    })
    .onConflictDoNothing();
}

export type LessonProgress = {
  step: number;
  answers: Record<string, boolean>;
  done: boolean;
};

/** Progress through every lesson of a course, by lesson id. */
export async function courseProgress(
  userId: string,
  courseId: string,
): Promise<Map<string, LessonProgress>> {
  const rows = await db
    .select()
    .from(lessonProgress)
    .where(
      and(
        eq(lessonProgress.userId, userId),
        eq(lessonProgress.courseId, courseId),
      ),
    );
  return new Map(
    rows.map((r) => [
      r.lessonId,
      { step: r.step, answers: r.answers, done: r.completedAt !== null },
    ]),
  );
}

/** Lessons done per course, for the catalog. */
export async function lessonsDone(
  userId: string,
): Promise<Map<string, number>> {
  const rows = await db
    .select({
      courseId: lessonProgress.courseId,
      done: sql<number>`count(*) filter (where ${lessonProgress.completedAt} is not null)::int`,
    })
    .from(lessonProgress)
    .where(eq(lessonProgress.userId, userId))
    .groupBy(lessonProgress.courseId);
  return new Map(rows.map((r) => [r.courseId, r.done]));
}

/** Save how far someone is: the furthest step only grows; answers merge; done stays done. */
export async function saveProgress(
  userId: string,
  courseId: string,
  lessonId: string,
  p: { step: number; answers: Record<string, boolean>; done: boolean },
) {
  await db
    .insert(lessonProgress)
    .values({
      userId,
      courseId,
      lessonId,
      step: p.step,
      answers: p.answers,
      completedAt: p.done ? new Date() : null,
    })
    .onConflictDoUpdate({
      target: [
        lessonProgress.userId,
        lessonProgress.courseId,
        lessonProgress.lessonId,
      ],
      set: {
        step: sql`greatest(${lessonProgress.step}, ${p.step})`,
        answers: sql`${lessonProgress.answers} || ${JSON.stringify(p.answers)}::jsonb`,
        completedAt: p.done
          ? sql`coalesce(${lessonProgress.completedAt}, now())`
          : lessonProgress.completedAt,
        updatedAt: new Date(),
      },
    });
}
