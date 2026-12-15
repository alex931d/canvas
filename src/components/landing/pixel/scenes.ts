import { blob, hash, type Painter, rampAt, rng, type Scene } from "./engine";

/*
 * The front page's pixel-art scenes: quiet evenings, warm windows, snow,
 * rain, lanterns and fireflies. Each is drawn from scratch here, at a few
 * hundred pixels wide, in a small palette of its own.
 */

// ------------------------------------------------------------------ shared bits

/** Falling snow (or rain): two depths, drifting, as a function of the frame. */
function snow(
  p: Painter,
  f: number,
  {
    count,
    seed,
    near,
    far,
    top = 0,
    bottom = p.h,
    drift = 0.35,
    inside,
    bright,
  }: {
    count: number;
    seed: number;
    near: string;
    far: string;
    top?: number;
    bottom?: number;
    drift?: number;
    /** Flakes inside this region (a lamp's light) are drawn in `bright`. */
    inside?: (x: number, y: number) => boolean;
    bright?: string;
  },
) {
  const r = rng(seed);
  const span = bottom - top;
  for (let i = 0; i < count; i++) {
    const depth = r() < 0.45 ? 0 : 1; // 0 far, 1 near
    const speed = depth ? 0.55 + r() * 0.35 : 0.25 + r() * 0.15;
    const x0 = r() * p.w;
    const y0 = r() * span;
    const sway = r() * 6.28;
    const y = top + ((y0 + f * speed) % span);
    const x =
      (((x0 + f * drift * speed + Math.sin(f * 0.08 + sway) * 1.2) % p.w) +
        p.w) %
      p.w;
    const lit = inside?.(x, y);
    p.px(x, y, lit && bright ? bright : depth ? near : far);
    if (depth && i % 7 === 0) p.px(x + 1, y, lit && bright ? bright : far);
  }
}

/** Stars, some of which twinkle. */
function stars(
  p: Painter,
  f: number,
  seed: number,
  count: number,
  maxY: number,
  c: string,
  dim: string,
) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const x = Math.floor(r() * p.w);
    const y = Math.floor(r() * maxY);
    const tw = hash(seed, i, Math.floor(f / 6)) < 0.12;
    p.px(x, y, tw ? dim : c);
  }
}

/** A firefly: wandering, glowing on and off. */
function fireflies(
  p: Painter,
  f: number,
  seed: number,
  count: number,
  area: { x: number; y: number; w: number; h: number },
  glow: string,
  core: string,
) {
  for (let i = 0; i < count; i++) {
    const a = hash(seed, i, 1) * 6.28;
    const b = hash(seed, i, 2) * 6.28;
    const sp = 0.02 + hash(seed, i, 3) * 0.03;
    const x =
      area.x +
      area.w * (0.5 + 0.45 * Math.sin(f * sp + a) * Math.cos(f * sp * 0.6 + b));
    const y = area.y + area.h * (0.5 + 0.45 * Math.sin(f * sp * 1.3 + b));
    const phase = (f + Math.floor(hash(seed, i, 4) * 40)) % 40;
    if (phase < 22) {
      p.px(x, y, core);
      if (phase > 4 && phase < 18) {
        p.px(x - 1, y, glow);
        p.px(x + 1, y, glow);
        p.px(x, y - 1, glow);
        p.px(x, y + 1, glow);
      }
    }
  }
}

// ------------------------------------------------------------------ small squares

const SQ = 64;

