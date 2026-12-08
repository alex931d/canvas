"use client";

import { PanelLeft } from "lucide-react";
import { BrandIcon, BrandName } from "@/components/brand";
import Link from "next/link";
import { useSyncExternalStore, type ReactElement, type ReactNode } from "react";
import { Kbd, Tip } from "@/components/kit";
import { useSeason } from "@/components/seasonal/season-context";
import { SidebarSeason } from "@/components/seasonal/sidebar-decor";
import { cn } from "@/lib/utils";
import { SIDEBAR_KEY } from "./app-sidebar-key";

/*
 * The menu: the page's own colour with a hairline edge, the serif wordmark,
 * small monospace section labels, and quiet links where the page you're on
 * sits in a card. On phones it becomes a bar along the bottom; on tablets a
 * rail of icons; on bigger screens the full menu, with the panel button by
 * the wordmark that makes it the rail there too.
 *
 * What the rail looks like is all CSS (the `rail:` variant in globals.css),
 * so it's right from the first paint: the minimized choice is on <html> as
 * data-sidebar="collapsed" before the page draws (src/app/layout.tsx). React
 * only needs it for the toggle's label and the icons' tooltips.
 */

const listeners = new Set<() => void>();
const TABLET = "(min-width: 48rem) and (max-width: 63.99rem)";

function readCollapsed() {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === "1";
  } catch {
    return false;
  }
}

function setCollapsed(value: boolean) {
  try {
    localStorage.setItem(SIDEBAR_KEY, value ? "1" : "0");
  } catch {
    /* ignore */
  }
  if (value) document.documentElement.dataset.sidebar = "collapsed";
  else delete document.documentElement.dataset.sidebar;
  listeners.forEach((l) => l());
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  const tablet = window.matchMedia(TABLET);
  tablet.addEventListener("change", cb);
  return () => {
    listeners.delete(cb);
    tablet.removeEventListener("change", cb);
  };
};

/** The menu minimized by choice (bigger screens). */
export function useSidebarCollapsed() {
  return useSyncExternalStore(subscribe, readCollapsed, () => false);
}

/** The menu showing as a rail of icons right now: on a tablet, or minimized. */
function useRail() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(TABLET).matches || readCollapsed(), () => false);
}

export function AppSidebar({
  children,
  footer,
  seasonalMotion = true,
}: {
  children: ReactNode;
  footer?: ReactNode;
  /** Let seasonal snow, bats or petals move in the menu (off next to the drawing). */
  seasonalMotion?: boolean;
}) {
  const collapsed = useSidebarCollapsed();
  const season = useSeason();
  return (
    <aside
      data-season={season ?? undefined}
      className={cn(
        "group/sidebar fixed inset-x-0 bottom-0 z-40 flex shrink-0 flex-col border-t bg-background text-grey-500",
        "md:sticky md:top-0 md:h-dvh md:w-[248px] md:border-t-0 md:border-r md:transition-[width] md:duration-200 rail:w-[76px]",
      )}
    >
      {/* No Christmas in the menu (the public pages keep theirs); Halloween and Easter still visit. */}
      {season && season !== "christmas" ? <SidebarSeason theme={season} motion={seasonalMotion} /> : null}
      <div className="hidden h-16 shrink-0 items-center gap-2 border-b px-4 md:flex rail:justify-center rail:px-0">
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          // Bigger screens only: on a tablet the menu is always the rail.
          className="hidden size-8 shrink-0 place-items-center rounded-md text-grey-500 outline-none hover:bg-muted hover:text-grey-900 focus-visible:ring-2 focus-visible:ring-ring lg:grid"
          aria-label={collapsed ? "Expand menu" : "Minimize menu"}
          title={collapsed ? "Expand menu" : "Minimize menu"}
        >
          <PanelLeft className="size-[18px]" />
        </button>
        <Link
          href="/"
          className="flex min-w-0 items-center text-grey-900 outline-none focus-visible:ring-2 focus-visible:ring-ring rail:hidden"
          aria-label="Studiables, home"
        >
          <BrandName className="text-[22px]" />
        </Link>
        <Link href="/" className="hidden rail:block lg:rail:hidden" aria-label="Studiables, home">
          <BrandIcon className="size-8" />
        </Link>
      </div>

      <nav className="flex min-h-0 flex-1 overflow-x-auto px-2 pt-1.5 md:block md:overflow-x-visible md:overflow-y-auto md:px-3 md:pt-5 md:pb-2">
        <p className="eyebrow mb-2 hidden px-3 md:block rail:sr-only">Study</p>
        <ul className="flex w-full items-stretch justify-around gap-1 md:block md:space-y-0.5">{children}</ul>
      </nav>

      {footer ? <div className="hidden border-t px-3 pt-2 pb-3 md:block">{footer}</div> : null}
    </aside>
  );
}

