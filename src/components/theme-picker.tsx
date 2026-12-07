"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { MenuItem } from "@/components/kit";
import { setTheme, THEME_CHOICES, useThemeChoice, type ThemeChoice } from "@/lib/theme";
import { cn } from "@/lib/utils";

/*
 * Light, Dark or Same as device (src/lib/theme.ts): a row of three buttons,
 * or three menu items for the account menu.
 */

const ICONS: Record<ThemeChoice, typeof Sun> = { light: Sun, dark: Moon, system: Monitor };

export function ThemePicker({ className, size = "md" }: { className?: string; size?: "sm" | "md" }) {
  const choice = useThemeChoice();
  return (
    <div role="radiogroup" aria-label="Theme" className={cn("inline-flex items-center gap-0.5 rounded-full bg-grey-100 p-0.5", className)} data-testid="theme-picker">
      {THEME_CHOICES.map(({ value, label }) => {
        const Icon = ICONS[value];
        const on = choice === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={label}
            title={label}
            onClick={() => setTheme(value)}
            data-theme-choice={value}
            className={cn(
              "grid place-items-center rounded-full text-grey-500 transition-colors outline-none hover:text-grey-900 focus-visible:ring-2 focus-visible:ring-ring",
              size === "sm" ? "size-7" : "size-8",
              on && "bg-white text-grey-900 shadow-sm",
            )}
          >
            <Icon className={size === "sm" ? "size-3.5" : "size-4"} />
          </button>
        );
      })}
    </div>
  );
}

/** The same choice as menu items, with the current one ticked. */
export function ThemeMenuItems() {
  const choice = useThemeChoice();
  return (
    <>
      {THEME_CHOICES.map(({ value, label }) => {
        const Icon = ICONS[value];
        return (
          <MenuItem
            key={value}
            onSelect={(e) => {
              e.preventDefault();
              setTheme(value);
            }}
            aria-checked={choice === value}
            role="menuitemradio"
            data-theme-choice={value}
          >
            <Icon /> {label}
            {choice === value ? <span className="ml-auto text-xs font-bold text-green">On</span> : null}
          </MenuItem>
        );
      })}
    </>
  );
}
