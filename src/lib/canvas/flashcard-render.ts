import type { FlashcardElement } from "./schema";
import { plainText } from "@/lib/text/plain";

/*
 * Flashcards lying on the canvas (FlashcardElement): a rounded card in a
 * soft colour, with a small Q or A in the corner, and its text centred and
 * sized to fit. While a card flips, the board passes how far along it is.
 */

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** The colours a card can be. The first is what new cards get. */
export const FLASHCARD_COLORS = ["#dcefe9", "#fdf0c2", "#e2eafb", "#fbe2dd", "#ffffff"] as const;
export const DEFAULT_FLASHCARD_COLOR = FLASHCARD_COLORS[0];

/** A new card's size in world units, before it is scaled to the view. */
export const FLASHCARD_SIZE = { w: 300, h: 190 } as const;

const INK = "#201f24";
const FONT = '"Bricolage Grotesque Variable", ui-sans-serif, system-ui, sans-serif';

/** A darker edge for a card colour. */
function edgeOf(color: string) {
  const n = parseInt(color.slice(1), 16);
  const f = (v: number) => Math.round(v * 0.82);
  const r = f((n >> 16) & 255);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `rgb(${r},${g},${b})`;
}

type Layout = { size: number; lines: string[] };
const layouts = new WeakMap<FlashcardElement, { front?: Layout; back?: Layout }>();

let measurer: Ctx | null = null;
function measureCtx(): Ctx | null {
  if (measurer) return measurer;
  if (typeof OffscreenCanvas !== "undefined") measurer = new OffscreenCanvas(1, 1).getContext("2d");
  else if (typeof document !== "undefined") measurer = document.createElement("canvas").getContext("2d");
  return measurer;
}

function wrapLines(ctx: Ctx, text: string, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (!line || ctx.measureText(next).width <= width) line = next;
      else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out;
}

/** The biggest font size (within reason) at which the text fits the card. */
function layoutText(el: FlashcardElement, side: "front" | "back"): Layout {
  const cached = layouts.get(el)?.[side];
  if (cached) return cached;
  const raw = side === "front" ? el.front : el.back;
  const text = plainText(raw) || (side === "front" ? "No question yet" : "No answer yet");
  const ctx = measureCtx();
  const padX = el.w * 0.1;
  const padY = el.h * 0.2;
  const width = Math.max(10, el.w - padX * 2);
  const height = Math.max(10, el.h - padY * 2);
  let size = Math.min(el.h * 0.17, el.w * 0.11);
  let lines = [text];
  for (let i = 0; i < 14 && ctx; i++) {
    ctx.font = `500 ${size}px ${FONT}`;
    lines = wrapLines(ctx, text, width);
    if (lines.length * size * 1.25 <= height && lines.every((l) => ctx.measureText(l).width <= width)) break;
    size *= 0.86;
  }
  const layout = { size, lines };
  layouts.set(el, { ...layouts.get(el), [side]: layout });
  return layout;
}

/**
 * Draw a card. `flip` is how far through a flip it is (0–1), or null when
 * it's still: during the first half the old side narrows, then the new one widens.
 */
export function drawFlashcard(ctx: Ctx, el: FlashcardElement, flip: number | null = null) {
  const { x, y, w, h } = el;
  let side = el.side;
  let squeeze = 1;
  if (flip !== null && flip < 1) {
    squeeze = Math.abs(Math.cos(Math.PI * flip));
    if (flip < 0.5) side = side === "front" ? "back" : "front";
  }
  ctx.save();
  const cx = x + w / 2;
  ctx.translate(cx, 0);
  ctx.scale(Math.max(0.02, squeeze), 1);
  ctx.translate(-cx, 0);

  const r = Math.min(w, h) * 0.07;
  const fill = side === "front" ? el.color : "#ffffff";
  const unit = Math.min(w, h);

  // A soft shadow under the card, then the card.
  ctx.fillStyle = "rgba(32,31,36,0.10)";
  ctx.beginPath();
  ctx.roundRect(x + unit * 0.012, y + unit * 0.03, w, h, r);
  ctx.fill();
  ctx.fillStyle = fill;
  ctx.strokeStyle = edgeOf(el.color);
  ctx.lineWidth = Math.max(0.5, unit * 0.008);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.stroke();

  // The answer side: a band of the card's colour along the top.
  if (side === "back") {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.clip();
    ctx.fillStyle = el.color;
    ctx.fillRect(x, y, w, h * 0.06);
    ctx.restore();
  }

  // Q or A in a small circle in the top-left corner.
  const badge = unit * 0.075;
  const bx = x + unit * 0.06 + badge;
  const by = y + unit * 0.08 + badge;
  ctx.fillStyle = side === "front" ? "rgba(32,31,36,0.08)" : el.color;
  ctx.beginPath();
  ctx.arc(bx, by, badge, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = `700 ${badge * 1.05}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(side === "front" ? "Q" : "A", bx, by + badge * 0.04);

  // The text, centred.
  const { size, lines } = layoutText(el, side);
  const lh = size * 1.25;
  const top = y + h / 2 - (lines.length * lh) / 2 + lh / 2;
  const empty = !(side === "front" ? el.front : el.back).trim();
  ctx.fillStyle = empty ? "rgba(32,31,36,0.4)" : INK;
  ctx.font = `500 ${size}px ${FONT}`;
  lines.forEach((line, i) => ctx.fillText(line, cx, top + i * lh, w * 0.84));

  // A small turn arrow in the bottom-right corner: it flips.
  const ar = unit * 0.05;
  const ax = x + w - unit * 0.07 - ar;
  const ay = y + h - unit * 0.07 - ar;
  ctx.strokeStyle = "rgba(32,31,36,0.35)";
  ctx.lineWidth = Math.max(0.5, unit * 0.01);
  ctx.beginPath();
  ctx.arc(ax, ay, ar, Math.PI * 0.15, Math.PI * 1.6);
  ctx.stroke();
  const tip = { x: ax + ar * Math.cos(Math.PI * 1.6), y: ay + ar * Math.sin(Math.PI * 1.6) };
  ctx.beginPath();
  ctx.moveTo(tip.x - ar * 0.5, tip.y - ar * 0.15);
  ctx.lineTo(tip.x, tip.y);
  ctx.lineTo(tip.x - ar * 0.1, tip.y + ar * 0.5);
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.restore();
}
