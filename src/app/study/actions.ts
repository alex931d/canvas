"use server";

import { randomBytes } from "node:crypto";
import { and, count, eq, inArray, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { cardReviews, decks, flashcards } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth/session";
import { getMembership } from "@/lib/billing/membership";
import { recordEvents } from "@/lib/buddy/progress";
import { courseById } from "@/lib/learn/catalog";
import { courseDeck, lessonCards } from "@/lib/study/course-decks";
import { forExam, schedule, type Grade } from "@/lib/study/schedule";

/*
 * Studying and managing flashcards. Each action checks the session and the
 * membership itself and only touches the signed-in person's cards.
 */

const idSchema = z.uuid();
const gradeSchema = z.enum(["again", "good", "easy"]);

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function member() {
  const { user } = await getCurrentSession();
  if (!user || !(await getMembership(user.id)).isMember) return null;
  return user;
}

const reviewSchema = z.object({
  mode: z.enum(["due", "cram", "weak"]).default("due"),
  typed: z.enum(["right", "close", "wrong"]).nullable().default(null),
  ms: z.number().int().min(0).max(3_600_000).default(0),
});
export type ReviewOptions = z.input<typeof reviewSchema>;

/**
 * Record an answer; returns when the card is due next. Cramming doesn't move
 * a card's schedule, and nor does reviewing a weak spot that isn't due yet:
 * both are extra practice. A deck's exam date keeps cards from being left
 * until after it.
 */
export async function reviewCard(id: string, grade: Grade, options: ReviewOptions = {}): Promise<Result<{ box: number; dueAt: string }>> {
  const user = await member();
  if (!user) return { ok: false, error: "Sign in with a membership to study." };
  const opts = reviewSchema.safeParse(options);
  if (!idSchema.safeParse(id).success || !gradeSchema.safeParse(grade).success || !opts.success) return { ok: false, error: "Unknown card." };
  const { mode, typed, ms } = opts.data;

  const [card] = await db
    .select({ box: flashcards.box, dueAt: flashcards.dueAt, deck: flashcards.deck, exam: decks.examDate })
    .from(flashcards)
    .leftJoin(decks, and(eq(decks.userId, flashcards.userId), eq(decks.name, flashcards.deck)))
    .where(and(eq(flashcards.id, id), eq(flashcards.userId, user.id)));
  if (!card) return { ok: false, error: "That card was deleted." };

  await db.insert(cardReviews).values({ userId: user.id, cardId: id, deck: card.deck, grade, mode, typed, ms: Math.min(ms, 120_000) });
  // For the study buddies: one more card answered today.
  await recordEvents(db, user.id, [{ kind: "review" }]);
  const practice = mode === "cram" || (mode === "weak" && card.dueAt.getTime() > Date.now());
  if (practice) {
    await db.update(flashcards).set({ reviews: sql`${flashcards.reviews} + 1`, lastReviewedAt: new Date() }).where(eq(flashcards.id, id));
    return { ok: true, box: card.box, dueAt: card.dueAt.toISOString() };
  }
  const next = schedule(card.box, grade);
  const dueAt = forExam(next.dueAt, card.exam);
  await db
    .update(flashcards)
    .set({
      box: next.box,
      dueAt,
      reviews: sql`${flashcards.reviews} + 1`,
      lapses: next.lapse ? sql`${flashcards.lapses} + 1` : flashcards.lapses,
      lastReviewedAt: new Date(),
    })
    .where(and(eq(flashcards.id, id), eq(flashcards.userId, user.id)));
  return { ok: true, box: next.box, dueAt: dueAt.toISOString() };
}

const textSchema = z.string().trim().max(2000);

export async function updateCard(id: string, front: string, back: string): Promise<Result> {
  const user = await member();
  if (!user) return { ok: false, error: "Sign in with a membership to edit cards." };
  const f = textSchema.safeParse(front);
  const b = textSchema.safeParse(back);
  if (!idSchema.safeParse(id).success || !f.success || !b.success) return { ok: false, error: "Check the card's text." };
  const [card] = await db
    .select({ imageSide: flashcards.imageSide })
    .from(flashcards)
    .where(and(eq(flashcards.id, id), eq(flashcards.userId, user.id)));
  if (!card) return { ok: false, error: "That card was deleted." };
  if ((!f.data && card.imageSide !== "front") || (!b.data && card.imageSide !== "back")) {
    return { ok: false, error: "Put something on both sides of the card." };
  }
  await db
    .update(flashcards)
    .set({ front: f.data, back: b.data })
    .where(and(eq(flashcards.id, id), eq(flashcards.userId, user.id)));
  refresh();
  return { ok: true };
}

export async function deleteCard(id: string): Promise<Result> {
  const user = await member();
  if (!user) return { ok: false, error: "Sign in with a membership to manage cards." };
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Unknown card." };
  await db.delete(flashcards).where(and(eq(flashcards.id, id), eq(flashcards.userId, user.id)));
  refresh();
  return { ok: true };
}

/** Start a card over as new (due now). */
export async function resetCard(id: string): Promise<Result> {
  const user = await member();
  if (!user) return { ok: false, error: "Sign in with a membership to manage cards." };
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Unknown card." };
  await db
    .update(flashcards)
    .set({ box: 0, dueAt: new Date() })
    .where(and(eq(flashcards.id, id), eq(flashcards.userId, user.id)));
  refresh();
  return { ok: true };
}

/** Pause a card (left out of reviews) or resume it. */
export async function setPaused(id: string, paused: boolean): Promise<Result> {
  const user = await member();
  if (!user) return { ok: false, error: "Sign in with a membership to manage cards." };
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Unknown card." };
  await db
    .update(flashcards)
    .set({ suspended: !!paused })
    .where(and(eq(flashcards.id, id), eq(flashcards.userId, user.id)));
  refresh();
  return { ok: true };
}

const deckName = z.string().trim().min(1, "Name the deck.").max(120, "That's a long name: keep it under 120 characters.");

/**
 * Rename a deck. Renaming it to a deck that already exists merges the two
 * (the other deck's exam date and sharing stay).
 */
export async function renameDeck(from: string, to: string): Promise<Result<{ merged: boolean }>> {
  const user = await member();
  if (!user) return { ok: false, error: "Sign in with a membership to manage decks." };
  const a = deckName.safeParse(from);
  const b = deckName.safeParse(to);
  if (!a.success) return { ok: false, error: "Unknown deck." };
  if (!b.success) return { ok: false, error: b.error.issues[0].message };
  if (a.data === b.data) return { ok: true, merged: false };
  const [{ n }] = await db.select({ n: count() }).from(flashcards).where(and(eq(flashcards.userId, user.id), eq(flashcards.deck, b.data)));
  await db.transaction(async (tx) => {
    await tx.update(flashcards).set({ deck: b.data }).where(and(eq(flashcards.userId, user.id), eq(flashcards.deck, a.data)));
    await tx.update(cardReviews).set({ deck: b.data }).where(and(eq(cardReviews.userId, user.id), eq(cardReviews.deck, a.data)));
    if (n > 0) await tx.delete(decks).where(and(eq(decks.userId, user.id), eq(decks.name, a.data)));
    else await tx.update(decks).set({ name: b.data }).where(and(eq(decks.userId, user.id), eq(decks.name, a.data)));
  });
  refresh();
  return { ok: true, merged: n > 0 };
}

/** Move cards to another deck (new or existing): how a deck is split. */
export async function moveCards(ids: string[], deck: string): Promise<Result<{ moved: number }>> {
  const user = await member();
  if (!user) return { ok: false, error: "Sign in with a membership to manage decks." };
  const name = deckName.safeParse(deck);
  if (!name.success) return { ok: false, error: name.error.issues[0].message };
  const valid = ids.filter((id) => idSchema.safeParse(id).success).slice(0, 500);
  if (!valid.length) return { ok: false, error: "Choose some cards first." };
  const moved = await db
    .update(flashcards)
    .set({ deck: name.data })
    .where(and(eq(flashcards.userId, user.id), inArray(flashcards.id, valid)))
    .returning({ id: flashcards.id });
  refresh();
  return { ok: true, moved: moved.length };
}

async function deckExists(userId: string, deck: string) {
  const [{ n }] = await db.select({ n: count() }).from(flashcards).where(and(eq(flashcards.userId, userId), eq(flashcards.deck, deck)));
  return n > 0;
}

/**
 * Set (or clear) the exam a deck is for. Cards already scheduled past it are
 * brought forward so they're all seen before the day.
 */
export async function setExamDate(deck: string, date: string | null): Promise<Result> {
  const user = await member();
  if (!user) return { ok: false, error: "Sign in with a membership to manage decks." };
  const name = deckName.safeParse(deck);
  if (!name.success || !(await deckExists(user.id, name.data))) return { ok: false, error: "Unknown deck." };
  if (date !== null) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return { ok: false, error: "Choose a date." };
    if (Date.parse(`${date}T23:59:59Z`) < Date.now() - 86_400_000) return { ok: false, error: "Choose a day that hasn't passed." };
  }
  await db
    .insert(decks)
    .values({ userId: user.id, name: name.data, examDate: date })
    .onConflictDoUpdate({ target: [decks.userId, decks.name], set: { examDate: date } });
  if (date) {
    const cards = await db
      .select({ id: flashcards.id, dueAt: flashcards.dueAt })
      .from(flashcards)
      .where(and(eq(flashcards.userId, user.id), eq(flashcards.deck, name.data)));
    for (const c of cards) {
      const due = forExam(c.dueAt, date);
      if (due.getTime() !== c.dueAt.getTime()) await db.update(flashcards).set({ dueAt: due }).where(eq(flashcards.id, c.id));
    }
  }
  refresh();
  return { ok: true };
}

