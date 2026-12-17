"use client";

import { Maximize2, Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/kit";
import type { Rect } from "@/lib/canvas/geometry";
import {
  renderRegion,
  type MediaView,
  type RenderEnv,
} from "@/lib/canvas/render";
import type { CanvasElement, MediaElement } from "@/lib/canvas/schema";

type Cam = { x: number; y: number; s: number };

/**
 * A board to look at but not change: drawn by the canvas's own renderer,
 * dragged to move around, zoomed with the wheel, a pinch or the buttons.
 * Pictures and videos come from under `assetBase`.
 */
export function BoardViewer({
  elements,
  background,
  view,
  assetBase,
  label,
  className,
}: {
  elements: readonly CanvasElement[];
  background: string;
  /** The part of the world to show at first. */
  view: Rect;
  /** Where its pictures and videos are: `${assetBase}/${assetId}`. */
  assetBase: string;
  label: string;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cam = useRef<Cam | null>(null);
  const [zoom, setZoom] = useState(1);
  const images = useRef(new Map<string, HTMLImageElement | HTMLVideoElement>());
  const frame = useRef(0);
  /** Draw again (a picture finished loading); always the latest draw. */
  const redraw = useRef<() => void>(() => {});

  const fit = useCallback((): Cam => {
    const b = box.current!;
    const s = Math.min(b.clientWidth / view.w, b.clientHeight / view.h);
    return { s, x: view.x + view.w / 2, y: view.y + view.h / 2 };
  }, [view]);

  const draw = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const b = box.current;
      const c = canvas.current;
      if (!b || !c) return;
      const w = b.clientWidth;
      const h = b.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      const k = (cam.current ??= fit());
      const region = {
        x: k.x - w / 2 / k.s,
        y: k.y - h / 2 / k.s,
        w: w / k.s,
        h: h / k.s,
      };
      const load = (id: string, kind: "img" | "video") => {
        let el = images.current.get(id);
        if (!el) {
          if (kind === "img") {
            const img = new Image();
            img.onload = () => redraw.current();
            img.src = `${assetBase}/${id}`;
            el = img;
          } else {
            const v = document.createElement("video");
            v.muted = true;
            v.preload = "auto";
            v.onloadeddata = () => redraw.current();
            v.src = `${assetBase}/${id}`;
            el = v;
          }
          images.current.set(id, el);
        }
        const ready =
          el instanceof HTMLImageElement
            ? el.complete && el.naturalWidth > 0
            : el.readyState >= 2;
        return ready ? el : null;
      };
      const env: RenderEnv = {
        getImage: (id) => load(id, "img"),
        getMedia: (el: MediaElement): MediaView =>
          el.type === "voice"
            ? { source: null, playing: false, progress: null, error: false }
            : {
                source: load(el.assetId, el.type === "video" ? "video" : "img"),
                playing: false,
                progress: el.type === "video" ? 0 : null,
                error: false,
              },
      };
      const pic = renderRegion({
        elements,
        background,
        region,
        scale: k.s * dpr,
        env,
      });
      const g = c.getContext("2d")!;
      g.clearRect(0, 0, c.width, c.height);
      g.drawImage(pic, 0, 0);
      setZoom(k.s / fit().s);
    });
  }, [assetBase, background, elements, fit]);

  useEffect(() => {
    redraw.current = draw;
    draw();
    const ro = new ResizeObserver(() => draw());
    if (box.current) ro.observe(box.current);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame.current);
    };
  }, [draw]);

  const zoomBy = (f: number, at?: { x: number; y: number }) => {
    const b = box.current!;
    const k = cam.current ?? fit();
    const base = fit().s;
    const s = Math.min(base * 12, Math.max(base * 0.4, k.s * f));
    // Keep the point under the pointer where it is.
    const px = at ? at.x - b.clientWidth / 2 : 0;
    const py = at ? at.y - b.clientHeight / 2 : 0;
    const wx = k.x + px / k.s;
    const wy = k.y + py / k.s;
    cam.current = { s, x: wx - px / s, y: wy - py / s };
    draw();
  };

  // Dragging (one finger or the mouse) moves; two fingers pinch.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<number | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const now = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, now);
    const k = cam.current ?? fit();
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch.current) {
        const r = box.current!.getBoundingClientRect();
        zoomBy(d / pinch.current, {
          x: (a.x + b.x) / 2 - r.left,
          y: (a.y + b.y) / 2 - r.top,
        });
      }
      pinch.current = d;
      return;
    }
    cam.current = {
      ...k,
      x: k.x - (now.x - prev.x) / k.s,
      y: k.y - (now.y - prev.y) / k.s,
    };
    draw();
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  };

  useEffect(() => {
    const b = box.current;
    if (!b) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = b.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > Math.abs(e.deltaX) * 2)
        zoomBy(Math.exp(-e.deltaY * 0.0015), {
          x: e.clientX - r.left,
          y: e.clientY - r.top,
        });
      else {
        const k = cam.current ?? fit();
        cam.current = {
          ...k,
          x: k.x + e.deltaX / k.s,
          y: k.y + e.deltaY / k.s,
        };
        draw();
      }
    };
    b.addEventListener("wheel", onWheel, { passive: false });
    return () => b.removeEventListener("wheel", onWheel);
  });

  return (
    <div
      ref={box}
      className={className}
      style={{ position: "relative", touchAction: "none", background }}
      data-testid="board-viewer"
    >
      <canvas
        ref={canvas}
        role="img"
        aria-label={label}
        className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          zoomBy(2, { x: e.clientX - r.left, y: e.clientY - r.top });
        }}
      />
      <div className="absolute right-3 bottom-3 flex items-center gap-1 rounded-full border bg-card/95 p-1 shadow-float">
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Zoom out"
          onClick={() => zoomBy(1 / 1.4)}
        >
          <Minus />
        </Button>
        <span
          className="w-12 text-center text-xs tabular-nums"
          data-testid="board-viewer-zoom"
        >
          {Math.round(zoom * 100)}%
        </span>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Zoom in"
          onClick={() => zoomBy(1.4)}
        >
          <Plus />
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Show all of it"
          onClick={() => {
            cam.current = fit();
            draw();
          }}
        >
          <Maximize2 />
        </Button>
      </div>
    </div>
  );
}
