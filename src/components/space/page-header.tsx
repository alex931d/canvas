import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/*
 * The top of a page in the study-space style: a wide cover picture, an
 * emoji tile overlapping its bottom edge, the title in monospace and a
 * quote line with a rule beside it. Used by the dashboard (editable there,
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
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- pixel-art covers, scaled crisply */}
      <img
        src={src}
        alt={alt}
        className="pixelated size-full object-cover"
        draggable={false}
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
        className="relative z-10 -mt-11 mb-4 grid size-[84px] place-items-center rounded-2xl bg-white text-[48px] leading-none shadow-float sm:-mt-12 sm:size-24 sm:text-[56px]"
      >
        {icon}
      </div>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <h1
          className="font-mono text-[30px] leading-tight font-semibold tracking-tight sm:text-[40px]"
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
        <p className="mt-4 border-l-[3px] border-grey-900 pl-4 font-mono text-sm leading-relaxed font-medium tracking-wide text-grey-900/80 sm:text-base">
          {quote}
        </p>
      ) : null}
    </div>
  );
}

/** A section's heading in the study-space style: spaced-out monospace, with a hairline under it. */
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
        "mb-4 flex items-center justify-between gap-3 border-b border-grey-100 pb-2.5",
        className,
      )}
    >
      <h2
        id={id}
        className="font-mono text-sm font-semibold tracking-[0.22em] text-grey-900"
      >
        {children}
      </h2>
      {action}
    </div>
  );
}
