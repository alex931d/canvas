"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/*
 * A string of Christmas lights hung across the top of whatever holds it: a
 * wire in shallow swags with bulbs hanging from it, each twinkling at its
 * own pace (CSS, "season-twinkle"; still with reduced motion). It fills its
 * container's width, so place it with `absolute inset-x-0 top-0` in a
 * positioned box. Purely decorative: no pointer events, hidden from screen
 * readers. Whoever renders it decides when (the Christmas theme, decorations
 * not hidden).
 */

const COLORS = ["#e8505b", "#f2c14e", "#4fae6a", "#5b9be6", "#f7e7b6"];

export function HangingLights({
  size = 1,
  sag = 14,
  spacing = 34,
  swag = 260,
  top = 0,
  glow = false,
  still = false,
  className,
}: {
  /** Bulb size: 1 is a 7 × 10 px bulb. */
  size?: number;
  /** How far each swag of wire dips, px. */
  sag?: number;
  /** Distance between bulbs along the wire, px. */
  spacing?: number;
  /** Width of one swag, px (rounded so they fit the width exactly). */
  swag?: number;
  /** Where the wire is fixed, px from the top. */
  top?: number;
  /** A soft glow round each bulb, for dark backgrounds. */
  glow?: boolean;
  /** No twinkling. */
  still?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const id = useId().replace(/:/g, "");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const bulbW = 7 * size;
  const bulbH = 10 * size;
  const cap = 3 * size;
  const height = top + sag + cap + bulbH + (glow ? 10 * size : 2);

  const swags = Math.max(1, Math.round(width / swag));
  const span = width / swags;
  const perSwag = Math.max(2, Math.round(span / spacing));
  const bulbs: { x: number; y: number; tilt: number; color: number; dur: number; delay: number }[] = [];
  const wire: string[] = [];
  for (let s = 0; s < swags; s++) {
    const x0 = s * span;
    const x1 = x0 + span;
    wire.push(`M${x0} ${top} Q${(x0 + x1) / 2} ${top + sag * 2} ${x1} ${top}`);
    for (let i = 0; i < perSwag; i++) {
      const t = (i + 0.5) / perSwag;
      const x = x0 + span * t;
      // On the wire: a quadratic from (x0, top) through (mid, top + 2·sag) to (x1, top).
      const curveY = top + sag * 4 * t * (1 - t);
      // Hang a little crooked, following the wire's slope.
      const slope = (sag * 4 * (1 - 2 * t)) / span;
      const n = s * perSwag + i;
      bulbs.push({
        x,
        y: curveY,
        tilt: Math.atan(slope) * (180 / Math.PI) * 0.6,
        color: n % COLORS.length,
        dur: 1.8 + ((n * 37) % 15) / 10,
        delay: -((n * 53) % 31) / 10,
      });
    }
  }

  return (
    <div ref={ref} aria-hidden data-season-lights="" className={cn("pointer-events-none", className)} style={{ height }}>
      {width ? (
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block overflow-visible">
          {glow ? (
            <defs>
              {COLORS.map((c, i) => (
                <radialGradient key={c} id={`${id}-g${i}`}>
                  <stop offset="0" stopColor={c} stopOpacity="0.75" />
                  <stop offset="1" stopColor={c} stopOpacity="0" />
                </radialGradient>
              ))}
            </defs>
          ) : null}
          <path d={wire.join(" ")} fill="none" stroke={glow ? "#5a6d5c" : "#2f3d33"} strokeWidth={1.4 * Math.max(1, size * 0.8)} />
          {bulbs.map((b, i) => (
            <g key={i} transform={`translate(${b.x} ${b.y}) rotate(${b.tilt})`}>
              <rect x={-bulbW * 0.28} y={0} width={bulbW * 0.56} height={cap} rx={0.6} fill={glow ? "#6b7a6d" : "#2f3d33"} />
              <g
                data-bulb=""
                className={still ? undefined : "season-twinkle"}
                style={still ? undefined : { animationDuration: `${b.dur}s`, animationDelay: `${b.delay}s` }}
              >
                {glow ? <circle cx={0} cy={cap + bulbH * 0.55} r={bulbH * 1.25} fill={`url(#${id}-g${b.color})`} /> : null}
                <ellipse cx={0} cy={cap + bulbH / 2} rx={bulbW / 2} ry={bulbH / 2} fill={COLORS[b.color]} />
                <ellipse cx={-bulbW * 0.15} cy={cap + bulbH * 0.38} rx={bulbW * 0.12} ry={bulbH * 0.18} fill="#ffffff" opacity={0.55} />
              </g>
            </g>
          ))}
        </svg>
      ) : null}
    </div>
  );
}