/** Fireflies in tall grass at blue hour. */
export const FIREFLIES: Scene = {
  w: SQ,
  h: SQ,
  fps: 10,
  still(p) {
    p.sky(["#1b2747", "#1f2d52", "#24345c", "#2a3c66", "#31466f"]);
    // Bushes in the distance.
    p.skyline(
      (x) => 40 + 4 * Math.sin(x * 0.18) + 2 * Math.sin(x * 0.53),
      "#1a2645",
    );
    p.skyline((x) => 50 + 3 * Math.sin(x * 0.27 + 1), "#16203b");
    // Lavender sprigs.
    const r = rng(5);
    for (let i = 0; i < 9; i++) {
      const x = Math.floor(r() * SQ);
      const top = 30 + Math.floor(r() * 16);
      p.line(x, SQ, x + 1, top + 4, "#2a3a5c");
      for (let k = 0; k < 4; k++)
        p.px(x + (k % 2), top + k * 2, k % 2 ? "#5c4f8f" : "#7562a8");
    }
  },
  frame(p, f) {
    // Grass blades, swaying a pixel either way.
    const blades = [
      [6, 30, -3, "#1f4b4a"],
      [12, 22, 2, "#24584f"],
      [18, 34, -2, "#2c6656"],
      [25, 18, 3, "#1f4b4a"],
      [33, 26, -3, "#2c6656"],
      [40, 16, 2, "#24584f"],
      [47, 28, 3, "#1f4b4a"],
      [55, 20, -2, "#2c6656"],
      [60, 32, 2, "#24584f"],
    ] as const;
    blades.forEach(([x, top, lean, c], i) => {
      const sway = Math.round(Math.sin(f * 0.12 + i) * 1);
      for (let y = top; y < SQ; y++) {
        const k = (SQ - y) / (SQ - top);
        const bx = x + Math.round(lean * k * k + sway * k * k);
        p.px(bx, y, c);
        if (k < 0.6) p.px(bx + 1, y, c);
        if (k < 0.3) p.px(bx - 1, y, c);
      }
    });
    fireflies(
      p,
      f,
      21,
      14,
      { x: 2, y: 10, w: 60, h: 46 },
      "#7f9c3e",
      "#e3f58a",
    );
  },
};

/** Snow falling through a street lamp's light. */
export const LAMP: Scene = {
  w: SQ,
  h: SQ,
  fps: 10,
  still(p) {
    p.sky(["#151a28", "#181e2e", "#1b2234", "#1f273b", "#232c42"]);
    // A bare tree on the right.
    const branch = (
      x: number,
      y: number,
      a: number,
      len: number,
      d: number,
    ) => {
      const x2 = x + Math.cos(a) * len;
      const y2 = y - Math.sin(a) * len;
      p.line(x, y, x2, y2, "#0f131e");
      if (d > 0) {
        branch(x2, y2, a + 0.45, len * 0.72, d - 1);
        branch(x2, y2, a - 0.4, len * 0.7, d - 1);
      }
    };
    branch(52, 64, 1.75, 14, 4);
    branch(44, 64, 1.2, 9, 3);
    // Snow on the ground and a low wall.
    p.rect(0, 56, SQ, 8, "#a9b5cc");
    p.dither(0, 56, SQ, 1, "#7e8aa6");
    p.rect(30, 51, 34, 5, "#2a3042");
    p.rect(30, 50, 34, 1, "#c7d1e5");
    // The lamp: a curved arm reaching over from the left.
    p.cone(26, 12, 56, 15, "#262c3e", "#3a3a46");
    p.dither(14, 56, 26, 2, "#e8dcb4");
    p.rect(8, 10, 1, 48, "#0c0f17");
    p.line(8, 10, 12, 7, "#0c0f17");
    p.rect(12, 7, 13, 1, "#0c0f17");
    p.rect(22, 8, 7, 3, "#0c0f17");
    p.rect(23, 11, 5, 1, "#fff0c4");
    p.rect(7, 57, 3, 2, "#0c0f17");
  },
  frame(p, f) {
    snow(p, f, {
      count: 110,
      seed: 31,
      near: "#9aa6c0",
      far: "#5c6782",
      drift: 0.25,
      inside: (x, y) =>
        y > 12 && y < 56 && Math.abs(x - 26) < 1 + ((y - 12) / 44) * 15,
      bright: "#fff8e0",
    });
  },
};

