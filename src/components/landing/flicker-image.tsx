"use client";

import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { FlickerScene } from "./flicker-scene";

/**
 * A picture that links somewhere, drawn with WebGL so it can move a little:
 * near the cursor (or a finger, on phones and tablets) its edge flutters, a
 * few pixels at most, and scrolling bows it gently. A small equalizer
 * follows a mouse over it.
 *
 * The plain <img> is always there underneath (and is what screen readers,
 * search engines, no-JavaScript and no-WebGL browsers get); with reduced
 * motion it's all that's shown.
 */

type Mode = "plain" | "live";

const RADIUS = 12; // rounded-xl
/** Room around the picture for it to move into, in CSS px. */
const MARGIN = { x: 24, y: 32 };

export function FlickerImage({
  src,
  alt,
  sizes,
  href,
  label,
  className,
}: {
  src: StaticImageData;
  alt: string;
  sizes: string;
  href: string;
  /** What the link does, for screen readers ("Start drawing"). */
  label: string;
  className?: string;
}) {
  const linkRef = useRef<HTMLAnchorElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cursorRef = useRef<HTMLSpanElement>(null);
  const sceneRef = useRef<FlickerScene | null>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [mode, setMode] = useState<Mode>("plain");
  const [hovering, setHovering] = useState(false);

  useEffect(() => {
    const link = linkRef.current;
    const img = imgRef.current;
    const canvas = canvasRef.current;
    if (!link || !img || !canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const probe = document.createElement("canvas");
    if (!(probe.getContext("webgl2") || probe.getContext("webgl"))) return;

    let disposed = false;
    let visible = false;
    let resizeObserver: ResizeObserver | null = null;
    let viewObserver: IntersectionObserver | null = null;

    const start = async () => {
      if (!img.complete || !img.naturalWidth) {
        await new Promise<void>((resolve) => img.addEventListener("load", () => resolve(), { once: true }));
      }
      const { createFlickerScene } = await import("./flicker-scene");
      if (disposed) return;
      let scene: FlickerScene;
      try {
        scene = createFlickerScene(canvas, img, RADIUS, MARGIN);
      } catch {
        return;
      }
      sceneRef.current = scene;
      const fit = () => {
        const r = img.getBoundingClientRect();
        if (r.width && r.height) scene.resize(r.width, r.height);
      };
      fit();
      resizeObserver = new ResizeObserver(fit);
      resizeObserver.observe(img);
      // A bigger or smaller version loads when the window is resized.
      img.addEventListener("load", scene.refresh);
      viewObserver = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        scene.running(visible && document.visibilityState === "visible");
      });
      viewObserver.observe(link);
      setMode("live");
    };
    const onVisibility = () => sceneRef.current?.running(visible && document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibility);

    // Phones and tablets: the edge ripples under a finger as it touches or
    // scrolls across the picture (passive, so scrolling stays smooth).
    let lastTouch: { x: number; y: number } | null = null;
    let release: ReturnType<typeof setTimeout> | undefined;
    const onTouch = (e: TouchEvent) => {
      const scene = sceneRef.current;
      const t = e.touches[0];
      if (!scene || !t) return;
      const r = img.getBoundingClientRect();
      const moved = lastTouch ? Math.hypot(t.clientX - lastTouch.x, t.clientY - lastTouch.y) : 0;
      lastTouch = { x: t.clientX, y: t.clientY };
      scene.pointer((t.clientX - r.left) / r.width, 1 - (t.clientY - r.top) / r.height, moved);
      scene.hover(true);
      clearTimeout(release);
    };
    const onTouchEnd = () => {
      lastTouch = null;
      clearTimeout(release);
      release = setTimeout(() => sceneRef.current?.hover(false), 600);
    };
    link.addEventListener("touchstart", onTouch, { passive: true });
    link.addEventListener("touchmove", onTouch, { passive: true });
    link.addEventListener("touchend", onTouchEnd, { passive: true });
    link.addEventListener("touchcancel", onTouchEnd, { passive: true });
    void start();

    return () => {
      disposed = true;
      clearTimeout(release);
      document.removeEventListener("visibilitychange", onVisibility);
      link.removeEventListener("touchstart", onTouch);
      link.removeEventListener("touchmove", onTouch);
      link.removeEventListener("touchend", onTouchEnd);
      link.removeEventListener("touchcancel", onTouchEnd);
      resizeObserver?.disconnect();
      viewObserver?.disconnect();
      if (sceneRef.current) img.removeEventListener("load", sceneRef.current.refresh);
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, []);

  const onPointerMove = (e: React.PointerEvent) => {
    const img = imgRef.current;
    // Fingers are handled with touch events (see above), which keep coming while the page scrolls.
    if (!img || e.pointerType === "touch") return;
    const r = img.getBoundingClientRect();
    const prev = last.current ?? { x: e.clientX, y: e.clientY };
    last.current = { x: e.clientX, y: e.clientY };
    const moved = Math.hypot(e.clientX - prev.x, e.clientY - prev.y);
    sceneRef.current?.pointer((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height, moved);
    const cursor = cursorRef.current;
    if (cursor) cursor.style.transform = `translate(${e.clientX - r.left}px, ${e.clientY - r.top}px) translate(-50%, -50%)`;
  };

  return (
    <Link
      ref={linkRef}
      href={href}
      // A mouse or pen only: changing the page on a touch "hover" makes iPhones
      // wait for a second tap before following the link.
      onPointerEnter={(e) => {
        if (e.pointerType === "touch") return;
        last.current = null;
        setHovering(true);
        sceneRef.current?.hover(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "touch") return;
        setHovering(false);
        sceneRef.current?.hover(false);
      }}
      onPointerMove={onPointerMove}
      data-flicker={mode}
      className={cn(
        "group relative block rounded-xl focus-visible:ring-[3px] focus-visible:ring-green/40 focus-visible:outline-none",
        mode === "live" && "[@media(pointer:fine)]:cursor-none",
        className,
      )}
    >
      <span className="sr-only">{label}: </span>
      <Image
        ref={imgRef}
        src={src}
        alt={alt}
        sizes={sizes}
        placeholder="blur"
        className={cn(
          "h-auto w-full rounded-xl shadow-float ring-1 ring-grey-900/10 transition-opacity duration-300",
          mode === "live" && "opacity-0",
        )}
      />
      <canvas
        ref={canvasRef}
        aria-hidden
        className={cn("pointer-events-none absolute", mode === "plain" && "hidden")}
        style={{ left: -MARGIN.x, top: -MARGIN.y, width: `calc(100% + ${MARGIN.x * 2}px)`, height: `calc(100% + ${MARGIN.y * 2}px)` }}
      />
      {mode === "live" ? (
        // A small equalizer in place of the cursor.
        <span
          ref={cursorRef}
          aria-hidden
          data-flicker-cursor=""
          className={cn(
            "pointer-events-none absolute top-0 left-0 flex h-3.5 items-end gap-[2px] drop-shadow-[0_0_2px_rgba(255,255,255,0.9)] transition-opacity duration-200 [@media(pointer:coarse)]:hidden",
            hovering ? "opacity-100" : "opacity-0",
          )}
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className="flicker-eq-bar w-[2px] rounded-[1px] bg-grey-900" style={{ animationDelay: `${i * -0.17}s` }} />
          ))}
        </span>
      ) : null}
    </Link>
  );
}
