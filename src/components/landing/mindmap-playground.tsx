"use client";

import { Eye, RotateCcw, Sparkles } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/kit";
import { clearMindmapCache, drawMapLayout, mindmapView } from "@/lib/mindmap/draw";
import type { LaidNode, MapLayout } from "@/lib/mindmap/layout";
import { nodeAt } from "@/lib/mindmap/layout";
import { cn } from "@/lib/utils";

/*
 * A mind map to play with on the front page, drawn by the same code as the
 * mind maps on the canvas (Orbit code, laid out and painted by
 * src/lib/mindmap). The centre is shown and every other idea is a "?" blank,
 * as in the app's practice mode: click one to open it, and the ideas under
 * it grow out.
 */

type Idea = { label: string; children?: Idea[] };

const MAP: Idea = {
  label: "Photosynthesis",
  children: [
    { label: "Needs", children: [{ label: "Light" }, { label: "Water" }, { label: "CO₂" }] },
    { label: "Light reactions", children: [{ label: "Chlorophyll" }, { label: "Water is split" }, { label: "Makes ATP" }] },
    { label: "Calvin cycle", children: [{ label: "Fixes CO₂" }, { label: "Makes glucose" }] },
    { label: "Gives off", children: [{ label: "Oxygen" }, { label: "Sugar for food" }] },
  ],
};
const count = (i: Idea): number => (i.children ?? []).reduce((t, c) => t + 1 + count(c), 0);
const TOTAL = count(MAP);

/** Every idea's path ("0/2/1"), centre first, in reading order. */
function paths(i: Idea, p = "0"): string[] {
  return [p, ...(i.children ?? []).flatMap((c, k) => paths(c, `${p}/${k}`))];
}
const ORDER = paths(MAP).slice(1);

/**
 * The map as Orbit code, as far as it's grown: the ideas under the centre and
 * under each opened idea. Each node's id is its path, to find it again.
 */
function orbit(open: Set<string>, narrow: boolean) {
  // On a phone the side-by-side mind map gets too wide to read: rings round
  // the centre fit a narrow box better.
  const lines = [`map ${JSON.stringify(MAP.label)} { style = "classic"${narrow ? ', layout = "radial"' : ""} } do`];
  const walk = (i: Idea, p: string, depth: number) => {
    (i.children ?? []).forEach((c, k) => {
      const cp = `${p}/${k}`;
      const grows = open.has(cp) && c.children?.length;
      lines.push(`${"  ".repeat(depth)}node ${JSON.stringify(c.label)} { id = ${JSON.stringify(cp)} }${grows ? " do" : ""}`);
      if (grows) {
        walk(c, cp, depth + 1);
        lines.push(`${"  ".repeat(depth)}end`);
      }
    });
  };
  walk(MAP, "0", 1);
  lines.push("end");
  return lines.join("\n");
}

type View = { s: number; x: number; y: number };
const TOP = 64; // room for the counter
const BOTTOM = 68; // and for the buttons

