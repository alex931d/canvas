import { hash, type Painter, rng, type Scene } from "./engine";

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

// ------------------------------------------------------------------ hero: a snowy street at night

const N = {
  sky: [
    "#121828",
    "#151c30",
    "#182138",
    "#1c2741",
    "#202d4a",
    "#253454",
    "#2a3b5e",
  ],
  star: "#c9d2ea",
  starDim: "#6f7b9c",
  moon: "#efe4c6",
  moonShade: "#d6c8a2",
  far: "#1a2340",
  farLit: "#a9844a",
  wallA: "#2b2635",
  wallB: "#342d3f",
  wallC: "#3c3449",
  trim: "#211d29",
  roof: "#c7d1e5",
  roofShade: "#8f9bb7",
  dark: "#1a1722",
  lit: "#f2c46b",
  litDeep: "#d79a4c",
  glow: "#4a3f45",
  snow: "#b9c5dc",
  snowShade: "#8592ad",
  road: "#262e43",
  roadLine: "#3a4560",
  post: "#0f121c",
  lamp: "#fff0c2",
  flake: "#eef3fb",
  flakeFar: "#8e9ab6",
  smoke: "#5a6482",
  cat: "#0d0c12",
  person: "#5b3f2f",
};

type Win = {
  x: number;
  y: number;
  w: number;
  h: number;
  id: number;
  always?: boolean;
  desk?: boolean;
};
const streetWindows: Win[] = [];

function block(
  p: Painter,
  x: number,
  top: number,
  w: number,
  wall: string,
  floors: number,
  cols: number,
  ground: number,
  idBase: number,
) {
  p.rect(x, top, w, ground - top, wall);
  // A snow-capped flat roof with a little cornice.
  p.rect(x - 1, top - 2, w + 2, 2, N.roof);
  p.rect(x - 1, top, w + 2, 1, N.trim);
  p.dither(x, top + 1, w, 1, N.roofShade);
  const fh = Math.floor((ground - top - 4) / floors);
  for (let fl = 0; fl < floors; fl++) {
    for (let c = 0; c < cols; c++) {
      const wx = x + 3 + Math.round((c * (w - 6)) / cols) + 1;
      const wy = top + 4 + fl * fh;
      const win = {
        x: wx,
        y: wy,
        w: 4,
        h: Math.min(6, fh - 3),
        id: idBase + fl * 10 + c,
      };
      p.rect(win.x - 1, win.y - 1, win.w + 2, win.h + 2, N.trim);
      p.rect(win.x, win.y, win.w, win.h, N.dark);
      // Snow on each sill.
      p.rect(win.x - 1, win.y + win.h, win.w + 2, 1, N.roofShade);
      streetWindows.push(win);
    }
  }
}

function gable(
  p: Painter,
  x: number,
  peak: number,
  w: number,
  wall: string,
  ground: number,
  id: number,
) {
  const eave = peak + Math.ceil(w / 2) - 2;
  p.rect(x, eave, w, ground - eave, wall);
  // A snowy pitched roof.
  for (let i = 0; i <= w / 2 + 1; i++) {
    const y = peak + i;
    p.rect(
      x + w / 2 - i - 1,
      y,
      (i + 1) * 2,
      1,
      i < 2 ? N.roof : (i + y) % 3 === 0 ? N.roofShade : N.roof,
    );
  }
  p.rect(x - 2, eave + 1, w + 4, 1, N.roofShade);
  // A door and two windows.
  p.rect(x + w / 2 - 2, ground - 8, 5, 8, N.trim);
  const wins = [
    { x: x + 3, y: eave + 4, w: 4, h: 5, id },
    { x: x + w - 7, y: eave + 4, w: 4, h: 5, id: id + 1 },
  ];
  for (const win of wins) {
    p.rect(win.x - 1, win.y - 1, win.w + 2, win.h + 2, N.trim);
    p.rect(win.x, win.y, win.w, win.h, N.dark);
    p.rect(win.x - 1, win.y + win.h, win.w + 2, 1, N.roofShade);
    streetWindows.push(win);
  }
}

