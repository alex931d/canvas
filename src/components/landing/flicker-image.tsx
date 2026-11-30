"use client";

import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { FlickerScene } from "./flicker-scene";

/**
 * A picture that links somewhere, drawn with WebGL so it can flicker and
 * bend: it flickers on the first time it scrolls into view, bends with the
 * scroll and under the cursor, shows a pill that follows the cursor, and
 * when clicked the screen flickers dark before the link opens.
 *
 * The plain <img> is always there underneath (and is what screen readers,
 * search engines, no-JavaScript and no-WebGL browsers get); with reduced
 * motion it's all that's shown and the link opens straight away.
 */

type Mode = "plain" | "live";

const RADIUS = 12; // rounded-xl
/** Room around the picture for it to bend into, in CSS px. */
const MARGIN = { x: 40, y: 90 };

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
  /** What the link does, on the pill and for screen readers ("Start drawing"). */
  label: string;
  className?: string;
}) {
  const router = useRouter();
  const linkRef = useRef<HTMLAnchorElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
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
    let seen = false;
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
        setMode("plain");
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
      viewObserver = new IntersectionObserver(
        ([entry]) => {
          visible = entry.isIntersecting;
          scene.running(visible && document.visibilityState === "visible");
          if (entry.intersectionRatio >= 0.3 && !seen) {
            seen = true;
            scene.reveal();
          }
        },
        { threshold: [0, 0.3] },
      );
      viewObserver.observe(link);
      setMode("live");
    };
    const onVisibility = () => sceneRef.current?.running(visible && document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibility);
    void start();

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisibility);
      resizeObserver?.disconnect();
      viewObserver?.disconnect();
      if (sceneRef.current) img.removeEventListener("load", sceneRef.current.refresh);
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, []);

  const onPointerMove = (e: React.PointerEvent) => {
    const img = imgRef.current;
    if (!img) return;
    const r = img.getBoundingClientRect();
    const prev = last.current ?? { x: e.clientX, y: e.clientY };
    last.current = { x: e.clientX, y: e.clientY };
    sceneRef.current?.pointer((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height, e.clientX - prev.x, e.clientY - prev.y);
    const pill = pillRef.current;
    if (pill) pill.style.transform = `translate(${e.clientX - r.left}px, ${e.clientY - r.top}px) translate(-50%, -150%)`;
  };

  const onClick = (e: React.MouseEvent) => {
    const scene = sceneRef.current;
    if (!scene || mode !== "live" || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    // The screen flickers dark while the picture flickers out, then the link opens.
    const shade = document.createElement("div");
    shade.className = "flicker-out";
    shade.setAttribute("aria-hidden", "true");
    document.body.appendChild(shade);
    void scene.exit().then(() => {
      router.push(href);
      // Lift the shade once the next page is up (or if leaving was cancelled).
      setTimeout(() => shade.remove(), 1500);
    });
  };

  return (
    <Link
      ref={linkRef}
      href={href}
      onClick={onClick}
      onPointerEnter={() => {
        last.current = null;
        setHovering(true);
        sceneRef.current?.hover(true);
      }}
      onPointerLeave={() => {
        setHovering(false);
        sceneRef.current?.hover(false);
      }}
      onPointerMove={onPointerMove}
      data-flicker={mode}
      className={cn(
        "group relative block rounded-xl focus-visible:ring-[3px] focus-visible:ring-green/40 focus-visible:outline-none",
        mode === "live" && "cursor-none",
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
        <span
          ref={pillRef}
          aria-hidden
          className={cn(
            "pointer-events-none absolute top-0 left-0 rounded-full bg-white px-4 py-2 text-sm font-bold whitespace-nowrap text-grey-900 shadow-float ring-1 ring-grey-900/10 transition-opacity duration-200 [@media(pointer:coarse)]:hidden",
            hovering ? "opacity-100" : "opacity-0",
          )}
        >
          {label}
        </span>
      ) : null}
    </Link>
  );
}
