import "server-only";

import { and, asc, desc, eq, gte, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { cardReviews, decks, flashcards, goalSteps, goals, lessonProgress } from "@/db/schema";
import { COURSES } from "@/lib/learn/catalog";
import { courseDeck, lessonCards } from "./course-decks";

/*
 * What the Study tab shows besides the cards: how much was studied when
 * (by hour, so the browser can put it into the student's own days for the
 * streak, today and the calendar), weak spots, deck settings, and decks
 * ready to add from courses and goals.
 */

/** Hours of the last `days` days with reviews in them: [hour start (ms), answers, milliseconds studied]. */
export async function reviewHours(userId: string, days = 120): Promise<[number, number, number][]> {
  const hour = sql<string>`date_trunc('hour', ${cardReviews.at})`;
  const rows = await db
    .select({ hour, n: sql<number>`count(*)::int`, ms: sql<number>`coalesce(sum(${cardReviews.ms}), 0)::int` })
    .from(cardReviews)
    .where(and(eq(cardReviews.userId, userId), gte(cardReviews.at, sql`now() - make_interval(days => ${days})`)))
    .groupBy(hour)
    .orderBy(asc(hour));
  return rows.map((r) => [new Date(r.hour).getTime(), r.n, r.ms]);
}

export type WeakCard = { id: string; deck: string; front: string; drawingId: string | null; again: number; answers: number };

/**
 * Cards most often forgotten lately: two or more "Again" in the last 60
 * days, or lapsed twice, worst first.
 */
export async function weakCards(userId: string, limit = 12): Promise<WeakCard[]> {
  const again = sql<number>`count(*) filter (where ${cardReviews.grade} = 'again')::int`;
  const rows = await db
    .select({
      id: flashcards.id,
      deck: flashcards.deck,
      front: flashcards.front,
      drawingId: flashcards.drawingId,
      lapses: flashcards.lapses,
      again,
      answers: sql<number>`count(${cardReviews.id})::int`,
    })
    .from(flashcards)
    .leftJoin(cardReviews, and(eq(cardReviews.cardId, flashcards.id), gte(cardReviews.at, sql`now() - interval '60 days'`)))
    .where(and(eq(flashcards.userId, userId), eq(flashcards.suspended, false)))
    .groupBy(flashcards.id)
    .having(sql`count(*) filter (where ${cardReviews.grade} = 'again') >= 2 or ${flashcards.lapses} >= 2`)
    .orderBy(desc(sql`count(*) filter (where ${cardReviews.grade} = 'again') + ${flashcards.lapses}`), desc(flashcards.lapses))
    .limit(limit);
  return rows.map((r) => ({
    id: r.id,
    deck: r.deck,
    front: r.front,
    drawingId: r.drawingId,
    again: Math.max(r.again, r.lapses),
    answers: r.answers,
  }));
}

export type DeckSettings = { name: string; examDate: string | null; shareId: string | null };

export async function deckSettings(userId: string): Promise<DeckSettings[]> {
  return db.select({ name: decks.name, examDate: decks.examDate, shareId: decks.shareId }).from(decks).where(eq(decks.userId, userId));
}

export type ReadyDeck = { kind: "lesson"; courseId: string; lessonId: string; deck: string; title: string; cards: number };

/** Lessons the student finished whose questions aren't in their cards yet. */
export async function readyLessonDecks(userId: string): Promise<ReadyDeck[]> {
  const done = await db
    .select({ courseId: lessonProgress.courseId, lessonId: lessonProgress.lessonId })
    .from(lessonProgress)
    .where(and(eq(lessonProgress.userId, userId), isNotNull(lessonProgress.completedAt)))
    .orderBy(desc(lessonProgress.completedAt))
    .limit(40);
  if (!done.length) return [];
  const have = new Set(
    (
      await db
        .select({ ref: flashcards.sourceRef })
        .from(flashcards)
        .where(and(eq(flashcards.userId, userId), sql`${flashcards.sourceRef} like 'course:%'`))
    ).map((r) => r.ref),
  );
  const out: ReadyDeck[] = [];
  for (const d of done) {
    const course = COURSES.find((c) => c.id === d.courseId);
    const lesson = course?.lessons.find((l) => l.id === d.lessonId);
    if (!course || !lesson) continue;
    const cards = lessonCards(course, lesson).filter((c) => !have.has(c.sourceRef));
    if (cards.length)
      out.push({
        kind: "lesson",
        courseId: course.id,
        lessonId: lesson.id,
        deck: courseDeck(course),
        title: lesson.title,
        cards: cards.length,
      });
  }
  return out.slice(0, 8);
}

export type GoalStepDeck = { stepId: string; goal: string; title: string };

/** Steps of active goals that are still being learned: each can become an AI-made deck. */
export async function goalStepsToStudy(userId: string): Promise<GoalStepDeck[]> {
  const rows = await db
    .select({ stepId: goalSteps.id, goal: goals.title, title: goalSteps.title })
    .from(goalSteps)
    .innerJoin(goals, eq(goals.id, goalSteps.goalId))
    .where(and(eq(goals.userId, userId), eq(goals.status, "active"), sql`${goalSteps.status} <> 'mastered'`))
    .orderBy(desc(goals.createdAt), asc(goalSteps.position))
    .limit(6);
  return rows;
}