export function MindmapPlayground({ className }: { className?: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const [said, setSaid] = useState("");
  const [hover, setHover] = useState<string | null>(null);
  const [fontsReady, setFontsReady] = useState(0);
  const [narrow, setNarrow] = useState(false);
  // Drawing state that changes every frame lives in refs.
  const born = useRef(new Map<string, number>());
  const view = useRef<View | null>(null);
  const target = useRef<View>({ s: 1, x: 0, y: 0 });
  const frame = useRef(0);
  const calm = useRef(false);

  const source = useMemo(() => orbit(open, narrow), [open, narrow]);
  const layout = useMemo<MapLayout | null>(() => {
    void fontsReady; // laid out again once the lettering has loaded
    const v = mindmapView(source);
    return v.ok ? v.layout : null;
  }, [source, fontsReady]);
  const byPath = useMemo(() => {
    const m = new Map<string, LaidNode>();
    for (const n of layout?.nodes ?? []) if (n.node.id) m.set(n.node.id, n);
    return m;
  }, [layout]);
  const hidden = useMemo(() => {
    const keys = new Set<number>();
    for (const [p, n] of byPath) if (!open.has(p)) keys.add(n.key);
    return keys;
  }, [byPath, open]);

  // The map's own lettering, then lay out again with the real widths.
  useEffect(() => {
    calm.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    void document.fonts
      ?.load(`700 21px "Public Sans Variable"`)
      .then(() => {
        clearMindmapCache();
        setFontsReady((n) => n + 1);
      })
      .catch(() => {});
  }, []);

  /** Draw one frame; true while something is still moving. */
  const paint = useCallback((): boolean => {
    const canvas = canvasRef.current;
    const box = boxRef.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !box || !g || !layout) return false;
    const w = box.clientWidth;
    const h = box.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    // Fit the whole map between the counter and the buttons, centred.
    const b = layout.bounds;
    const room = { w: w - 24, h: h - TOP - BOTTOM };
    const s = Math.min(room.w / b.w, room.h / b.h, 1.25);
    target.current = { s, x: 12 + (room.w - b.w * s) / 2 - b.x * s, y: TOP + (room.h - b.h * s) / 2 - b.y * s };
    const now = performance.now();
    // Glide to the new fit as the map grows, rather than jumping.
    const v = view.current ?? target.current;
    const k = calm.current ? 1 : 0.18;
    const next = {
      s: v.s + (target.current.s - v.s) * k,
      x: v.x + (target.current.x - v.x) * k,
      y: v.y + (target.current.y - v.y) * k,
    };
    view.current = next;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.setTransform(dpr * next.s, 0, 0, dpr * next.s, dpr * next.x, dpr * next.y);
    let growing = false;
    drawMapLayout(g, layout, {
      hide: hidden,
      hover: hover ? (byPath.get(hover)?.key ?? null) : null,
      fade: (key) => {
        const n = layout.nodes.find((x) => x.key === key);
        const t = n?.node.id ? born.current.get(n.node.id) : undefined;
        if (t === undefined || calm.current) return 1;
        const a = Math.min(1, (now - t) / 380);
        if (a < 1) growing = true;
        return 0.15 + 0.85 * a;
      },
    });
    const moving = Math.abs(next.s - target.current.s) > 0.002 || Math.abs(next.x - target.current.x) > 0.5 || Math.abs(next.y - target.current.y) > 0.5;
    return growing || moving;
  }, [layout, hidden, hover, byPath]);

  // Draw on every change (and keep drawing while it grows or glides), and
  // again, without gliding, when the box changes size.
  useEffect(() => {
    const loop = () => {
      if (paint()) frame.current = requestAnimationFrame(loop);
    };
    const start = () => {
      cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(loop);
    };
    start();
    const box = boxRef.current;
    const ro = new ResizeObserver(() => {
      view.current = null;
      setNarrow((box?.clientWidth ?? 600) < 520);
      start();
    });
    if (box) ro.observe(box);
    return () => {
      cancelAnimationFrame(frame.current);
      ro.disconnect();
    };
  }, [paint]);

  const reveal = useCallback(
    (p: string) => {
      if (open.has(p)) return;
      const next = new Set(open).add(p);
      const now = performance.now();
      // What appears: the idea's words, and the blanks under it.
      born.current.set(p, now);
      const idea = p
        .split("/")
        .slice(1)
        .reduce<Idea>((i, k) => i.children![Number(k)], MAP);
      idea.children?.forEach((_, k) => born.current.set(`${p}/${k}`, now));
      setOpen(next);
      setSaid(next.size === TOTAL ? `${idea.label}. That's all ${TOTAL}!` : `${idea.label}. ${next.size} of ${TOTAL} found.`);
    },
    [open],
  );

  /** The blank under the pointer, if any. */
  const blankAt = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const v = view.current;
    if (!layout || !v) return null;
    const r = e.currentTarget.getBoundingClientRect();
    const at = { x: (e.clientX - r.left - v.x) / v.s, y: (e.clientY - r.top - v.y) / v.s };
    const n = nodeAt(layout, at);
    if (n) return n.node.id && !open.has(n.node.id) ? n.node.id : null;
    // The small blanks at the tips are easy to miss: take the nearest one
    // within a fingertip (14 screen pixels).
    let best: { id: string; d: number } | null = null;
    for (const m of layout.nodes) {
      if (!m.node.id || open.has(m.node.id)) continue;
      const dx = Math.max(m.x - at.x, 0, at.x - (m.x + m.w));
      const dy = Math.max(m.y - at.y, 0, at.y - (m.y + m.h));
      const d = Math.hypot(dx, dy) * v.s;
      if (d < 14 && (!best || d < best.d)) best = { id: m.node.id, d };
    }
    return best?.id ?? null;
  };

  const found = open.size;
  const done = found === TOTAL;

  return (
    <div className={cn("relative overflow-hidden rounded-2xl border bg-[#fbfaf7] shadow-float", className)} data-testid="mindmap-playground">
      <div ref={boxRef} className="relative h-[440px] w-full sm:h-[500px]">
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full"
          style={{ cursor: hover ? "pointer" : "default" }}
          role="img"
          aria-label="A mind map of photosynthesis with every idea hidden. Click a question mark to open the idea, or use Show the next idea to open them in order."
          onPointerMove={(e) => setHover(blankAt(e))}
          onPointerLeave={() => setHover(null)}
          onClick={(e) => {
            const p = blankAt(e);
            if (p) reveal(p);
          }}
          data-testid="mindmap-playground-canvas"
        />
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 p-4">
        <p className="rounded-full border border-[#e4e1da] bg-[#fbfaf7]/90 px-3 py-1.5 text-sm font-bold text-[#201f24] tabular-nums" data-testid="mindmap-playground-count">
          {done ? (
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="size-4 text-[#d27a2c]" aria-hidden /> All {TOTAL} found
            </span>
          ) : (
            `${found} of ${TOTAL} ideas found`
          )}
        </p>
        <p className="hidden rounded-full bg-[#fbfaf7]/90 px-3 py-1.5 text-sm text-[#6b6a72] sm:block">Click a ? to open it.</p>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex flex-wrap justify-center gap-2 p-4">
        <Button
          size="sm"
          variant="light"
          className="paper"
          onClick={() => {
            // The next blank on screen, in reading order.
            const p = ORDER.find((x) => !open.has(x) && byPath.has(x));
            if (p) reveal(p);
          }}
          disabled={done}
          data-testid="mindmap-playground-next"
        >
          <Eye /> Show the next idea
        </Button>
        <Button
          size="sm"
          variant="light"
          className="paper"
          onClick={() => {
            born.current.clear();
            setOpen(new Set());
            setSaid("Started again.");
          }}
          disabled={!found}
          data-testid="mindmap-playground-reset"
        >
          <RotateCcw /> Start again
        </Button>
      </div>
      <p className="sr-only" aria-live="polite">
        {said}
      </p>
    </div>
  );
}
