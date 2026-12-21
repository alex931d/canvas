/*
 * Days studied, counted in the browser's own time zone from answers per
 * hour (src/lib/study/stats.ts reviewHours): today's totals, the streak and
 * the Study tab's calendar.
 */

export const DAY_MS = 86_400_000;

/** Local midnight, as a day key. */
export const dayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};
export const startOfDay = (t: number) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

export type DayTotals = Map<string, { n: number; ms: number }>;

export function byDay(hours: [number, number, number][]): DayTotals {
  const days: DayTotals = new Map();
  for (const [t, n, ms] of hours) {
    const k = dayKey(t);
    const d = days.get(k) ?? { n: 0, ms: 0 };
    d.n += n;
    d.ms += ms;
    days.set(k, d);
  }
  return days;
}

/** Days in a row with at least one answer, up to today (or up to yesterday, if today hasn't started yet). */
export function streakOf(days: DayTotals, now: number): { days: number; today: boolean } {
  const today = days.has(dayKey(now));
  let t = startOfDay(now) - (today ? 0 : DAY_MS);
  let n = 0;
  // Step a day at a time by calendar date (daylight-saving days aren't 24 hours).
  while (days.has(dayKey(t))) {
    n++;
    const d = new Date(t);
    d.setDate(d.getDate() - 1);
    t = d.getTime();
  }
  return { days: n, today };
}
