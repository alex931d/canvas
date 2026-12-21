
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { StaffSidebarLink } from "@/components/admin/staff-sidebar-link";
import { AppSidebar } from "@/components/app-sidebar";
import { MainNavLinks } from "@/components/main-nav";
import { StudyBuddies } from "@/components/buddy/study-buddies";
import { CardList } from "@/components/study/card-list";
import { StudySession } from "@/components/study/study-session";
import { Skeleton } from "@/components/kit";

import { HeaderUserSlot } from "@/components/header-user-slot";
import { HeaderUserMenu, SidebarUserMenu } from "@/components/user-menu";
import { requireMember } from "@/lib/billing/membership";
import { allCards, cardsByIds, cramCards, dueCards, listDecks } from "@/lib/study/cards";
import { deckSettings, goalStepsToStudy, readyLessonDecks, reviewHours, weakCards } from "@/lib/study/stats";
import { StudyToday } from "@/components/study/study-today";
import { DeckBar } from "@/components/study/deck-bar";
import { examLabel } from "@/lib/study/schedule";
import { ReadyDecks, StudyHeaderActions } from "@/components/study/study-tools";
import type { BoardChoice } from "@/components/study/ai-cards-dialog";
import { Button } from "@/components/kit";
import { db } from "@/db";
import { drawings } from "@/db/schema";
import { desc, eq, sql } from "drizzle-orm";
import { siteOrigin } from "@/lib/site-url";
import { Reveal } from "@/components/motion/reveal";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Study" };

async function SidebarUser() {
  const user = await requireMember();
  return (
    <>
      <SidebarUserMenu user={user} />
      {/* Floats over the page (through a portal). */}
      <StudyBuddies />
    </>
  );
}

async function HeaderUser() {
  const user = await requireMember();
  return <HeaderUserMenu user={user} className="md:hidden" />;
}

/** Review flashcards that are due, by deck, and manage them. */
export default function StudyPage({ searchParams }: PageProps<"/study">) {
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <AppSidebar
        footer={
          <Suspense fallback={<div className="mx-4 h-14" />}>
            <SidebarUser />
          </Suspense>
        }
      >
        <MainNavLinks active={"study"} />
        <Suspense fallback={null}>
          <StaffSidebarLink />
        </Suspense>
      </AppSidebar>

      <main className="min-w-0 flex-1 px-4 pt-6 pb-28 md:px-10 md:py-8">
        <div className="mx-auto w-full max-w-[880px]">
          <header className="mb-8 flex items-center justify-between gap-4">
            <h1 className="headline text-[40px] leading-[1.05] sm:text-[48px]">Study</h1>
            <Suspense fallback={<HeaderUserSlot />}>
              <HeaderUser />
            </Suspense>
          </header>
          <Suspense
            fallback={
              <div className="space-y-4" aria-label="Loading">
                <Skeleton className="h-10 w-full rounded-xl bg-card" />
                <Skeleton className="h-80 w-full rounded-xl bg-card" />
              </div>
            }
          >
            <StudyContent searchParams={searchParams} />
          </Suspense>
        </div>
      </main>
    </div>
  );
}

const MODES = ["due", "cram", "weak"] as const;
type Mode = (typeof MODES)[number];

/** The user's boards for "Make cards with AI", newest first, marking those with PDF pages on them. */
async function boardChoices(userId: string): Promise<BoardChoice[]> {
  const rows = await db
    .select({
      id: drawings.id,
      title: drawings.title,
      pdf: sql<boolean>`coalesce(${drawings.data}->'elements' @> '[{"locked": true}]'::jsonb, false)`,
    })
    .from(drawings)
    .where(eq(drawings.userId, userId))
    .orderBy(desc(drawings.updatedAt))
    .limit(30);
  return rows;
}

