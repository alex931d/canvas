"use client";

import { ChevronLeft, ChevronRight, Eye, Maximize2, Minimize2, X } from "lucide-react";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { Button, Kbd } from "@/components/kit";
import { padRect, type Rect } from "@/lib/canvas/geometry";
import { renderRegion, type RenderEnv } from "@/lib/canvas/render";
import type { CanvasElement } from "@/lib/canvas/schema";
import { stepLines, type Step } from "@/lib/canvas/steps";
import { cn } from "@/lib/utils";

/**
 * A worked solution, one line at a time: the selected working fills the
 * screen and each step (src/lib/canvas/steps.ts) is written in from left to
 * right, for explaining it to a class or for revising it (say the next
 * line before you show it). Arrows, Space or a click move on; Home starts
 * again; F goes full screen.
 */
export function StepThrough({
  elements,
  ids,
  background,
  env,
  onClose,
}: {
  elements: readonly CanvasElement[];
  ids: readonly string[];
  background: string;
  env: RenderEnv;
  onClose: () => void;
}) {
  const chosen = useMemo(() => {
    const set = new Set(ids);
    return elements.filter((e) => set.has(e.id));
  }, [elements, ids]);
  const steps = useMemo(() => stepLines(chosen), [chosen]);
  const region = useMemo<Rect | null>(() => {
    if (!steps.length) return null;
    const xs = steps.map((s) => s.box);
    const x = Math.min(...xs.map((b) => b.x));
    const y = Math.min(...xs.map((b) => b.y));
    const r = { x, y, w: Math.max(...xs.map((b) => b.x + b.w)) - x, h: Math.max(...xs.map((b) => b.y + b.h)) - y };
    return padRect(r, Math.max(24, Math.min(r.w, r.h) * 0.06));
  }, [steps]);

  /** How many steps are showing (1 = the first line). */
  const [shown, setShown] = useState(1);
  const [animate, setAnimate] = useState(true);
  const [full, setFull] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    root.current?.focus();
    const onFull = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFull);
    return () => document.removeEventListener("fullscreenchange", onFull);
  }, []);

  // The working fitted to the screen.
  const fit = region && size.w ? Math.min(size.w / region.w, size.h / region.h, 3) : 0;
  const dpr = typeof window === "undefined" ? 1 : Math.min(2, window.devicePixelRatio || 1);
  /** A picture of the first n steps, for every n (a worked solution is a handful of lines). */
  const pictures = useMemo(() => {
    if (!region || !fit) return [];
    return Array.from({ length: steps.length + 1 }, (_, n) => {
      const show = new Set(steps.slice(0, n).flatMap((s) => s.ids));
      return renderRegion({ elements: chosen.filter((e) => show.has(e.id)), background, region, scale: fit * dpr, env }).toDataURL(
        "image/png",
      );
    });
  }, [region, fit, dpr, steps, chosen, background, env]);
  const picture = (n: number) => pictures[n] ?? null;

  const go = (n: number, withMotion = true) => {
    const next = Math.max(1, Math.min(steps.length, n));
    setAnimate(withMotion && next === shown + 1);
    setShown(next);
  };
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root.current?.requestFullscreen?.().catch(() => {});
  };
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape" && !document.fullscreenElement) return onClose();
    if (["ArrowRight", "ArrowDown", " ", "Enter", "PageDown"].includes(e.key)) go(shown + 1);
    else if (["ArrowLeft", "ArrowUp", "Backspace", "PageUp"].includes(e.key)) go(shown - 1);
    else if (e.key === "Home") go(1, false);
    else if (e.key === "End") go(steps.length, false);
    else if (e.key === "f" || e.key === "F") toggleFull();
    else return;
    e.preventDefault();
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const base = picture(animate ? shown - 1 : shown);
  const top = animate && shown > 0 ? picture(shown) : null;
  const band = region && steps[shown - 1] ? bandOf(steps[shown - 1], region) : null;
  const done = shown >= steps.length;

  return (
    <div
      ref={root}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Step through the working"
      className="fixed inset-0 z-[60] flex flex-col bg-[#f4f2ec] outline-none dark:bg-[#151517]"
      data-testid="step-through"
      data-shown={shown}
      data-steps={steps.length}
    >
      <div
        ref={stage}
        className="relative min-h-0 flex-1 cursor-pointer"
        onClick={() => go(shown + 1)}
        aria-label={`Step ${shown} of ${steps.length}`}
        role="img"
      >
        {region && fit ? (
          <div
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl shadow-[0_30px_80px_-30px_rgba(0,0,0,.35)]"
            style={{ width: region.w * fit, height: region.h * fit }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {base ? <img src={base} alt="" className="absolute inset-0 size-full" draggable={false} /> : null}
            {top && band ? (
              // The new line, written in from the left.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={shown}
                src={top}
                alt=""
                draggable={false}
                className="absolute inset-0 size-full [animation:step-write_.75s_cubic-bezier(.4,0,.2,1)_both]"
                style={{ "--band-top": `${band.top}%`, "--band-bottom": `${band.bottom}%` } as React.CSSProperties}
                onAnimationEnd={() => setAnimate(false)}
              />
            ) : null}
          </div>
        ) : (
          <p className="absolute inset-0 grid place-items-center text-muted-foreground">Nothing to step through.</p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 px-4 pt-2 pb-5">
        <div className="flex items-center gap-1 rounded-full bg-card p-1 shadow-sm">
          <Button
            variant="ghost"
            size="icon-md"
            onClick={() => go(shown - 1)}
            disabled={shown <= 1}
            aria-label="Previous step"
            data-testid="step-prev"
          >
            <ChevronLeft />
          </Button>
          <div className="flex items-center gap-1.5 px-2" aria-hidden>
            {steps.map((s, i) => (
              <button
                key={s.ids[0]}
                type="button"
                tabIndex={-1}
                onClick={() => go(i + 1, false)}
                className={cn("h-2 rounded-full transition-all", i < shown ? "w-5 bg-green" : "w-2 bg-grey-300")}
              />
            ))}
          </div>
          <span className="px-2 text-sm font-semibold tabular-nums" data-testid="step-count">
            {shown} of {steps.length}
          </span>
          <Button
            variant={done ? "ghost" : "primary"}
            size="icon-md"
            onClick={() => go(shown + 1)}
            disabled={done}
            aria-label="Next step"
            data-testid="step-next"
          >
            <ChevronRight />
          </Button>
        </div>
        <Button variant="secondary" size="sm" onClick={() => go(steps.length, false)} disabled={done} data-testid="step-all">
          <Eye /> Show all
        </Button>
        <Button variant="secondary" size="sm" onClick={toggleFull} aria-label={full ? "Leave full screen" : "Full screen"}>
          {full ? <Minimize2 /> : <Maximize2 />}
        </Button>
        <Button variant="secondary" size="sm" onClick={onClose} data-testid="step-close">
          <X /> Close <Kbd>Esc</Kbd>
        </Button>
        <p className="w-full text-center text-xs text-muted-foreground">
          Space or → for the next line, ← to go back. Say the next step before you show it.
        </p>
      </div>
    </div>
  );
}

/** A step's band across the picture, as percentages from the top and bottom. */
function bandOf(step: Step, region: Rect) {
  const pad = Math.min(12, region.h * 0.02);
  const top = Math.max(0, ((step.box.y - pad - region.y) / region.h) * 100);
  const bottom = Math.max(0, ((region.y + region.h - (step.box.y + step.box.h + pad)) / region.h) * 100);
  return { top, bottom };
}
