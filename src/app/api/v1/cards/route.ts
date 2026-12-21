import { and, asc, count, eq, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { flashcards } from "@/db/schema";
import { apiAuth, apiError, apiJson, readJson } from "@/lib/api/http";

/**
 * Flashcards in the token owner's Study tab.
 *
 *   GET  ?deck=<name>&due=1  cards (words only; picture sides say so), due first
 *   POST { deck?, cards: [{ front, back }] }  adds word cards (up to 200;
 *        one already in that deck with the same front and back is skipped)
 */

const MAX_CARDS = 5000;

export async function GET(request: Request) {
  const user = await apiAuth(request);
  if (user instanceof Response) return user;
  const q = new URL(request.url).searchParams;
  const deck = q.get("deck");
  const rows = await db
    .select({
      id: flashcards.id,
      deck: flashcards.deck,
      front: flashcards.front,
      back: flashcards.back,
      picture: flashcards.imageSide,
      dueAt: flashcards.dueAt,
      paused: flashcards.suspended,
      reviews: flashcards.reviews,
    })
    .from(flashcards)
    .where(
      and(
        eq(flashcards.userId, user.id),
        deck ? eq(flashcards.deck, deck.slice(0, 120)) : undefined,
        q.get("due") === "1" ? and(lte(flashcards.dueAt, sql`now()`), eq(flashcards.suspended, false)) : undefined,
      ),
    )
    .orderBy(asc(flashcards.dueAt))
    .limit(500);
  return apiJson({ cards: rows.map((r) => ({ ...r, dueAt: r.dueAt.toISOString() })) });
}

const postSchema = z.object({
  deck: z.string().trim().min(1).max(120).default("Cards"),
  cards: z
    .array(z.object({ front: z.string().trim().min(1).max(2000), back: z.string().trim().min(1).max(2000) }))
    .min(1)
    .max(200),
});

export async function POST(request: Request) {
  const user = await apiAuth(request);
  if (user instanceof Response) return user;
  const body = await readJson(request, postSchema);
  if (body instanceof Response) return body;
  const have = await db
    .select({ front: flashcards.front, back: flashcards.back })
    .from(flashcards)
    .where(and(eq(flashcards.userId, user.id), eq(flashcards.deck, body.deck)));
  const seen = new Set(have.map((h) => `${h.front}\n${h.back}`));
  const fresh = body.cards.filter((c) => {
    const k = `${c.front}\n${c.back}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const [{ n }] = await db.select({ n: count() }).from(flashcards).where(eq(flashcards.userId, user.id));
  if (n + fresh.length > MAX_CARDS) return apiError(409, `That would be more than ${MAX_CARDS} cards. Delete some first.`);
  if (fresh.length)
    await db.insert(flashcards).values(fresh.map((c) => ({ userId: user.id, deck: body.deck, front: c.front, back: c.back })));
  return apiJson({ deck: body.deck, made: fresh.length, skipped: body.cards.length - fresh.length }, 201);
}
