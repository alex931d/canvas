"use client";

import { useSyncExternalStore } from "react";

/*
 * Light, dark, or whatever the device uses. The choice is kept in this
 * browser and put on <html> (class "dark", data-theme) before the first
 * paint by a small script in src/app/layout.tsx, so a page never flashes
 * the wrong colours. The colours themselves are in globals.css.
 */

import { THEME_KEY, type ThemeChoice } from "./theme-script";

export type { ThemeChoice };
export const THEME_CHOICES: { value: ThemeChoice; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Same as device" },
];

const listeners = new Set<() => void>();
const DARK_QUERY = "(prefers-color-scheme: dark)";

function readChoice(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "dark" || v === "system" ? v : "light";
  } catch {
    return "light";
  }
}

function apply(choice: ThemeChoice) {
  const dark = choice === "dark" || (choice === "system" && window.matchMedia(DARK_QUERY).matches);
  const el = document.documentElement;
  // Switching shouldn't animate every colour on the page.
  el.classList.add("theme-switching");
  el.classList.toggle("dark", dark);
  el.dataset.theme = dark ? "dark" : "light";
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove("theme-switching")));
}

export function setTheme(choice: ThemeChoice) {
  try {
    localStorage.setItem(THEME_KEY, choice);
  } catch {
    /* private browsing: just this page */
  }
  apply(choice);
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const mq = window.matchMedia(DARK_QUERY);
  const onSystem = () => {
    if (readChoice() === "system") apply("system");
    cb();
  };
  mq.addEventListener("change", onSystem);
  // Another tab changed it.
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_KEY) {
      apply(readChoice());
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    mq.removeEventListener("change", onSystem);
    window.removeEventListener("storage", onStorage);
  };
}

/** The choice made (light, dark or system). */
export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(subscribe, readChoice, () => "light");
}

/** Whether the page is dark right now. */
export function useIsDark(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );
}
