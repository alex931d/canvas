"use client";

import { useEffect, useRef } from "react";

const COLOURS = ["#f5c542", "#4fb3ad", "#e0705f", "#8fb8ef", "#c79bf0", "#ffffff"];

/**
 * A burst of confetti over its parent (which should be `relative`), once,
 * for about three seconds. Nothing for people who prefer reduced motion.
 */
export function Confetti({ pieces = 150 }: { pieces?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const { width, height } = canvas.getBoundingClientRect();
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);
    const bits = Array.from({ length: pieces }, (_, i) => {
      const fromLeft = i % 2 === 0;
      const angle = (fromLeft ? -60 : -120) * (Math.PI / 180) + (Math.random() - 0.5) * 0.9;
      const speed = 7 + Math.random() * 9;
      return {
        x: fromLeft ? width * 0.15 : width * 0.85,
        y: height * 0.75,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        spin: (Math.random() - 0.5) * 0.4,
        a: Math.random() * Math.PI,
        w: 5 + Math.random() * 6,
        h: 8 + Math.random() * 8,
        colour: COLOURS[i % COLOURS.length],
      };
    });
    let frame = 0;
    let raf = 0;
    const tick = () => {
      frame++;
      ctx.clearRect(0, 0, width, height);
      for (const b of bits) {
        b.vy += 0.28;
        b.vx *= 0.985;
        b.vy *= 0.985;
        b.x += b.vx;
        b.y += b.vy;
        b.a += b.spin;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.a);
        ctx.globalAlpha = Math.max(0, 1 - frame / 180);
        ctx.fillStyle = b.colour;
        // Flutter: the piece narrows as it turns.
        ctx.fillRect(-b.w / 2, -b.h / 2, b.w * Math.abs(Math.cos(b.a * 2)), b.h);
        ctx.restore();
      }
      if (frame < 180) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [pieces]);
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 size-full" data-testid="confetti" />;
}
