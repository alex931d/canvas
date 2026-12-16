import "server-only";

import { randomBytes } from "node:crypto";
import { and, desc, eq, gte, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  aiTests,
  courseCertificates,
  drawings,
  flashcards,
  lessonProgress,
  users,
  weeklyEmails,
} from "@/db/schema";
import { sendEmail } from "@/lib/email/send";
import { weeklySummaryEmail } from "@/lib/email/templates";
import { courseById } from "@/lib/learn/catalog";

/*
 * The weekly "here's what you studied" email. On Sunday evening (SEND_HOUR
 * UTC) the hourly job (src/instrumentation.ts) sums up the seven days just
 * gone for everyone who studied in them: the days they studied and their
 * streak, flashcards reviewed, tests taken, boards worked on, lessons
 * finished with each course's progress, and certificates earned. Nobody
 * gets an empty one: a week with nothing in it is marked done and skipped.
 *
 * It's on unless switched off, in Settings or with the link at the bottom of
 * each email (and the List-Unsubscribe header, so a mail app's own
 * "Unsubscribe" works in one click). Only one server sends at a time (an
 * advisory lock), and each week is sent at most once per person.
 */

export const SEND_DAY = 0; // Sunday
export const SEND_HOUR = 17;
const DAY_MS = 86_400_000;
/** pg_try_advisory_xact_lock key: "canvas weekly email". */
const WEEKLY_LOCK = 742_031_907;
/**
 * How long after the send time a week's summary may still go out. A server
 * that was down on Sunday doesn't send last week's on Wednesday; it waits for
 * the next one. WEEKLY_EMAIL_WINDOW_HOURS changes it (the tests use a week).
 */
const windowMs = () =>
  (Number(process.env.WEEKLY_EMAIL_WINDOW_HOURS) || 24) * 3_600_000;
/** People summed up per transaction; a pass keeps going, batch after batch, until everyone due is done. */
const BATCH = 200;
/** How far back a streak is counted. */
const STREAK_DAYS = 120;

/** The most recent send time at or before `now`: Sunday 17:00 UTC. The week it sums up is the 7 days before. */
export function weekEnd(now = new Date()): Date {
  const d = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
      SEND_HOUR,
    ),
  );
  const back = (d.getUTCDay() - SEND_DAY + 7) % 7;
  d.setUTCDate(d.getUTCDate() - back);
  if (d > now) d.setUTCDate(d.getUTCDate() - 7);
  return d;
}

const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export type CourseWeek = {
  id: string;
  title: string;
  finished: number;
  done: number;
  total: number;
};

export type WeekSummary = {
  name: string;
  /** Monday to Sunday: whether anything was studied that day (UTC). */
  days: boolean[];
  /** Days in a row with something studied, up to the end of the week (Sunday may still be empty). */
  streak: number;
  cards: number;
  tests: { count: number; titles: string[] };
  boards: { count: number; titles: string[] };
  courses: CourseWeek[];
  certificates: { courseTitle: string; id: string }[];
};

