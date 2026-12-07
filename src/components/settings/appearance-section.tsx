"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { setTheme, THEME_CHOICES, useThemeChoice, type ThemeChoice } from "@/lib/theme";
import { cn } from "@/lib/utils";

/*
 * Light, dark or same as the device, with a small picture of each. Kept in
 * this browser (src/lib/theme.ts); the account menu and the dashboard's
 * cover have the same choice.
 */

const ICON: Record<ThemeChoice, typeof Sun> = { light: Sun, dark: Moon, system: Monitor };

function Swatch({ choice }: { choice: ThemeChoice }) {
  const half = (dark: boolean) => (
    <span className={cn("flex h-full flex-1 flex-col gap-1 p-2", dark ? "bg-[#191919]" : "bg-[#f8f4f0]")}>
      <span className={cn("h-2 w-2/3 rounded-full", dark ? "bg-[#ebeae7]" : "bg-[#201f24]")} />
      <span className={cn("h-1.5 w-full rounded-full", dark ? "bg-[#3a3936]" : "bg-[#e6dfd7]")} />
      <span className={cn("mt-auto h-4 w-full rounded", dark ? "bg-[#2b2738]" : "bg-[#ebe6f5]")} />
    </span>
  );
  return (
    <span aria-hidden className="flex h-20 overflow-hidden rounded-lg ring-1 ring-black/10">
      {choice === "system" ? (
        <>
          {half(false)}
          {half(true)}
        </>
      ) : (
        half(choice === "dark")
      )}
    </span>
  );
}

export function AppearanceSection() {
  const current = useThemeChoice();
  return (
    <div className="grid max-w-xl grid-cols-3 gap-3" role="radiogroup" aria-label="Theme" data-testid="appearance">
      {THEME_CHOICES.map(({ value, label }) => {
        const Icon = ICON[value];
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={current === value}
            onClick={() => setTheme(value)}
            className={cn(
              "grid gap-2 rounded-xl p-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
              current === value ? "ring-2 ring-grey-900" : "ring-1 ring-grey-100 hover:ring-grey-300",
            )}
          >
            <Swatch choice={value} />
            <span className="flex items-center gap-1.5 px-1 text-sm font-bold">
              <Icon className="size-4" aria-hidden /> {label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
