import "server-only";

import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { courseCertificates, users, type CourseCertificate } from "@/db/schema";
import { courseById } from "./catalog";
import { courseProgress } from "./data";
import { courseStanding } from "./standing";

/*
 * Certificates for finishing a course: every lesson done, which for a
 * chapter test means passed. One per person and course, issued the moment
 * the last lesson is done (or the next time the course page is opened).
 * Private until its owner shares the link.
 */

/** An unguessable code for a certificate's link: 16 letters and digits. */
function newCode() {
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
  return Array.from(randomBytes(16), (b) => alphabet[b % alphabet.length]).join(
    "",
  );
}

export async function certificateOf(
  userId: string,
  courseId: string,
): Promise<CourseCertificate | null> {
  const [row] = await db
    .select()
    .from(courseCertificates)
    .where(
      and(
        eq(courseCertificates.userId, userId),
        eq(courseCertificates.courseId, courseId),
      ),
    );
  return row ?? null;
}

export async function certificateById(
  id: string,
): Promise<CourseCertificate | null> {
  if (!/^[a-z0-9]{8,32}$/.test(id)) return null;
  const [row] = await db
    .select()
    .from(courseCertificates)
    .where(eq(courseCertificates.id, id));
  return row ?? null;
}

export async function certificatesOf(
  userId: string,
): Promise<CourseCertificate[]> {
  return db
    .select()
    .from(courseCertificates)
    .where(eq(courseCertificates.userId, userId));
}

/** Issue the course's certificate if they've finished it (and have none yet). Returns it, or null if not finished. */
export async function issueIfComplete(
  userId: string,
  courseId: string,
): Promise<CourseCertificate | null> {
  const course = courseById(courseId);
  if (!course) return null;
  const existing = await certificateOf(userId, courseId);
  if (existing) return existing;
  const standing = courseStanding(
    course,
    await courseProgress(userId, courseId),
  );
  if (!standing.complete) return null;
  const [user] = await db
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, userId));
  const scores = Object.fromEntries(
    standing.tests.map((t) => [t.id, { right: t.right, total: t.total }]),
  );
  await db
    .insert(courseCertificates)
    .values({
      id: newCode(),
      userId,
      courseId,
      name: user?.name?.trim() || "A learner",
      scores,
    })
    .onConflictDoNothing();
  return certificateOf(userId, courseId);
}

/** Share or stop sharing a certificate, or change the name on it. Only its owner can. */
export async function updateCertificate(
  userId: string,
  id: string,
  change: { shared?: boolean; name?: string },
) {
  const set: Partial<Pick<CourseCertificate, "shared" | "name">> = {};
  if (change.shared !== undefined) set.shared = change.shared;
  if (change.name !== undefined)
    set.name = change.name.trim().slice(0, 80) || "A learner";
  if (!Object.keys(set).length) return null;
  const [row] = await db
    .update(courseCertificates)
    .set(set)
    .where(
      and(eq(courseCertificates.id, id), eq(courseCertificates.userId, userId)),
    )
    .returning();
  return row ?? null;
}
