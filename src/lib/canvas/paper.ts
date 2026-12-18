import type { Rect } from "./geometry";
import type { FrameElement } from "./schema";

/*
 * Paper: what's printed on the board under the ink. The whole board has one
 * kind (kept with the drawing's presentation settings), and a frame can have
 * its own: a Cornell page in the middle of a dotted board, say.
 *
 * It's drawn in world units, so it moves and zooms with the drawing, on its
 * own layer under the ink (src/components/editor/board/painter.ts), which
 * keeps the pixel eraser from rubbing it out, and under the ink in exports
 * (renderRegion in ./render.ts). Dots on the board itself stay a CSS
 * background: they're a guide on screen and never printed.
 */

export const BOARD_PAPERS = [
  "dots",
  "blank",
  "lined",
  "grid",
  "graph",
  "chalkboard",
] as const;
export const FRAME_PAPERS = [
  "lined",
  "grid",
  "graph",
  "cornell",
  "blank",
] as const;
export type BoardPaper = (typeof BOARD_PAPERS)[number];
export type FramePaper = (typeof FRAME_PAPERS)[number];
export type PaperKind = BoardPaper | FramePaper;

export const PAPER_LABELS: Record<PaperKind, string> = {
  dots: "Dots",
  blank: "Blank",
  lined: "Lined",
  grid: "Squares",
  graph: "Graph paper",
  chalkboard: "Chalkboard",
  cornell: "Cornell notes",
};

/** Lined paper's rule spacing, squared paper's square, in world units. */
export const LINE_GAP = 32;
export const SQUARE = 24;
/** Graph paper: one unit on the axes is this many small squares. */
export const GRAPH_UNIT_SQUARES = 5;

type Ink = {
  faint: string;
  rule: string;
  strong: string;
  axis: string;
  margin: string;
  label: string;
};

/** Line colours that suit the paper's background: blue-grey on light paper, pale on dark. */
export function paperInk(background: string): Ink {
  const light = luminance(background) > 0.45;
  return light
    ? {
        faint: "rgba(70, 110, 150, 0.13)",
        rule: "rgba(70, 110, 150, 0.24)",
        strong: "rgba(70, 110, 150, 0.36)",
        axis: "rgba(32, 31, 36, 0.72)",
        margin: "rgba(201, 71, 54, 0.45)",
        label: "rgba(32, 31, 36, 0.55)",
      }
    : {
        faint: "rgba(220, 230, 240, 0.08)",
        rule: "rgba(220, 230, 240, 0.16)",
        strong: "rgba(220, 230, 240, 0.26)",
        axis: "rgba(240, 240, 245, 0.75)",
        margin: "rgba(240, 140, 120, 0.5)",
        label: "rgba(240, 240, 245, 0.6)",
      };
}

