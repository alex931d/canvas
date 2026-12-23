"use client";

import { ScrollText, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Button, Switch } from "@/components/kit";
import type { AssetCache } from "@/lib/canvas/images";
import type { VideoElement, VoiceElement } from "@/lib/canvas/schema";
import { clock } from "@/lib/canvas/voice";
import { cn } from "@/lib/utils";

/*
 * A recording's transcript (Lecture to board), beside the board: every line
 * with its time. The line being played is highlighted and kept in view;
 * clicking a line plays the recording from there; the search box finds
 * words and steps through the lines that have them.
 */

const NO_STATE = { playing: false, currentTime: 0 };
const noSub = () => () => {};

/** The line at a moment: the last that started by then. */
export function lineAt(lines: readonly { start: number }[], t: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].start <= t + 0.05) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

export function TranscriptPanel({
  element,
  images,
  onClose,
}: {
  element: VoiceElement | VideoElement;
  images: AssetCache | null;
  onClose: () => void;
}) {
  const lines = useMemo(() => element.transcript ?? [], [element.transcript]);
  const player = images?.video(element.assetId) ?? null;
  const state = useSyncExternalStore(player?.subscribe ?? noSub, player?.getState ?? (() => NO_STATE), () => NO_STATE);
  const [query, setQuery] = useState("");
  const [follow, setFollow] = useState(true);
  const [hit, setHit] = useState(0);
  const listRef = useRef<HTMLOListElement>(null);
  const current = state.playing || state.currentTime > 0.5 ? lineAt(lines, state.currentTime) : -1;

  const q = query.trim().toLowerCase();
  const matches = useMemo(() => (q ? lines.flatMap((l, i) => (l.text.toLowerCase().includes(q) ? [i] : [])) : []), [lines, q]);
  const shownHit = matches.length ? Math.min(hit, matches.length - 1) : 0;

  // Keep the playing line in view (unless searching).
  useEffect(() => {
    if (!follow || q || current < 0) return;
    listRef.current?.querySelector(`[data-line="${current}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [current, follow, q]);
  // Bring the search hit being looked at into view.
  useEffect(() => {
    if (!matches.length) return;
    listRef.current?.querySelector(`[data-line="${matches[shownHit]}"]`)?.scrollIntoView({ block: "center" });
  }, [matches, shownHit]);

  const play = (t: number) => images?.playFrom(element, t);
  const mark = (text: string) => {
    if (!q) return text;
    const out: React.ReactNode[] = [];
    let from = 0;
    const lower = text.toLowerCase();
    for (let i = lower.indexOf(q); i >= 0; i = lower.indexOf(q, i + q.length)) {
      out.push(
        text.slice(from, i),
        <mark key={i} className="rounded-sm bg-gold/40 text-inherit">
          {text.slice(i, i + q.length)}
        </mark>,
      );
      from = i + q.length;
    }
    out.push(text.slice(from));
    return out;
  };

  return (
    <aside
      aria-label="Transcript"
      data-testid="transcript-panel"
      className="absolute top-20 right-3 z-30 flex max-h-[calc(100%-6rem)] w-[min(380px,calc(100%-1.5rem))] flex-col rounded-xl border bg-card shadow-float"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <header className="flex items-center gap-2 border-b px-3 py-2">
        <ScrollText className="size-4 text-green" aria-hidden />
        <h2 className="flex-1 text-sm font-semibold">Transcript</h2>
        <span className="text-xs text-grey-500 tabular-nums">{lines.length} lines</span>
        <Button variant="ghost" size="icon-sm" aria-label="Close the transcript" onClick={onClose}>
          <X />
        </Button>
      </header>
      <div className="space-y-2 border-b px-3 py-2">
        <label className="flex h-9 items-center gap-2 rounded-md border bg-background px-2 focus-within:ring-2 focus-within:ring-green">
          <Search className="size-4 text-grey-500" aria-hidden />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setHit(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && matches.length) {
                e.preventDefault();
                setHit((h) => (e.shiftKey ? (h - 1 + matches.length) % matches.length : (h + 1) % matches.length));
              }
            }}
            placeholder="Find words"
            aria-label="Find words in the transcript"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            data-testid="transcript-search"
          />
          {q ? (
            <span className="text-xs whitespace-nowrap text-grey-500 tabular-nums" data-testid="transcript-count">
              {matches.length ? `${shownHit + 1} of ${matches.length}` : "none"}
            </span>
          ) : null}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={follow} onCheckedChange={setFollow} />
          Follow along as it plays
        </label>
      </div>
      <ol ref={listRef} className="min-h-0 flex-1 overflow-y-auto py-1" data-testid="transcript-lines">
        {lines.map((l, i) => {
          const isHit = q && matches[shownHit] === i;
          return (
            <li key={i} data-line={i}>
              <button
                type="button"
                onClick={() => play(l.start)}
                aria-current={i === current ? "true" : undefined}
                className={cn(
                  "flex w-full gap-3 px-3 py-1.5 text-left text-sm outline-none hover:bg-muted focus-visible:bg-muted",
                  i === current && "bg-green/10 font-medium",
                  isHit && "ring-2 ring-gold ring-inset",
                  q && !matches.includes(i) && "opacity-45",
                )}
              >
                <span className="w-12 shrink-0 text-xs text-grey-500 tabular-nums">{clock(l.start)}</span>
                <span>{mark(l.text)}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