/** What someone studied in the week ending at `end` (and their streak). */
export async function summarize(
  userId: string,
  end: Date,
): Promise<WeekSummary | null> {
  const start = new Date(end.getTime() - 7 * DAY_MS);
  const since = new Date(end.getTime() - STREAK_DAYS * DAY_MS);
  const inWeek = (col: Parameters<typeof gte>[0]) =>
    and(gte(col, start), lt(col, end));

  const [user] = await db
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, userId));
  if (!user) return null;

  const day = (col: unknown) =>
    sql<string>`to_char(${col} at time zone 'UTC', 'YYYY-MM-DD')`;
  const [activeDays, cards, tests, boards, lessons, certificates] =
    await Promise.all([
      // Every day with something done, for the strip and the streak.
      db.execute<{ d: string }>(sql`
      select distinct d from (
        select ${day(aiTests.finishedAt)} as d from ${aiTests}
          where ${aiTests.userId} = ${userId} and ${aiTests.finishedAt} >= ${since} and ${aiTests.finishedAt} < ${end}
        union select ${day(flashcards.lastReviewedAt)} from ${flashcards}
          where ${flashcards.userId} = ${userId} and ${flashcards.lastReviewedAt} >= ${since} and ${flashcards.lastReviewedAt} < ${end}
        union select ${day(drawings.updatedAt)} from ${drawings}
          where ${drawings.userId} = ${userId} and ${drawings.updatedAt} >= ${since} and ${drawings.updatedAt} < ${end}
        union select ${day(lessonProgress.updatedAt)} from ${lessonProgress}
          where ${lessonProgress.userId} = ${userId} and ${lessonProgress.updatedAt} >= ${since} and ${lessonProgress.updatedAt} < ${end}
      ) days`),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(flashcards)
        .where(
          and(eq(flashcards.userId, userId), inWeek(flashcards.lastReviewedAt)),
        ),
      db
        .select({ title: aiTests.title })
        .from(aiTests)
        .where(and(eq(aiTests.userId, userId), inWeek(aiTests.finishedAt)))
        .orderBy(desc(aiTests.finishedAt)),
      db
        .select({ title: drawings.title })
        .from(drawings)
        .where(and(eq(drawings.userId, userId), inWeek(drawings.updatedAt)))
        .orderBy(desc(drawings.updatedAt)),
      db
        .select({
          courseId: lessonProgress.courseId,
          touched: sql<number>`count(*) filter (where ${lessonProgress.updatedAt} >= ${start} and ${lessonProgress.updatedAt} < ${end})::int`,
          finished: sql<number>`count(*) filter (where ${lessonProgress.completedAt} >= ${start} and ${lessonProgress.completedAt} < ${end})::int`,
          done: sql<number>`count(*) filter (where ${lessonProgress.completedAt} is not null and ${lessonProgress.completedAt} < ${end})::int`,
        })
        .from(lessonProgress)
        .where(eq(lessonProgress.userId, userId))
        .groupBy(lessonProgress.courseId),
      db
        .select({
          id: courseCertificates.id,
          courseId: courseCertificates.courseId,
        })
        .from(courseCertificates)
        .where(
          and(
            eq(courseCertificates.userId, userId),
            inWeek(courseCertificates.issuedAt),
          ),
        ),
    ]);

  const active = new Set(activeDays.rows.map((r) => r.d));
  // The strip is the calendar week, Monday to the Sunday of the send time.
  const days = Array.from({ length: 7 }, (_, i) =>
    active.has(dayKey(new Date(end.getTime() - (6 - i) * DAY_MS))),
  );
  // The send time is Sunday evening, so Sunday may still be empty without breaking the streak.
  let streak = 0;
  let cursor = active.has(dayKey(end)) ? end : new Date(end.getTime() - DAY_MS);
  while (active.has(dayKey(cursor))) {
    streak++;
    cursor = new Date(cursor.getTime() - DAY_MS);
  }

  const courses: CourseWeek[] = lessons
    .filter((l) => l.touched > 0)
    .flatMap((l) => {
      const course = courseById(l.courseId);
      return course
        ? [
            {
              id: course.id,
              title: course.title,
              finished: l.finished,
              done: l.done,
              total: course.lessons.length,
            },
          ]
        : [];
    });

  return {
    name: user.name,
    days,
    streak,
    cards: cards[0]?.n ?? 0,
    tests: {
      count: tests.length,
      titles: tests.slice(0, 3).map((t) => t.title),
    },
    boards: {
      count: boards.length,
      titles: boards.slice(0, 3).map((b) => b.title || "Untitled"),
    },
    courses,
    certificates: certificates.map((c) => ({
      id: c.id,
      courseTitle: courseById(c.courseId)?.title ?? c.courseId,
    })),
  };
}

/** Whether a week has anything worth an email. */
export const studiedIn = (s: WeekSummary) =>
  s.days.some(Boolean) ||
  s.cards > 0 ||
  s.tests.count > 0 ||
  s.courses.length > 0;

// ------------------------------------------------------------ on or off

const newToken = () => randomBytes(24).toString("base64url");

/** This person's row, made the first time it's needed. */
async function rowFor(userId: string) {
  await db
    .insert(weeklyEmails)
    .values({ userId, token: newToken() })
    .onConflictDoNothing({ target: weeklyEmails.userId });
  const [row] = await db
    .select()
    .from(weeklyEmails)
    .where(eq(weeklyEmails.userId, userId));
  return row!;
}

export async function weeklyEmailOn(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ off: weeklyEmails.off })
    .from(weeklyEmails)
    .where(eq(weeklyEmails.userId, userId));
  return !row?.off;
}

export async function setWeeklyEmail(userId: string, on: boolean) {
  await rowFor(userId);
  await db
    .update(weeklyEmails)
    .set({ off: !on })
    .where(eq(weeklyEmails.userId, userId));
}

