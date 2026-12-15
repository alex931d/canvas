import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/*
 * The top of a page in the study-space style: a wide cover picture, an
 * emoji tile overlapping its bottom edge, a bold title and a quote line
 * with a rule beside it. Used by the dashboard (editable there,
 * see space-header.tsx) and the public pages.
 */

export function CoverBanner({
  src,
  alt = "A pixel-art cover picture",
  className,
  children,
}: {
  src: string;
  alt?: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "group/cover relative h-[160px] w-full overflow-hidden bg-grey-100 sm:h-[210px] lg:h-[240px]",
        // The pixel art reads best a little muted on the dark page.
        "dark:[&_img]:brightness-[0.82]",
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- pixel-art covers, scaled crisply */}
      <img
        src={src}
        alt={alt}
        className="pixelated size-full object-cover"
        draggable={false}
        // Off screen until scrolled to (or on a page that's only been
        // prefetched): don't download it yet.
        loading="lazy"
        decoding="async"
      />
      {children}
    </div>
  );
}

export function PageTitle({
  icon,
  title,
  quote,
  className,
  actions,
  titleTestId,
}: {
  icon: ReactNode;
  title: ReactNode;
  quote?: ReactNode;
  className?: string;
  actions?: ReactNode;
  titleTestId?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <div
        aria-hidden
        className="relative z-10 -mt-10 mb-5 ml-5 grid size-[76px] place-items-center rounded-xl border bg-card text-[42px] leading-none sm:-mt-11 sm:size-[84px] sm:text-[46px]"
      >
        {icon}
      </div>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <h1
          className="headline text-[44px] leading-[1.02] sm:text-[60px]"
          data-testid={titleTestId}
        >
          {title}
        </h1>
        {actions ? (
          <div className="flex flex-wrap items-center gap-2 pb-1.5">
            {actions}
          </div>
        ) : null}
      </div>
      {quote ? (
        <p className="mt-3 font-serif text-lg leading-snug text-grey-500 italic sm:text-xl">
          {quote}
        </p>
      ) : null}
    </div>
  );
}

/** A box: a card with a hairline edge (globals.css .box). Sections with a SpaceHeading sit in one. */
export const BOX = "box p-5 sm:p-6";

/** A box's heading: in the serif, with its action (a pill button, a link) at the right. */
export function SpaceHeading({
  children,
  action,
  id,
  className,
}: {
  children: ReactNode;
  action?: ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mb-5 flex min-h-9 items-end justify-between gap-3 border-b pb-3",
        className,
      )}
    >
      <h2
        id={id}
        className="headline text-[30px] leading-none text-grey-900"
      >
        {children}
      </h2>
      {action}
    </div>
  );
}
