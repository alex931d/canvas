/*
 * The shapes a rectangle element can take besides a box: each as an SVG
 * path filling its box (x, y, w, h), so the same path draws crisp
 * (Path2D) or sketchy (rough.js), and point tests use it too.
 */

export const SHAPE_KINDS = [
  "triangle",
  "right-triangle",
  "diamond",
  "pentagon",
  "hexagon",
  "octagon",
  "star",
  "parallelogram",
  "trapezoid",
  "rounded",
  "cylinder",
  "cube",
  "cloud",
  "heart",
  "speech",
  "arrow-right",
  "arrow-left",
  "double-arrow",
  "cross",
  "chevron",
] as const;
export type ShapeKind = (typeof SHAPE_KINDS)[number];

export const SHAPE_LABELS: Record<ShapeKind, string> = {
  triangle: "Triangle",
  "right-triangle": "Right triangle",
  diamond: "Diamond",
  pentagon: "Pentagon",
  hexagon: "Hexagon",
  octagon: "Octagon",
  star: "Star",
  parallelogram: "Parallelogram",
  trapezoid: "Trapezoid",
  rounded: "Rounded box",
  cylinder: "Cylinder",
  cube: "Cube",
  cloud: "Cloud",
  heart: "Heart",
  speech: "Speech bubble",
  "arrow-right": "Arrow right",
  "arrow-left": "Arrow left",
  "double-arrow": "Double arrow",
  cross: "Plus",
  chevron: "Chevron",
};

const f = (n: number) => String(Math.round(n * 100) / 100);

/** A closed polygon through points given as fractions of the box. */
function poly(x: number, y: number, w: number, h: number, pts: [number, number][]) {
  return `M${pts.map(([u, v]) => `${f(x + u * w)} ${f(y + v * h)}`).join(" L")} Z`;
}

function regular(x: number, y: number, w: number, h: number, n: number, turn = -Math.PI / 2) {
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = turn + (2 * Math.PI * i) / n;
    pts.push([0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)]);
  }
  return poly(x, y, w, h, pts);
}

