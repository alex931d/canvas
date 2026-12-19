import { ArrowLeft, Eye, Pencil } from "lucide-react";
import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BoardActions } from "@/components/boards/board-actions";
import { BoardViewer } from "@/components/boards/board-viewer";
import { buttonClasses, Skeleton } from "@/components/kit";
import { HeaderAccount } from "@/components/landing/header-account";
import {
  INNER,
  SiteFooter,
  SiteHeader,
} from "@/components/landing/site-chrome";
import { getCurrentSession } from "@/lib/auth/session";
import { getMembership } from "@/lib/billing/membership";
import { countView, publicBoard } from "@/lib/boards/published";
import { autoDescription, boardText } from "@/lib/boards/snapshot";
import { siteOrigin } from "@/lib/site-url";

/*
 * A published board: look around it (read-only), read what's on it, copy
 * it into your own boards, share or report it. The words are on the page as
 * well as in the picture, for search engines and screen readers.
 */

const KIND = {
  board: "Board",
  mindmap: "Mind map",
  frame: "Study guide",
} as const;

export async function generateMetadata({
  params,
}: PageProps<"/boards/[id]">): Promise<Metadata> {
  await io();
  const board = await publicBoard((await params).id);
  if (!board) return { title: "Study guide", robots: { index: false } };
  const description =
    board.description ||
    autoDescription(board.snapshot.elements) ||
    `A ${KIND[board.kind].toLowerCase()} on Studiables.`;
  const image = board.thumbnail
    ? `${await siteOrigin()}/api/public/boards/${board.id}/thumbnail`
    : undefined;
  return {
    title: board.subject ? `${board.title} (${board.subject})` : board.title,
    description,
    alternates: {
      canonical: `/boards/${board.id}`,
      // oEmbed discovery: pasting the link into Notion, WordPress and the like shows the board.
      types: {
        "application/json+oembed": `/api/oembed?url=${encodeURIComponent(`${await siteOrigin()}/boards/${board.id}`)}`,
      },
    },
    // Link-only boards stay out of search engines.
    robots: board.listed
      ? { index: true, follow: true }
      : { index: false, follow: false },
    openGraph: {
      title: board.title,
      description,
      type: "article",
      images: image ? [{ url: image }] : undefined,
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title: board.title,
      description,
    },
  };
}

async function Board({ params }: PageProps<"/boards/[id]">) {
  await io();
  const board = await publicBoard((await params).id);
  if (!board) notFound();
  const { user } = await getCurrentSession();
  const mine = user?.id === board.userId;
  const member = user ? (await getMembership(user.id)).isMember : false;
  if (!mine) await countView(board.id);
  const text = boardText(board.snapshot.elements);

  return (
    <div className="grid gap-6">
      <Link
        href="/boards"
        className="flex w-fit items-center gap-1.5 text-sm font-bold text-grey-500 hover:text-grey-900"
      >
        <ArrowLeft className="size-4" aria-hidden /> All study guides
      </Link>
      <header className="grid gap-3">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-grey-500">
          <span>{KIND[board.kind]}</span>
          {board.subject ? (
            <Link
              href={`/boards?subject=${encodeURIComponent(board.subject)}`}
              className="underline-offset-4 hover:underline"
            >
              {board.subject}
            </Link>
          ) : null}
          <span className="flex items-center gap-1 tabular-nums">
            <Eye className="size-3.5" aria-hidden />{" "}
            {board.views + (mine ? 0 : 1)}{" "}
            {board.views + (mine ? 0 : 1) === 1 ? "view" : "views"}
          </span>
        </p>
        <h1
          className="headline text-[38px] leading-[1.06] sm:text-[50px]"
          data-testid="board-title"
        >
          {board.title}
        </h1>
        {board.description ? (
          <p className="max-w-3xl text-lg text-grey-500">{board.description}</p>
        ) : null}
        <p className="text-sm text-grey-500" data-testid="board-byline">
          {board.author ? <>By {board.author}, </> : null}
          updated{" "}
          {board.updatedAt.toLocaleDateString("en-GB", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </p>
        {mine ? (
          <p
            className="box flex flex-wrap items-center gap-3 px-4 py-3 text-sm"
            data-testid="board-mine"
          >
            <span className="flex-1">
              This is yours
              {board.listed
                ? ", listed in the study guides"
                : ": only people with the link can see it"}
              . What&apos;s here is a copy of when you last published.
            </span>
            <Link
              href={`/drawings/${board.drawingId}`}
              className={buttonClasses({ size: "sm", variant: "secondary" })}
            >
              <Pencil /> Open the board
            </Link>
          </p>
        ) : null}
        <BoardActions id={board.id} title={board.title} member={member} mine={mine} />
      </header>

      <BoardViewer
        elements={board.snapshot.elements}
        background={board.snapshot.background}
        view={board.snapshot.view}
        assetBase={`/api/public/boards/${board.id}/assets`}
        label={`${board.title}: drag to look around, scroll or pinch to zoom.`}
        className="h-[70vh] min-h-[420px] overflow-hidden rounded-xl border"
      />

      {text.length ? (
        <section aria-labelledby="on-it" className="grid max-w-3xl gap-4">
          <h2 id="on-it" className="headline text-[28px]">
            What&apos;s on it
          </h2>
          <div className="grid gap-5" data-testid="board-text">
            {text.map((g, i) => (
              <div key={i} className="grid gap-1">
                {g.heading ? (
                  <h3 className="font-semibold">{g.heading}</h3>
                ) : null}
                {g.lines.map((l, j) => (
                  <p key={j} className="whitespace-pre-line text-grey-500">
                    {l}
                  </p>
                ))}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {user ? null : (
        <section className="box grid gap-3 px-6 py-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <div>
            <p className="font-semibold">Make your own study guides</p>
            <p className="text-sm text-grey-500">
              An infinite canvas for notes, maths, mind maps and flashcards.
              Free, no account needed to start.
            </p>
          </div>
          <Link href="/local/new" className={buttonClasses({})}>
            Start drawing
          </Link>
        </section>
      )}
    </div>
  );
}

export default function Page(props: PageProps<"/boards/[id]">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader
        current="boards"
        account={
          <Suspense fallback={<span className="h-11 w-24" />}>
            <HeaderAccount />
          </Suspense>
        }
      />
      <main className="flex-1 pt-8">
        <div className={INNER}>
          <Suspense fallback={<Skeleton className="h-[70vh] rounded-xl" />}>
            <Board {...props} />
          </Suspense>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
