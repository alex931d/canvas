/**
 * Voice notes on the board: how one is drawn (a small player: a round play
 * button, the recording's shape, its length), and where its play button is
 * so a tap there plays it. The recording itself is an asset, played through
 * the same player as videos (src/lib/canvas/images.ts).
 */
import type { Rect } from "./geometry";
import type { MediaView } from "./render";
import type { VoiceElement } from "./schema";

/** A new voice note's size on the board at zoom 1 (it scales like a sticker). */
export const VOICE_W = 236;
export const VOICE_H = 60;

/** How many bars the recording's shape is drawn with. */
const BARS = 26;

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** 1:05, or 12:30. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** The play button: a circle at the left end. */
export function voicePlayButton(el: VoiceElement): { cx: number; cy: number; r: number } {
  const r = el.h * 0.36;
  return { cx: el.x + el.h / 2, cy: el.y + el.h / 2, r };
}

/** Is this point on the play button (with some room for a finger)? */
export function onVoicePlay(el: VoiceElement, p: { x: number; y: number }, tol = 0): boolean {
  const b = voicePlayButton(el);
  return (p.x - b.cx) ** 2 + (p.y - b.cy) ** 2 <= (b.r + tol) ** 2;
}

/** The bars' heights (0.2–1), the same every time for one note: its look, not its real sound. */
export function voiceBars(id: string, n = BARS): number[] {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909);
    const v = ((h >>> 0) % 1000) / 1000;
    // Speech-like: louder in the middle of phrases, quieter at the ends.
    const envelope = 0.55 + 0.45 * Math.sin((Math.PI * (i + 0.5)) / n);
    out.push(0.2 + 0.8 * v * envelope);
  }
  return out;
}

/** Where the bars go: between the play button and the time. */
export function voiceWaveRect(el: VoiceElement): Rect {
  const left = el.x + el.h * 0.95;
  const right = el.x + el.w - el.h * 0.95;
  return { x: left, y: el.y + el.h * 0.25, w: Math.max(0, right - left), h: el.h * 0.5 };
}

export function drawVoice(ctx: Ctx, el: VoiceElement, view: MediaView | null) {
  const { x, y, w, h, color } = el;
  const playing = view?.playing ?? false;
  const progress = Math.min(1, Math.max(0, view?.progress ?? 0));

  // The body: a pill, white with a line in the note's colour.
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, h * 0.04);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
  ctx.stroke();

  // The play button.
  const b = voicePlayButton(el);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(b.cx, b.cy, b.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  if (playing) {
    const bw = b.r * 0.26;
    ctx.fillRect(b.cx - b.r * 0.34, b.cy - b.r * 0.42, bw, b.r * 0.84);
    ctx.fillRect(b.cx + b.r * 0.08, b.cy - b.r * 0.42, bw, b.r * 0.84);
  } else {
    ctx.beginPath();
    ctx.moveTo(b.cx - b.r * 0.3, b.cy - b.r * 0.45);
    ctx.lineTo(b.cx + b.r * 0.5, b.cy);
    ctx.lineTo(b.cx - b.r * 0.3, b.cy + b.r * 0.45);
    ctx.closePath();
    ctx.fill();
  }

  // The recording's shape, the played part in the note's colour.
  const wave = voiceWaveRect(el);
  if (wave.w > 4) {
    const bars = voiceBars(el.id);
    const step = wave.w / bars.length;
    const bw = Math.max(0.5, step * 0.55);
    bars.forEach((v, i) => {
      const bh = Math.max(bw, wave.h * v);
      const played = (i + 0.5) / bars.length <= progress && (playing || progress > 0);
      ctx.fillStyle = played ? color : "#c9c8cc";
      ctx.beginPath();
      ctx.roundRect(wave.x + i * step + (step - bw) / 2, wave.y + (wave.h - bh) / 2, bw, bh, bw / 2);
      ctx.fill();
    });
  }

  // How long it is (or how far it has played), at the right.
  const fs = h * 0.27;
  ctx.font = `600 ${fs}px "Public Sans", ui-sans-serif, system-ui, sans-serif`;
  ctx.fillStyle = view?.error ? "#c94736" : "#55545a";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  // The player parks a moment in to show a still: under half a second in still shows the length.
  const label = view?.error ? "Can't play" : clock(playing || el.duration * progress >= 0.5 ? el.duration * progress : el.duration);
  ctx.fillText(label, x + w - h * 0.32, y + h / 2, h * 0.9);
  ctx.textAlign = "left";
}
