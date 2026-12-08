"use client";

import { useState, useTransition } from "react";
import { Avatar, Switch, toast } from "@/components/kit";
import type { WorkspaceProgress } from "@/lib/workspaces/insights";
import { setProgressSharing } from "@/app/workspace-actions";
import { cn } from "@/lib/utils";

/*
 * The workspace's study progress: steps mastered each week (bars), the
 * average test score each week (a line), and a row per person who shares
 * theirs. Hovering or focusing a week shows its numbers; a table carries
 * the same numbers for screen readers.
 */

// Drawn about this size (half the panel), so text at 10 units reads at about 10px.
const W = 340;
const H = 170;
const PAD = { l: 32, r: 8, t: 12, b: 24 };
const PLOT_W = W - PAD.l - PAD.r;
const PLOT_H = H - PAD.t - PAD.b;

const fmtWeek = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
const pct = (v: number) => `${Math.round(v * 100)}%`;

function niceMax(v: number) {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((k) => k * p).find((m) => m >= v)!;
}

function Tooltip({ x, lines }: { x: number; lines: string[] }) {
  // Kept inside the chart: flips to the left past the middle.
  const left = x > W / 2;
  return (
    <div
      role="status"
      className="pointer-events-none absolute top-1 z-10 rounded-md border bg-popover px-2.5 py-1.5 text-xs whitespace-nowrap text-foreground shadow-float"
      style={left ? { right: `${((W - x) / W) * 100 + 1.5}%` } : { left: `${(x / W) * 100 + 1.5}%` }}
    >
      {lines.map((l, i) => (
        <div key={i} className={i ? "text-muted-foreground" : "font-bold"}>
          {l}
        </div>
      ))}
    </div>
  );
}