function luminance(color: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return 1;
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** The smallest multiple of `base` (by `factor` steps) that's at least `min` CSS pixels on screen. */
export function visibleStep(
  base: number,
  px: number,
  min: number,
  factor = 2,
): number {
  let step = base;
  for (let i = 0; i < 12 && step / px < min; i++) step *= factor;
  return step;
}

/** The parallel lines (world positions) a pattern needs across [from, to]. */
export function linesAcross(
  from: number,
  to: number,
  step: number,
  offset = 0,
): number[] {
  const out: number[] = [];
  const first = Math.ceil((from - offset) / step) * step + offset;
  for (let v = first; v <= to && out.length < 2000; v += step) out.push(v);
  return out;
}

/** Where a Cornell page's parts are, in a frame: the title band, the cue column and the summary. */
export function cornellLayout(r: Rect) {
  const header = Math.min(r.h * 0.12, 140);
  const summary = Math.min(r.h * 0.2, 260);
  const cue = Math.min(r.w * 0.3, 360);
  return {
    headerBottom: r.y + header,
    summaryTop: r.y + r.h - summary,
    cueRight: r.x + cue,
  };
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function stroke(
  ctx: Ctx,
  color: string,
  width: number,
  path: (ctx: Ctx) => void,
) {
  ctx.beginPath();
  path(ctx);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/**
 * One kind of paper across `area` (world units). `px` is one CSS pixel in
 * world units; `bounds` limits the pattern (a frame), and graph paper's
 * axes cross at `origin`.
 */
export function drawPattern(
  ctx: Ctx,
  kind: PaperKind,
  area: Rect,
  px: number,
  ink: Ink,
  bounds: Rect | null = null,
  origin = { x: 0, y: 0 },
) {
  const x0 = area.x,
    x1 = area.x + area.w,
    y0 = area.y,
    y1 = area.y + area.h;
  const hair = px; // one CSS pixel
  if (kind === "lined") {
    const gap = visibleStep(LINE_GAP, px, 7);
    const top = bounds ? bounds.y + LINE_GAP * 2 : 0;
    stroke(ctx, ink.rule, hair, (c) => {
      for (const y of linesAcross(
        Math.max(y0, bounds ? top : -Infinity),
        y1,
        gap,
        top,
      )) {
        c.moveTo(x0, y);
        c.lineTo(x1, y);
      }
    });
    if (bounds) {
      // A notebook's margin
      const mx = bounds.x + Math.min(bounds.w * 0.12, 96);
      stroke(ctx, ink.margin, hair * 1.2, (c) => {
        c.moveTo(mx, Math.max(y0, bounds.y));
        c.lineTo(mx, Math.min(y1, bounds.y + bounds.h));
      });
    }
    return;
  }
  if (kind === "grid") {
    const gap = visibleStep(SQUARE, px, 7);
    stroke(ctx, ink.rule, hair, (c) => {
      for (const x of linesAcross(x0, x1, gap, bounds?.x ?? 0)) {
        c.moveTo(x, y0);
        c.lineTo(x, y1);
      }
      for (const y of linesAcross(y0, y1, gap, bounds?.y ?? 0)) {
        c.moveTo(x0, y);
        c.lineTo(x1, y);
      }
    });
    return;
  }
  if (kind === "graph") {
    const unit = SQUARE * GRAPH_UNIT_SQUARES;
    const minorShown = SQUARE / px >= 6;
    const major = visibleStep(unit, px, 18, GRAPH_UNIT_SQUARES);
    if (minorShown) {
      stroke(ctx, ink.faint, hair, (c) => {
        for (const x of linesAcross(x0, x1, SQUARE, origin.x)) {
          c.moveTo(x, y0);
          c.lineTo(x, y1);
        }
        for (const y of linesAcross(y0, y1, SQUARE, origin.y)) {
          c.moveTo(x0, y);
          c.lineTo(x1, y);
        }
      });
    }
    stroke(ctx, ink.strong, hair, (c) => {
      for (const x of linesAcross(x0, x1, major, origin.x)) {
        c.moveTo(x, y0);
        c.lineTo(x, y1);
      }
      for (const y of linesAcross(y0, y1, major, origin.y)) {
        c.moveTo(x0, y);
        c.lineTo(x1, y);
      }
    });
    // Axes through the origin, with the units numbered.
    const xAxis = origin.y >= y0 && origin.y <= y1;
    const yAxis = origin.x >= x0 && origin.x <= x1;
    stroke(ctx, ink.axis, hair * 1.6, (c) => {
      if (xAxis) {
        c.moveTo(x0, origin.y);
        c.lineTo(x1, origin.y);
      }
      if (yAxis) {
        c.moveTo(origin.x, y0);
        c.lineTo(origin.x, y1);
      }
    });
    if (xAxis || yAxis) {
      ctx.fillStyle = ink.label;
      ctx.font = `${11 * px}px "Public Sans", ui-sans-serif, system-ui, sans-serif`;
      if (xAxis) {
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        for (const x of linesAcross(x0, x1, major, origin.x)) {
          const n = Math.round((x - origin.x) / unit);
          if (n !== 0) ctx.fillText(String(n), x, origin.y + 4 * px);
        }
      }
      if (yAxis) {
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        for (const y of linesAcross(y0, y1, major, origin.y)) {
          const n = -Math.round((y - origin.y) / unit);
          if (n !== 0)
            ctx.fillText(n < 0 ? `−${-n}` : String(n), origin.x - 5 * px, y);
        }
      }
      if (xAxis && yAxis) {
        ctx.textAlign = "right";
        ctx.textBaseline = "top";
        ctx.fillText("0", origin.x - 4 * px, origin.y + 4 * px);
      }
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    }
    return;
  }
  if (kind === "cornell" && bounds) {
    const L = cornellLayout(bounds);
    const gap = visibleStep(LINE_GAP, px, 7);
    stroke(ctx, ink.faint, hair, (c) => {
      for (const y of linesAcross(
        L.headerBottom + LINE_GAP,
        L.summaryTop - 4,
        gap,
        L.headerBottom,
      )) {
        c.moveTo(Math.max(x0, bounds.x), y);
        c.lineTo(Math.min(x1, bounds.x + bounds.w), y);
      }
    });
    stroke(ctx, ink.strong, hair * 1.4, (c) => {
      c.moveTo(bounds.x, L.headerBottom);
      c.lineTo(bounds.x + bounds.w, L.headerBottom);
      c.moveTo(bounds.x, L.summaryTop);
      c.lineTo(bounds.x + bounds.w, L.summaryTop);
    });
    stroke(ctx, ink.margin, hair * 1.4, (c) => {
      c.moveTo(L.cueRight, L.headerBottom);
      c.lineTo(L.cueRight, L.summaryTop);
    });
    // Quiet labels for each part
    ctx.fillStyle = ink.label;
    ctx.font = `600 ${Math.max(10 * px, Math.min(bounds.w, bounds.h) * 0.018)}px "Public Sans", ui-sans-serif, system-ui, sans-serif`;
    ctx.textBaseline = "top";
    const pad = Math.max(8 * px, bounds.w * 0.012);
    ctx.fillText("Cues", bounds.x + pad, L.headerBottom + pad);
    ctx.fillText("Notes", L.cueRight + pad, L.headerBottom + pad);
    ctx.fillText("Summary", bounds.x + pad, L.summaryTop + pad);
    ctx.textBaseline = "alphabetic";
  }
}

/**
 * The board's paper across `view`, then each frame's own paper over it.
 * Dots aren't drawn here: on screen they're the board's CSS background, and
 * they're never printed.
 */
export function drawPapers(
  ctx: Ctx,
  board: BoardPaper | null | undefined,
  frames: readonly FrameElement[],
  view: Rect,
  px: number,
  background: string,
) {
  const ink = paperInk(background);
  // Chalkboard is the board's colour (src/lib/canvas/chalk.ts), with no lines.
  if (board && board !== "dots" && board !== "blank" && board !== "chalkboard")
    drawPattern(ctx, board, view, px, ink);
  for (const f of frames) {
    if (!f.paper) continue;
    const r = { x: f.x, y: f.y, w: f.w, h: f.h };
    const area = intersect(r, view);
    if (!area) continue;
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.w, r.h);
    ctx.clip();
    ctx.fillStyle = background;
    ctx.fillRect(area.x, area.y, area.w, area.h);
    if (f.paper !== "blank")
      drawPattern(ctx, f.paper, area, px, ink, r, {
        x: r.x + r.w / 2,
        y: r.y + r.h / 2,
      });
    ctx.restore();
  }
}

function intersect(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x),
    y = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w),
    y2 = Math.min(a.y + a.h, b.y + b.h);
  return x2 > x && y2 > y ? { x, y, w: x2 - x, h: y2 - y } : null;
}
