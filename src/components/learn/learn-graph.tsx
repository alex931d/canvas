"use client";

import { useEffect, useRef, useState } from "react";
import { Slider } from "@/components/kit";
import { drawGraph } from "@/lib/canvas/graph-render";
import type { GraphElement } from "@/lib/canvas/schema";
import type { GraphSpec } from "@/lib/learn/types";

/*
 * A lesson's graph: drawn by the canvas's own graph renderer, with a slider
 * for each constant so students can see what it does.
 */

const COLORS = ["#277c78", "#c9502f", "#3f6fc4", "#8a5cc4"];

export function LearnGraph({ spec }: { spec: GraphSpec }) {
  const [values, setValues] = useState(() =>
    Object.fromEntries((spec.params ?? []).map((p) => [p.name, p.value])),
  );
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const paint = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = c.clientWidth;
      const h = c.clientHeight;
      if (!w || !h) return;
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      const ctx = c.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const el: GraphElement = {
        id: "lesson-graph",
        type: "graph",
        x: 0,
        y: 0,
        w,
        h,
        fns: spec.fns.map((f, i) => ({
          expr: f.expr,
          ...(f.expr2 ? { expr2: f.expr2 } : {}),
          ...(f.kind ? { kind: f.kind } : {}),
          ...(f.t ? { tMin: f.t[0], tMax: f.t[1] } : {}),
          ...(f.seeds ? { seeds: f.seeds } : {}),
          color: f.color ?? COLORS[i % COLORS.length],
          ...(f.tangent !== undefined ? { tangent: f.tangent } : {}),
          ...(f.derivative ? { derivative: true } : {}),
          ...(f.area
            ? {
                area: {
                  a: f.area.a,
                  b: f.area.b,
                  rule: "exact" as const,
                  n: 10,
                },
              }
            : {}),
        })),
        params: (spec.params ?? []).map((p) => ({
          name: p.name,
          value: values[p.name] ?? p.value,
          min: p.min,
          max: p.max,
        })),
        xMin: spec.x[0],
        xMax: spec.x[1],
        yMin: spec.y[0],
        yMax: spec.y[1],
        grid: true,
        ...(spec.view ? { view: spec.view } : {}),
        points: spec.points?.map((p) => ({
          x: p.x,
          y: p.y,
          label: p.label,
          color: "#2a2a30",
        })),
      };
      drawGraph(ctx, el);
    };
    paint();
    const ro = new ResizeObserver(paint);
    ro.observe(c);
    return () => ro.disconnect();
  }, [spec, values]);

  return (
    <div className="grid gap-3">
      <canvas
        ref={ref}
        className="paper aspect-[16/10] w-full rounded-lg border bg-white"
        data-testid="learn-graph"
      />
      {spec.params?.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {spec.params.map((p) => (
            <label key={p.name} className="grid gap-1.5 text-sm">
              <span className="flex justify-between">
                <span className="font-medium">{p.name}</span>
                <span
                  className="font-mono text-xs"
                  data-testid={`learn-graph-value-${p.name}`}
                >
                  {(values[p.name] ?? p.value).toFixed(2).replace(/\.?0+$/, "")}
                </span>
              </span>
              <Slider
                min={p.min}
                max={p.max}
                step={(p.max - p.min) / 100}
                value={values[p.name] ?? p.value}
                onValueChange={(v) => setValues((s) => ({ ...s, [p.name]: v }))}
                aria-label={p.name}
                data-testid={`learn-graph-param-${p.name}`}
              />
            </label>
          ))}
        </div>
      ) : null}
    </div>
  );
}