/** The outline of a shape filling the box, as SVG path data (x, y is the top-left; w, h positive). */
export function shapePath(kind: ShapeKind, x: number, y: number, w: number, h: number): string {
  const P = (pts: [number, number][]) => poly(x, y, w, h, pts);
  switch (kind) {
    case "triangle":
      return P([
        [0.5, 0],
        [1, 1],
        [0, 1],
      ]);
    case "right-triangle":
      return P([
        [0, 0],
        [1, 1],
        [0, 1],
      ]);
    case "diamond":
      return P([
        [0.5, 0],
        [1, 0.5],
        [0.5, 1],
        [0, 0.5],
      ]);
    case "pentagon":
      return regular(x, y, w, h, 5);
    case "hexagon":
      return P([
        [0.25, 0],
        [0.75, 0],
        [1, 0.5],
        [0.75, 1],
        [0.25, 1],
        [0, 0.5],
      ]);
    case "octagon":
      return regular(x, y, w, h, 8, -Math.PI / 2 + Math.PI / 8);
    case "star": {
      const pts: [number, number][] = [];
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (Math.PI * i) / 5;
        const r = i % 2 ? 0.2 : 0.5;
        pts.push([0.5 + r * Math.cos(a), 0.53 + r * Math.sin(a) * 1.05]);
      }
      return P(pts);
    }
    case "parallelogram":
      return P([
        [0.22, 0],
        [1, 0],
        [0.78, 1],
        [0, 1],
      ]);
    case "trapezoid":
      return P([
        [0.2, 0],
        [0.8, 0],
        [1, 1],
        [0, 1],
      ]);
    case "rounded": {
      const r = Math.min(w, h) * 0.18;
      return `M${f(x + r)} ${f(y)} H${f(x + w - r)} Q${f(x + w)} ${f(y)} ${f(x + w)} ${f(y + r)} V${f(y + h - r)} Q${f(x + w)} ${f(y + h)} ${f(x + w - r)} ${f(y + h)} H${f(x + r)} Q${f(x)} ${f(y + h)} ${f(x)} ${f(y + h - r)} V${f(y + r)} Q${f(x)} ${f(y)} ${f(x + r)} ${f(y)} Z`;
    }
    case "cylinder": {
      const e = Math.min(h * 0.15, w * 0.25);
      // Body, then the top's front rim.
      return `M${f(x)} ${f(y + e)} C${f(x)} ${f(y - e / 3)} ${f(x + w)} ${f(y - e / 3)} ${f(x + w)} ${f(y + e)} V${f(y + h - e)} C${f(x + w)} ${f(y + h + e / 3)} ${f(x)} ${f(y + h + e / 3)} ${f(x)} ${f(y + h - e)} Z M${f(x)} ${f(y + e)} C${f(x)} ${f(y + e * 2.33)} ${f(x + w)} ${f(y + e * 2.33)} ${f(x + w)} ${f(y + e)}`;
    }
    case "cube": {
      const d = Math.min(w, h) * 0.25;
      return `M${f(x)} ${f(y + d)} L${f(x + d)} ${f(y)} H${f(x + w)} V${f(y + h - d)} L${f(x + w - d)} ${f(y + h)} H${f(x)} Z M${f(x)} ${f(y + d)} H${f(x + w - d)} V${f(y + h)} M${f(x + w - d)} ${f(y + d)} L${f(x + w)} ${f(y)}`;
    }
    case "cloud": {
      // Bumps round an oval: an outward arc between each pair of points on it.
      const n = 9;
      const pts = Array.from({ length: n }, (_, i) => {
        const t = -Math.PI / 2 + (2 * Math.PI * i) / n;
        return { x: x + w / 2 + (w / 2) * 0.78 * Math.cos(t), y: y + h / 2 + (h / 2) * 0.7 * Math.sin(t) };
      });
      let d = `M${f(pts[0].x)} ${f(pts[0].y)}`;
      for (let i = 0; i < n; i++) {
        const q = pts[(i + 1) % n];
        const p = pts[i];
        const r = (Math.hypot(q.x - p.x, q.y - p.y) / 2) * 1.08;
        d += ` A${f(r)} ${f(r)} 0 0 1 ${f(q.x)} ${f(q.y)}`;
      }
      return `${d} Z`;
    }
    case "heart":
      return `M${f(x + w / 2)} ${f(y + h)} C${f(x - w * 0.05)} ${f(y + h * 0.62)} ${f(x - w * 0.02)} ${f(y + h * 0.05)} ${f(x + w * 0.27)} ${f(y + h * 0.03)} C${f(x + w * 0.4)} ${f(y + h * 0.02)} ${f(x + w * 0.48)} ${f(y + h * 0.12)} ${f(x + w / 2)} ${f(y + h * 0.22)} C${f(x + w * 0.52)} ${f(y + h * 0.12)} ${f(x + w * 0.6)} ${f(y + h * 0.02)} ${f(x + w * 0.73)} ${f(y + h * 0.03)} C${f(x + w * 1.02)} ${f(y + h * 0.05)} ${f(x + w * 1.05)} ${f(y + h * 0.62)} ${f(x + w / 2)} ${f(y + h)} Z`;
    case "speech": {
      const r = Math.min(w, h) * 0.14;
      const b = y + h * 0.78;
      return `M${f(x + r)} ${f(y)} H${f(x + w - r)} Q${f(x + w)} ${f(y)} ${f(x + w)} ${f(y + r)} V${f(b - r)} Q${f(x + w)} ${f(b)} ${f(x + w - r)} ${f(b)} H${f(x + w * 0.42)} L${f(x + w * 0.2)} ${f(y + h)} L${f(x + w * 0.26)} ${f(b)} H${f(x + r)} Q${f(x)} ${f(b)} ${f(x)} ${f(b - r)} V${f(y + r)} Q${f(x)} ${f(y)} ${f(x + r)} ${f(y)} Z`;
    }
    case "arrow-right":
      return P([
        [0, 0.3],
        [0.6, 0.3],
        [0.6, 0],
        [1, 0.5],
        [0.6, 1],
        [0.6, 0.7],
        [0, 0.7],
      ]);
    case "arrow-left":
      return P([
        [1, 0.3],
        [0.4, 0.3],
        [0.4, 0],
        [0, 0.5],
        [0.4, 1],
        [0.4, 0.7],
        [1, 0.7],
      ]);
    case "double-arrow":
      return P([
        [0, 0.5],
        [0.25, 0],
        [0.25, 0.3],
        [0.75, 0.3],
        [0.75, 0],
        [1, 0.5],
        [0.75, 1],
        [0.75, 0.7],
        [0.25, 0.7],
        [0.25, 1],
      ]);
    case "cross":
      return P([
        [0.35, 0],
        [0.65, 0],
        [0.65, 0.35],
        [1, 0.35],
        [1, 0.65],
        [0.65, 0.65],
        [0.65, 1],
        [0.35, 1],
        [0.35, 0.65],
        [0, 0.65],
        [0, 0.35],
        [0.35, 0.35],
      ]);
    case "chevron":
      return P([
        [0, 0],
        [0.7, 0],
        [1, 0.5],
        [0.7, 1],
        [0, 1],
        [0.3, 0.5],
      ]);
  }
}

/** Shapes whose path has open strokes after the outline (they're drawn as lines, not filled). */
export const HAS_INNER_LINES = new Set<ShapeKind>(["cylinder", "cube"]);
