import { drawMathLayout, mathEntry } from "@/lib/math/layout";
import { run, type OrbitError } from "./orbit";
import { mix, STYLES, type MapStyle } from "./styles";
import {
  edgeEnds,
  layoutMap,
  linkCurve,
  MINDMAP_FONT,
  rootOut,
  type LaidNode,
  type MapLayout,
  type MathMeasure,
  type Measure,
} from "./layout";

/*
 * Drawing a laid-out mind map on a 2D canvas, for the board (the map fitted
 * into its element's box, on a sheet of paper) and for the editor's live
 * view (with the selected node outlined).
 */

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type P = { x: number; y: number };

let measurer: Ctx | null = null;
function measureCtx(): Ctx | null {
  if (measurer) return measurer;
  if (typeof OffscreenCanvas !== "undefined") measurer = new OffscreenCanvas(1, 1).getContext("2d");
  else if (typeof document !== "undefined") measurer = document.createElement("canvas").getContext("2d");
  return measurer;
}

/** Text widths from a canvas, or a rough guess where there's none (tests, the server). */
export const canvasMeasure: Measure = (text, font) => {
  const ctx = measureCtx();
  if (!ctx) return text.length * (parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? "14") * 0.56);
  ctx.font = font;
  return ctx.measureText(text).width;
};

export type MindmapView = { ok: true; layout: MapLayout; output: string[] } | { ok: false; error: OrbitError };

/** Equation sizes from the typesetter in a browser (starting it when needed); none on the server. */
const browserMath: MathMeasure = (tex) => {
  if (typeof window === "undefined") return null;
  const e = mathEntry(tex);
  return e.status === "ready" ? { w: e.layout.width, h: e.layout.height } : null;
};

const cache = new Map<string, MindmapView>();
/**
 * Run and lay out Orbit code, remembering the last few (the board paints
 * often). A map whose equations are still being typeset isn't remembered,
 * so it's laid out again with their real sizes once they're ready.
 */
export function mindmapView(source: string): MindmapView {
  const hit = cache.get(source);
  if (hit) {
    cache.delete(source);
    cache.set(source, hit);
    return hit;
  }
  const r = run(source);
  const view: MindmapView = r.ok ? { ok: true, layout: layoutMap(r.map, canvasMeasure, browserMath), output: r.map.output } : { ok: false, error: r.error };
  if (view.ok && view.layout.pending) return view;
  cache.set(source, view);
  if (cache.size > 40) cache.delete(cache.keys().next().value!);
  return view;
}
/** Forget laid-out maps (when the fonts have loaded and widths change). */
export function clearMindmapCache() {
  cache.clear();
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function nodePath(ctx: Ctx, n: LaidNode, grow = 0) {
  const x = n.x - grow;
  const y = n.y - grow;
  const w = n.w + grow * 2;
  const h = n.h + grow * 2;
  if (n.shape === "circle") {
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  } else if (n.shape === "box" || (n.shape === "pill" && n.lines.length + n.noteLines.length > 2)) roundRect(ctx, x, y, w, h, 8 + grow);
  else if (n.shape === "plain") roundRect(ctx, x, y, w, h, 6 + grow);
  else roundRect(ctx, x, y, w, h, h / 2);
}

function curve(ctx: Ctx, a: P, b: P) {
  const dx = (b.x - a.x) * 0.5;
  ctx.moveTo(a.x, a.y);
  ctx.bezierCurveTo(a.x + dx, a.y, b.x - dx, b.y, b.x, b.y);
}

/** Where the line from a node's middle towards `p` leaves its box. */
function exitPoint(n: LaidNode, p: P): P {
  const c = { x: n.x + n.w / 2, y: n.y + n.h / 2 };
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  const t = Math.min(Math.abs(dx) > 1e-6 ? n.w / 2 / Math.abs(dx) : Infinity, Math.abs(dy) > 1e-6 ? n.h / 2 / Math.abs(dy) : Infinity, 1);
  return { x: c.x + dx * t, y: c.y + dy * t };
}

function linkLabel(ctx: Ctx, st: MapStyle, m: P, label: string, color: string) {
  ctx.font = `600 ${Math.round(12 * st.scale)}px ${st.font}`;
  const w = ctx.measureText(label).width + 12;
  roundRect(ctx, m.x - w / 2, m.y - 10, w, 20, 10);
  ctx.fillStyle = st.paper;
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = st.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, m.x, m.y + 0.5);
}

