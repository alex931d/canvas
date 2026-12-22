"use client";

import { Frame, Heading, X } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { Button } from "@/components/kit";
import { contentBounds, elementBox, padRect, unionRects, type Point, type Rect } from "@/lib/canvas/geometry";
import { boardBackground } from "@/lib/canvas/chalk";
import { drawScene, type RenderEnv } from "@/lib/canvas/render";
import type { CanvasElement } from "@/lib/canvas/schema";

/*
 * The board map: a small picture of the whole board with a box for what's
 * on screen (drag it, or click anywhere, to go there), and an outline of
 * the board's frames and headings (big text) to jump between.
 */

const MAP_W = 240;
const MAP_H = 150;
/** Text this big or bigger counts as a heading in the outline. */
const HEADING_SIZE = 48;

export type OutlineItem = { id: string; kind: "frame" | "heading"; label: string; rect: Rect };

/** Frames in slide order, then headings top to bottom (left to right on a line). */
export function boardOutline(elements: readonly CanvasElement[]): OutlineItem[] {
  const frames = elements
    .filter((e): e is Extract<CanvasElement, { type: "frame" }> => e.type === "frame")
    .sort((a, b) => a.order - b.order)
    .map((f) => ({ id: f.id, kind: "frame" as const, label: f.title, rect: elementBox(f) }));
  const headings = elements
    .filter(
      (e): e is Extract<CanvasElement, { type: "text" }> => e.type === "text" && e.fontSize >= HEADING_SIZE && e.text.trim().length > 0,
    )
    .map((t) => ({ id: t.id, kind: "heading" as const, label: t.text.trim().split("\n")[0].slice(0, 60), rect: elementBox(t) }))
    .sort((a, b) => (Math.abs(a.rect.y - b.rect.y) < 20 ? a.rect.x - b.rect.x : a.rect.y - b.rect.y));
  return [...frames, ...headings].slice(0, 80);
}

export function BoardMap({
  elements,
  view,
  env,
  background,
  onGo,
  onFit,
  onClose,
}: {
  elements: readonly CanvasElement[];
  /** The part of the board on screen, in world units. */
  view: Rect;
  env: RenderEnv;
  background: string;
  /** Centre the view on a world point. */
  onGo: (at: Point) => void;
  /** Bring an outline item into view. */
  onFit: (rect: Rect) => void;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<{ pic: HTMLCanvasElement; world: Rect } | null>(null);
  const outline = useMemo(() => boardOutline(elements), [elements]);

  // What the map covers: everything on the board and what's on screen, with a margin.
  const world = useMemo(() => {
    const all = unionRects([contentBounds(elements as CanvasElement[]) ?? view, view])!;
    const padded = padRect(all, Math.max(all.w, all.h) * 0.06 + 20);
    // Same shape as the map, so nothing's squashed.
    const aspect = MAP_W / MAP_H;
    if (padded.w / padded.h > aspect) {
      const h = padded.w / aspect;
      return { x: padded.x, y: padded.y - (h - padded.h) / 2, w: padded.w, h };
    }
    const w = padded.h * aspect;
    return { x: padded.x - (w - padded.w) / 2, y: padded.y, w, h: padded.h };
  }, [elements, view]);

  const paintMap = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== MAP_W * dpr) {
      canvas.width = MAP_W * dpr;
      canvas.height = MAP_H * dpr;
    }
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const scene = sceneRef.current;
    if (scene) {
      // The cached picture, placed where its world sits on the current map.
      const k = canvas.width / world.w;
      ctx.drawImage(scene.pic, (scene.world.x - world.x) * k, (scene.world.y - world.y) * k, scene.world.w * k, scene.world.h * k);
    }
    const k = canvas.width / world.w;
    const r = { x: (view.x - world.x) * k, y: (view.y - world.y) * k, w: view.w * k, h: view.h * k };
    ctx.fillStyle = "rgba(39,124,120,0.12)";
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = "#277c78";
    ctx.lineWidth = 2 * dpr;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
  };
  // The drawing, redrawn a moment after it changes (not on every pan).
  const sceneKey = `${world.x}|${world.y}|${world.w}|${world.h}`;
  useEffect(() => {
    const t = setTimeout(() => {
      const dpr = window.devicePixelRatio || 1;
      const pic = document.createElement("canvas");
      pic.width = MAP_W * dpr;
      pic.height = MAP_H * dpr;
      const ctx = pic.getContext("2d")!;
      const s = (MAP_W * dpr) / world.w;
      ctx.fillStyle = boardBackground(background, env.paper);
      ctx.fillRect(0, 0, pic.width, pic.height);
      ctx.setTransform(s, 0, 0, s, -world.x * s, -world.y * s);
      try {
        drawScene(ctx, elements as CanvasElement[], env, world);
      } catch {
        /* a picture that hasn't loaded: the map shows the rest */
      }
      sceneRef.current = { pic, world };
      paintMap();
    }, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elements, sceneKey, background]);

  useEffect(paintMap);

  const dragging = useRef(false);
  const goTo = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const fx = (e.clientX - b.left) / b.width;
    const fy = (e.clientY - b.top) / b.height;
    onGo({ x: world.x + fx * world.w, y: world.y + fy * world.h });
  };

  return (
    <section
      aria-label="Board map"
      data-testid="board-map"
      className="absolute right-3 bottom-[124px] z-20 w-[256px] rounded-xl border bg-card p-2 shadow-float lg:bottom-[60px]"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <div className="mb-1.5 flex items-center justify-between pl-1">
        <h2 className="text-xs font-semibold text-grey-700">Board map</h2>
        <Button variant="ghost" size="icon-sm" aria-label="Close the map" onClick={onClose}>
          <X />
        </Button>
      </div>
      <canvas
        ref={canvasRef}
        data-testid="minimap"
        aria-label="A picture of the whole board. Click or drag to move the view there."
        role="img"
        className="block cursor-pointer touch-none rounded-md border"
        style={{ width: MAP_W, height: MAP_H }}
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          goTo(e);
        }}
        onPointerMove={(e) => {
          if (dragging.current) goTo(e);
        }}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      />
      <h3 className="mt-2 mb-1 pl-1 text-xs font-semibold text-grey-700">Outline</h3>
      {outline.length ? (
        <ol className="max-h-44 overflow-y-auto" data-testid="board-outline">
          {outline.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onFit(item.rect)}
                className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-green"
              >
                {item.kind === "frame" ? (
                  <Frame className="size-3.5 shrink-0 text-grey-500" aria-label="Frame" />
                ) : (
                  <Heading className="size-3.5 shrink-0 text-grey-500" aria-label="Heading" />
                )}
                <span className="truncate">{item.label}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="px-1.5 pb-1 text-xs leading-snug text-grey-500">Frames and big headings show up here, to jump between.</p>
      )}
    </section>
  );
}