/** Make a link anyone can use to copy the deck (or stop sharing it). */
export async function shareDeck(deck: string, on: boolean): Promise<Result<{ shareId: string | null }>> {
  const user = await member();
  if (!user) return { ok: false, error: "Sign in with a membership to share decks." };
  const name = deckName.safeParse(deck);
  if (!name.success || !(await deckExists(user.id, name.data))) return { ok: false, error: "Unknown deck." };
  const shareId = on ? randomBytes(9).toString("base64url") : null;
  const [row] = await db
    .insert(decks)
    .values({ userId: user.id, name: name.data, shareId, sharedAt: on ? new Date() : null })
    .onConflictDoUpdate({
      target: [decks.userId, decks.name],
      // Keep an existing link when sharing again.
      set: on ? { shareId: sql`coalesce(${decks.shareId}, ${shareId})`, sharedAt: new Date() } : { shareId: null, sharedAt: null },
    })
    .returning({ shareId: decks.shareId });
  refresh();
  return { ok: true, shareId: row.shareId };
}

const MAX_CARDS = 5000;

/** Copy a shared deck into your own cards (once: copying again adds only new cards). */
export async function copySharedDeck(shareId: string): Promise<Result<{ added: number; deck: string }>> {
  const user = await member();
  if (!user) return { ok: false, error: "Sign in with a membership to copy decks." };
  if (!/^[\w-]{6,40}$/.test(shareId)) return { ok: false, error: "That link doesn't work any more." };
  const [shared] = await db.select().from(decks).where(eq(decks.shareId, shareId));
  if (!shared) return { ok: false, error: "That link doesn't work any more." };
  const cards = await db
    .select()
    .from(flashcards)
    .where(and(eq(flashcards.userId, shared.userId), eq(flashcards.deck, shared.name)))
    .limit(1000);
  const [{ n }] = await db.select({ n: count() }).from(flashcards).where(eq(flashcards.userId, user.id));
  const room = Math.max(0, MAX_CARDS - n);
  const rows = cards.slice(0, room).map((c) => ({
    userId: user.id,
    deck: shared.name,
    front: c.front,
    back: c.back,
    image: c.image,
    imageMimeType: c.imageMimeType,
    imageSide: c.imageSide,
    imageWidth: c.imageWidth,
    imageHeight: c.imageHeight,
    sourceRef: `shared:${shareId}:${c.id}`,
  }));
  const added = rows.length ? await db.insert(flashcards).values(rows).onConflictDoNothing().returning({ id: flashcards.id }) : [];
  refresh();
  return { ok: true, added: added.length, deck: shared.name };
}

/** Add a finished lesson's questions as cards (in the course's deck). */
export async function addLessonDeck(courseId: string, lessonId: string): Promise<Result<{ added: number; deck: string }>> {
  const user = await member();
  if (!user) return { ok: false, error: "Sign in with a membership to add cards." };
  const course = courseById(String(courseId));
  const lesson = course?.lessons.find((l) => l.id === lessonId);
  if (!course || !lesson) return { ok: false, error: "Unknown lesson." };
  const ready = lessonCards(course, lesson);
  if (!ready.length) return { ok: false, error: "That lesson has no questions to make cards from." };
  const deck = courseDeck(course);
  const added = await db
    .insert(flashcards)
    .values(ready.map((c) => ({ userId: user.id, deck, front: c.front, back: c.back, sourceRef: c.sourceRef })))
    .onConflictDoNothing()
    .returning({ id: flashcards.id });
  refresh();
  return { ok: true, added: added.length, deck };
}