export type DrawOptions = {
  /** The selected node's key: outlined. */
  selected?: number | null;
  /** The node under the pointer: lightly outlined. */
  hover?: number | null;
  /** How strongly to draw each node (1 as usual, less to fade it): for focusing, searching and presenting. */
  fade?: (key: number) => number;
  /** Nodes whose words are hidden (recall practice): drawn as blanks. */
  hide?: Set<number>;
  /** Rings round nodes, in a colour each (search matches, right and wrong in practice). */
  marks?: Map<number, string>;
};

/** A small, steady wobble for hand-drawn lines: the same each time for the same seed. */
function wobble(seed: number) {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return (x - Math.floor(x) - 0.5) * 2;
}

/** Stroke the current path; twice, a little apart, in a hand-drawn style; glowing in neon. */
function strokeStyled(ctx: Ctx, st: MapStyle, seed: number, path: (dx: number, dy: number) => void) {
  if (st.glow) {
    ctx.shadowColor = ctx.strokeStyle as string;
    ctx.shadowBlur = 10;
  }
  if (st.rough) {
    const w = ctx.lineWidth;
    ctx.lineWidth = w * 0.8;
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      path(wobble(seed * 7 + i) * 1.6, wobble(seed * 13 + i) * 1.6);
      ctx.stroke();
    }
    ctx.lineWidth = w;
  } else {
    ctx.beginPath();
    path(0, 0);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
}