const itemClass = (active: boolean, compact: boolean) =>
  cn(
    "group/item relative flex w-full items-center gap-3 font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
    // phones: icon tabs along the bottom bar
    "h-14 flex-col justify-center gap-1 rounded-lg px-3 text-[11px] md:flex-row md:justify-start md:border md:text-[14.5px]",
    compact ? "md:h-9 short:h-8" : "md:h-10 short:h-9",
    "md:px-3 rail:justify-center rail:px-0",
    // The page you're on: a card with a hairline edge.
    active
      ? "text-grey-900 md:border-border md:bg-card [&_svg]:text-green"
      : "border-transparent text-grey-500 hover:text-grey-900 md:hover:bg-muted/70",
    "disabled:pointer-events-none disabled:opacity-35",
  );

type ItemProps = {
  icon: ReactNode;
  label: string;
  /** Left out of the phones' bottom bar (still in the menu on bigger screens). */
  wideOnly?: boolean;
  active?: boolean;
  shortcut?: string;
  compact?: boolean;
  disabled?: boolean;
};

function ItemInner({ icon, label, shortcut }: ItemProps) {
  return (
    <>
      <span className="flex size-6 shrink-0 items-center justify-center [&_svg]:size-[22px] md:size-5 md:[&_svg]:size-[18px]">{icon}</span>
      <span className="whitespace-nowrap md:truncate rail:sr-only">{label}</span>
      {shortcut ? (
        <span className="ml-auto hidden md:inline-flex rail:hidden">
          <Kbd className="uppercase">
            {shortcut}
          </Kbd>
        </span>
      ) : null}
    </>
  );
}

function WithTooltip({
  show,
  label,
  shortcut,
  children,
}: {
  show: boolean;
  label: string;
  shortcut?: string;
  children: ReactElement;
}) {
  if (!show) return children;
  return (
    <Tip content={label} shortcut={shortcut} side="right">
      {children}
    </Tip>
  );
}

export function SidebarButton({
  onClick,
  pressed,
  ...props
}: ItemProps & { onClick: () => void; pressed?: boolean }) {
  const rail = useRail();
  return (
    <li className="shrink-0 md:shrink">
      <WithTooltip show={rail} label={props.label} shortcut={props.shortcut}>
        <button
          type="button"
          onClick={onClick}
          aria-pressed={pressed}
          aria-label={props.label}
          disabled={props.disabled}
          className={itemClass(!!props.active, !!props.compact)}
        >
          <ItemInner {...props} />
        </button>
      </WithTooltip>
    </li>
  );
}

export function SidebarLink({ href, ...props }: ItemProps & { href: string }) {
  const rail = useRail();
  return (
    <li className={cn("shrink-0 md:shrink", props.wideOnly && "hidden md:list-item")}>
      <WithTooltip show={rail} label={props.label}>
        <Link
          href={href}
          aria-current={props.active ? "page" : undefined}
          className={itemClass(!!props.active, !!props.compact)}
        >
          <ItemInner {...props} />
        </Link>
      </WithTooltip>
    </li>
  );
}

export function SidebarSeparator() {
  return <li aria-hidden className="mx-3 my-3 hidden h-px bg-border md:block shorter:my-2" />;
}