const validToken = (token: string) => /^[A-Za-z0-9_-]{20,64}$/.test(token);

/** Who an unsubscribe link belongs to, and whether it's on; null for a link that isn't one. */
export async function byToken(
  token: string,
): Promise<{ on: boolean; email: string } | null> {
  if (!validToken(token)) return null;
  const [row] = await db
    .select({ off: weeklyEmails.off, email: users.email })
    .from(weeklyEmails)
    .innerJoin(users, eq(users.id, weeklyEmails.userId))
    .where(eq(weeklyEmails.token, token));
  return row ? { on: !row.off, email: row.email } : null;
}

/** Turn the email on or off from its link. False when the link isn't one. */
export async function setByToken(token: string, on: boolean): Promise<boolean> {
  if (!validToken(token)) return false;
  const done = await db
    .update(weeklyEmails)
    .set({ off: !on })
    .where(eq(weeklyEmails.token, token))
    .returning({ id: weeklyEmails.userId });
  return done.length > 0;
}

// ------------------------------------------------------------ sending

/** Where emails link to: APP_URL, or this machine while developing; null when unknown. */
function siteForEmails(): string | null {
  const url = process.env.APP_URL?.trim().replace(/\/+$/, "");
  if (url) return url;
  return process.env.NODE_ENV === "production"
    ? null
    : `http://localhost:${process.env.PORT ?? 3000}`;
}

export type WeeklyResult = { sent: number; skipped: number };

/**
 * One pass: everyone due for last week's summary (verified, not switched
 * off, signed up before the week ended, not yet done for it). Null when
 * another server is already sending.
 */
export async function sendWeeklyEmails(
  now = new Date(),
): Promise<WeeklyResult | null> {
  const end = weekEnd(now);
  const site = siteForEmails();
  if (!site) return { sent: 0, skipped: 0 }; // links are the point: wait until APP_URL is set
  if (now.getTime() - end.getTime() > windowMs())
    return { sent: 0, skipped: 0 };
  const total: WeeklyResult = { sent: 0, skipped: 0 };
  for (;;) {
    const batch = await sendBatch(end, site);
    if (!batch) return total.sent || total.skipped ? total : null;
    total.sent += batch.sent;
    total.skipped += batch.skipped;
    if (batch.sent + batch.skipped < BATCH) return total;
  }
}

/** Up to BATCH people's summaries, under the lock; null when another server holds it. */
async function sendBatch(
  end: Date,
  site: string,
): Promise<WeeklyResult | null> {
  return db.transaction(async (tx) => {
    const lock = await tx.execute<{ ok: boolean }>(
      sql`select pg_try_advisory_xact_lock(${WEEKLY_LOCK}) as ok`,
    );
    if (!lock.rows[0]?.ok) return null;
    const due = await tx
      .select({ id: users.id, email: users.email })
      .from(users)
      .leftJoin(weeklyEmails, eq(weeklyEmails.userId, users.id))
      .where(
        and(
          eq(users.emailVerified, true),
          lt(users.createdAt, end),
          or(
            isNull(weeklyEmails.userId),
            and(
              eq(weeklyEmails.off, false),
              or(isNull(weeklyEmails.lastWeek), lt(weeklyEmails.lastWeek, end)),
            ),
          ),
        ),
      )
      .limit(BATCH);
    const result: WeeklyResult = { sent: 0, skipped: 0 };
    for (const person of due) {
      const row = await rowFor(person.id);
      const summary = await summarize(person.id, end);
      if (summary && studiedIn(summary)) {
        const unsubscribe = `${site}/api/unsubscribe/${row.token}`;
        const message = weeklySummaryEmail(summary, {
          site,
          settingsLink: `${site}/settings#emails`,
          unsubscribeLink: `${site}/unsubscribe/${row.token}`,
        });
        try {
          await sendEmail(
            { to: person.email, ...message, unsubscribe },
            { priority: "bulk", kind: "weekly summary" },
          );
          result.sent++;
        } catch (err) {
          console.error(
            `[weekly] couldn't queue the summary for ${person.email}:`,
            err,
          );
          throw err; // the queue (the database) is down: stop, and try again next pass
        }
      } else {
        result.skipped++;
      }
      await tx
        .update(weeklyEmails)
        .set({ lastWeek: end })
        .where(eq(weeklyEmails.userId, person.id));
    }
    return result;
  });
}
