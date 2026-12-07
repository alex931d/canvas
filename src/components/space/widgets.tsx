"use client";

import { Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/kit";
import { cn } from "@/lib/utils";

/*
 * Small things on the dashboard that run in the browser: a clock with how
 * far through the year, month and week you are, a Pomodoro timer, and the
 * week's strip of days.
 */

// ------------------------------------------------------------------ the time, ticking

const tickers = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
function subscribeTick(cb: () => void) {
  tickers.add(cb);
  if (!timer) timer = setInterval(() => tickers.forEach((t) => t()), 1000);
  return () => {
    tickers.delete(cb);
    if (!tickers.size && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}
/** The time now, to the second (null while rendering on the server). */
function useNow(): number | null {
  return useSyncExternalStore(
    subscribeTick,
    () => Math.floor(Date.now() / 1000) * 1000,
    () => null,
  );
}

function progressOf(now: Date) {
  const y0 = new Date(now.getFullYear(), 0, 1).getTime();
  const y1 = new Date(now.getFullYear() + 1, 0, 1).getTime();
  const m0 = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const m1 = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
  const day = (now.getDay() + 6) % 7; // Monday first
  const w0 = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - day,
  ).getTime();
  const t = now.getTime();
  return {
    year: (t - y0) / (y1 - y0),
    month: (t - m0) / (m1 - m0),
    week: (t - w0) / (7 * 86400000),
  };
}

function Bar({ label, value }: { label: string; value: number }) {
  const pct = Math.round(value * 100);
  return (
    <div
      className="flex items-center gap-3"
      role="meter"
      aria-label={label}
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span className="relative h-8 flex-1 rounded-md border-2 border-grey-900 p-[3px]">
        <span
          className="block h-full rounded-[3px] bg-grey-900 transition-[width] duration-700"
          style={{ width: `${pct}%` }}
        />
      </span>
      <span className="w-[86px] shrink-0 font-mono text-xs text-grey-900">
        {label}: {pct}%
      </span>
    </div>
  );
}

export function ClockCard() {
  const now = useNow();
  const d = now ? new Date(now) : null;
  const h = d ? d.getHours() % 12 : 0;
  const m = d ? d.getMinutes() : 0;
  const s = d ? d.getSeconds() : 0;
  const hand = (angle: number, len: number, width: number, cls: string) => (
    <line
      x1="60"
      y1="60"
      x2={60 + len * Math.sin((angle * Math.PI) / 180)}
      y2={60 - len * Math.cos((angle * Math.PI) / 180)}
      strokeWidth={width}
      strokeLinecap="round"
      className={cls}
    />
  );
  const p = d ? progressOf(d) : null;
  return (
    <section aria-label="Clock" className="grid gap-4 rounded-2xl bg-card p-5">
      <div className="flex items-center gap-4">
        <svg viewBox="0 0 120 120" className="size-24 shrink-0" aria-hidden>
          <circle cx="60" cy="60" r="56" className="fill-beige-100" />
          {Array.from({ length: 12 }, (_, i) => (
            <line
              key={i}
              x1={60 + 46 * Math.sin((i * 30 * Math.PI) / 180)}
              y1={60 - 46 * Math.cos((i * 30 * Math.PI) / 180)}
              x2={60 + 52 * Math.sin((i * 30 * Math.PI) / 180)}
              y2={60 - 52 * Math.cos((i * 30 * Math.PI) / 180)}
              strokeWidth={i % 3 === 0 ? 3 : 1.5}
              strokeLinecap="round"
              className="stroke-grey-900"
            />
          ))}
          {d ? (
            <>
              {hand(h * 30 + m * 0.5, 26, 4, "stroke-grey-900")}
              {hand(m * 6 + s * 0.1, 38, 3, "stroke-grey-900")}
              {hand(s * 6, 42, 1.5, "stroke-red")}
            </>
          ) : null}
          <circle cx="60" cy="60" r="3" className="fill-grey-900" />
        </svg>
        <div className="min-w-0">
          <p
            className="font-mono text-xl font-semibold whitespace-nowrap tabular-nums"
            suppressHydrationWarning
            data-testid="clock-time"
          >
            {d
              ? d.toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })
              : "--:--:--"}
          </p>
          <p
            className="font-mono text-sm text-grey-500"
            suppressHydrationWarning
          >
            {d
              ? d.toLocaleDateString([], {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                })
              : " "}
          </p>
        </div>
      </div>
      <div className="grid gap-2">
        <Bar label="Year" value={p?.year ?? 0} />
        <Bar label="Month" value={p?.month ?? 0} />
        <Bar label="Week" value={p?.week ?? 0} />
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ Pomodoro

const MODES = [
  { id: "focus", label: "Focus", minutes: 25 },
  { id: "short", label: "Break", minutes: 5 },
  { id: "long", label: "Long break", minutes: 15 },
] as const;
type Mode = (typeof MODES)[number]["id"];

/** A soft two-note chime when a session ends. */
function chime() {
  try {
    const ctx = new AudioContext();
    [660, 880].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      o.type = "sine";
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.25);
      g.gain.exponentialRampToValueAtTime(
        0.2,
        ctx.currentTime + i * 0.25 + 0.02,
      );
      g.gain.exponentialRampToValueAtTime(
        0.0001,
        ctx.currentTime + i * 0.25 + 0.6,
      );
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.25);
      o.stop(ctx.currentTime + i * 0.25 + 0.7);
    });
  } catch {
    /* no sound: fine */
  }
}

