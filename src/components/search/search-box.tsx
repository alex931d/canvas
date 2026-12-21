"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { cn } from "@/lib/utils";

/** The search box: results follow what's typed, a moment after typing stops. "/" jumps to it. */
export function SearchBox({ initial }: { initial: string }) {
  const router = useRouter();
  const path = usePathname();
  const [q, setQ] = useState(initial);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && !(e.target as HTMLElement).closest("input, textarea, [contenteditable]")) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (value: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(
      () => start(() => router.replace(value.trim() ? `${path}?q=${encodeURIComponent(value.trim())}` : path, { scroll: false })),
      250,
    );
  };

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        go(q);
      }}
      className={cn("relative", pending && "[&_svg]:animate-pulse")}
    >
      <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
      <input
        ref={input}
        type="search"
        name="q"
        value={q}
        autoFocus
        onChange={(e) => {
          setQ(e.target.value);
          go(e.target.value);
        }}
        placeholder="Search your boards: words, equations, diagrams…"
        aria-label="Search your boards"
        className="h-14 w-full rounded-2xl border bg-card pr-4 pl-12 text-lg shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        data-testid="search-input"
      />
    </form>
  );
}
