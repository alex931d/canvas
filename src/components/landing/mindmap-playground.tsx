"use client";

import { Eye, RotateCcw, Sparkles } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/kit";
import {
  clearMindmapCache,
  drawMapLayout,
  mindmapView,
} from "@/lib/mindmap/draw";
import type { LaidNode, MapLayout } from "@/lib/mindmap/layout";
import { nodeAt } from "@/lib/mindmap/layout";
import { easeInOut, flight, type Camera } from "@/lib/canvas/present";
import { cn } from "@/lib/utils";

/*
 * A mind map to play with on the front page, drawn by the same code as the
 * mind maps on the canvas (Orbit code, laid out and painted by
 * src/lib/mindmap). The centre is shown and every other idea is a "?" blank,
 * as in the app's practice mode: click one to open it, and the ideas under
 * it grow out. As in presenting on the canvas, the camera flies in to what
 * was just revealed (the rest of the map fades back), holds there a moment,
 * then pulls out to the whole map again.
 */

type Idea = { label: string; children?: Idea[] };

const MAP: Idea = {
  label: "Photosynthesis",
  children: [
    {
      label: "Needs",
      children: [{ label: "Light" }, { label: "Water" }, { label: "CO₂" }],
    },
    {
      label: "Light reactions",
      children: [
        { label: "Chlorophyll" },
        { label: "Water is split" },
        { label: "Makes ATP" },
      ],
    },
    {
      label: "Calvin cycle",
      children: [{ label: "Fixes CO₂" }, { label: "Makes glucose" }],
    },
    {
      label: "Gives off",
      children: [{ label: "Oxygen" }, { label: "Sugar for food" }],
    },
  ],
};
const count = (i: Idea): number =>
  (i.children ?? []).reduce((t, c) => t + 1 + count(c), 0);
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
  const lines = [
    `map ${JSON.stringify(MAP.label)} { style = "classic"${narrow ? ', layout = "radial"' : ""} } do`,
  ];
  const walk = (i: Idea, p: string, depth: number) => {
    (i.children ?? []).forEach((c, k) => {
      const cp = `${p}/${k}`;
      const grows = open.has(cp) && c.children?.length;
      lines.push(
        `${"  ".repeat(depth)}node ${JSON.stringify(c.label)} { id = ${JSON.stringify(cp)} }${grows ? " do" : ""}`,
      );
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
/** How long the camera stays on what was revealed before pulling out, in ms. */
const HOLD = 1700;
/** How faint the rest of the map gets while the camera is on one branch. */
const BACK = 0.4;

/** A camera flight in progress (or finished): where it started, where it goes, and its path. */
type Flight = {
  to: Camera;
  t0: number;
  duration: number;
  at: (t: number) => Camera;
};
const near = (a: Camera, b: Camera) =>
  Math.abs(a.cx - b.cx) < 0.5 &&
  Math.abs(a.cy - b.cy) < 0.5 &&
  Math.abs(a.scale - b.scale) / b.scale < 0.002;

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
  const camera = useRef<Camera | null>(null);
  const trip = useRef<Flight | null>(null);
  /** How far the rest of the map has faded back (0 none, 1 all the way), and when that last changed. */
  const dim = useRef({ from: 0, to: 0, t0: 0 });
  const lastFocus = useRef<Set<number> | null>(null);
  const lastSize = useRef("");
  const frame = useRef(0);
  const calm = useRef(false);
  /** The idea just revealed, while the camera is on it. */
  const [focus, setFocus] = useState<string | null>(null);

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

  // Hold on what was revealed, then pull out to the whole map.
  useEffect(() => {
    if (!focus) return;
    const t = setTimeout(() => setFocus(null), HOLD);
    return () => clearTimeout(t);
  }, [focus]);

  /** The ideas the camera looks at: the one revealed, the ideas that grew out of it, and the one it hangs from. */
  const focusKeys = useMemo(() => {
    if (!focus || !layout) return null;
    const n = byPath.get(focus);
    if (!n) return null;
    const keys = new Set([n.key, ...n.children.map((c) => c.key)]);
    const up = byPath.get(focus.split("/").slice(0, -1).join("/"));
    if (up) keys.add(up.key);
    else keys.add(layout.root.key);
    return keys;
  }, [focus, layout, byPath]);

  // The map's own lettering, then lay out again with the real widths.
  useEffect(() => {
    calm.current = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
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
    if (
      canvas.width !== Math.round(w * dpr) ||
      canvas.height !== Math.round(h * dpr)
    ) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    // The room between the counter and the buttons, and its centre.
    const room = { w: w - 24, h: h - TOP - BOTTOM };
    const mid = { x: 12 + room.w / 2, y: TOP + room.h / 2 };
    const fit = (
      r: { x: number; y: number; w: number; h: number },
      most: number,
    ): Camera => ({
      cx: r.x + r.w / 2,
      cy: r.y + r.h / 2,
      scale: Math.min(room.w / r.w, room.h / r.h, most),
    });
    // The whole map, or the branch just revealed, a little closer.
    const whole = fit(layout.bounds, 1.25);
    let want = whole;
    if (focusKeys) {
      let x0 = Infinity,
        y0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity;
      for (const n of layout.nodes) {
        if (!focusKeys.has(n.key)) continue;
        x0 = Math.min(x0, n.x);
        y0 = Math.min(y0, n.y);
        x1 = Math.max(x1, n.x + n.w);
        y1 = Math.max(y1, n.y + n.h);
      }
      const pad = 36;
      const branch = fit(
        {
          x: x0 - pad,
          y: y0 - pad,
          w: x1 - x0 + pad * 2,
          h: y1 - y0 + pad * 2,
        },
        1.9,
      );
      if (Number.isFinite(branch.scale))
        want = { ...branch, scale: Math.max(branch.scale, whole.scale) };
    }
    const now = performance.now();
    // Fly there, as presenting on the canvas does: a glide when it's near,
    // pulling back on the way when it's far.
    const screen = { w: room.w, h: room.h };
    if (!camera.current || calm.current) {
      camera.current = want;
      trip.current = null;
    } else if (!trip.current || !near(trip.current.to, want)) {
      const path = flight(camera.current, want, screen);
      trip.current = {
        to: want,
        t0: now,
        duration: path.duration * 0.75,
        at: path.at,
      };
    }
    let moving = false;
    if (trip.current) {
      const t = Math.min(1, (now - trip.current.t0) / trip.current.duration);
      camera.current = t < 1 ? trip.current.at(easeInOut(t)) : trip.current.to;
      moving = t < 1;
    }
    const cam = camera.current;
    const next = {
      s: cam.scale,
      x: mid.x - cam.cx * cam.scale,
      y: mid.y - cam.cy * cam.scale,
    };
    view.current = next;
    canvas.dataset.zoom = (cam.scale / whole.scale).toFixed(2); // how far in the camera is, for tests
    // The rest of the map fades back while the camera is on a branch.
    const d = dim.current;
    const goal = focusKeys ? 1 : 0;
    if (d.to !== goal)
      dim.current = {
        from: d.from + (d.to - d.from) * Math.min(1, (now - d.t0) / 320),
        to: goal,
        t0: now,
      };
    const dt = calm.current ? 1 : Math.min(1, (now - dim.current.t0) / 320);
    const back =
      dim.current.from + (dim.current.to - dim.current.from) * easeInOut(dt);
    if (dt < 1) moving = true;
    // Fading in again after the camera pulls out still needs to know what was in focus.
    if (focusKeys) lastFocus.current = focusKeys;
    const inFocus = focusKeys ?? lastFocus.current;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.setTransform(
      dpr * next.s,
      0,
      0,
      dpr * next.s,
      dpr * next.x,
      dpr * next.y,
    );
    let growing = false;
    drawMapLayout(g, layout, {
      hide: hidden,
      hover: hover ? (byPath.get(hover)?.key ?? null) : null,
      fade: (key) => {
        const away = inFocus && !inFocus.has(key) ? 1 - (1 - BACK) * back : 1;
        const n = layout.nodes.find((x) => x.key === key);
        const t = n?.node.id ? born.current.get(n.node.id) : undefined;
        if (t === undefined || calm.current) return away;
        const a = Math.min(1, (now - t) / 380);
        if (a < 1) growing = true;
        return away * (0.15 + 0.85 * a);
      },
    });
    return growing || moving;
  }, [layout, hidden, hover, byPath, focusKeys]);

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
      // A new size: show it at once, without flying. (The observer also
      // reports when it starts watching, which isn't a new size.)
      const size = `${box?.clientWidth}x${box?.clientHeight}`;
      if (size !== lastSize.current) camera.current = null;
      lastSize.current = size;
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
      setFocus(p);
      setSaid(
        next.size === TOTAL
          ? `${idea.label}. That's all ${TOTAL}!`
          : `${idea.label}. ${next.size} of ${TOTAL} found.`,
      );
    },
    [open],
  );

  /** The blank under the pointer, if any. */
  const blankAt = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const v = view.current;
    if (!layout || !v) return null;
    const r = e.currentTarget.getBoundingClientRect();
    const at = {
      x: (e.clientX - r.left - v.x) / v.s,
      y: (e.clientY - r.top - v.y) / v.s,
    };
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
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border bg-[#fbfaf7] shadow-float",
        className,
      )}
      data-focus={focus ?? ""}
      data-testid="mindmap-playground"
    >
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
        <p
          className="rounded-full border border-[#e4e1da] bg-[#fbfaf7]/90 px-3 py-1.5 text-sm font-bold text-[#201f24] tabular-nums"
          data-testid="mindmap-playground-count"
        >
          {done ? (
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="size-4 text-[#d27a2c]" aria-hidden /> All{" "}
              {TOTAL} found
            </span>
          ) : (
            `${found} of ${TOTAL} ideas found`
          )}
        </p>
        <p className="hidden rounded-full bg-[#fbfaf7]/90 px-3 py-1.5 text-sm text-[#6b6a72] sm:block">
          Click a ? to open it.
        </p>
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
            setFocus(null);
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
