import { Eye } from "lucide-react";
import Link from "next/link";
import type { GalleryCard } from "@/lib/boards/published";

const KIND = {
  board: "Board",
  mindmap: "Mind map",
  frame: "Study guide",
} as const;

/** A public board in the gallery: its picture, title, subject and who made it. */
export function BoardCard({ card }: { card: GalleryCard }) {
  return (
    <Link
      href={`/boards/${card.id}`}
      className="box grid h-full content-start overflow-hidden transition-colors hover:border-grey-900"
      data-testid="board-card"
    >
      <span className="grid aspect-[16/10] place-items-center border-b bg-[#f6f4ee]">
        {card.hasThumbnail ? (
          // The board's own picture, served by the app; next/image can't optimise these.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/api/public/boards/${card.id}/thumbnail`}
            alt=""
            loading="lazy"
            className="h-full w-full object-contain"
          />
        ) : (
          <span className="text-3xl text-grey-500" aria-hidden>
            ✎
          </span>
        )}
      </span>
      <span className="grid gap-1 p-4">
        <span className="flex flex-wrap items-center gap-2 text-xs font-semibold text-grey-500">
          <span>{KIND[card.kind]}</span>
          {card.subject ? <span>{card.subject}</span> : null}
        </span>
        <span className="font-semibold leading-snug">{card.title}</span>
        {card.description ? (
          <span className="line-clamp-2 text-sm text-grey-500">
            {card.description}
          </span>
        ) : null}
        <span className="mt-1 flex items-center justify-between text-xs text-grey-500">
          <span>{card.author ? `By ${card.author}` : ""}</span>
          <span className="flex items-center gap-1 tabular-nums">
            <Eye className="size-3.5" aria-hidden /> {card.views}
          </span>
        </span>
      </span>
    </Link>
  );
}
