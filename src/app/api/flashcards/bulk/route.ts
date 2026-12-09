import { and, count, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { drawings, flashcards } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth/session";
import { limiters } from "@/lib/auth/rate-limit";
import { membershipRequiredResponse } from "@/lib/billing/membership";
import { getRole } from "@/lib/collab/access";

/**
 * Make several word-only flashcards at once (JSON): { cards: [{ front,
 * back }], deck?, drawingId? }, as from a mind map. A card you already have
 * in that deck (same front and back) isn't made again. The deck is the
 * drawing's title, or `deck`, or "Cards".
 */

const MAX_CARDS = 5000;
const bodySchema = z.object({
  cards: z
    .array(z.object({ front: z.string().trim().min(1).max(2000), back: z.string().trim().min(1).max(2000) }))
    .min(1)
    .max(200),
  deck: z.string().trim().min(1).max(120).optional(),
  drawingId: z.uuid().optional(),
});

export async function POST(request: Request) {
  const { user } = await getCurrentSession();
  if (!user) return Response.json({ error: "Sign in to make flashcards." }, { status: 401 });
  const notMember = await membershipRequiredResponse(user.id, "Flashcards");
  if (notMember) return notMember;
  if (!(await limiters.flashcardsByUser.consume(user.id)).ok) {
    return Response.json({ error: "That's a lot of cards at once. Try again in a moment." }, { status: 429 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Send up to 200 cards, each with a front and a back." }, { status: 422 });
  const { cards, drawingId } = parsed.data;

  let deck = parsed.data.deck ?? "Cards";
  if (drawingId) {
    if (!(await getRole(drawingId, user.id))) return Response.json({ error: "Drawing not found." }, { status: 404 });
    if (!parsed.data.deck) {
      const [d] = await db.select({ title: drawings.title }).from(drawings).where(eq(drawings.id, drawingId));
      if (d) deck = d.title;
    }
  }

  const have = await db
    .select({ front: flashcards.front, back: flashcards.back })
    .from(flashcards)
    .where(and(eq(flashcards.userId, user.id), eq(flashcards.deck, deck), inArray(flashcards.front, [...new Set(cards.map((c) => c.front))])));
  const known = new Set(have.map((h) => `${h.front}\n${h.back}`));
  const fresh = cards.filter((c, i) => {
    const k = `${c.front}\n${c.back}`;
    if (known.has(k)) return false;
    known.add(k);
    return cards.findIndex((o) => o.front === c.front && o.back === c.back) === i;
  });
  if (!fresh.length) return Response.json({ ok: true, made: 0, skipped: cards.length, deck });

  const [{ n }] = await db.select({ n: count() }).from(flashcards).where(eq(flashcards.userId, user.id));
  if (n + fresh.length > MAX_CARDS) {
    return Response.json({ error: `That would be more than ${MAX_CARDS} cards, the most there can be. Delete some first.` }, { status: 409 });
  }
  await db.insert(flashcards).values(fresh.map((c) => ({ userId: user.id, drawingId: drawingId ?? null, deck, front: c.front, back: c.back })));
  return Response.json({ ok: true, made: fresh.length, skipped: cards.length - fresh.length, deck }, { status: 201 });
}