function Axis({ max, format }: { max: number; format: (v: number) => string }) {
  return (
    <g>
      {[0, 0.5, 1].map((t) => {
        const y = PAD.t + PLOT_H * (1 - t);
        return (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y} y2={y} stroke="var(--border)" strokeWidth={1} />
            <text x={PAD.l - 6} y={y} textAnchor="end" dominantBaseline="middle" className="fill-muted-foreground text-[10px]">
              {format(max * t)}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export function MasteredChart({ weeks, values }: { weeks: string[]; values: number[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...values, 1));
  const col = PLOT_W / weeks.length;
  const bw = Math.min(24, col * 0.6);
  return (
    <figure className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Goal steps mastered each week" onMouseLeave={() => setHover(null)}>
        <Axis max={max} format={(v) => String(Math.round(v))} />
        {values.map((v, i) => {
          const h = (v / max) * PLOT_H;
          const x = PAD.l + col * i + (col - bw) / 2;
          const y = PAD.t + PLOT_H - h;
          return (
            <g key={i}>
              {v > 0 ? (
                // Rounded at the top only: a square base sits on the axis.
                <path
                  d={`M${x},${PAD.t + PLOT_H} V${y + Math.min(4, h)} Q${x},${y} ${x + Math.min(4, h)},${y} H${x + bw - Math.min(4, h)} Q${x + bw},${y} ${x + bw},${y + Math.min(4, h)} V${PAD.t + PLOT_H} Z`}
                  fill="var(--color-green)"
                  opacity={hover === null || hover === i ? 1 : 0.45}
                />
              ) : null}
              {(weeks.length - 1 - i) % 2 === 0 ? (
                <text x={PAD.l + col * (i + 0.5)} y={H - 6} textAnchor="middle" className="fill-muted-foreground text-[10px]">
                  {fmtWeek(weeks[i])}
                </text>
              ) : null}
              {/* The whole column answers the pointer. */}
              <rect
                x={PAD.l + col * i}
                y={PAD.t}
                width={col}
                height={PLOT_H}
                fill="transparent"
                tabIndex={0}
                aria-label={`Week of ${fmtWeek(weeks[i])}: ${v} ${v === 1 ? "step" : "steps"} mastered`}
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                className="outline-none focus-visible:stroke-ring"
              />
            </g>
          );
        })}
      </svg>
      {hover !== null ? <Tooltip x={PAD.l + col * (hover + 0.5)} lines={[`Week of ${fmtWeek(weeks[hover])}`, `${values[hover]} ${values[hover] === 1 ? "step" : "steps"} mastered`]} /> : null}
    </figure>
  );
}

export function ScoreChart({ weeks, scores, tests }: { weeks: string[]; scores: (number | null)[]; tests: number[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const col = PLOT_W / weeks.length;
  const px = (i: number) => PAD.l + col * (i + 0.5);
  const py = (v: number) => PAD.t + PLOT_H * (1 - v);
  // Line segments only between weeks that both had tests.
  let d = "";
  scores.forEach((v, i) => {
    if (v === null) return;
    d += `${i > 0 && scores[i - 1] !== null ? "L" : "M"}${px(i)},${py(v)} `;
  });
  return (
    <figure className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Average test score each week" onMouseLeave={() => setHover(null)}>
        <Axis max={1} format={pct} />
        {hover !== null ? <line x1={px(hover)} x2={px(hover)} y1={PAD.t} y2={PAD.t + PLOT_H} stroke="var(--border)" strokeWidth={1.5} /> : null}
        <path d={d} fill="none" stroke="var(--color-green)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {scores.map((v, i) =>
          v === null ? null : (
            <circle key={i} cx={px(i)} cy={py(v)} r={hover === i ? 5.5 : 4} fill="var(--color-green)" stroke="var(--card)" strokeWidth={2} />
          ),
        )}
        {weeks.map((w, i) => (
          <g key={w}>
            {(weeks.length - 1 - i) % 2 === 0 ? (
              <text x={px(i)} y={H - 6} textAnchor="middle" className="fill-muted-foreground text-[10px]">
                {fmtWeek(w)}
              </text>
            ) : null}
            <rect
              x={PAD.l + col * i}
              y={PAD.t}
              width={col}
              height={PLOT_H}
              fill="transparent"
              tabIndex={0}
              aria-label={`Week of ${fmtWeek(w)}: ${scores[i] === null ? "no tests" : `average ${pct(scores[i]!)} over ${tests[i]} tests`}`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              className="outline-none"
            />
          </g>
        ))}
      </svg>
      {hover !== null ? (
        <Tooltip
          x={px(hover)}
          lines={[`Week of ${fmtWeek(weeks[hover])}`, scores[hover] === null ? "No tests" : `Average ${pct(scores[hover]!)}, ${tests[hover]} ${tests[hover] === 1 ? "test" : "tests"}`]}
        />
      ) : null}
    </figure>
  );
}

/** A person's two months, as tiny bars. */
function Spark({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  return (
    <svg viewBox={`0 0 ${values.length * 6} 18`} className="h-[18px] w-12" aria-hidden>
      {values.map((v, i) => (
        <rect key={i} x={i * 6} y={18 - Math.max(1.5, (v / max) * 18)} width={4} height={Math.max(1.5, (v / max) * 18)} rx={1} fill={v ? "var(--color-green)" : "var(--border)"} />
      ))}
    </svg>
  );
}

export function WorkspaceProgressPanel({ workspaceId, progress }: { workspaceId: string; progress: WorkspaceProgress }) {
  const [sharing, setSharing] = useState(progress.sharing);
  const [pending, start] = useTransition();
  const toggle = (next: boolean) => {
    setSharing(next);
    start(async () => {
      const r = await setProgressSharing(workspaceId, next);
      if (!r.ok) {
        setSharing(!next);
        toast.error(r.error);
      }
    });
  };
  const total = progress.mastered.reduce((a, b) => a + b, 0);
  const testCount = progress.testsPerWeek.reduce((a, b) => a + b, 0);
  const avg = testCount ? progress.scores.reduce<number>((s, v, i) => s + (v ?? 0) * progress.testsPerWeek[i], 0) / testCount : null;

  return (
    <div className="grid gap-6" data-testid="workspace-progress">
      <label className="flex items-start gap-3 rounded-xl border p-4">
        <Switch checked={sharing} disabled={pending} onCheckedChange={toggle} aria-label="Share my study progress with this workspace" data-testid="share-progress" />
        <span className="grid gap-0.5 text-sm">
          <span className="font-bold">Share my study progress here</span>
          <span className="text-muted-foreground">
            Lets everyone in this workspace see your goals, the steps you&apos;ve mastered and your test scores. Off unless you turn it on, and
            you can turn it off any time.
          </span>
        </span>
      </label>

      {progress.sharers === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground" data-testid="progress-empty">
          Nobody here shares their progress yet. When people turn it on, their steps and scores show up here.
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-3 gap-3">
            {[
              { label: "Steps mastered", value: String(total), sub: `in ${progress.weeks.length} weeks` },
              { label: "Average score", value: avg === null ? "–" : pct(avg), sub: `${testCount} ${testCount === 1 ? "test" : "tests"}` },
              { label: "Sharing", value: `${progress.sharers} of ${progress.members}`, sub: "people" },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border p-3">
                <dt className="eyebrow">{s.label}</dt>
                <dd className="headline mt-1 text-[28px] leading-none">{s.value}</dd>
                <dd className="mt-1 text-xs text-muted-foreground">{s.sub}</dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-6 md:grid-cols-2">
            <section>
              <h3 className="mb-2 text-sm font-bold">Steps mastered each week</h3>
              <MasteredChart weeks={progress.weeks} values={progress.mastered} />
            </section>
            <section>
              <h3 className="mb-2 text-sm font-bold">Average test score each week</h3>
              <ScoreChart weeks={progress.weeks} scores={progress.scores} tests={progress.testsPerWeek} />
            </section>
          </div>
          <table className="sr-only">
            <caption>Study progress by week</caption>
            <thead>
              <tr>
                <th>Week of</th>
                <th>Steps mastered</th>
                <th>Tests</th>
                <th>Average score</th>
              </tr>
            </thead>
            <tbody>
              {progress.weeks.map((w, i) => (
                <tr key={w}>
                  <td>{fmtWeek(w)}</td>
                  <td>{progress.mastered[i]}</td>
                  <td>{progress.testsPerWeek[i]}</td>
                  <td>{progress.scores[i] === null ? "–" : pct(progress.scores[i]!)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm" data-testid="progress-people">
              <thead className="eyebrow">
                <tr className="border-b">
                  <th className="py-2 pr-3 font-normal">Person</th>
                  <th className="py-2 pr-3 font-normal">Goals</th>
                  <th className="py-2 pr-3 font-normal">Steps mastered</th>
                  <th className="py-2 pr-3 font-normal">8 weeks</th>
                  <th className="py-2 font-normal">Avg score</th>
                </tr>
              </thead>
              <tbody>
                {progress.people.map((p) => (
                  <tr key={p.userId} className="border-b last:border-0">
                    <td className="py-2 pr-3">
                      <span className="flex items-center gap-2">
                        <Avatar name={p.name} src={p.avatarUrl} className="size-7 text-[11px]" />
                        <span className="truncate font-bold">{p.name}</span>
                      </span>
                    </td>
                    <td className="py-2 pr-3 tabular-nums">{p.goals}</td>
                    <td className="py-2 pr-3">
                      <span className="flex items-center gap-2">
                        <span className="tabular-nums">
                          {p.stepsMastered} / {p.stepsTotal}
                        </span>
                        <span className="h-1.5 w-16 overflow-hidden rounded-full bg-muted" aria-hidden>
                          <span className={cn("block h-full rounded-full bg-green")} style={{ width: `${p.stepsTotal ? (p.stepsMastered / p.stepsTotal) * 100 : 0}%` }} />
                        </span>
                      </span>
                    </td>
                    <td className="py-2 pr-3">
                      <Spark values={p.weekly} />
                    </td>
                    <td className="py-2 tabular-nums">{p.avgScore === null ? "–" : `${pct(p.avgScore)} (${p.tests})`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