/** Sky lanterns rising over a city at dusk. */
export const LANTERNS: Scene = {
  w: SQ,
  h: SQ,
  fps: 10,
  still(p) {
    p.sky(["#3a2c4c", "#4f3350", "#6a3d54", "#874a54", "#a65b51", "#c06f4f"]);
    const r = rng(13);
    // Two rows of buildings, the nearer one darker, with lit windows.
    for (const [row, base, c] of [
      [0, 40, "#4a2f4a"],
      [1, 48, "#2f2240"],
    ] as const) {
      let x = -2;
      while (x < SQ) {
        const bw = 5 + Math.floor(r() * 7);
        const top = base - Math.floor(r() * (row ? 12 : 10));
        p.rect(x, top, bw, SQ - top, c);
        for (let wy = top + 2; wy < SQ - 2; wy += 3)
          for (let wx = x + 1; wx < x + bw - 1; wx += 2)
            if (r() < (row ? 0.3 : 0.2))
              p.px(wx, wy, row ? "#f0b25f" : "#c98a52");
        x += bw;
      }
    }
  },
  frame(p, f) {
    for (let i = 0; i < 11; i++) {
      const speed = 0.12 + hash(7, i) * 0.12;
      const x0 = 4 + hash(8, i) * 56;
      const y = 70 - ((f * speed + hash(9, i) * 80) % 80);
      const x = x0 + Math.sin(f * 0.05 + i) * 2;
      const big = hash(10, i) < 0.4;
      const flick = hash(i, Math.floor(f / 4)) < 0.2;
      if (big) {
        p.rect(x, y, 3, 4, "#e9853f");
        p.rect(x + 1, y + 1, 1, 2, flick ? "#ffe9a6" : "#ffd27a");
        p.px(x + 1, y + 4, "#ffd27a");
      } else {
        p.rect(x, y, 2, 2, "#e9853f");
        p.px(x, y + 1, flick ? "#ffe9a6" : "#ffcf75");
      }
    }
  },
};

/** A warm window on a rainy night, with a cat on the sill. */
export const WINDOW: Scene = {
  w: SQ,
  h: SQ,
  fps: 10,
  still(p) {
    // A dark brick wall.
    p.rect(0, 0, SQ, SQ, "#1f1a21");
    for (let y = 0; y < SQ; y += 3) {
      p.rect(0, y, SQ, 1, "#18141a");
      for (let x = (y / 3) % 2 ? 0 : 3; x < SQ; x += 6)
        p.px(x, y + 1, "#18141a");
    }
    // The window: frame, warm room, curtains drawn back.
    p.rect(16, 10, 32, 38, "#3a2c25");
    p.rect(18, 12, 28, 34, "#f0b461");
    p.dither(18, 12, 28, 8, "#f6c879");
    p.rect(18, 12, 6, 34, "#e3c48b");
    p.rect(40, 12, 6, 34, "#e3c48b");
    for (let y = 12; y < 46; y += 2) {
      p.px(20, y, "#cfa66a");
      p.px(43, y + 1, "#cfa66a");
    }
    p.rect(31, 12, 2, 34, "#3a2c25");
    p.rect(18, 28, 28, 1, "#3a2c25");
    // The sill, and light falling on the wall below.
    p.rect(14, 48, 36, 2, "#4a3a31");
    p.sparse(16, 50, 32, 8, "#3a2e2c");
    // A railing of the fire escape.
    p.rect(0, 58, SQ, 1, "#0f0c10");
    for (let x = 2; x < SQ; x += 5) p.rect(x, 58, 1, 6, "#0f0c10");
  },
  frame(p, f) {
    // The cat, sitting on the sill inside, tail curling.
    const x = 34;
    const y = 47;
    p.rect(x, y - 7, 6, 7, "#1a1418");
    p.rect(x + 1, y - 11, 5, 4, "#1a1418");
    p.px(x + 1, y - 12, "#1a1418");
    p.px(x + 5, y - 12, "#1a1418");
    const t = Math.floor(f / 6) % 6;
    const tip = [0, 1, 2, 2, 1, 0][t];
    p.rect(x + 6, y - 2, 3, 1, "#1a1418");
    p.px(x + 9, y - 3 - tip, "#1a1418");
    p.px(x + 9, y - 2 - (tip > 1 ? 1 : 0), "#1a1418");
    // Rain in front, slanting.
    for (let i = 0; i < 46; i++) {
      const sp = 2.2 + hash(3, i) * 1.4;
      const x0 = hash(4, i) * 80;
      const y = ((hash(5, i) * 80 + f * sp) % 80) - 8;
      const xx = ((x0 - y * 0.25 + 80) % 72) - 4;
      const c = hash(6, i) < 0.5 ? "#5d6a86" : "#3e4760";
      p.px(xx, y, c);
      p.px(xx - 0.25, y + 1, c);
      p.px(xx - 0.5, y + 2, c);
    }
  },
};

