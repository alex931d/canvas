"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { courses, drawings, goals, studySpaces } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth/session";
import { getMembership } from "@/lib/billing/membership";
import { courseSchema, spaceSchema, type CourseInput, type Space } from "@/lib/space/shared";

/*
 * Changes to the study space (the dashboard): its cover, title and line,
 * and courses (making, editing, reordering, filing drawings and goals under
 * them). Members only; each checks the session and owns what it touches.
 */

type Result = { ok: true; id?: string } | { ok: false; error: string };

async function member() {
  const { user } = await getCurrentSession();
  if (!user) return { error: "You've been signed out. Sign in again." } as const;
  if (!(await getMembership(user.id)).isMember) return { error: "The study space is part of the membership." } as const;
  return { user } as const;
}

const first = (e: z.ZodError) => e.issues[0]?.message ?? "That doesn't look right.";

export async function saveSpace(input: Space): Promise<Result> {
  const m = await member();
  if ("error" in m) return { ok: false, error: m.error! };
  const parsed = spaceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: first(parsed.error) };
  const v = { ...parsed.data, updatedAt: new Date() };
  if (v.cover === "upload") {
    const [row] = await db.select({ has: sql<boolean>`${studySpaces.coverImage} is not null` }).from(studySpaces).where(eq(studySpaces.userId, m.user.id));
    if (!row?.has) return { ok: false, error: "Upload a picture first." };
  }
  await db.insert(studySpaces).values({ userId: m.user.id, ...v }).onConflictDoUpdate({ target: studySpaces.userId, set: v });
  refresh();
  return { ok: true };
}

export async function createCourse(input: CourseInput): Promise<Result> {
  const m = await member();
  if ("error" in m) return { ok: false, error: m.error! };
  const parsed = courseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: first(parsed.error) };
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(courses).where(eq(courses.userId, m.user.id));
  if (n >= 30) return { ok: false, error: "You can have up to 30 courses." };
  const [row] = await db
    .insert(courses)
    .values({ ...parsed.data, userId: m.user.id, position: n })
    .returning({ id: courses.id });
  refresh();
  return { ok: true, id: row.id };
}

export async function updateCourse(id: string, input: CourseInput): Promise<Result> {
  const m = await member();
  if ("error" in m) return { ok: false, error: m.error! };
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Course not found." };
  const parsed = courseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: first(parsed.error) };
  const done = await db
    .update(courses)
    .set(parsed.data)
    .where(and(eq(courses.id, id), eq(courses.userId, m.user.id)))
    .returning({ id: courses.id });
  if (!done.length) return { ok: false, error: "Course not found." };
  refresh();
  return { ok: true };
}

/** Deleting a course keeps its drawings and goals: they're just not filed under it any more. */
export async function deleteCourse(id: string): Promise<Result> {
  const m = await member();
  if ("error" in m) return { ok: false, error: m.error! };
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Course not found." };
  await db.delete(courses).where(and(eq(courses.id, id), eq(courses.userId, m.user.id)));
  refresh();
  return { ok: true };
}

export async function reorderCourses(ids: string[]): Promise<Result> {
  const m = await member();
  if ("error" in m) return { ok: false, error: m.error! };
  const list = z.array(z.uuid()).max(30).safeParse(ids);
  if (!list.success) return { ok: false, error: "That order doesn't look right." };
  await db.transaction(async (tx) => {
    for (const [i, id] of list.data.entries()) {
      await tx.update(courses).set({ position: i }).where(and(eq(courses.id, id), eq(courses.userId, m.user.id)));
    }
  });
  refresh();
  return { ok: true };
}

/** File one of your drawings under a course (or under none). */
export async function setDrawingCourse(drawingId: string, courseId: string | null): Promise<Result> {
  const m = await member();
  if ("error" in m) return { ok: false, error: m.error! };
  if (!z.uuid().safeParse(drawingId).success || (courseId !== null && !z.uuid().safeParse(courseId).success)) {
    return { ok: false, error: "Not found." };
  }
  if (courseId) {
    const [c] = await db.select({ id: courses.id }).from(courses).where(and(eq(courses.id, courseId), eq(courses.userId, m.user.id)));
    if (!c) return { ok: false, error: "Course not found." };
  }
  const done = await db
    .update(drawings)
    .set({ courseId })
    .where(and(eq(drawings.id, drawingId), eq(drawings.userId, m.user.id)))
    .returning({ id: drawings.id });
  if (!done.length) return { ok: false, error: "Only the drawing's owner can file it under a course." };
  refresh();
  return { ok: true };
}

export async function setGoalCourse(goalIds: string[], courseId: string | null): Promise<Result> {
  const m = await member();
  if ("error" in m) return { ok: false, error: m.error! };
  const ids = z.array(z.uuid()).max(50).safeParse(goalIds);
  if (!ids.success || (courseId !== null && !z.uuid().safeParse(courseId).success)) return { ok: false, error: "Not found." };
  if (courseId) {
    const [c] = await db.select({ id: courses.id }).from(courses).where(and(eq(courses.id, courseId), eq(courses.userId, m.user.id)));
    if (!c) return { ok: false, error: "Course not found." };
  }
  await db
    .update(goals)
    .set({ courseId })
    .where(and(inArray(goals.id, ids.data), eq(goals.userId, m.user.id)));
  refresh();
  return { ok: true };
}
