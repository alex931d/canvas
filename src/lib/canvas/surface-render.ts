import { fmtNum } from "@/lib/math/calculus";
import type { GraphElement } from "./schema";

/*
 * 3D surfaces z = f(x, y) for graph elements: a grid of patches over the
 * x and y window, shaded by height and by the light, drawn back to front
 * inside a box with its axes. The view turns (yaw, round the z axis) and
 * tilts (pitch, above the floor); the editor changes both, by dragging.
 */

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type SurfaceFn = { f: (x: number, y: number) => number; color: string; label: string };

/** A tick value in a few characters. */
const short = (v: number) => (Math.abs(v) < 1e-9 ? "0" : Math.abs(v) < 0.01 ? v.toExponential(1).replace("-", "−") : fmtNum(Number(v.toPrecision(3))));

export const DEFAULT_VIEW = { yaw: -35, pitch: 28 };

type Mesh = { n: number; z: Float64Array[]; zMin: number; zMax: number };

const meshCache = new WeakMap<GraphElement, Mesh>();

function sampleMesh(el: GraphElement, fns: SurfaceFn[], n: number): Mesh {
  const hit = meshCache.get(el);
  if (hit && hit.n === n) return hit;
  const z = fns.map((s) => {
    const out = new Float64Array((n + 1) * (n + 1));
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const x = el.xMin + ((el.xMax - el.xMin) * i) / n;
        const y = el.yMin + ((el.yMax - el.yMin) * j) / n;
        out[j * (n + 1) + i] = s.f(x, y);
      }
    return out;
  });
  // The z window: what most of the surface spans (a pole doesn't flatten the rest).
  const all = z.flatMap((a) => Array.from(a).filter(Number.isFinite)).sort((a, b) => a - b);
  let zMin = all.length ? all[Math.floor(all.length * 0.01)] : -1;
  let zMax = all.length ? all[Math.ceil(all.length * 0.99) - 1] : 1;
  if (!(zMax - zMin > 1e-9)) {
    zMin -= 1;
    zMax += 1;
  }
  const mesh = { n, z, zMin, zMax };
  meshCache.set(el, mesh);
  return mesh;
}

function mix(hex: string, t: number, to: number) {
  const v = parseInt(hex.slice(1), 16);
  const ch = (s: number) => Math.round(((v >> s) & 255) * (1 - t) + to * t);
  return [ch(16), ch(8), ch(0)];
}

