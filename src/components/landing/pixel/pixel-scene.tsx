"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { paint, Painter } from "./engine";
import { AUTUMN, FIREFLIES, HILL, LAMP, LANTERNS, WINDOW } from "./scenes";

const SCENES = {
  autumn: AUTUMN,
  hill: HILL,
  fireflies: FIREFLIES,
  lamp: LAMP,
  lanterns: LANTERNS,
  window: WINDOW,
};
export type SceneName = keyof typeof SCENES;
/** What shows behind a scene for the moment before its still arrives. */
const BACKDROP: Partial<Record<SceneName, string>> = { autumn: "#fad1b6" };

/**
 * A pixel-art scene on a tiny canvas, scaled up crisply and cropped to fill
 * its box (like a cover image). It plays at a GIF-like frame rate while it's
 * on screen, rests when it isn't, and shows a single still frame to anyone
 * who prefers reduced motion.
 */
export function PixelScene({
  scene: name,
  className,
  position = "50% 100%",
  still = 40,
}: {
  scene: SceneName;
  className?: string;
  /** Which part stays in view when the box crops it (CSS object-position). */
  position?: string;
  /** The frame shown when motion is reduced. */
  still?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const scene = SCENES[name];

  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    // The parts that never move, drawn once.
    const base = document.createElement("canvas");
    base.width = scene.w;
    base.height = scene.h;
    const bg = base.getContext("2d");
    if (!bg) return;
    scene.still(new Painter(bg, scene.w, scene.h));

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let f = still;
    let timer = 0;
    let visible = false;
    const draw = () => paint(g, scene, f, base);
    const tick = () => {
      f++;
      draw();
      timer = window.setTimeout(tick, 1000 / scene.fps);
    };
    const update = () => {
      window.clearTimeout(timer);
      draw();
      if (visible && !reduced.matches && !document.hidden)
        timer = window.setTimeout(tick, 1000 / scene.fps);
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      update();
    });
    io.observe(canvas);
    document.addEventListener("visibilitychange", update);
    reduced.addEventListener("change", update);
    draw();
    return () => {
      window.clearTimeout(timer);
      io.disconnect();
      document.removeEventListener("visibilitychange", update);
      reduced.removeEventListener("change", update);
    };
  }, [scene, still]);

  return (
    <canvas
      ref={ref}
      width={scene.w}
      height={scene.h}
      aria-hidden
      className={cn("pixelated block w-full object-cover", className)}
      // The still (made by scripts/pixel-posters.mjs, frame 40) shows straight
      // away, before the script that animates the scene has loaded.
      style={{
        objectPosition: position,
        backgroundColor: BACKDROP[name] ?? "#14182a",
        backgroundImage: `url(/pixel/${name}.png)`,
        backgroundSize: "cover",
        backgroundPosition: position,
      }}
    />
  );
}