export const STREET: Scene = {
  w: 320,
  h: 100,
  fps: 10,
  still(p) {
    streetWindows.length = 0;
    const ground = 84;
    p.sky(N.sky, 0, ground);
    // The moon, with a soft halo.
    p.halo(259, 16, 7, 14, "#2c3858");
    p.disc(259, 16, 6, N.moon);
    p.px(256, 14, N.moonShade);
    p.px(261, 19, N.moonShade);
    p.px(262, 13, N.moonShade);
    // The far city: blocks of different heights, a few windows still lit.
    const r = rng(7);
    let x = 0;
    while (x < p.w) {
      const bw = 6 + Math.floor(r() * 12);
      const bh = 50 + Math.floor(r() * 16);
      p.rect(x, bh, bw, ground - bh, N.far);
      for (let k = 0; k < 3; k++)
        if (r() < 0.6)
          p.px(
            x + 1 + Math.floor(r() * (bw - 2)),
            bh + 2 + Math.floor(r() * 14),
            N.farLit,
          );
      x += bw;
    }
    // The street, left to right.
    block(p, 6, 38, 50, N.wallA, 4, 4, ground, 100);
    gable(p, 62, 44, 34, N.wallC, ground, 200);
    block(p, 104, 26, 62, N.wallB, 5, 4, ground, 300);
    gable(p, 204, 46, 34, N.wallA, ground, 400);
    block(p, 246, 34, 68, N.wallC, 4, 5, ground, 500);
    // A shop on the tall block's ground floor: a wide warm window and an awning.
    p.rect(110, ground - 11, 50, 11, N.trim);
    p.rect(112, ground - 9, 30, 8, "#e9b765");
    p.dither(112, ground - 9, 30, 3, "#f3cf84");
    for (let i = 114; i < 142; i += 6) p.rect(i, ground - 5, 3, 4, "#c58d4a");
    p.rect(146, ground - 9, 6, 9, "#4a3a31");
    for (let i = 0; i < 52; i++)
      p.rect(
        109 + i,
        ground - 14 + (i % 2),
        1,
        2,
        i % 8 < 4 ? "#7a3f3a" : "#c7d1e5",
      );
    p.rect(109, ground - 15, 52, 1, N.roof);
    p.dither(110, ground, 34, 2, "#e8d29e");
    // A snowy pine between the first block and the house.
    for (let i = 0; i < 16; i++) {
      const w = 1 + Math.floor(i * 0.8);
      p.rect(
        59 - w,
        52 + i * 1.6,
        w * 2 + 1,
        2,
        i % 4 === 0 ? N.roofShade : "#1d3033",
      );
      if (i % 4 === 0) p.rect(59 - w + 1, 52 + i * 1.6, w * 2 - 1, 1, N.roof);
    }
    p.rect(58, ground - 3, 3, 3, N.trim);
    // A chimney on the last block.
    p.rect(296, 26, 6, 8, N.trim);
    p.rect(295, 25, 8, 2, N.roof);
    // The pavement and road, banked with snow.
    p.rect(0, ground, p.w, 6, N.snow);
    p.dither(0, ground + 4, p.w, 2, N.snowShade);
    p.rect(0, ground + 6, p.w, p.h - ground - 6, N.road);
    for (let i = 4; i < p.w; i += 22) p.rect(i, ground + 11, 9, 1, N.roadLine);
    p.rect(0, p.h - 3, p.w, 3, N.snowShade);
    p.dither(0, p.h - 4, p.w, 1, N.snowShade);
    // The street lamp, between the tall block and the house.
    const lx = 184;
    p.cone(lx + 4, 42, ground, 13, "#2f3753", "#3e4058");
    p.rect(lx, 38, 1, ground - 38, N.post);
    p.rect(lx - 1, ground - 2, 3, 2, N.post);
    p.rect(lx, 38, 5, 1, N.post);
    p.rect(lx + 3, 39, 3, 2, N.post);
    p.rect(lx + 3, 41, 3, 1, N.lamp);
    // A pool of light on the snow.
    p.dither(lx - 10, ground, 30, 2, "#e6d6a8");
    // Overhead wires, sagging between the lamp and the far poles.
    const wire = (
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      sag: number,
    ) => {
      for (let x = x0; x <= x1; x++) {
        const t = (x - x0) / (x1 - x0);
        p.px(x, y0 + (y1 - y0) * t + sag * 4 * t * (1 - t), "#0d1019");
      }
    };
    p.rect(2, 20, 1, 18, N.post);
    p.rect(0, 20, 5, 1, N.post);
    p.rect(316, 14, 1, 20, N.post);
    p.rect(314, 14, 5, 1, N.post);
    wire(2, 20, lx, 38, 6);
    wire(4, 20, lx, 39, 9);
    wire(lx, 38, 316, 14, 8);
    wire(lx, 39, 318, 14, 11);
  },
  frame(p, f) {
    const ground = 84;
    stars(p, f, 3, 70, 34, N.star, N.starDim);
    // Windows: most stay put, a few go on and off as the evening goes on.
    for (const w of streetWindows) {
      const slot = Math.floor((f + w.id * 7) / 90);
      const on = w.id === 312 || hash(w.id, slot) < 0.42;
      if (!on) continue;
      p.rect(w.x, w.y, w.w, w.h, N.lit);
      p.rect(w.x, w.y + w.h - 1, w.w, 1, N.litDeep);
      if (hash(w.id, 9) < 0.5) p.rect(w.x + 1, w.y, 1, w.h - 1, N.litDeep); // a curtain
    }
    // The study window: someone at a desk lamp, head bent over a book.
    const sw = streetWindows.find((w) => w.id === 312);
    if (sw) {
      const nod = Math.floor(f / 14) % 5 === 0 ? 1 : 0;
      p.px(sw.x + 1, sw.y + 2 + nod, N.person);
      p.rect(sw.x + 1, sw.y + 3 + nod, 2, sw.h - 3 - nod, N.person);
      p.px(sw.x + 3, sw.y + 1, "#fff6d8");
    }
    // Chimney smoke, drifting up and to the right.
    for (let i = 0; i < 9; i++) {
      const life = (f * 0.25 + i * 4) % 36;
      const sx = 299 + life * 0.45 + Math.sin((f + i * 9) * 0.1) * 1.2;
      const sy = 24 - life * 0.6;
      if (sy > 2) p.px(sx, sy, life > 24 ? "#343c57" : N.smoke);
    }
    // A cat under the lamp, tail swishing.
    const cx = 196;
    const cy = ground - 1;
    p.rect(cx, cy - 4, 4, 4, N.cat);
    p.rect(cx + 3, cy - 6, 3, 3, N.cat);
    p.px(cx + 3, cy - 7, N.cat);
    p.px(cx + 5, cy - 7, N.cat);
    const t = Math.floor(f / 5) % 4;
    const tail = [
      [-1, -1, -2, -2, -3, -3],
      [-1, -1, -2, -1, -3, -2],
      [-1, 0, -2, 0, -3, -1],
      [-1, -1, -2, -1, -3, -2],
    ][t];
    for (let i = 0; i < tail.length; i += 2)
      p.px(cx + tail[i], cy + tail[i + 1], N.cat);
    // Snow, brighter where it falls through the lamp's light.
    snow(p, f, {
      count: 260,
      seed: 11,
      near: N.flake,
      far: N.flakeFar,
      top: 0,
      bottom: p.h,
      inside: (x, y) =>
        y > 42 && y < ground && Math.abs(x - 188) < 1 + ((y - 42) / 42) * 13,
      bright: "#fff7dc",
    });
  },
};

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
