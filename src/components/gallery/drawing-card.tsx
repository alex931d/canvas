import Link from "next/link";
import { Reveal } from "@/components/motion/reveal";

/** A drawing in a grid: its picture, title, a line about it, a chip over the picture, and its ⋯ menu. */
export function DrawingCard({
  index,
  id,
  title,
  thumbnail,
  detail,
  chip,
  accent = "bg-green",
  menu,
  href = `/drawings/${id}`,
}: {
  /** Place in the grid: cards in a row come in one after another. */
  index: number;
  id: string;
  title: string;
  thumbnail: string | null;
  detail: React.ReactNode;
  chip: React.ReactNode;
  accent?: string;
  /** The ⋯ menu (DrawingMenu), placed at the bottom right. */
  menu: React.ReactNode;
  /** Where it opens: the drawing on the server unless it's kept in this browser. */
  href?: string;
}) {
  return (
    <Reveal as="li" delay={(index % 3) * 0.05} className="group box relative overflow-hidden transition-colors hover:border-grey-300">
      <Link href={href} className="block outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
        <span className="block p-2 pb-0">
          <span className="relative block aspect-[16/10] overflow-hidden rounded-lg border bg-beige-100">
            {thumbnail ? (
              // Small data URLs stored in Postgres; next/image adds nothing here.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={thumbnail} alt="" className="h-full w-full object-cover" />
            ) : null}
            {chip ? (
              <span className="absolute top-2 left-2 flex items-center gap-1 rounded-full bg-grey-900/85 px-2.5 py-1 font-mono text-[11px] text-white">
                {chip}
              </span>
            ) : null}
          </span>
        </span>
        <span className="flex items-start gap-3 px-4 pt-3.5 pb-4 pr-12">
          <span className="min-w-0">
            <span className="headline block truncate text-[22px] leading-tight">{title}</span>
            <span className="mt-1 flex min-w-0 items-center gap-2 text-[13px] text-grey-500">
              <span className={`size-1.5 shrink-0 rounded-full ${accent}`} aria-hidden />
              <span className="truncate">{detail}</span>
            </span>
          </span>
        </span>
      </Link>
      {menu}
    </Reveal>
  );
}
