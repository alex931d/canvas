"use client";

import { Flame } from "lucide-react";
import { useMemo, useSyncExternalStore } from "react";
import { byDay, dayKey, startOfDay, streakOf } from "@/lib/study/streak";
import { cn } from "@/lib/utils";

/*
 * The top of the Study tab: what's due, what's done today, the streak, and
 * a calendar of the last twelve weeks. The server sends answers by hour;
 * days are counted here, in the student's own time zone.
 */

const WEEKS = 12;

const subscribe = () => () => {};
const clientNow = () => Math.floor(Date.now() / 60_000) * 60_000;

export function StudyToday({ hours, due, total }: { hours: [number, number, number][]; due: number; total: number }) {
  // The browser's clock and time zone: before hydration there's no "today" to show.
  const now = useSyncExternalStore(subscribe, clientNow, () => 0);
  const days = useMemo(() => byDay(hours), [hours]);
  const ready = now > 0;
  const streak = ready ? streakOf(days, now) : { days: 0, today: false };
  const today = ready ? (days.get(dayKey(now)) ?? { n: 0, ms: 0 }) : { n: 0, ms: 0 };

  // The calendar: columns are weeks (Monday at the top), the last one this week.
  const grid = useMemo(() => {
    if (!ready) return [];
    const end = startOfDay(now);
    const monday = new Date(end);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) - (WEEKS - 1) * 7);
    const cells: { key: string; date: Date; n: number; ms: number; future: boolean }[] = [];
    const d = new Date(monday);
    for (let i = 0; i < WEEKS * 7; i++) {
      const k = dayKey(d.getTime());
      const v = days.get(k);
      cells.push({ key: k, date: new Date(d), n: v?.n ?? 0, ms: v?.ms ?? 0, future: d.getTime() > end });
      d.setDate(d.getDate() + 1);
    }
    return cells;
  }, [ready, now, days]);
  const max = Math.max(1, ...grid.map((c) => c.n));
  const level = (n: number) => (n === 0 ? 0 : Math.min(4, 1 + Math.floor((n / max) * 3.999)));
  const fmt = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" });
  const studied = grid.filter((c) => c.n > 0).length;

  return (
    <section aria-label="Today" className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto]" data-testid="study-today">
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Due now" value={due} sub={`of ${total} cards`} testId="today-due" accent={due > 0} />
        <Stat
          label="Today"
          value={today.n}
          sub={today.ms ? `${Math.max(1, Math.round(today.ms / 60_000))} min studied` : "answers"}
          testId="today-done"
        />
        <div
          className={cn(
            "relative overflow-hidden rounded-2xl px-4 py-4",
            streak.days > 0 ? "ink-island border border-white/10 bg-grey-900 text-white" : "bg-card",
          )}
          data-testid="today-streak"
          data-streak={streak.days}
        >
          <p className={cn("text-xs font-semibold", streak.days > 0 ? "text-grey-300" : "text-muted-foreground")}>Streak</p>
          <p className="headline mt-1 flex items-center gap-1.5 text-[34px] leading-none tabular-nums">
            {streak.days}
            <Flame
              className={cn(
                "size-7 origin-bottom",
                streak.days > 0
                  ? "fill-[#f5a742] text-[#f5c542] [animation:study-flame_1.4s_ease-in-out_infinite]"
                  : "text-muted-foreground",
              )}
            />
          </p>
          <p className={cn("mt-1 text-xs", streak.days > 0 ? "text-grey-300" : "text-muted-foreground")}>
            {!ready
              ? "\u00a0"
              : streak.days === 0
                ? "Answer a card to start one"
                : streak.today
                  ? `day${streak.days === 1 ? "" : "s"} in a row`
                  : "Study today to keep it"}
          </p>
        </div>
      </div>

      <div className="rounded-2xl bg-card p-4" data-testid="study-calendar">
        <div className="mb-2 flex items-baseline justify-between gap-4 text-xs">
          <span className="font-semibold">Last 12 weeks</span>
          <span className="text-muted-foreground">{studied} days studied</span>
        </div>
        <div
          className="mx-auto grid min-h-[109px] w-max min-w-[189px] grid-flow-col grid-rows-7 gap-[3px] md:mx-0"
          role="img"
          aria-label={`You studied on ${studied} of the last ${WEEKS * 7} days.`}
        >
          {grid.map((c, i) => (
            <span
              key={c.key}
              title={c.future ? undefined : `${fmt.format(c.date)}: ${c.n} ${c.n === 1 ? "answer" : "answers"}`}
              className={cn(
                "size-[13px] rounded-[3px] [animation:study-pop_.35s_both]",
                c.future ? "opacity-0" : ["bg-beige-100", "bg-green/30", "bg-green/55", "bg-green/80", "bg-green"][level(c.n)],
              )}
              style={{ animationDelay: `${Math.floor(i / 7) * 22}ms` }}
              data-n={c.n}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

function Stat({ label, value, sub, testId, accent }: { label: string; value: number; sub: string; testId: string; accent?: boolean }) {
  return (
    <div className="rounded-2xl bg-card px-4 py-4" data-testid={testId}>
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <p className={cn("headline mt-1 text-[34px] leading-none tabular-nums", accent && "text-green")}>{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{sub}</p>
    </div>
  );
}
