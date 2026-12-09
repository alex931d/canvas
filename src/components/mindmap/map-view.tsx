"use client";

import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react";
import { drawMapLayout } from "@/lib/mindmap/draw";
import { nodeAt, type MapLayout } from "@/lib/mindmap/layout";

/*
 * The live map in the mind map editor: the laid-out map on a canvas you can
 * pan (drag, scroll) and zoom (pinch, ctrl+scroll, the buttons), where
 * clicking a node selects it. What happens to the selected node is up to
 * the editor; this tells it where nodes are on screen.
 */

export type View = { x: number; y: number; z: number };
type P = { x: number; y: number };
/**
 * What the pointer does on the map: select (click a node; drag pans), draw
 * (strokes become edits), add (click to add an idea), link (drag from one
 * idea to another), erase (click an idea or a link).
 */
export type MapTool = "select" | "draw" | "add" | "link" | "erase";
export type MapViewHandle = {
  /** A node's box in the view's own pixels, or null. */
  boxOf: (key: number) => { left: number; top: number; width: number; height: number } | null;
  fit: () => void;
  zoomBy: (factor: number) => void;
  /** Bring a node into view if it's off screen. */
  reveal: (key: number) => void;
};

const MIN_Z = 0.15;
const MAX_Z = 3;

export function MapView({
  layout,
  selected,
  dimmed,
  onSelect,
  onOpen,
  onKeyDown,
  onViewChange,
  tool = "select",
  onStroke,
  onTap,
  describe,
  ref,
}: {
  layout: MapLayout | null;
  selected: number | null;
  /** The code has a mistake: the last good map is shown faded. */
  dimmed: boolean;
  onSelect: (key: number | null) => void;
  /** Double-click on a node. */
  onOpen: (key: number) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => void;
  /** The view moved (the editor repositions what floats over nodes). */
  onViewChange?: (v: View) => void;
  tool?: MapTool;
  /** A finished stroke (draw and link tools), in map units, and the zoom it was drawn at. */
  onStroke?: (points: P[], zoom: number) => void;
  /** A click (add and erase tools): where, in map units, and the zoom. */
  onTap?: (point: P, zoom: number) => void;
  /** What letting go of the stroke so far would do, shown beside the pen. */
  describe?: (points: P[], zoom: number) => string | null;
  ref?: Ref<MapViewHandle>;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setViewState] = useState<View>({ x: 0, y: 0, z: 1 });
  const viewRef = useRef(view);
  const [hover, setHover] = useState<number | null>(null);
  const [panning, setPanning] = useState(false);
  /** Until the view is moved by hand, it keeps the map fitted (the panel settles its size as it opens). */
  const auto = useRef(true);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<
    | { kind: "pan"; sx: number; sy: number; v: View; moved: boolean }
    | { kind: "pinch"; d0: number; mid: { x: number; y: number }; v: View }
    | { kind: "ink"; id: number }
    | { kind: "tap"; id: number; sx: number; sy: number }
    | null
  >(null);
  /** The stroke being drawn, in map units, and what it would do. */
  const [ink, setInk] = useState<{ points: P[]; hint: string | null; at: P } | null>(null);
  const inkRef = useRef<P[] | null>(null);
  const onViewChangeRef = useRef(onViewChange);
  useLayoutEffect(() => {
    onViewChangeRef.current = onViewChange;
  });

  const setView = useCallback((v: View) => {
    viewRef.current = v;
    setViewState(v);
    onViewChangeRef.current?.(v);
  }, []);

  const fitTo = useCallback(
    (l: MapLayout | null, w: number, h: number) => {
      if (!l || !w || !h) return;
      const b = l.bounds;
      const z = Math.max(MIN_Z, Math.min(1.15, (w - 32) / b.w, (h - 96) / b.h));
      setView({ z, x: b.x + b.w / 2 - w / 2 / z, y: b.y + b.h / 2 - (h - 64) / 2 / z });
    },
    [setView],
  );

  // Size.
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setSize({ w: Math.round(r.width), h: Math.round(r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Fit the map while the view hasn't been moved by hand.
  const hasLayout = !!layout;
  useEffect(() => {
    if (auto.current && layout && size.w && size.h) fitTo(layout, size.w, size.h);
    // Only when it first arrives or the box changes size: edits keep the view where it is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasLayout, size, fitTo]);

  // Paint.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !size.w) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(size.w * dpr);
    canvas.height = Math.round(size.h * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!layout) return;
    ctx.setTransform(dpr * view.z, 0, 0, dpr * view.z, -view.x * view.z * dpr, -view.y * view.z * dpr);
    ctx.globalAlpha = dimmed ? 0.35 : 1;
    drawMapLayout(ctx, layout, { selected, hover: hover === selected ? null : hover });
    ctx.globalAlpha = 1;
    if (ink && ink.points.length > 1) {
      ctx.strokeStyle = "#2f6df6";
      ctx.lineWidth = 3 / view.z;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(ink.points[0].x, ink.points[0].y);
      for (const p of ink.points.slice(1)) ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
  }, [layout, view, size, selected, hover, dimmed, ink]);

  const toMap = (sx: number, sy: number) => {
    const v = viewRef.current;
    return { x: v.x + sx / v.z, y: v.y + sy / v.z };
  };
  const local = (e: { clientX: number; clientY: number }) => {
    const r = wrapRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const zoomAt = (sx: number, sy: number, z: number) => {
    const v = viewRef.current;
    const nz = Math.max(MIN_Z, Math.min(MAX_Z, z));
    const p = { x: v.x + sx / v.z, y: v.y + sy / v.z };
    setView({ z: nz, x: p.x - sx / nz, y: p.y - sy / nz });
  };

  useImperativeHandle(ref, () => ({
    boxOf: (key) => {
      const n = layout?.nodes.find((x) => x.key === key);
      if (!n) return null;
      const v = viewRef.current;
      return { left: (n.x - v.x) * v.z, top: (n.y - v.y) * v.z, width: n.w * v.z, height: n.h * v.z };
    },
    fit: () => {
      auto.current = true;
      fitTo(layout, size.w, size.h);
    },
    zoomBy: (f) => {
      auto.current = false;
      zoomAt(size.w / 2, size.h / 2, viewRef.current.z * f);
    },
    reveal: (key) => {
      const n = layout?.nodes.find((x) => x.key === key);
      if (!n || !size.w) return;
      const v = viewRef.current;
      const pad = 60 / v.z;
      const vw = size.w / v.z;
      const vh = size.h / v.z;
      let { x, y } = v;
      if (n.x - pad < x) x = n.x - pad;
      else if (n.x + n.w + pad > x + vw) x = n.x + n.w + pad - vw;
      if (n.y - pad < y) y = n.y - pad;
      else if (n.y + n.h + pad * 2 > y + vh) y = n.y + n.h + pad * 2 - vh;
      if (x !== v.x || y !== v.y) {
        auto.current = false;
        setView({ ...v, x, y });
      }
    },
  }));

  // Wheel: scroll pans, ctrl/⌘ + scroll (and trackpad pinch) zooms. Not passive, to stop the page zooming.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      auto.current = false;
      const r = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoomAt(e.clientX - r.left, e.clientY - r.top, viewRef.current.z * Math.exp(-e.deltaY * 0.01));
      else {
        const v = viewRef.current;
        setView({ ...v, x: v.x + e.deltaX / v.z, y: v.y + e.deltaY / v.z });
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
    // zoomAt only reads refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setView]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if ((e.target as HTMLElement).closest("[data-map-overlay]")) return;
    wrapRef.current?.focus({ preventScroll: true });
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      auto.current = false;
      inkRef.current = null;
      setInk(null);
      gesture.current = { kind: "pinch", d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, v: viewRef.current };
      return;
    }
    if (tool === "draw" || tool === "link") {
      // The pen: everything is a stroke (two fingers still pan and zoom).
      e.currentTarget.setPointerCapture(e.pointerId);
      const m = toMap(p.x, p.y);
      inkRef.current = [m];
      setInk({ points: [m], hint: null, at: p });
      gesture.current = { kind: "ink", id: e.pointerId };
      return;
    }
    if (tool === "add" || tool === "erase") {
      gesture.current = { kind: "tap", id: e.pointerId, sx: p.x, sy: p.y };
      return;
    }
    const hit = layout ? nodeAt(layout, toMap(p.x, p.y)) : null;
    if (hit) {
      onSelect(hit.key);
      gesture.current = null;
    } else {
      // Only a pan holds on to the pointer (a capture would stop double-clicks on nodes).
      e.currentTarget.setPointerCapture(e.pointerId);
      gesture.current = { kind: "pan", sx: p.x, sy: p.y, v: viewRef.current, moved: false };
    }
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = local(e);
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, p);
    const g = gesture.current;
    if (g?.kind === "ink" && g.id === e.pointerId && inkRef.current) {
      const m = toMap(p.x, p.y);
      const prev = inkRef.current[inkRef.current.length - 1];
      if (Math.hypot(m.x - prev.x, m.y - prev.y) * viewRef.current.z < 2) return;
      inkRef.current = [...inkRef.current, m];
      setInk({ points: inkRef.current, hint: describe?.(inkRef.current, viewRef.current.z) ?? null, at: p });
      return;
    }
    if (g?.kind === "pan") {
      const dx = p.x - g.sx;
      const dy = p.y - g.sy;
      if (!g.moved && Math.abs(dx) + Math.abs(dy) > 3) {
        g.moved = true;
        auto.current = false;
        setPanning(true);
      }
      if (g.moved) setView({ ...g.v, x: g.v.x - dx / g.v.z, y: g.v.y - dy / g.v.z });
    } else if (g?.kind === "pinch" && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const z = Math.max(MIN_Z, Math.min(MAX_Z, g.v.z * (d / g.d0)));
      const anchor = { x: g.v.x + g.mid.x / g.v.z, y: g.v.y + g.mid.y / g.v.z };
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      setView({ z, x: anchor.x - mid.x / z, y: anchor.y - mid.y / z });
    } else if (e.pointerType === "mouse" && layout && tool !== "draw" && tool !== "link") {
      const hit = nodeAt(layout, toMap(p.x, p.y));
      const key = hit?.key ?? null;
      if (key !== hover) setHover(key);
    }
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (g?.kind === "ink") {
      const pts = inkRef.current;
      inkRef.current = null;
      setInk(null);
      gesture.current = null;
      if (pts && e.type === "pointerup") onStroke?.(pts, viewRef.current.z);
      return;
    }
    if (g?.kind === "tap") {
      gesture.current = null;
      const p = local(e);
      if (e.type === "pointerup" && Math.hypot(p.x - g.sx, p.y - g.sy) < 8) onTap?.(toMap(p.x, p.y), viewRef.current.z);
      return;
    }
    if (g?.kind === "pan" && !g.moved) onSelect(null);
    setPanning(false);
    if (pointers.current.size < 2) gesture.current = null;
  };

  return (
    <div
      ref={wrapRef}
      tabIndex={0}
      role="application"
      aria-label="Mind map. Click a node to select it; Tab adds a child, Enter a sibling, F2 renames, Delete removes, arrow keys move between nodes."
      className="relative h-full w-full touch-none overflow-hidden outline-none select-none"
      style={{
        cursor: tool === "draw" || tool === "link" ? "crosshair" : tool === "add" ? "copy" : tool === "erase" ? "cell" : hover !== null ? "pointer" : panning ? "grabbing" : "grab",
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => setHover(null)}
      onDoubleClick={(e) => {
        if (!layout || tool !== "select") return;
        const p = local(e);
        const hit = nodeAt(layout, toMap(p.x, p.y));
        if (hit) onOpen(hit.key);
      }}
      onKeyDown={onKeyDown}
      data-testid="mindmap-view"
      data-view={`${view.x.toFixed(1)},${view.y.toFixed(1)},${view.z.toFixed(3)}`}
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden />
      {ink?.hint ? (
        <span
          className="pointer-events-none absolute z-10 rounded-full bg-[#2f6df6] px-2.5 py-1 text-xs font-bold whitespace-nowrap text-[#fff] shadow-float"
          style={{ left: ink.at.x + 14, top: ink.at.y + 14 }}
          data-testid="mindmap-stroke-hint"
        >
          {ink.hint}
        </span>
      ) : null}
      {/* The nodes as a list, for screen readers (and tests): where each one is drawn, and picking it. */}
      <ul className="sr-only" aria-label="Nodes">
        {layout?.nodes.map((n) => (
          <li key={n.key}>
            <button
              type="button"
              tabIndex={-1}
              aria-pressed={n.key === selected}
              data-node-key={n.key}
              data-box={`${Math.round((n.x - view.x) * view.z)},${Math.round((n.y - view.y) * view.z)},${Math.round(n.w * view.z)},${Math.round(n.h * view.z)}`}
              onClick={() => onSelect(n.key)}
            >
              {"  ".repeat(n.depth)}
              {n.node.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
