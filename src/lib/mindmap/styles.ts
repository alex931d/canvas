/*
 * How a mind map looks: its paper, ink, branch colours, lettering and
 * lines. Chosen with { style = "…" } on the map; the default is classic.
 */

export const MAP_STYLES = ["classic", "sketch", "chalk", "blueprint", "pastel", "mono", "neon"] as const;
export type MapStyleName = (typeof MAP_STYLES)[number];

export type MapStyle = {
  name: MapStyleName;
  label: string;
  /** The sheet, and the dots on it in the editor. */
  paper: string;
  dots: string;
  /** The sheet's edge on the board. */
  edge: string;
  /** Text, and smaller text (notes). */
  ink: string;
  muted: string;
  /** The centre's fill and its text. */
  centre: string;
  centreInk: string;
  /** Branch colours, in turn. */
  palette: string[];
  /** A Hasse diagram's lines and elements. */
  hasse: string;
  /** Lettering: the family, and how much bigger than the usual sizes (a hand font runs small). */
  font: string;
  scale: number;
  /** How much of a branch colour a node's fill takes (the rest is paper). */
  fill: number;
  /** Lines drawn twice, a little off, as if by hand. */
  rough: boolean;
  /** Lines and outlines glow. */
  glow: boolean;
  /** A grid on the paper (blueprint). */
  grid: string | null;
  /** Dark paper: colours named in the code are lightened to show on it. */
  dark: boolean;
};

const SANS = '"Public Sans Variable", ui-sans-serif, system-ui, sans-serif';
const HAND = 'Caveat, "Comic Sans MS", cursive';
const MONO = '"JetBrains Mono Variable", ui-monospace, Menlo, monospace';
const SERIF = '"EB Garamond Variable", "Iowan Old Style", Georgia, serif';

const base = {
  font: SANS,
  scale: 1,
  fill: 0.16,
  rough: false,
  glow: false,
  grid: null,
  dark: false,
  hasse: "#4d4b52",
};

export const STYLES: Record<MapStyleName, MapStyle> = {
  classic: {
    ...base,
    name: "classic",
    label: "Classic",
    paper: "#fbfaf7",
    dots: "#ddd8cf",
    edge: "#e4e1da",
    ink: "#201f24",
    muted: "#5d5c63",
    centre: "#201f24",
    centreInk: "#ffffff",
    palette: ["#3f6fc4", "#c94736", "#277c78", "#d27a2c", "#7c5cc4", "#c4508a", "#2a9d9a", "#b8962e"],
  },
  sketch: {
    ...base,
    name: "sketch",
    label: "Sketch",
    paper: "#fffdf6",
    dots: "#e6dfcc",
    edge: "#e6dfcc",
    ink: "#2b2a33",
    muted: "#5f5d66",
    centre: "#2b2a33",
    centreInk: "#fffdf6",
    palette: ["#2f63c4", "#d1452f", "#1f8a6e", "#e0892b", "#7a52cc", "#c9478c", "#2a9d9a", "#b48c22"],
    font: HAND,
    scale: 1.3,
    fill: 0.12,
    rough: true,
  },
  chalk: {
    ...base,
    name: "chalk",
    label: "Chalkboard",
    paper: "#24382f",
    dots: "#2f473c",
    edge: "#1a2a23",
    ink: "#f3f1e8",
    muted: "#c9cfc3",
    centre: "#f3f1e8",
    centreInk: "#24382f",
    palette: ["#9fd0f5", "#f4a6a6", "#a8e0c8", "#f7cf8a", "#d4bdf5", "#f5b8d8", "#c7e59a", "#f3e7a0"],
    hasse: "#f3f1e8",
    font: HAND,
    scale: 1.3,
    fill: 0.12,
    rough: true,
    dark: true,
  },
  blueprint: {
    ...base,
    name: "blueprint",
    label: "Blueprint",
    paper: "#1f4f8a",
    dots: "#2c5f9e",
    edge: "#173d6b",
    ink: "#f4f8ff",
    muted: "#c3d6ef",
    centre: "#f4f8ff",
    centreInk: "#1f4f8a",
    palette: ["#ffffff", "#bfe0ff", "#ffe9a8", "#c9f2e3", "#ffd0c9", "#e3d7ff", "#d9f0ff", "#fff3cf"],
    hasse: "#f4f8ff",
    font: MONO,
    scale: 0.92,
    fill: 0.1,
    grid: "rgba(255,255,255,0.09)",
    dark: true,
  },
  pastel: {
    ...base,
    name: "pastel",
    label: "Pastel",
    paper: "#fff8f4",
    dots: "#f1e2da",
    edge: "#f1e2da",
    ink: "#3a3540",
    muted: "#6e6874",
    centre: "#e38b7d",
    centreInk: "#ffffff",
    palette: ["#7aa7e0", "#e38b7d", "#6fbfb0", "#e8a95c", "#a68be0", "#e08ab4", "#82c7d6", "#d1b85a"],
    fill: 0.32,
  },
  mono: {
    ...base,
    name: "mono",
    label: "Ink",
    paper: "#ffffff",
    dots: "#e8e8e8",
    edge: "#dddddd",
    ink: "#111111",
    muted: "#555555",
    centre: "#111111",
    centreInk: "#ffffff",
    palette: ["#1f1f1f", "#3d3d3d", "#2b2b2b", "#4a4a4a"],
    hasse: "#111111",
    font: SERIF,
    scale: 1.12,
    fill: 0.04,
  },
  neon: {
    ...base,
    name: "neon",
    label: "Neon",
    paper: "#0e1018",
    dots: "#1b1f2c",
    edge: "#05060a",
    ink: "#f2f4ff",
    muted: "#a9afc6",
    centre: "#f2f4ff",
    centreInk: "#0e1018",
    palette: ["#4cc9f0", "#f72585", "#7cff6b", "#ffd60a", "#b388ff", "#ff8f40", "#2ee6d6", "#ff6bd6"],
    hasse: "#f2f4ff",
    fill: 0.14,
    glow: true,
    dark: true,
  },
};

export const styleOf = (name: string | null | undefined): MapStyle => STYLES[(name ?? "classic") as MapStyleName] ?? STYLES.classic;

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const toHex = (rgb: number[]) => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;

/** `a` mixed with `b`: t of a, the rest b. */
export function mix(a: string, b: string, t: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) return a;
  const x = hex(a);
  const y = hex(b);
  return toHex(x.map((v, i) => v * t + y[i] * (1 - t)));
}

/** A colour named in the code, made to show on this style's paper. */
export function onPaper(style: MapStyle, color: string): string {
  return style.dark ? mix(color, "#ffffff", 0.6) : color;
}
