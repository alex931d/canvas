"use client";

import { Check, ChevronDown, Lock, type LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuShortcut, MenuTrigger } from "@/components/kit";
import { cn } from "@/lib/utils";

/*
 * The board's top bar menus: File, Tools and Study, each a labelled menu
 * whose entries say what they do in a line. A menu with one of its panels
 * open shows a dot, and the open panel is ticked, so it's clear where to go
 * to close it again.
 */

/** One labelled menu in the bar. */
export function BarMenu({
  label,
  Icon,
  active = false,
  testId,
  width = "w-80",
  align = "start",
  children,
}: {
  label: string;
  Icon?: LucideIcon;
  /** One of its panels is open. */
  active?: boolean;
  testId: string;
  width?: string;
  align?: "start" | "end";
  children: ReactNode;
}) {
  return (
    <Menu>
      <MenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-grey-900 outline-none",
            "hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring aria-expanded:bg-muted",
            active && "bg-green/10 text-green hover:bg-green/15",
          )}
          aria-label={active ? `${label} (a panel is open)` : label}
          data-testid={testId}
        >
          {Icon ? <Icon className="size-4" aria-hidden /> : null}
          {label}
          <ChevronDown className="size-3.5 opacity-60" aria-hidden />
          {active ? <span className="absolute top-1 right-1.5 size-1.5 rounded-full bg-green" aria-hidden /> : null}
        </button>
      </MenuTrigger>
      <MenuContent align={align} className={cn(width, "max-h-[min(80vh,640px)] overflow-y-auto")}>
        {children}
      </MenuContent>
    </Menu>
  );
}

/** A menu entry with a line saying what it does; ticked when its panel is open. */
export function BarItem({
  Icon,
  label,
  hint,
  on,
  locked,
  shortcut,
  className,
  ...props
}: Omit<ComponentProps<typeof MenuItem>, "children"> & {
  Icon: LucideIcon;
  label: string;
  hint?: string;
  /** Its panel is open (choosing it again closes it). */
  on?: boolean;
  /** Part of the membership. */
  locked?: boolean;
  shortcut?: string;
}) {
  return (
    <MenuItem className={cn("h-auto items-start py-2", className)} aria-checked={on === undefined ? undefined : on} {...props}>
      <Icon className={cn("mt-0.5", on && "text-green!")} />
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="font-medium text-grey-900">
          {label}
          {on ? <span className="ml-1.5 text-xs font-normal text-green">open</span> : null}
        </span>
        {hint ? <span className="text-xs leading-snug text-grey-500">{hint}</span> : null}
      </span>
      {locked ? <Lock className="mt-0.5 size-3.5 opacity-60" aria-label="Members" /> : null}
      {on ? <Check className="mt-0.5 text-green!" aria-hidden /> : null}
      {shortcut ? <MenuShortcut className="mt-0.5">{shortcut}</MenuShortcut> : null}
    </MenuItem>
  );
}

/** A small heading inside a menu. */
export function BarLabel({ children }: { children: ReactNode }) {
  return <MenuLabel>{children}</MenuLabel>;
}
