"use client";

import { useState } from "react";

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
const full = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

/** "5 minutes ago", "yesterday", "3 weeks ago"; the exact time on hover. */
export function RelativeTime({ iso }: { iso: string }) {
  // Read the clock once, when it first shows.
  const [now] = useState(() => Date.now());
  const d = new Date(iso);
  const s = (d.getTime() - now) / 1000;
  const a = Math.abs(s);
  const text =
    a < 45
      ? "just now"
      : a < 3600
        ? rtf.format(Math.round(s / 60), "minute")
        : a < 86400
          ? rtf.format(Math.round(s / 3600), "hour")
          : a < 86400 * 7
            ? rtf.format(Math.round(s / 86400), "day")
            : a < 86400 * 30
              ? rtf.format(Math.round(s / (86400 * 7)), "week")
              : rtf.format(Math.round(s / (86400 * 30)), "month");
  return (
    <time dateTime={iso} title={full.format(d)} suppressHydrationWarning>
      {text}
    </time>
  );
}
