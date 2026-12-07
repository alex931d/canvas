/*
 * The theme's key in localStorage and the script that puts it on <html>
 * before the first paint (src/app/layout.tsx). No "use client": the root
 * layout, a server component, inlines the script. See src/lib/theme.ts.
 */

export type ThemeChoice = "light" | "dark" | "system";
export const THEME_KEY = "studiables:theme";

export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}")||"light";var d=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);var e=document.documentElement;e.classList.toggle("dark",d);e.dataset.theme=d?"dark":"light"}catch(e){}`;