export function Pomodoro() {
  const [mode, setMode] = useState<Mode>("focus");
  const total = MODES.find((m) => m.id === mode)!.minutes * 60;
  /** When it'll end (ms), while running; or how much is left (s) while paused. */
  const [endAt, setEndAt] = useState<number | null>(null);
  const [left, setLeft] = useState(total);
  const [done, setDone] = useState(0);
  const now = useNow();
  const remaining =
    endAt && now ? Math.max(0, Math.ceil((endAt - now) / 1000)) : left;
  const fired = useRef(false);

  useEffect(() => {
    if (endAt && remaining === 0 && !fired.current) {
      fired.current = true;
      chime();
      const t = setTimeout(() => {
        setEndAt(null);
        setLeft(total);
        if (mode === "focus") setDone((n) => n + 1);
      }, 0);
      return () => clearTimeout(t);
    }
  }, [endAt, remaining, total, mode]);

  // The tab's title shows the time while it runs.
  useEffect(() => {
    if (!endAt) return;
    const before = document.title;
    const mm = String(Math.floor(remaining / 60)).padStart(2, "0");
    const ss = String(remaining % 60).padStart(2, "0");
    document.title = `${mm}:${ss} · ${MODES.find((m) => m.id === mode)!.label}`;
    return () => {
      document.title = before;
    };
  }, [endAt, remaining, mode]);

  const pick = (m: Mode) => {
    setMode(m);
    setEndAt(null);
    setLeft(MODES.find((x) => x.id === m)!.minutes * 60);
  };
  const toggle = () => {
    if (endAt) {
      setLeft(remaining);
      setEndAt(null);
    } else {
      fired.current = false;
      setEndAt(Date.now() + left * 1000);
    }
  };
  const share = 1 - remaining / total;
  const r = 52;
  const c = 2 * Math.PI * r;

  return (
    <section
      aria-label="Pomodoro timer"
      className="ink-island grid gap-4 rounded-2xl bg-grey-900 p-5 text-white"
      data-testid="pomodoro"
    >
      <div
        className="flex flex-wrap justify-center gap-1.5"
        role="radiogroup"
        aria-label="Session"
      >
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={mode === m.id}
            onClick={() => pick(m.id)}
            className={cn(
              "rounded-full px-3 py-1 text-xs font-bold outline-none focus-visible:ring-2 focus-visible:ring-green",
              mode === m.id
                ? "bg-white text-grey-900"
                : "text-white/80 ring-1 ring-white/25 hover:bg-white/10",
            )}
          >
            {m.label}
          </button>
        ))}
      </div>
      <div className="grid justify-items-center gap-4">
        <div className="relative grid size-36 shrink-0 place-items-center">
          <svg
            viewBox="0 0 120 120"
            className="absolute inset-0 -rotate-90"
            aria-hidden
          >
            <circle
              cx="60"
              cy="60"
              r={r}
              fill="none"
              stroke="rgb(255 255 255 / 0.12)"
              strokeWidth="6"
            />
            <circle
              cx="60"
              cy="60"
              r={r}
              fill="none"
              stroke="#82c9d7"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={c}
              strokeDashoffset={c * (1 - share)}
              style={{ transition: "stroke-dashoffset 1s linear" }}
            />
          </svg>
          <span
            className="font-mono text-3xl font-semibold tabular-nums"
            role="timer"
            aria-live="off"
            data-testid="pomodoro-time"
          >
            {String(Math.floor(remaining / 60)).padStart(2, "0")}:
            {String(remaining % 60).padStart(2, "0")}
          </span>
        </div>
        <div className="flex gap-2">
          <Button
            variant="light"
            onClick={toggle}
            data-testid="pomodoro-toggle"
          >
            {endAt ? <Pause /> : <Play />}{" "}
            {endAt ? "Pause" : remaining < total ? "Resume" : "Start"}
          </Button>
          <Button
            variant="ghost"
            className="text-white hover:bg-white/10"
            onClick={() => pick(mode)}
            disabled={!endAt && remaining === total}
          >
            <RotateCcw /> Reset
          </Button>
        </div>
        <p className="font-mono text-xs text-white/60">
          {done
            ? `${done} focus ${done === 1 ? "session" : "sessions"} done`
            : "25 minutes of focus, then a break"}
        </p>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ this week

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const DAY_BG = [
  "bg-pastel-lavender",
  "bg-pastel-pink",
  "bg-pastel-rose",
  "bg-pastel-peach",
  "bg-pastel-butter",
  "bg-pastel-mint",
  "bg-pastel-sky",
];