// ------------------------------------------------------------------ a cabin on a hill at dusk

export const HILL: Scene = {
  w: 320,
  h: 90,
  fps: 10,
  still(p) {
    p.sky(
      [
        "#0e2433",
        "#10293b",
        "#122f44",
        "#15364d",
        "#183d57",
        "#1c4661",
        "#214f6b",
      ],
      0,
      90,
    );
    // Far hills, then the near hill with the cabin.
    p.skyline(
      (x) => 58 + 6 * Math.sin(x * 0.03 + 1) + 3 * Math.sin(x * 0.09),
      "#13303f",
    );
    p.skyline((x) => 66 + 5 * Math.sin(x * 0.045 + 3), "#0f2532");
    p.skyline(
      (x) =>
        x < 150
          ? 56 + ((x - 90) * (x - 90)) / 260
          : 70 + Math.sin(x * 0.05) * 2,
      "#0a1a24",
    );
    // The cabin.
    const cx = 84;
    const top = 44;
    p.rect(cx, top, 22, 12, "#0a1820");
    for (let i = 0; i < 13; i++)
      p.rect(cx - 2 + i, top - i * 0.7, 26 - i * 2, 1, "#0a1820");
    p.rect(cx + 16, top - 10, 3, 6, "#0a1820");
    p.rect(cx + 4, top + 3, 5, 4, "#2a2216");
    p.rect(cx + 13, top + 4, 4, 8, "#061118");
    // A pine and a fence along the hill.
    for (let i = 0; i < 9; i++)
      p.rect(60 - i, 40 + i * 2, 1 + i * 2, 2, "#081720");
    p.rect(60, 58, 1, 4, "#081720");
    for (let x = 128; x < 300; x += 9) {
      const gy = 70 + Math.round(Math.sin(x * 0.05) * 2);
      p.rect(x, gy - 7, 1, 7, "#08161e");
    }
    for (let x = 128; x < 296; x++) {
      const gy = 70 + Math.round(Math.sin(x * 0.05) * 2);
      p.px(x, gy - 5, "#08161e");
      p.px(x, gy - 2, "#08161e");
    }
    // A lantern post at the gate.
    p.rect(250, 52, 1, 18, "#08161e");
    p.rect(247, 52, 4, 1, "#08161e");
    p.rect(246, 53, 3, 4, "#08161e");
  },
  frame(p, f) {
    stars(p, f, 41, 60, 40, "#9fc3d6", "#4d7590");
    // A shooting star, now and then.
    const cycle = f % 160;
    if (cycle < 8) {
      const sx = 230 - cycle * 6;
      const sy = 6 + cycle * 2;
      for (let k = 0; k < 6; k++)
        p.px(sx + k * 1.5, sy - k * 0.5, k < 2 ? "#e9f4fa" : "#7ea8be");
    }
    // The cabin window and the lantern, flickering a little.
    const flick = hash(5, Math.floor(f / 3)) < 0.15;
    p.rect(88, 47, 5, 4, flick ? "#d9a856" : "#f0c46e");
    p.px(90, 47, "#f8dc96");
    p.rect(246, 54, 3, 2, flick ? "#c9d48a" : "#e6f0a4");
    p.px(247, 54, "#fbffd8");
    fireflies(
      p,
      f,
      77,
      14,
      { x: 120, y: 48, w: 190, h: 30 },
      "#5c7f3c",
      "#d9f07c",
    );
    fireflies(
      p,
      f,
      78,
      5,
      { x: 20, y: 56, w: 90, h: 24 },
      "#5c7f3c",
      "#d9f07c",
    );
  },
};