export function drawSurface(ctx: Ctx, el: GraphElement, fns: SurfaceFn[], font: number, plot: { x: number; y: number; w: number; h: number }) {
  const view = el.view ?? DEFAULT_VIEW;
  const n = Math.max(12, Math.min(40, Math.round(Math.min(plot.w, plot.h) / 12)));
  const mesh = sampleMesh(el, fns, n);
  const yaw = (view.yaw * Math.PI) / 180;
  const pitch = (view.pitch * Math.PI) / 180;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  // Unit box: x, y in [−1, 1], z in [−0.7, 0.7].
  const ZH = 0.7;
  const rot = (X: number, Y: number, Z: number) => {
    const x1 = X * cy - Y * sy;
    const y1 = X * sy + Y * cy;
    // Tilt: the floor leans back by the pitch.
    return { x: x1, y: -y1 * sp + Z * cp, depth: y1 * cp + Z * sp };
  };
  // Big enough to fill the panel, small enough that the box and its labels fit at any angle.
  const legend = font * 2.2;
  const boxW = 2 * Math.SQRT2 * 1.18;
  const boxH = 2 * Math.SQRT2 * 1.18 * sp + 2 * ZH * cp;
  const scale = Math.min((plot.w - font * 4) / boxW, (plot.h - legend - font * 2.4) / boxH);
  const cx = plot.x + plot.w / 2;
  const cyS = plot.y + legend + (plot.h - legend) / 2;
  const proj = (X: number, Y: number, Z: number) => {
    const r = rot(X, Y, Z);
    return { x: cx + r.x * scale, y: cyS - r.y * scale, depth: r.depth };
  };
  const nx = (i: number) => -1 + (2 * i) / n;
  const nz = (v: number) => -ZH + ((Math.max(mesh.zMin, Math.min(mesh.zMax, v)) - mesh.zMin) / (mesh.zMax - mesh.zMin)) * 2 * ZH;

  // The box: its floor, and its three back walls' edges.
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  ctx.lineWidth = Math.max(0.6, font / 14);
  ctx.strokeStyle = "#d6d1cc";
  ctx.fillStyle = "#f6f4f0";
  ctx.beginPath();
  corners.forEach(([a, b], k) => {
    const p = proj(a, b, -ZH);
    if (k) ctx.lineTo(p.x, p.y);
    else ctx.moveTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (el.grid) {
    ctx.strokeStyle = "#e6e1db";
    ctx.beginPath();
    for (let k = 1; k < 4; k++) {
      const t = -1 + k / 2;
      const a = proj(t, -1, -ZH);
      const b = proj(t, 1, -ZH);
      const c = proj(-1, t, -ZH);
      const d = proj(1, t, -ZH);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
    }
    ctx.stroke();
  }
  // Vertical edges at the corners behind (bigger depth is nearer the eye).
  const nearest = Math.max(...corners.map(([a, b]) => rot(a, b, 0).depth));
  const backs = corners.filter(([a, b]) => rot(a, b, 0).depth < nearest - 1e-6);
  ctx.strokeStyle = "#d6d1cc";
  ctx.beginPath();
  for (const [a, b] of backs) {
    const p = proj(a, b, -ZH);
    const q = proj(a, b, ZH);
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
  }
  ctx.stroke();

  // Patches, back to front.
  type Patch = { pts: { x: number; y: number }[]; depth: number; fill: string; edge: string };
  const patches: Patch[] = [];
  const light = { x: -0.4, y: -0.5, z: 0.77 };
  fns.forEach((s, fi) => {
    const zz = mesh.z[fi];
    const at = (i: number, j: number) => zz[j * (n + 1) + i];
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const v = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        if (!v.every(Number.isFinite)) continue;
        // Leave out patches that leave the z window entirely.
        if (v.every((q) => q > mesh.zMax) || v.every((q) => q < mesh.zMin)) continue;
        const P = [
          [nx(i), nx(j), nz(v[0])],
          [nx(i + 1), nx(j), nz(v[1])],
          [nx(i + 1), nx(j + 1), nz(v[2])],
          [nx(i), nx(j + 1), nz(v[3])],
        ];
        const pts = P.map(([a, b, c]) => proj(a, b, c));
        const depth = pts.reduce((t, p) => t + p.depth, 0) / 4;
        // Shade: the normal against the light; height picks the colour's lightness.
        const ux = P[2][0] - P[0][0];
        const uy = P[2][1] - P[0][1];
        const uz = P[2][2] - P[0][2];
        const vx = P[3][0] - P[1][0];
        const vy = P[3][1] - P[1][1];
        const vz = P[3][2] - P[1][2];
        let Nx = uy * vz - uz * vy;
        let Ny = uz * vx - ux * vz;
        let Nz = ux * vy - uy * vx;
        const len = Math.hypot(Nx, Ny, Nz) || 1;
        Nx /= len;
        Ny /= len;
        Nz /= len;
        const lambert = Math.abs(Nx * light.x + Ny * light.y + Nz * light.z);
        const h = (v.reduce((t, q) => t + q, 0) / 4 - mesh.zMin) / (mesh.zMax - mesh.zMin);
        const hc = Math.max(0, Math.min(1, h));
        // Low is the line's colour darkened, high is it lightened.
        const base = hc < 0.5 ? mix(s.color, (0.5 - hc) * 0.9, 20) : mix(s.color, (hc - 0.5) * 1.1, 255);
        const k = 0.55 + 0.45 * lambert;
        const fill = `rgb(${Math.round(base[0] * k)},${Math.round(base[1] * k)},${Math.round(base[2] * k)})`;
        patches.push({ pts, depth, fill, edge: `rgba(32,31,36,${n > 30 ? 0.12 : 0.2})` });
      }
  });
  patches.sort((a, b) => a.depth - b.depth);
  ctx.lineWidth = Math.max(0.4, font / 30);
  ctx.lineJoin = "round";
  for (const p of patches) {
    ctx.beginPath();
    ctx.moveTo(p.pts[0].x, p.pts[0].y);
    for (let k = 1; k < 4; k++) ctx.lineTo(p.pts[k].x, p.pts[k].y);
    ctx.closePath();
    ctx.fillStyle = p.fill;
    ctx.fill();
    ctx.strokeStyle = p.edge;
    ctx.stroke();
  }

  // Axes labels at the front edges of the floor, and z up the nearest back corner.
  ctx.fillStyle = "#4d4b52";
  ctx.font = `${font * 0.78}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const label = (text: string, X: number, Y: number, Z: number) => {
    const p = proj(X, Y, Z);
    ctx.fillText(text, p.x, p.y);
  };
  const out = 1.22;
  const front = (a: number, b: number) => rot(a, b, 0).depth;
  const xSide = front(0, -1) > front(0, 1) ? -1 : 1;
  const ySide = front(-1, 0) > front(1, 0) ? -1 : 1;
  label("x", 0, xSide * out, -ZH);
  label(short(el.xMin), -1, xSide * out, -ZH);
  label(short(el.xMax), 1, xSide * out, -ZH);
  label("y", ySide * out, 0, -ZH);
  label(short(el.yMin), ySide * out, -1, -ZH);
  label(short(el.yMax), ySide * out, 1, -ZH);
  // z up the corner furthest left on screen, just outside it.
  const zc = corners.reduce((best, c) => (proj(c[0], c[1], 0).x < proj(best[0], best[1], 0).x ? c : best));
  ctx.textAlign = "right";
  const zLabel = (text: string, Z: number, lift = 0) => {
    const p = proj(zc[0], zc[1], Z);
    ctx.fillText(text, p.x - font * 0.5, p.y - lift);
  };
  zLabel(short(mesh.zMax), ZH);
  zLabel("z", 0);
  // Lifted clear of the floor's own labels at that corner.
  zLabel(short(mesh.zMin), -ZH, font * 1.1);
}
