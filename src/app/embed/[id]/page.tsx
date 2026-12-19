import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BoardViewer } from "@/components/boards/board-viewer";
import { countView, publicBoard } from "@/lib/boards/published";

/*
 * A published board on its own, for showing inside another page in an
 * iframe (src/lib/boards/embed.ts): the board to look around, its title, and
 * a link to the full page. No header or footer. Never indexed: the board's
 * own page is the one search engines should find.
 */

export async function generateMetadata({ params }: PageProps<"/embed/[id]">): Promise<Metadata> {
  await io();
  const board = await publicBoard((await params).id);
  return { title: board?.title ?? "Study guide", robots: { index: false, follow: false } };
}

async function Embedded({ params }: PageProps<"/embed/[id]">) {
  await io();
  const board = await publicBoard((await params).id);
  if (!board) notFound();
  await countView(board.id);
  return (
    <div className="relative h-dvh w-full overflow-hidden bg-background" data-testid="embed">
      <BoardViewer
        elements={board.snapshot.elements}
        background={board.snapshot.background}
        view={board.snapshot.view}
        assetBase={`/api/public/boards/${board.id}/assets`}
        label={`${board.title}: drag to look around, scroll or pinch to zoom.`}
        className="h-full w-full"
      />
      <a
        href={`/boards/${board.id}`}
        target="_blank"
        rel="noopener"
        className="absolute bottom-3 left-3 flex max-w-[calc(100%-24px)] items-center gap-2 rounded-full border bg-card/95 py-1.5 pr-3.5 pl-3 text-sm shadow-float backdrop-blur hover:bg-card"
        data-testid="embed-link"
      >
        <span className="truncate font-semibold">{board.title}</span>
        <span className="shrink-0 text-grey-500">on Studiables</span>
      </a>
    </div>
  );
}

export default function Page(props: PageProps<"/embed/[id]">) {
  return (
    <Suspense fallback={<div className="h-dvh w-full bg-background" />}>
      <Embedded {...props} />
    </Suspense>
  );
}