// ------------------------------------------------------------------ hero: an autumn lake, 16-bit

/*
 * Peach skies and coral trees, in the 16-bit manner: every surface is a ramp
 * of four or five tones, shaded from the upper left and dithered between
 * steps, with darker edges instead of black outlines.
 */
const A = {
  sky: ["#fbe6d3", "#fbdcc6", "#fad1b6", "#f9c5a5", "#f7b996"],
  cloud: ["#e9a089", "#f4b597", "#fbcdae", "#ffe3cb", "#fff4e6"],
  cloudFar: ["#eeb39d", "#f5c3a8", "#fad5bb", "#fde5d2"],
  coral: ["#8f4048", "#b9554f", "#de7461", "#f49a7d", "#fbc2a2"],
  orange: ["#8e4632", "#c0623a", "#e5834a", "#f7a96a", "#ffd39c"],
  rose: ["#86405a", "#ad5a70", "#d27c8c", "#eca2aa", "#f9cbc8"],
  gold: ["#8c5a34", "#bd7f3e", "#e1a650", "#f5c972", "#ffe6a6"],
  lilac: ["#b98a98", "#cea0a8", "#e0b8b8", "#efcdc6"],
  wall: ["#7c3337", "#a3463f", "#c95f4f", "#e47e66"],
  roof: ["#4d2733", "#663341", "#80434d", "#9a5759"],
  glass: "#ffd98c",
  glassHi: "#fff2c8",
  trim: "#f6e6d8",
  water: ["#d98f8a", "#e6a29a", "#efb7a8", "#f6cbb9", "#fbddcc"],
  shine: "#fff3e6",
  pole: ["#6e3233", "#97483f", "#bf6551", "#de8a6c", "#f0aa8a"],
  wire: "#a14c47",
  bark: ["#5c2c33", "#7f3f42", "#a3574f", "#c4725f"],
  leaf: ["#a8452f", "#d4643a", "#ee8a4a", "#fab06e", "#ffd6a0"],
  bird: "#3b2835",
  ground: ["#8a3f3e", "#b0574a", "#d07a5c", "#e99a75"],
};
const AW = 400;
const AH = 112;
const SHORE = 76;

/** A tree top: a few shaded lumps, the biggest in the middle. */
function canopy(p: Painter, x: number, y: number, size: number, ramp: string[], seed: number, clip = SHORE) {
  const r = rng(seed);
  const parts = 3 + Math.floor(r() * 3);
  // The trunk first, peeking out under the leaves.
  p.rect(x - 1, y + size * 0.4, 2, clip - (y + size * 0.4), ramp[0]);
  for (let i = 0; i < parts; i++) {
    const a = (i / parts) * Math.PI * 2 + r();
    const d = i === 0 ? 0 : size * 0.45;
    blob(p, x + Math.cos(a) * d * 1.1, y + Math.sin(a) * d * 0.6 - (i === 0 ? size * 0.15 : 0), size * (0.55 + r() * 0.2), size * (0.5 + r() * 0.15), ramp, (r() - 0.5) * 0.12, clip);
  }
}

/** A cumulus cloud: lumps of different sizes heaped up, soft and flat underneath. */
function cloud(p: Painter, x: number, y: number, w: number, ramp: string[], seed: number, big = 1) {
  const r = rng(seed);
  const n = Math.max(4, Math.round(w / 10));
  const lumps: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const hump = Math.sin(t * Math.PI);
    const rad = (5 + hump * 9 + r() * 4) * big;
    lumps.push([x + t * w + (r() - 0.5) * 6, y - rad * 0.55 - hump * 3 * big, rad]);
  }
  // Back lumps first (higher, smaller), then the front row, so they overlap like heaps.
  lumps.sort((a, b) => a[2] - b[2]);
  for (const [cx, cy, rad] of lumps) blob(p, cx, cy, rad * 1.15, rad, ramp, 0.08, y + 2);
}

