"use client";

import { boardBackground } from "@/lib/canvas/chalk";
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Mic,
  TriangleAlert,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/kit";
import { contentBounds, padRect } from "@/lib/canvas/geometry";
import { renderRegion, type RenderEnv } from "@/lib/canvas/render";
import {
  audioAt,
  buildTimeline,
  type Timeline,
  lineStart,
  sceneAt,
  stepAt,
  type WritingLine,
} from "@/lib/canvas/replay";
import type { CanvasElement } from "@/lib/canvas/schema";
import { cn } from "@/lib/utils";

const SPEEDS = [1, 2, 4, 8] as const;

/**
 * Watch something being written again: the strokes drawn in order at the
 * pace they were written (long pauses shortened), step by step if you like.
 * From a math check, it starts at the line with the first mistake, which is
 * marked in red.
 */
export function ReplayDialog({
  open,
  onClose,
  elements,
  background,
  env,
  mistake,
  title,
  audioUrl,
}: {
  open: boolean;
  onClose: () => void;
  /** What to replay, in the board's order. */
  elements: readonly CanvasElement[];
  background: string;
  env: RenderEnv;
  mistake?: WritingLine | null;
  title: string;
  /** Where a voice note's recording can be played from. */
  audioUrl?: (assetId: string) => Promise<string | null>;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        size="xl"
        title={title}
        description="Watch it being written again. Step through it stroke by stroke, or play it at up to 8× speed."
      >
        {open ? (
          <Player
            elements={elements}
            background={background}
            env={env}
            mistake={mistake ?? null}
            audioUrl={audioUrl}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function Player({
  elements,
  background,
  env,
  mistake,
  audioUrl,
}: {
  elements: readonly CanvasElement[];
  background: string;
  env: RenderEnv;
  mistake: WritingLine | null;
  audioUrl?: (assetId: string) => Promise<string | null>;
}) {
  const timeline = useMemo(() => buildTimeline(elements), [elements]);
  const region = useMemo(() => {
    const b = contentBounds(elements);
    return b ? padRect(b, 24) : { x: 0, y: 0, w: 400, h: 300 };
  }, [elements]);
  const mistakeAt = useMemo(
    () => (mistake ? lineStart(timeline, mistake) : null),
    [mistake, timeline],
  );
  // From a check: start at the mistake, marked, ready to watch it written.
  const [t, setT] = useState(() => mistakeAt ?? 0);
  const [playing, setPlaying] = useState(mistakeAt === null);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const total = timeline.total;
  const steps = timeline.steps;
  const step = stepAt(timeline, t);
  const speaking = useReplayAudio(timeline, t, playing, speed, audioUrl);

  // Play: move the clock on every frame.
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const dt = (now - last) * speed;
      last = now;
      setT((v) => {
        const next = Math.min(total, v + dt);
        if (next >= total) setPlaying(false);
        return next;
      });
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, total]);

  // Draw what's written by now, and the mistake's line once it's reached.
  useEffect(() => {
    const b = box.current;
    const c = canvas.current;
    if (!b || !c) return;
    const w = b.clientWidth;
    const h = b.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = Math.min(w / region.w, h / region.h);
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const pic = renderRegion({
      elements: sceneAt(elements, timeline, t),
      background,
      region,
      scale: scale * dpr,
      env,
    });
    const g = c.getContext("2d")!;
    g.fillStyle = boardBackground(background, env.paper);
    g.fillRect(0, 0, c.width, c.height);
    const ox = (c.width - pic.width) / 2;
    const oy = (c.height - pic.height) / 2;
    g.drawImage(pic, ox, oy);
    if (mistake && mistakeAt !== null && t >= mistakeAt) {
      const r = padRect(mistake.box, 10);
      g.strokeStyle = "#c94736";
      g.lineWidth = 3 * dpr;
      g.setLineDash([10 * dpr, 6 * dpr]);
      g.strokeRect(
        ox + (r.x - region.x) * scale * dpr,
        oy + (r.y - region.y) * scale * dpr,
        r.w * scale * dpr,
        r.h * scale * dpr,
      );
    }
  }, [t, elements, timeline, region, background, env, mistake, mistakeAt]);

  const goStep = useCallback(
    (i: number) => {
      setPlaying(false);
      if (i < 0) return setT(0);
      setT(steps[Math.min(i, steps.length - 1)].end);
    },
    [steps],
  );

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === " ") {
      e.preventDefault();
      setPlaying((p) => !p);
    } else if (e.key === "ArrowRight") goStep(step + 1);
    else if (e.key === "ArrowLeft") goStep(step - 1);
  };

  if (!steps.length)
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        There&apos;s nothing written here to replay.
      </p>
    );

  return (
    <div className="grid gap-3" onKeyDown={onKey} data-testid="replay">
      <div
        ref={box}
        className="relative h-[min(60vh,520px)] overflow-hidden rounded-lg border"
        style={{ background }}
      >
        <canvas
          ref={canvas}
          className="absolute inset-0 h-full w-full"
          role="img"
          aria-label="The writing being replayed"
          data-testid="replay-canvas"
        />
        {mistake && mistakeAt !== null && t >= mistakeAt ? (
          <p
            className="absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-card px-3 py-1 text-sm font-semibold text-red shadow-float"
            data-testid="replay-mistake"
          >
            <TriangleAlert className="size-4" aria-hidden /> The mistake starts
            here
          </p>
        ) : null}
        {speaking ? (
          <p
            className="absolute top-3 right-3 flex items-center gap-1.5 rounded-full bg-card px-3 py-1 text-sm font-semibold shadow-float"
            data-testid="replay-voice"
          >
            <Mic className="size-4 text-green" aria-hidden /> Voice note
          </p>
        ) : null}
      </div>

      <div className="relative">
        <input
          type="range"
          min={0}
          max={total}
          step={10}
          value={t}
          onChange={(e) => {
            setPlaying(false);
            setT(Number(e.target.value));
          }}
          className="w-full accent-grey-900"
          aria-label="Replay position"
          data-testid="replay-scrubber"
        />
        {mistakeAt !== null ? (
          <span
            className="pointer-events-none absolute top-0 h-2 w-1 -translate-x-1/2 rounded bg-red"
            style={{ left: `${(mistakeAt / total) * 100}%` }}
            aria-hidden
          />
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="icon-md"
          variant="secondary"
          onClick={() => goStep(step - 1)}
          aria-label="Back a step"
          data-testid="replay-back"
        >
          <ChevronLeft />
        </Button>
        {t >= total ? (
          <Button
            onClick={() => (setT(0), setPlaying(true))}
            data-testid="replay-again"
          >
            <RotateCcw /> Again
          </Button>
        ) : (
          <Button
            onClick={() => setPlaying((p) => !p)}
            data-testid="replay-play"
          >
            {playing ? <Pause /> : <Play />} {playing ? "Pause" : "Play"}
          </Button>
        )}
        <Button
          size="icon-md"
          variant="secondary"
          onClick={() => goStep(step + 1)}
          aria-label="Forward a step"
          data-testid="replay-forward"
        >
          <ChevronRight />
        </Button>
        <span
          className="text-sm text-muted-foreground tabular-nums"
          data-testid="replay-step"
        >
          Step {Math.max(0, step + (t >= (steps[step]?.end ?? 0) ? 1 : 0))} of{" "}
          {steps.length}
        </span>
        {mistakeAt !== null ? (
          <Button
            size="sm"
            variant="ghost"
            className="text-red"
            onClick={() => (setPlaying(false), setT(mistakeAt))}
            data-testid="replay-to-mistake"
          >
            <TriangleAlert /> To the mistake
          </Button>
        ) : null}
        <ToggleGroup
          value={String(speed)}
          onValueChange={(v) =>
            v && setSpeed(Number(v) as (typeof SPEEDS)[number])
          }
          aria-label="Speed"
          className={cn("ml-auto")}
        >
          {SPEEDS.map((s) => (
            <ToggleGroupItem
              key={s}
              value={String(s)}
              data-testid={`replay-speed-${s}`}
            >
              {s}×
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
    </div>
  );
}

/**
 * Plays the replay's voice notes in step with it: each starts when the replay
 * reaches it, follows pauses, jumps and the speed, and stops outside its
 * stretch. Returns whether one is sounding now.
 */
function useReplayAudio(
  timeline: Timeline,
  t: number,
  playing: boolean,
  speed: number,
  audioUrl?: (assetId: string) => Promise<string | null>,
): boolean {
  const players = useRef(new Map<string, HTMLAudioElement>());

  useEffect(() => {
    if (!audioUrl) return;
    const made = players.current;
    let live = true;
    for (const a of timeline.audio) {
      if (made.has(a.id)) continue;
      const el = new Audio();
      el.preload = "auto";
      made.set(a.id, el);
      void audioUrl(a.assetId).then((url) => {
        if (live && url) el.src = url;
      });
    }
    return () => {
      live = false;
      for (const el of made.values()) {
        el.pause();
        el.removeAttribute("src");
        el.load();
      }
      made.clear();
    };
  }, [timeline, audioUrl]);

  const now = audioAt(timeline, t);
  useEffect(() => syncAudio(players.current, now, playing, speed));
  return now.length > 0;
}

/** Each voice note playing at its place in the replay, or paused outside its stretch. */
function syncAudio(players: Map<string, HTMLAudioElement>, now: { id: string; offset: number }[], playing: boolean, speed: number) {
  for (const [id, el] of players) {
    const on = now.find((a) => a.id === id);
    if (!on || !playing) {
      if (!el.paused) el.pause();
      continue;
    }
    const target = on.offset / 1000;
    el.playbackRate = speed;
    if (el.paused) {
      el.currentTime = target;
      void el.play().catch(() => {});
    } else if (Math.abs(el.currentTime - target) > 0.35 * Math.max(1, speed)) el.currentTime = target;
  }
}