export function WeekStrip({
  week,
}: {
  week: { tests: number; cards: number; drawings: number }[];
}) {
  const now = useNow();
  const today = now ? (new Date(now).getDay() + 6) % 7 : -1;
  return (
    <ol
      className="grid grid-cols-7 gap-2 sm:gap-3"
      aria-label="This week"
      data-testid="week-strip"
    >
      {week.map((d, i) => {
        const n = d.tests + d.cards + d.drawings;
        const parts = [
          d.tests && `${d.tests} test${d.tests === 1 ? "" : "s"}`,
          d.cards && `${d.cards} card${d.cards === 1 ? "" : "s"}`,
          d.drawings && `${d.drawings} drawing${d.drawings === 1 ? "" : "s"}`,
        ].filter(Boolean);
        return (
          <li
            key={DAYS[i]}
            className={cn(
              "flex h-14 flex-col justify-between rounded-lg px-2.5 py-2 sm:h-16 sm:px-3",
              DAY_BG[i],
              i === today && "ring-2 ring-grey-900",
            )}
            aria-label={`${DAYS[i]}: ${parts.length ? parts.join(", ") : "nothing yet"}${i === today ? " (today)" : ""}`}
          >
            <span
              className={cn(
                "font-mono text-xs",
                i === today ? "font-semibold" : "text-grey-900/70",
              )}
            >
              {DAYS[i]}
            </span>
            <span className="flex flex-wrap gap-0.5" aria-hidden>
              {Array.from({ length: Math.min(n, 8) }, (_, k) => (
                <span
                  key={k}
                  className="size-1.5 rounded-full bg-grey-900/60"
                />
              ))}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