/** Wires sagging between two points. */
function wire(p: Painter, x0: number, y0: number, x1: number, y1: number, sag: number, c: string) {
  let last = -1;
  for (let x = Math.round(x0); x <= x1; x++) {
    const t = (x - x0) / (x1 - x0);
    const y = Math.round(y0 + (y1 - y0) * t + sag * 4 * t * (1 - t));
    if (last >= 0 && Math.abs(y - last) > 1) p.rect(x, Math.min(y, last) + 1, 1, Math.abs(y - last) - 1, c);
    p.px(x, y, c);
    last = y;
  }
}

/** Where a wire is at x (to sit the bird on it). */
const wireY = (x: number, x0: number, y0: number, x1: number, y1: number, sag: number) => {
  const t = (x - x0) / (x1 - x0);
  return Math.round(y0 + (y1 - y0) * t + sag * 4 * t * (1 - t));
};

const POLE = 334;

export const AUTUMN: Scene = {
  w: AW,
  h: AH,
  fps: 10,
  still(p) {
    // The sky, lighter towards the top, with soft dithered steps.
    for (let y = 0; y < SHORE; y++) for (let x = 0; x < AW; x += 1) p.px(x, y, rampAt([...A.sky].reverse(), 1 - y / SHORE, x, y));
    // A bank of far clouds along the horizon.
    for (let i = 0; i < 7; i++) cloud(p, -30 + i * 66, 60 + (i % 2) * 2, 64, A.cloudFar, 50 + i, 1.25);
    // Hills of trees, far (lilac) to near (coral and orange).
    const r = rng(17);
    // The hills roll: higher towards the edges, dipping behind the house.
    const hill = (x: number) => -5 * Math.cos((x / AW) * Math.PI * 2) - 2 * Math.sin(x * 0.05);
    for (let x = -6; x < AW + 6; x += 8) canopy(p, x + r() * 4, 54 + hill(x) + r() * 3, 7 + r() * 3, A.lilac, 100 + x);
    for (let x = -4; x < AW + 6; x += 10) canopy(p, x + r() * 5, 60 + hill(x) * 0.7 + r() * 3, 8 + r() * 3, r() < 0.5 ? A.rose : A.coral, 200 + x);
    for (let x = -2; x < AW + 6; x += 12) {
      if (x > 150 && x < 214) continue; // room for the house
      canopy(p, x + r() * 4, 66 + hill(x) * 0.4 + r() * 3, 9 + r() * 3, [A.orange, A.coral, A.gold, A.rose][Math.floor(r() * 4)], 300 + x);
    }
    // The house by the water: a long low cabin with a hipped roof.
    const hx = 160;
    const hy = 63;
    for (let y = hy; y < SHORE - 1; y++) for (let x = hx; x < hx + 48; x++) p.px(x, y, rampAt(A.wall, 0.75 - (y - hy) / 30 - (x - hx) / 160, x, y));
    for (let i = 0; i < 9; i++) {
      const y = hy - 9 + i;
      for (let x = hx - 3 + i - 6 + (8 - i); x < hx + 51 - (8 - i) + 0; x++) {
        if (x < hx - 3 + (8 - i) * 0.9) continue;
        p.px(x, y, rampAt(A.roof, 0.85 - i / 12 - (x - hx) / 220, x, y));
      }
    }
    p.rect(hx - 3, hy - 1, 54, 1, A.roof[0]);
    p.rect(hx + 36, hy - 13, 4, 6, A.roof[1]);
    p.rect(hx + 35, hy - 14, 6, 1, A.roof[3]);
    // Lit windows with pale frames, and a door.
    for (const wx of [hx + 4, hx + 13, hx + 30, hx + 39]) {
      p.rect(wx - 1, hy + 2, 7, 7, A.trim);
      p.rect(wx, hy + 3, 5, 5, A.glass);
      p.rect(wx, hy + 3, 2, 2, A.glassHi);
      p.rect(wx + 2, hy + 3, 1, 5, A.trim);
      p.rect(wx, hy + 5, 5, 1, A.trim);
    }
    p.rect(hx + 21, hy + 3, 6, 10, A.trim);
    p.rect(hx + 22, hy + 4, 4, 9, A.wall[0]);
    p.rect(hx - 2, SHORE - 1, 52, 1, A.wall[0]);
    // Two small trees beside it.
    canopy(p, hx - 8, 64, 7, A.gold, 901);
    canopy(p, hx + 56, 65, 8, A.orange, 902);
    // The shore, then the lake reflecting everything above it, tinted and
    // broken by ripple lines.
    p.rect(0, SHORE, AW, 1, A.ground[0]);
    const g = p.g;
    const above = g.getImageData(0, SHORE - (AH - SHORE), AW, AH - SHORE);
    for (let y = SHORE + 1; y < AH; y++) {
      const src = SHORE - (y - SHORE);
      const depth = (y - SHORE) / (AH - SHORE);
      for (let x = 0; x < AW; x++) {
        const k = ((src - (SHORE - (AH - SHORE))) * AW + x) * 4;
        const base = rampAt(A.water, 0.75 - depth * 0.5, x, y);
        // Mix the reflected colour towards the water.
        const bc = parseInt(base.slice(1), 16);
        const mix = (c: number, b: number) => Math.round(c * 0.55 + b * 0.45);
        const rr = mix(above.data[k], (bc >> 16) & 255);
        const gg = mix(above.data[k + 1], (bc >> 8) & 255);
        const bb = mix(above.data[k + 2], bc & 255);
        p.px(x, y, `rgb(${rr},${gg},${bb})`);
      }
    }
    // A low bank in the near right corner, where the pole stands.
    for (let x = 300; x < AW; x++) {
      const top = Math.round(104 - Math.sin(((x - 300) / 100) * Math.PI * 0.8) * 4);
      for (let y = top; y < AH; y++) p.px(x, y, rampAt(A.ground, 1 - (y - top) / 10, x, y));
      // Tufts of dry grass along the top.
      if (hash(8, x) < 0.35) p.rect(x, top - 1 - Math.floor(hash(9, x) * 3), 1, 2, A.ground[3]);
    }
  },
  frame(p, f) {
    // Clouds drifting slowly across the upper sky.
    const clouds = [
      [20, 24, 80, 1],
      [140, 14, 60, 2],
      [250, 30, 96, 3],
      [380, 18, 70, 4],
    ] as const;
    for (const [x0, y, w, seed] of clouds) {
      const x = ((x0 + f * 0.12 * (1 + seed * 0.1)) % (AW + 140)) - 100;
      cloud(p, x, y, w, A.cloud, seed);
    }
    // Ripples: light streaks on the water, sliding sideways.
    for (let i = 0; i < 20; i++) {
      const y = SHORE + 3 + Math.floor(hash(1, i) * (AH - SHORE - 5));
      const len = 4 + Math.floor(hash(2, i) * 10);
      const x = (hash(3, i) * AW + f * (0.3 + hash(4, i) * 0.4) * (i % 2 ? 1 : -1) + AW * 4) % AW;
      const on = (f + i * 5) % 40 < 30;
      if (on) p.rect(x, y, len, 1, i % 4 ? A.water[3] : A.water[4]);
    }
    // The telephone pole, with its crossarms and insulators.
    const top = 4;
    for (let y = top; y < 104; y++) for (let x = POLE - 2; x <= POLE + 2; x++) p.px(x, y, rampAt(A.pole, 0.95 - (x - (POLE - 2)) / 5 - y / 420, x, y));
    for (const [ay, half] of [
      [14, 18],
      [24, 13],
    ] as const) {
      for (let x = POLE - half; x <= POLE + half; x++) {
        p.px(x, ay, rampAt(A.pole, 0.8, x, ay));
        p.px(x, ay + 1, rampAt(A.pole, 0.35, x, ay + 1));
      }
      for (let k = -half + 2; k <= half - 2; k += 6) {
        p.rect(POLE + k, ay - 2, 2, 2, A.pole[4]);
        p.px(POLE + k, ay - 3, A.pole[3]);
      }
    }
    p.rect(POLE - 4, 40, 9, 6, A.pole[1]);
    p.rect(POLE - 3, 41, 7, 4, A.pole[2]);
    p.rect(POLE - 3, 41, 2, 1, A.pole[4]);
    // Wires sweeping in from the left, and on to the right edge.
    const wires = [
      [60, 2, POLE - 16, 12, 10],
      [0, 10, POLE - 10, 12, 14],
      [0, 24, POLE - 4, 22, 12],
      [POLE + 4, 12, AW, 8, 4],
      [POLE + 10, 22, AW, 30, 5],
    ] as const;
    for (const [x0, y0, x1, y1, sag] of wires) wire(p, x0, y0, x1, y1, sag, A.wire);
    // A bird on the wire, bobbing, now and then turning its head.
    const bx = 276;
    const by = wireY(bx, 0, 10, POLE - 10, 12, 14);
    const bob = Math.floor(f / 7) % 6 === 0 ? 1 : 0;
    const look = Math.floor(f / 23) % 3 === 1 ? -1 : 1;
    p.rect(bx - 2, by - 5 + bob, 5, 4, A.bird);
    p.rect(bx - 1, by - 6 + bob, 3, 1, A.bird);
    p.rect(bx + look * 2, by - 8 + bob, 3, 3, A.bird);
    p.px(bx + look * 2 + (look > 0 ? 3 : -1), by - 7 + bob, "#e8a25c");
    p.px(bx + look * 2 + (look > 0 ? 1 : 1), by - 7 + bob, "#f7e0c8");
    p.rect(bx - 4 * look, by - 3 + bob, 2, 1, A.bird);
    p.px(bx - 1, by - 1, A.bird);
    p.px(bx + 1, by - 1, A.bird);
    // A branch reaching in from the top left, swaying a little.
    const sway = Math.sin(f * 0.07) * 1.2;
    const limb = (x0: number, y0: number, x1: number, y1: number, w: number) => {
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const x = x0 + (x1 - x0) * t + sway * t * t;
        const y = y0 + (y1 - y0) * t + sway * t * t * 0.5;
        const ww = Math.max(1, Math.round(w * (1 - t * 0.6)));
        for (let k = 0; k < ww; k++) p.px(x, y + k, rampAt(A.bark, 0.85 - k / ww, Math.round(x), Math.round(y + k)));
      }
    };
    limb(-4, 2, 46, 18, 4);
    limb(20, 10, 38, 0, 2);
    limb(34, 15, 58, 30, 2);
    limb(44, 17, 70, 14, 2);
    const leaves = [
      [40, 0, 6],
      [50, 13, 7],
      [62, 26, 6],
      [70, 12, 6],
      [26, 7, 5],
      [58, 33, 4],
    ] as const;
    leaves.forEach(([x, y, r], i) => blob(p, x + sway * 0.9, y + sway * 0.4, r, r * 0.8, A.leaf, i % 2 ? 0.05 : -0.05));
    // Leaves falling, tumbling as they go.
    for (let i = 0; i < 12; i++) {
      const sp = 0.25 + hash(5, i) * 0.25;
      const span = AH + 20;
      const y = ((hash(6, i) * span + f * sp) % span) - 10;
      const x = (hash(7, i) * AW + f * 0.35 + Math.sin(f * 0.1 + i) * 6) % AW;
      const flip = Math.floor(f / 4 + i) % 2;
      const c = A.leaf[1 + (i % 3)];
      p.px(x, y, c);
      p.px(x + (flip ? 1 : -1), y + 1, c);
      if (i % 2) p.px(x + 1, y, A.leaf[4]);
    }
  },
};
