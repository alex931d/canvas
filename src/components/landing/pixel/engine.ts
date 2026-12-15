/*
 * A tiny pixel-art engine: scenes are drawn with whole pixels on a small
 * canvas (a few hundred pixels wide) and scaled up crisply. Each scene draws
 * a still layer once, then the moving parts on top at a GIF-like frame rate.
 * Everything that moves is a pure function of the frame number, so a frame
 * can be drawn on its own (for screenshots, or a still for reduced motion).
 */

export type Ctx = CanvasRenderingContext2D;

export type Scene = {
  w: number;
  h: number;
  /** Frames per second of the animation (pixel art looks best choppy). */
  fps: number;
  /** The parts that never move, drawn once. */
  still: (p: Painter) => void;
  /** The moving parts for frame `f`, drawn over the still layer. */
  frame: (p: Painter, f: number) => void;
};

/** A small, fast, seedable random generator (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A hash of integers into [0, 1): stable "randomness" per thing per frame. */
export function hash(...n: number[]) {
  let h = 2166136261;
  for (const v of n) {
    h ^= v | 0;
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Drawing in whole pixels. */
export class Painter {
  constructor(
    readonly g: Ctx,
    readonly w: number,
    readonly h: number,
  ) {}

  px(x: number, y: number, c: string) {
    this.g.fillStyle = c;
    this.g.fillRect(Math.round(x), Math.round(y), 1, 1);
  }

  rect(x: number, y: number, w: number, h: number, c: string) {
    if (w <= 0 || h <= 0) return;
    this.g.fillStyle = c;
    this.g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  /** A checkerboard of colour c over a rectangle: the classic pixel-art half tone. */
  dither(x: number, y: number, w: number, h: number, c: string, phase = 0) {
    this.g.fillStyle = c;
    for (let j = 0; j < h; j++)
      for (let i = (j + phase) & 1; i < w; i += 2)
        this.g.fillRect(x + i, y + j, 1, 1);
  }

  /** A sparse dither (one pixel in four): a quarter tone. */
  sparse(x: number, y: number, w: number, h: number, c: string, phase = 0) {
    this.g.fillStyle = c;
    for (let j = 0; j < h; j++)
      if ((j + phase) % 2 === 0)
        for (let i = (j / 2 + phase) % 2 === 0 ? 0 : 2; i < w; i += 4)
          this.g.fillRect(x + i, y + j, 1, 1);
  }

  /**
   * A sky in stepped bands from top to bottom, with a dithered row where each
   * band meets the next, the way hand-made pixel skies are shaded.
   */
  sky(colors: string[], top = 0, bottom = this.h) {
    const n = colors.length;
    const bh = (bottom - top) / n;
    for (let i = 0; i < n; i++) {
      const y0 = Math.round(top + i * bh);
      const y1 = Math.round(top + (i + 1) * bh);
      this.rect(0, y0, this.w, y1 - y0, colors[i]);
      if (i > 0) this.dither(0, y0 - 1, this.w, 2, colors[i], i);
    }
  }

  /** A filled silhouette from a height for each column: ground, hills, rooftops. */
  skyline(heights: (x: number) => number, c: string, bottom = this.h) {
    this.g.fillStyle = c;
    for (let x = 0; x < this.w; x++) {
      const top = Math.round(heights(x));
      this.g.fillRect(x, top, 1, bottom - top);
    }
  }

  /** A line in whole pixels (Bresenham). */
  line(x0: number, y0: number, x1: number, y1: number, c: string) {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    this.g.fillStyle = c;
    for (;;) {
      this.g.fillRect(x0, y0, 1, 1);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }

  /** A round halo of sparse pixels, thinning outwards. */
  halo(cx: number, cy: number, r0: number, r1: number, c: string) {
    for (let y = Math.floor(cy - r1); y <= cy + r1; y++)
      for (let x = Math.floor(cx - r1); x <= cx + r1; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d < r0 || d > r1) continue;
        const k = (d - r0) / (r1 - r0);
        const keep =
          k < 0.4 ? (x + y) % 2 === 0 : (x + 2 * y) % 4 === 0 && k < 0.85;
        if (keep) this.px(x, y, c);
      }
  }

  /** A filled circle in whole pixels. */
  disc(cx: number, cy: number, r: number, c: string) {
    this.g.fillStyle = c;
    for (let y = -r; y <= r; y++) {
      const half = Math.floor(Math.sqrt(r * r - y * y + r * 0.6));
      this.g.fillRect(
        Math.round(cx - half),
        Math.round(cy + y),
        half * 2 + 1,
        1,
      );
    }
  }

  /**
   * A cone of light from a lamp at (x, y) down to the ground at `ground`,
   * widening to `spread` either side: a solid wedge a shade lighter than the
   * night (`c`), brighter near the lamp (`near`), with dithered edges.
   */
  cone(
    x: number,
    y: number,
    ground: number,
    spread: number,
    c: string,
    near: string,
  ) {
    for (let j = y; j < ground; j++) {
      const k = (j - y) / (ground - y);
      const half = Math.round(1 + k * spread);
      const solid = Math.round(half * 0.72);
      const tone = k < 0.22 ? near : c;
      this.rect(x - solid, j, solid * 2 + 1, 1, tone);
      for (let i = solid + 1; i <= half; i++)
        if ((i + j) % 2 === 0) {
          this.px(x - i, j, tone);
          this.px(x + i, j, tone);
        }
    }
  }
}

/** The 4×4 ordered-dither (Bayer) thresholds, for 16-bit style shading between colour steps. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

/**
 * A colour from a ramp (dark to light) for a brightness `v` from 0 to 1,
 * dithered between neighbouring steps with the ordered pattern at (x, y):
 * smooth shading in a handful of colours, the 16-bit way.
 */
export function rampAt(ramp: string[], v: number, x: number, y: number) {
  const t = Math.max(0, Math.min(0.9999, v)) * (ramp.length - 1);
  const base = Math.floor(t);
  const up = t - base > BAYER[(y & 3) * 4 + (x & 3)] ? 1 : 0;
  return ramp[Math.min(ramp.length - 1, base + up)];
}

/**
 * A round, shaded lump (an ellipse) lit from the upper left: clouds, tree
 * tops, bunches of leaves. `bias` brightens or darkens it as a whole.
 */
export function blob(p: Painter, cx: number, cy: number, rx: number, ry: number, ramp: string[], bias = 0, clipBottom = Infinity) {
  const lx = -0.55;
  const ly = -0.75;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    if (y > clipBottom) break;
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const d = nx * nx + ny * ny;
      if (d > 1) continue;
      const nz = Math.sqrt(1 - d);
      const light = -(nx * lx + ny * ly) * 0.5 + nz * 0.45 + 0.12 + bias;
      p.px(x, y, rampAt(ramp, light, x, y));
    }
  }
}

/** Paint a scene's frame `f` onto a context the scene's size. */
export function paint(
  g: Ctx,
  scene: Scene,
  f: number,
  still?: CanvasImageSource,
) {
  const p = new Painter(g, scene.w, scene.h);
  if (still) g.drawImage(still, 0, 0);
  else scene.still(p);
  scene.frame(p, f);
}
