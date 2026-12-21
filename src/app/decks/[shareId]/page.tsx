import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { and, asc, count, eq } from "drizzle-orm";
import { db } from "@/db";
import { decks, flashcards, users } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth/session";
import { getMembership } from "@/lib/billing/membership";
import { ChatMarkdown } from "@/components/editor/chat-markdown";
import { Button } from "@/components/kit";
import { CopyDeckButton } from "@/components/study/copy-deck-button";

export const metadata: Metadata = { title: "Shared flashcards", robots: { index: false } };

/*
 * A deck someone shared from their Study tab: a look at its cards, and a
 * button to copy them into your own (src/app/study/actions.ts copySharedDeck).
 * Their progress isn't shared, only the cards.
 */
async function SharedDeck({ params }: PageProps<"/decks/[shareId]">) {
  await io();
  const { shareId } = await params;
  if (!/^[\w-]{6,40}$/.test(shareId)) notFound();
  const [deck] = await db
    .select({ userId: decks.userId, name: decks.name, owner: users.name })
    .from(decks)
    .innerJoin(users, eq(users.id, decks.userId))
    .where(eq(decks.shareId, shareId));
  if (!deck) notFound();
  const where = and(eq(flashcards.userId, deck.userId), eq(flashcards.deck, deck.name));
  const [[{ n }], sample, { user }] = await Promise.all([
    db.select({ n: count() }).from(flashcards).where(where),
    db
      .select({ id: flashcards.id, front: flashcards.front, back: flashcards.back, picture: flashcards.imageSide })
      .from(flashcards)
      .where(where)
      .orderBy(asc(flashcards.createdAt))
      .limit(8),
    getCurrentSession(),
  ]);
  const member = user ? (await getMembership(user.id)).isMember : false;
  const mine = user?.id === deck.userId;
  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-12" data-testid="shared-deck">
      <Link href="/" className="font-bold text-green">
        Studiables
      </Link>
      <h1 className="headline mt-4 text-[40px] leading-tight">{deck.name}</h1>
      <p className="mt-1 text-muted-foreground">
        {n} {n === 1 ? "flashcard" : "flashcards"}, shared by {deck.owner.split(" ")[0]}.
      </p>
      <div className="mt-6">
        {mine ? (
          <p className="text-sm text-muted-foreground">This is your deck. Anyone with this link can copy it.</p>
        ) : member ? (
          <CopyDeckButton shareId={shareId} />
        ) : user ? (
          <Button asChild>
            <Link href="/pricing">Copy it with a membership</Link>
          </Button>
        ) : (
          <Button asChild>
            <Link href={`/signup?next=${encodeURIComponent(`/decks/${shareId}`)}`}>Sign up to study these</Link>
          </Button>
        )}
      </div>
      <ul className="mt-10 grid gap-3 sm:grid-cols-2">
        {sample.map((c) => (
          <li key={c.id} className="study-ruled relative overflow-hidden rounded-2xl bg-card p-5 pt-6 shadow-sm">
            <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-green" />
            <div className="font-semibold">{c.picture === "front" && !c.front ? "Picture question" : <ChatMarkdown text={c.front} />}</div>
            <div className="mt-6 text-sm text-muted-foreground">
              {c.picture === "back" && !c.back ? "Picture answer" : <ChatMarkdown text={c.back} />}
            </div>
          </li>
        ))}
      </ul>
      {n > sample.length ? <p className="mt-4 text-sm text-muted-foreground">And {n - sample.length} more.</p> : null}
    </main>
  );
}

export default function Page(props: PageProps<"/decks/[shareId]">) {
  return (
    <Suspense fallback={<main className="min-h-dvh" />}>
      <SharedDeck {...props} />
    </Suspense>
  );
}