async function StudyContent({ searchParams }: { searchParams: PageProps<"/study">["searchParams"] }) {
  const params = await searchParams;
  const deck = typeof params.deck === "string" && params.deck.length <= 120 ? params.deck : undefined;
  const mode: Mode = MODES.includes(params.mode as Mode) ? (params.mode as Mode) : "due";
  const user = await requireMember();
  const [decks, due, cards, hours, weak, settings, lessons, steps, boards, origin] = await Promise.all([
    listDecks(),
    dueCards(100, deck),
    allCards(),
    reviewHours(user.id),
    weakCards(user.id),
    deckSettings(user.id),
    readyLessonDecks(user.id),
    goalStepsToStudy(user.id),
    boardChoices(user.id),
    siteOrigin(),
  ]);
  const deckNames = decks.map((d) => d.deck);
  const tools = { decks: deckNames, deck, boards, lessons, steps };
  const dueTotal = decks.reduce((n, d) => n + d.due, 0);
  const exam = new Map(settings.map((d) => [d.name, d]));
  const weakHere = deck ? weak.filter((w) => w.deck === deck) : weak;

  if (decks.length === 0) {
    return (
      <div className="flex flex-col gap-8">
        <section className="rounded-2xl bg-card px-6 py-14 text-center">
          <h2 className="headline text-[26px] leading-tight">No flashcards yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Add one here, have the AI make some from a board, or open a drawing, select what you want to remember and choose Flashcard.
          </p>
          <div className="mt-6 flex justify-center">
            <StudyHeaderActions {...tools} />
          </div>
        </section>
        <ReadyDecks {...tools} />
      </div>
    );
  }

  const sessionCards =
    mode === "cram" ? await cramCards(deck) : mode === "weak" ? await cardsByIds(weakHere.map((w) => w.id)) : due;
  const total = deck ? (decks.find((d) => d.deck === deck)?.total ?? 0) : cards.length;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <p className="max-w-md text-sm text-muted-foreground">
          {dueTotal ? `${dueTotal} ${dueTotal === 1 ? "card is" : "cards are"} ready for you.` : "You're up to date."}
        </p>
        <StudyHeaderActions {...tools} />
      </div>

      <StudyToday hours={hours} due={dueTotal} total={cards.length} />

      <nav aria-label="Decks" className="flex flex-wrap gap-2">
        <DeckLink href="/study" active={!deck} label="All decks" due={dueTotal} />
        {decks.map((d) => (
          <DeckLink
            key={d.deck}
            href={`/study?deck=${encodeURIComponent(d.deck)}`}
            active={deck === d.deck}
            label={d.deck}
            due={d.due}
            exam={exam.get(d.deck)?.examDate ?? null}
          />
        ))}
      </nav>

      {deck && decks.some((d) => d.deck === deck) ? (
        <DeckBar
          key={deck}
          deck={deck}
          decks={deckNames}
          examDate={exam.get(deck)?.examDate ?? null}
          shareId={exam.get(deck)?.shareId ?? null}
          origin={origin}
          total={total}
        />
      ) : null}

      {mode !== "due" ? (
        <div className="flex items-center gap-3 text-sm">
          <span className="rounded-full bg-[#f5c542] px-3 py-1 font-bold text-grey-900">{mode === "cram" ? "Cramming" : "Weak spots"}</span>
          <span className="text-muted-foreground">Extra practice: when cards are next due doesn&apos;t change.</span>
          <Link href={deck ? `/study?deck=${encodeURIComponent(deck)}` : "/study"} className="ml-auto font-semibold underline-offset-4 hover:underline">
            Back to due cards
          </Link>
        </div>
      ) : null}

      {sessionCards.length > 0 ? (
        <StudySession
          key={`${deck ?? "all"}:${mode}`}
          mode={mode}
          cards={sessionCards.map((c) => ({
            id: c.id,
            deck: c.deck,
            front: c.front,
            back: c.back,
            imageSide: c.imageSide,
            imageWidth: c.imageWidth,
            imageHeight: c.imageHeight,
            box: c.box,
            drawingId: c.drawingId,
          }))}
        />
      ) : (
        <section className="ink-island relative overflow-hidden rounded-2xl border border-white/10 bg-grey-900 px-6 py-10 text-white" data-testid="nothing-due">
          <h2 className="headline text-[30px] leading-tight">Nothing due{deck ? ` in “${deck}”` : ""}</h2>
          <p className="mt-2 max-w-lg text-sm text-grey-300">
            Cards come back just before you&apos;re likely to forget them. Check again later, or practise anyway.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button asChild variant="light" size="sm">
              <Link href={`/study?${deck ? `deck=${encodeURIComponent(deck)}&` : ""}mode=cram`}>Cram {deck ? "this deck" : "everything"}</Link>
            </Button>
            {weakHere.length ? (
              <Button asChild variant="light" size="sm">
                <Link href={`/study?${deck ? `deck=${encodeURIComponent(deck)}&` : ""}mode=weak`}>Review weak spots</Link>
              </Button>
            ) : null}
          </div>
        </section>
      )}

      {weakHere.length && mode !== "weak" ? (
        <Reveal as="section" aria-labelledby="weak-title" className="rounded-2xl bg-card p-5 md:p-6" data-testid="weak-spots">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="weak-title" className="headline text-[24px] leading-tight">
                Weak spots
              </h2>
              <p className="text-sm text-muted-foreground">The cards you&apos;ve forgotten most lately.</p>
            </div>
            <Button asChild size="sm">
              <Link href={`/study?${deck ? `deck=${encodeURIComponent(deck)}&` : ""}mode=weak`} data-testid="review-weak">
                Review these now
              </Link>
            </Button>
          </div>
          <ul className="mt-4 divide-y divide-grey-100">
            {weakHere.map((w) => (
              <li key={w.id} className="flex items-center gap-3 py-2.5" data-testid="weak-card">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-red/12 text-xs font-bold text-red tabular-nums" title="Times forgotten">
                  {w.again}×
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{w.front || "Picture card"}</p>
                  <p className="truncate text-xs text-muted-foreground">{w.deck}</p>
                </div>
                {w.drawingId ? (
                  <Link href={`/drawings/${w.drawingId}`} className="shrink-0 text-sm font-semibold text-green underline-offset-4 hover:underline" data-testid="weak-open-board">
                    Open on the board
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        </Reveal>
      ) : null}

      <ReadyDecks {...tools} />

      <Reveal as="section" aria-label="All cards" className="rounded-2xl bg-card p-5 md:p-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="headline text-[26px] leading-tight">All cards</h2>
          <p className="text-sm text-muted-foreground">
            {cards.length} {cards.length === 1 ? "card" : "cards"}
          </p>
        </div>
        <CardList
          decks={deckNames}
          cards={cards.map((c) => ({
            id: c.id,
            deck: c.deck,
            front: c.front,
            back: c.back,
            imageSide: c.imageSide,
            dueAt: c.dueAt.toISOString(),
            box: c.box,
            paused: c.suspended,
          }))}
        />
      </Reveal>
    </div>
  );
}

function DeckLink({ href, active, label, due, exam = null }: { href: string; active: boolean; label: string; due: number; exam?: string | null }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex max-w-full items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
        active ? "bg-grey-900 text-white" : "bg-card text-foreground hover:bg-card/70",
      )}
    >
      <span className="truncate">{label}</span>
      {exam ? (
        <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs", active ? "bg-[#f5c542] text-grey-900" : "bg-[#f5c542]/30")} suppressHydrationWarning>
          {examLabel(exam).replace("Exam in ", "").replace("Exam ", "")}
        </span>
      ) : null}
      <span
        className={cn(
          "rounded-full px-2 py-0.5 text-xs tabular-nums",
          active ? "bg-white/15" : due > 0 ? "bg-green text-white" : "bg-beige-100 text-muted-foreground",
        )}
      >
        {due}
      </span>
    </Link>
  );
}