/** A laid-out map, in map units (set the transform first). */
export function drawMapLayout(ctx: Ctx, layout: MapLayout, opts: DrawOptions = {}) {
  const st = layout.style;
  ctx.save();
  const base = ctx.globalAlpha;
  const fade = (key: number) => opts.fade?.(key) ?? 1;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // A blueprint's grid.
  if (st.grid) {
    const b = layout.bounds;
    ctx.strokeStyle = st.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = Math.ceil(b.x / 40) * 40; x < b.x + b.w; x += 40) {
      ctx.moveTo(x, b.y);
      ctx.lineTo(x, b.y + b.h);
    }
    for (let y = Math.ceil(b.y / 40) * 40; y < b.y + b.h; y += 40) {
      ctx.moveTo(b.x, y);
      ctx.lineTo(b.x + b.w, y);
    }
    ctx.stroke();
  }

  // Edges, under the nodes.
  if (layout.mode === "hasse") {
    // Straight lines from each element down to the ones under it.
    const soft = st.dark ? st.muted : "#8a8891";
    const pairs: [LaidNode, LaidNode, string | null, string][] = layout.nodes.flatMap((n) => (n.parent ? [[n.parent, n, null, soft] as [LaidNode, LaidNode, null, string]] : []));
    for (const l of layout.links) pairs.push([l.from, l.to, l.label, l.color === "#6b6a72" ? soft : l.color]);
    for (const [a, b, label, color] of pairs) {
      const up = a.y + a.h / 2 <= b.y + b.h / 2;
      const top = up ? a : b;
      const bottom = up ? b : a;
      const p = { x: top.x + top.w / 2, y: top.y + top.h };
      const q = { x: bottom.x + bottom.w / 2, y: bottom.y };
      ctx.globalAlpha = base * Math.min(fade(a.key), fade(b.key));
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      strokeStyled(ctx, st, a.key * 31 + b.key, (dx, dy) => {
        ctx.moveTo(p.x + dx, p.y);
        ctx.lineTo(q.x - dx, q.y + dy);
      });
      if (label) linkLabel(ctx, st, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, label, color);
    }
    ctx.globalAlpha = base;
  }
  // Lines the layout drew itself: a timeline's axis, a fishbone's spine.
  for (const d of layout.deco) {
    ctx.strokeStyle = d.color;
    ctx.lineWidth = d.width;
    strokeStyled(ctx, st, 1, (dx, dy) => {
      ctx.moveTo(d.from.x + dx, d.from.y + dy);
      ctx.lineTo(d.to.x, d.to.y - dy);
    });
    const ang = Math.atan2(d.to.y - d.from.y, d.to.x - d.from.x);
    const s = 6 + d.width * 2;
    ctx.beginPath();
    ctx.moveTo(d.to.x, d.to.y);
    ctx.lineTo(d.to.x - s * Math.cos(ang - 0.4), d.to.y - s * Math.sin(ang - 0.4));
    ctx.lineTo(d.to.x - s * Math.cos(ang + 0.4), d.to.y - s * Math.sin(ang + 0.4));
    ctx.closePath();
    ctx.fillStyle = d.color;
    ctx.fill();
    for (const p of d.dots ?? []) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = st.paper;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  }
  const drawsOwn = layout.mode === "org" || layout.mode === "radial" || layout.mode === "timeline" || layout.mode === "fishbone";
  for (const n of layout.mode === "hasse" ? [] : layout.nodes) {
    if (!n.parent) continue;
    const f = Math.min(fade(n.key), fade(n.parent.key));
    if (drawsOwn) {
      if (!n.edge) continue;
      const edge = n.edge;
      ctx.strokeStyle = n.color;
      ctx.lineWidth = n.depth === 1 ? (layout.mode === "fishbone" ? 3 : 2.6) : 1.8;
      ctx.globalAlpha = base * 0.85 * f;
      strokeStyled(ctx, st, n.key, (dx, dy) => {
        ctx.moveTo(edge[0].x + dx, edge[0].y + dy);
        for (const p of edge.slice(1, -1)) ctx.lineTo(p.x + dx * 0.5, p.y + dy * 0.5);
        ctx.lineTo(edge[edge.length - 1].x, edge[edge.length - 1].y);
      });
      ctx.globalAlpha = base;
      continue;
    }
    if (layout.mode === "tree") {
      const from = { x: n.parent.x + n.parent.w / 2, y: n.parent.y + n.parent.h };
      const to = { x: n.x + n.w / 2, y: n.y };
      const dy = (to.y - from.y) * 0.5;
      ctx.strokeStyle = n.color;
      ctx.lineWidth = n.depth === 1 ? 3 : 2;
      ctx.globalAlpha = base * 0.8 * f;
      strokeStyled(ctx, st, n.key, (wx, wy) => {
        ctx.moveTo(from.x + wx, from.y);
        ctx.bezierCurveTo(from.x + wx, from.y + dy + wy, to.x - wx, to.y - dy, to.x, to.y);
      });
      continue;
    }
    const from = n.parent.depth === 0 ? rootOut(n.parent, n) : edgeEnds(n.parent).out;
    const to = edgeEnds(n).into;
    ctx.strokeStyle = n.color;
    ctx.lineWidth = n.depth === 1 ? 4.5 : n.depth === 2 ? 2.8 : 2;
    ctx.globalAlpha = base * (n.depth === 1 ? 0.85 : 0.75) * f;
    strokeStyled(ctx, st, n.key, (wx, wy) => curve(ctx, { x: from.x, y: from.y + wy }, { x: to.x + wx, y: to.y }));
  }
  ctx.globalAlpha = base;

  // Nodes.
  for (const n of layout.nodes) {
    const f = fade(n.key);
    ctx.globalAlpha = base * f;
    const filledCentre = n.depth === 0 && layout.mode !== "hasse" && n.shape !== "plain";
    if (n.shape === "plain") {
      ctx.strokeStyle = n.color;
      ctx.lineWidth = 2;
      ctx.globalAlpha = base * 0.75 * f;
      strokeStyled(ctx, st, n.key + 500, (dx, dy) => {
        ctx.moveTo(n.x + dx, n.y + n.h + dy);
        ctx.lineTo(n.x + n.w - dx, n.y + n.h);
      });
      ctx.globalAlpha = base * f;
    } else {
      nodePath(ctx, n);
      if (filledCentre) {
        ctx.fillStyle = n.color;
        ctx.fill();
        if (st.glow) {
          ctx.shadowColor = n.color;
          ctx.shadowBlur = 18;
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      } else {
        ctx.fillStyle = mix(n.color, st.paper, st.fill);
        ctx.fill();
        ctx.strokeStyle = n.color;
        ctx.lineWidth = n.depth === 1 || layout.mode === "hasse" ? 2.2 : 1.6;
        if (st.rough || st.glow) {
          strokeStyled(ctx, st, n.key + 900, (dx, dy) => {
            ctx.save();
            ctx.translate(dx * 0.7, dy * 0.7);
            nodePath(ctx, n);
            ctx.restore();
          });
        } else ctx.stroke();
      }
    }
    const ink = filledCentre ? st.centreInk : st.ink;
    if (opts.hide?.has(n.key)) {
      // Practising: a blank where the words go.
      ctx.fillStyle = filledCentre ? mix(st.centreInk, n.color, 0.3) : mix(n.color, st.paper, st.dark ? 0.35 : 0.22);
      const bw = Math.max(28, n.w - n.padX * 2 - 4);
      const bh = Math.max(10, Math.min(n.h - n.padY * 2, n.size * 0.9));
      roundRect(ctx, n.x + (n.w - bw) / 2, n.y + (n.h - bh) / 2 - (n.shape === "plain" ? 2 : 0), bw, bh, bh / 2);
      ctx.fill();
      ctx.fillStyle = ink;
      ctx.font = `700 ${Math.round(bh * 0.85)}px ${st.font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("?", n.x + n.w / 2, n.y + n.h / 2 - (n.shape === "plain" ? 2 : 0));
      continue;
    }
    ctx.textBaseline = "middle";
    ctx.textAlign = n.shape === "plain" ? (n.side === -1 ? "right" : "left") : "center";
    const tx = n.shape === "plain" ? (n.side === -1 ? n.x + n.w - n.padX : n.x + n.padX) : n.x + n.w / 2;
    let y = n.y + n.padY;
    ctx.font = n.font;
    ctx.fillStyle = ink;
    if (n.segs) {
      const lineH = Math.max(n.size * 1.28, ...n.segs.map((sg) => sg.h + 4));
      const total = n.segs.reduce((t, sg) => t + sg.w, 0);
      let x = n.shape === "plain" ? (n.side === -1 ? n.x + n.w - n.padX - total : n.x + n.padX) : n.x + (n.w - total) / 2;
      const cy = y + lineH / 2;
      ctx.textAlign = "left";
      for (const sg of n.segs) {
        if (sg.math) {
          const e = mathEntry(sg.text);
          if (e.status === "ready") drawMathLayout(ctx as CanvasRenderingContext2D, e.layout, x, cy - sg.h / 2, sg.w, sg.h, ink);
          else {
            ctx.fillStyle = e.status === "error" ? "#c94736" : "#8a8891";
            ctx.fillText(sg.text, x, cy, sg.w);
            ctx.fillStyle = ink;
          }
        } else ctx.fillText(sg.text, x, cy);
        x += sg.w;
      }
      ctx.textAlign = n.shape === "plain" ? (n.side === -1 ? "right" : "left") : "center";
      y += lineH;
    }
    for (const line of n.lines) {
      ctx.fillText(line, tx, y + (n.size * 1.28) / 2);
      y += n.size * 1.28;
    }
    if (n.noteLines.length) {
      y += 4;
      ctx.font = n.noteFont;
      ctx.fillStyle = filledCentre ? mix(st.centreInk, n.color, 0.8) : st.muted;
      for (const line of n.noteLines) {
        ctx.fillText(line, tx, y + (n.noteSize * 1.28) / 2);
        y += n.noteSize * 1.28;
      }
    }
  }
  ctx.globalAlpha = base;

  // Cross-links, over everything: dashed, with an arrowhead and a label.
  for (const l of layout.mode === "hasse" ? [] : layout.links) {
    ctx.globalAlpha = base * Math.min(fade(l.from.key), fade(l.to.key));
    const [a0, b0, c] = linkCurve(l);
    const a = exitPoint(l.from, c);
    const b = exitPoint(l.to, c);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(c.x, c.y, b.x, b.y);
    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = l.color;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.setLineDash([]);
    const ang = Math.atan2(b.y - c.y, b.x - c.x);
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x - 10 * Math.cos(ang - 0.45), b.y - 10 * Math.sin(ang - 0.45));
    ctx.lineTo(b.x - 10 * Math.cos(ang + 0.45), b.y - 10 * Math.sin(ang + 0.45));
    ctx.closePath();
    ctx.fillStyle = l.color;
    ctx.fill();
    if (l.label) {
      // The curve's middle (t = 0.5 on the quadratic).
      linkLabel(ctx, st, { x: 0.25 * a0.x + 0.5 * c.x + 0.25 * b0.x, y: 0.25 * a0.y + 0.5 * c.y + 0.25 * b0.y }, l.label, l.color);
    }
  }
  ctx.globalAlpha = base;

  // Folded branches: a badge with how many ideas are inside. Open ones the
  // pointer is on, or that are selected, get a button to fold them.
  for (const n of layout.nodes) {
    if (!n.knob) continue;
    const open = n.hidden === 0;
    if (open && n.key !== opts.selected && n.key !== opts.hover) continue;
    ctx.globalAlpha = base * fade(n.key);
    const text = open ? "−" : `+${n.hidden}`;
    ctx.font = `700 ${open ? 14 : 11}px ${MINDMAP_FONT}`;
    const w = Math.max(20, ctx.measureText(text).width + 12);
    roundRect(ctx, n.knob.x - w / 2, n.knob.y - 10, w, 20, 10);
    ctx.fillStyle = open ? st.paper : n.color;
    ctx.fill();
    ctx.strokeStyle = n.color;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = open ? n.color : st.dark ? st.paper : "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, n.knob.x, n.knob.y + 0.5);
  }
  ctx.globalAlpha = base;

  // Marks: search matches, right and wrong answers.
  for (const [key, color] of opts.marks ?? []) {
    const n = layout.nodes.find((x) => x.key === key);
    if (!n) continue;
    nodePath(ctx, n, 6);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Selection on top.
  for (const [key, strong] of [
    [opts.hover, false],
    [opts.selected, true],
  ] as const) {
    if (key === null || key === undefined) continue;
    const n = layout.nodes.find((x) => x.key === key);
    if (!n) continue;
    nodePath(ctx, n, strong ? 5 : 4);
    ctx.strokeStyle = strong ? "#2f6df6" : "rgba(47,109,246,0.45)";
    ctx.lineWidth = strong ? 2.5 : 2;
    ctx.stroke();
  }
  ctx.restore();
}

/** The paper a map sits on, on the board. */
function drawSheet(ctx: Ctx, x: number, y: number, w: number, h: number, dashed: boolean, st: MapStyle = STYLES.classic) {
  roundRect(ctx, x, y, w, h, Math.min(18, w / 12, h / 12));
  ctx.fillStyle = st.paper;
  ctx.fill();
  ctx.lineWidth = Math.max(1, Math.min(w, h) / 400);
  ctx.strokeStyle = dashed ? "#c94736" : st.edge;
  if (dashed) ctx.setLineDash([8, 6]);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** A mind map element: its map fitted into its box, or what's wrong with its code. */
export function drawMindmap(ctx: Ctx, el: { x: number; y: number; w: number; h: number; source: string }) {
  const view = mindmapView(el.source);
  ctx.save();
  drawSheet(ctx, el.x, el.y, el.w, el.h, !view.ok, view.ok ? view.layout.style : undefined);
  if (view.ok) {
    const b = view.layout.bounds;
    const s = Math.min(el.w / b.w, el.h / b.h);
    ctx.translate(el.x + (el.w - b.w * s) / 2 - b.x * s, el.y + (el.h - b.h * s) / 2 - b.y * s);
    ctx.scale(s, s);
    drawMapLayout(ctx, view.layout);
  } else {
    const size = Math.max(10, Math.min(el.w / 26, 18));
    ctx.fillStyle = "#c94736";
    ctx.font = `700 ${size}px ${MINDMAP_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("This mind map's code has a mistake", el.x + el.w / 2, el.y + el.h / 2 - size * 0.8, el.w - 24);
    ctx.font = `500 ${size * 0.8}px ${MINDMAP_FONT}`;
    ctx.fillStyle = "#5d5c63";
    ctx.fillText(`Line ${view.error.line}. Double-click to fix it.`, el.x + el.w / 2, el.y + el.h / 2 + size * 0.7, el.w - 24);
  }
  ctx.restore();
}

/** A new mind map element's size for this code: about the map's own size, within reason. */
export function mindmapSize(source: string, maxW = 900): { w: number; h: number } {
  const view = mindmapView(source);
  if (!view.ok) return { w: 480, h: 300 };
  const { w, h } = view.layout.bounds;
  const s = Math.min(1, maxW / w, (maxW * 0.8) / h);
  return { w: Math.round(w * s), h: Math.round(h * s) };
}
