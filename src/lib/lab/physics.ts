import * as CANNON from "cannon-es";

/*
 * The physics behind the canvas's physics lab: five experiments, each run
 * by the Cannon physics engine (cannon-es) once from its settings into a
 * table of samples (time, positions and the quantities to graph). Playing, scrubbing and graphing then only read the
 * table, so every view of an experiment agrees and nothing drifts.
 *
 * Units are SI (metres, seconds, kilograms), except the orbit, which uses
 * astronomical units, years and solar masses, where GM☉ = 4π² AU³/yr².
 */

import { LAB_SIMS, type LabSim } from "@/lib/canvas/schema";

export type SimId = LabSim;

export type ParamDef = { key: string; label: string; unit: string; min: number; max: number; step: number; value: number };
export type Quantity = { key: string; label: string; unit: string };
export type Readout = { label: string; value: string };

export type SimDef = {
  id: SimId;
  title: string;
  blurb: string;
  params: ParamDef[];
  quantities: Quantity[];
  /** The quantity graphed when the lab is made. */
  graph: string;
  /** Simulated seconds (or years) that pass in one real second at 1× speed. */
  timeScale: number;
  /** The unit of time on graphs and the clock. */
  timeUnit: string;
};

export const GRAVITY_PRESETS = [
  { label: "Moon", g: 1.62 },
  { label: "Mars", g: 3.71 },
  { label: "Earth", g: 9.81 },
  { label: "Jupiter", g: 24.79 },
] as const;

const SIMS: Record<SimId, SimDef> = {
  projectile: {
    id: "projectile",
    title: "Projectile",
    blurb: "Launch a ball and follow its path. Change the speed, angle, gravity and air resistance.",
    params: [
      { key: "speed", label: "Launch speed", unit: "m/s", min: 1, max: 40, step: 0.5, value: 18 },
      { key: "angle", label: "Angle", unit: "°", min: 0, max: 90, step: 1, value: 45 },
      { key: "height", label: "Launch height", unit: "m", min: 0, max: 30, step: 0.5, value: 0 },
      { key: "g", label: "Gravity", unit: "m/s²", min: 1, max: 25, step: 0.01, value: 9.81 },
      { key: "drag", label: "Air resistance", unit: "1/m", min: 0, max: 0.1, step: 0.002, value: 0 },
    ],
    quantities: [
      { key: "y", label: "Height", unit: "m" },
      { key: "x", label: "Distance", unit: "m" },
      { key: "speed", label: "Speed", unit: "m/s" },
      { key: "vx", label: "Horizontal velocity", unit: "m/s" },
      { key: "vy", label: "Vertical velocity", unit: "m/s" },
    ],
    graph: "y",
    timeScale: 1,
    timeUnit: "s",
  },
  pendulum: {
    id: "pendulum",
    title: "Pendulum",
    blurb: "A weight on a string. Watch the swing, its period and where the energy goes.",
    params: [
      { key: "length", label: "String length", unit: "m", min: 0.2, max: 5, step: 0.05, value: 1.5 },
      { key: "angle", label: "Starting angle", unit: "°", min: 2, max: 170, step: 1, value: 30 },
      { key: "mass", label: "Mass", unit: "kg", min: 0.1, max: 5, step: 0.1, value: 1 },
      { key: "g", label: "Gravity", unit: "m/s²", min: 1, max: 25, step: 0.01, value: 9.81 },
      { key: "damping", label: "Damping", unit: "1/s", min: 0, max: 1, step: 0.01, value: 0.05 },
    ],
    quantities: [
      { key: "angle", label: "Angle", unit: "°" },
      { key: "omega", label: "Angular velocity", unit: "rad/s" },
      { key: "ke", label: "Kinetic energy", unit: "J" },
      { key: "pe", label: "Potential energy", unit: "J" },
      { key: "energy", label: "Total energy", unit: "J" },
    ],
    graph: "angle",
    timeScale: 1,
    timeUnit: "s",
  },
  spring: {
    id: "spring",
    title: "Mass on a spring",
    blurb: "Simple harmonic motion: pull the block out and let go. Stiffer springs bounce faster.",
    params: [
      { key: "mass", label: "Mass", unit: "kg", min: 0.1, max: 5, step: 0.1, value: 1 },
      { key: "k", label: "Spring constant", unit: "N/m", min: 1, max: 100, step: 1, value: 20 },
      { key: "amplitude", label: "Pulled out by", unit: "m", min: 0.05, max: 1, step: 0.01, value: 0.4 },
      { key: "damping", label: "Damping", unit: "kg/s", min: 0, max: 5, step: 0.05, value: 0.2 },
    ],
    quantities: [
      { key: "x", label: "Displacement", unit: "m" },
      { key: "v", label: "Velocity", unit: "m/s" },
      { key: "a", label: "Acceleration", unit: "m/s²" },
      { key: "ke", label: "Kinetic energy", unit: "J" },
      { key: "pe", label: "Spring energy", unit: "J" },
      { key: "energy", label: "Total energy", unit: "J" },
    ],
    graph: "x",
    timeScale: 1,
    timeUnit: "s",
  },
  collision: {
    id: "collision",
    title: "Collision",
    blurb: "Two carts on a track. Momentum is always kept; how bouncy the crash is decides the energy.",
    params: [
      { key: "m1", label: "Teal cart mass", unit: "kg", min: 0.2, max: 5, step: 0.1, value: 1 },
      { key: "u1", label: "Teal cart speed", unit: "m/s", min: -5, max: 5, step: 0.1, value: 2 },
      { key: "m2", label: "Orange cart mass", unit: "kg", min: 0.2, max: 5, step: 0.1, value: 2 },
      { key: "u2", label: "Orange cart speed", unit: "m/s", min: -5, max: 5, step: 0.1, value: -0.5 },
      { key: "e", label: "Bounciness (e)", unit: "", min: 0, max: 1, step: 0.05, value: 0.8 },
    ],
    quantities: [
      { key: "v1", label: "Teal velocity", unit: "m/s" },
      { key: "v2", label: "Orange velocity", unit: "m/s" },
      { key: "p", label: "Total momentum", unit: "kg·m/s" },
      { key: "ke", label: "Total kinetic energy", unit: "J" },
      { key: "x1", label: "Teal position", unit: "m" },
      { key: "x2", label: "Orange position", unit: "m" },
    ],
    graph: "v1",
    timeScale: 1,
    timeUnit: "s",
  },
  orbit: {
    id: "orbit",
    title: "Orbit",
    blurb: "A planet around a star. Too slow and it falls in close; fast enough and it escapes.",
    params: [
      { key: "star", label: "Star mass", unit: "Suns", min: 0.2, max: 3, step: 0.05, value: 1 },
      { key: "distance", label: "Starting distance", unit: "AU", min: 0.3, max: 3, step: 0.05, value: 1 },
      { key: "speed", label: "Speed × circular", unit: "", min: 0.3, max: 1.5, step: 0.01, value: 0.8 },
    ],
    quantities: [
      { key: "r", label: "Distance from star", unit: "AU" },
      { key: "speed", label: "Speed", unit: "AU/yr" },
      { key: "ke", label: "Kinetic energy (per kg)", unit: "AU²/yr²" },
      { key: "pe", label: "Potential energy (per kg)", unit: "AU²/yr²" },
    ],
    graph: "r",
    timeScale: 0.4,
    timeUnit: "yr",
  },
};


/**
 * One experiment, run: samples at times `t`, and a column of numbers for
 * each channel. A custom experiment (src/lib/lab/custom) brings its own
 * quantities, clock and playback speed; the five built-in ones use SIMS.
 */
export type Run = {
  sim: SimId | "custom";
  quantities?: Quantity[];
  timeScale?: number;
  timeUnit?: string;
  params: Record<string, number>;
  t: number[];
  ch: Record<string, number[]>;
  duration: number;
  readouts: Readout[];
  /** Times of note (a landing, a crash), for markers. */
  events: { t: number; label: string }[];
  /** For the scenes: how big the world is (sim units). */
  extent: { minX: number; maxX: number; minY: number; maxY: number };
};

const round = (v: number, digits = 2) => {
  if (!Number.isFinite(v)) return "—";
  const r = Number(v.toFixed(digits));
  return (Object.is(r, -0) ? 0 : r).toLocaleString("en-US", { maximumFractionDigits: digits });
};

class Table {
  t: number[] = [];
  ch: Record<string, number[]> = {};
  push(t: number, row: Record<string, number>) {
    this.t.push(t);
    for (const [k, v] of Object.entries(row)) (this.ch[k] ??= []).push(v);
  }
}

const DEG = Math.PI / 180;

/** A Cannon world with no gravity unless asked, and a stiff solver for exact-looking constraints. */
function world(gravity = 0) {
  const w = new CANNON.World({ gravity: new CANNON.Vec3(0, -gravity, 0) });
  w.allowSleep = false;
  (w.solver as CANNON.GSSolver).iterations = 30;
  (w.solver as CANNON.GSSolver).tolerance = 1e-10;
  return w;
}

const ball = (mass: number, x: number, y: number, radius = 0.1) => {
  const b = new CANNON.Body({ mass, shape: new CANNON.Sphere(radius), position: new CANNON.Vec3(x, y, 0), linearDamping: 0, angularDamping: 0 });
  // Everything here moves in the x–y plane.
  b.linearFactor.set(1, 1, 0);
  b.angularFactor.set(0, 0, 0);
  return b;
};

function projectile(p: Record<string, number>): Omit<Run, "sim" | "params"> {
  const a = p.angle * DEG;
  const w = world(p.g);
  const b = ball(1, 0, p.height);
  b.velocity.set(p.speed * Math.cos(a), p.speed * Math.sin(a), 0);
  w.addBody(b);
  // Air resistance: a pull against the motion, growing with speed squared.
  w.addEventListener("preStep", () => {
    if (!p.drag) return;
    const v = b.velocity;
    const sp = v.length();
    b.applyForce(new CANNON.Vec3(-p.drag * sp * v.x * b.mass, -p.drag * sp * v.y * b.mass, 0));
  });
  const h = 1 / 2400;
  const tab = new Table();
  const row = () => ({ x: b.position.x, y: b.position.y, vx: b.velocity.x, vy: b.velocity.y, speed: Math.hypot(b.velocity.x, b.velocity.y) });
  tab.push(0, row());
  let t = 0;
  let maxY = b.position.y;
  let landed = false;
  let i = 0;
  while (t < 20) {
    const before = { ...row() };
    w.step(h);
    t += h;
    i++;
    if (b.position.y < 0) {
      landed = true;
      if (before.y <= 0) break;
      // Land exactly on the ground: go back along the step to y = 0.
      const frac = before.y / (before.y - b.position.y);
      const at = row();
      const mixed = Object.fromEntries(Object.entries(before).map(([k, v]) => [k, v + ((at as Record<string, number>)[k] - v) * frac]));
      mixed.y = 0;
      t = t - h + h * frac;
      tab.push(t, mixed);
      break;
    }
    maxY = Math.max(maxY, b.position.y);
    if (i % 10 === 0) tab.push(t, row());
  }
  if (!landed) tab.push(t, row());
  const xs = tab.ch.x;
  const range = xs[xs.length - 1];
  return {
    t: tab.t,
    ch: tab.ch,
    duration: tab.t[tab.t.length - 1],
    events: landed ? [{ t, label: "Lands" }] : [],
    readouts: [
      { label: "Flight time", value: `${round(t)} s` },
      { label: "Range", value: `${round(range, 1)} m` },
      { label: "Highest point", value: `${round(maxY, 2)} m` },
      { label: "Landing speed", value: `${round(tab.ch.speed[tab.ch.speed.length - 1], 1)} m/s` },
    ],
    extent: { minX: 0, maxX: Math.max(range, 1), minY: 0, maxY: Math.max(maxY, p.height, 0.5) },
  };
}

function pendulum(p: Record<string, number>): Omit<Run, "sim" | "params"> {
  const w = world(p.g);
  const pivot = new CANNON.Body({ mass: 0, position: new CANNON.Vec3(0, 0, 0) });
  const a0 = p.angle * DEG;
  const bob = ball(p.mass, p.length * Math.sin(a0), -p.length * Math.cos(a0));
  w.addBody(pivot);
  w.addBody(bob);
  // The string: the bob stays exactly its length from the pivot.
  w.addConstraint(new CANNON.DistanceConstraint(pivot, bob, p.length, 1e9));
  // Damping: a drag on the bob in proportion to its speed.
  w.addEventListener("preStep", () => {
    if (!p.damping) return;
    const v = bob.velocity;
    bob.applyForce(new CANNON.Vec3(-p.damping * p.mass * v.x, -p.damping * p.mass * v.y, 0));
  });
  const small = 2 * Math.PI * Math.sqrt(p.length / p.g);
  const duration = Math.min(30, Math.max(6, small * 4));
  const h = 1 / 960;
  const tab = new Table();
  const state = () => {
    const { x, y } = bob.position;
    const { x: vx, y: vy } = bob.velocity;
    const th = Math.atan2(x, -y);
    const om = (x * vy - y * vx) / (x * x + y * y);
    return { th, om, x, y, vx, vy };
  };
  const row = () => {
    const st = state();
    const ke = 0.5 * p.mass * (st.vx * st.vx + st.vy * st.vy);
    const pe = p.mass * p.g * (p.length + st.y);
    return { angle: st.th / DEG, omega: st.om, ke, pe, energy: ke + pe, bx: st.x, by: st.y };
  };
  tab.push(0, row());
  // The real period: twice the time between the first two turning points (ω changes sign).
  const turns: number[] = [];
  let t = 0;
  let prev = 0;
  for (let i = 0; t < duration; i++) {
    w.step(h);
    t += h;
    const om = state().om;
    if (i > 2 && prev !== 0 && Math.sign(om) !== Math.sign(prev) && om !== 0) turns.push(t - h + h * (prev / (prev - om)));
    prev = om;
    if (i % 4 === 3) tab.push(t, row());
  }
  const measured = turns.length >= 2 ? 2 * (turns[1] - turns[0]) : NaN;
  return {
    t: tab.t,
    ch: tab.ch,
    duration: tab.t[tab.t.length - 1],
    events: [],
    readouts: [
      { label: "Period (measured)", value: `${round(measured)} s` },
      { label: "Period (small-swing formula)", value: `${round(small)} s` },
      { label: "Top speed", value: `${round(Math.max(...tab.ch.omega.map(Math.abs)) * p.length, 2)} m/s` },
      { label: "Energy at start", value: `${round(tab.ch.energy[0], 2)} J` },
    ],
    extent: { minX: -p.length, maxX: p.length, minY: -p.length, maxY: 0 },
  };
}

/** Where the spring is fixed, and how long it is with nothing pulling it. */
const SPRING_WALL = -1.4;
const SPRING_REST = 1.4;

function spring(p: Record<string, number>): Omit<Run, "sim" | "params"> {
  const w = world(0);
  const wall = new CANNON.Body({ mass: 0, position: new CANNON.Vec3(SPRING_WALL, 0, 0) });
  const block = ball(p.mass, SPRING_WALL + SPRING_REST + p.amplitude, 0);
  w.addBody(wall);
  w.addBody(block);
  const sp = new CANNON.Spring(wall, block, { restLength: SPRING_REST, stiffness: p.k, damping: p.damping });
  // Cannon's Spring reads a damping of 0 as "not given" and uses 1: set it again.
  sp.damping = p.damping;
  w.addEventListener("preStep", () => sp.applyForce());
  const period = 2 * Math.PI * Math.sqrt(p.mass / p.k);
  const duration = Math.min(30, Math.max(5, period * 4));
  const h = 1 / 2400;
  const tab = new Table();
  const row = () => {
    const x = block.position.x - (SPRING_WALL + SPRING_REST);
    const v = block.velocity.x;
    const ke = 0.5 * p.mass * v * v;
    const pe = 0.5 * p.k * x * x;
    return { x, v, a: (-p.k * x - p.damping * v) / p.mass, ke, pe, energy: ke + pe };
  };
  tab.push(0, row());
  let t = 0;
  for (let i = 0; t < duration; i++) {
    w.step(h);
    t += h;
    if (i % 10 === 9) tab.push(t, row());
  }
  return {
    t: tab.t,
    ch: tab.ch,
    duration: tab.t[tab.t.length - 1],
    events: [],
    readouts: [
      { label: "Period", value: `${round(period)} s` },
      { label: "Frequency", value: `${round(1 / period)} Hz` },
      { label: "Top speed", value: `${round(Math.max(...tab.ch.v.map(Math.abs)), 2)} m/s` },
      { label: "Energy at start", value: `${round(tab.ch.energy[0], 2)} J` },
    ],
    extent: { minX: -1, maxX: 1, minY: 0, maxY: 0.5 },
  };
}

/** Carts' half-lengths grow with their mass, so heavier carts look heavier. */
export const cartHalf = (m: number) => 0.18 + 0.06 * Math.sqrt(m);
export const TRACK = 3.4;

function collision(p: Record<string, number>): Omit<Run, "sim" | "params"> {
  const w = world(0);
  const cart = (m: number, x: number, u: number) => {
    const half = cartHalf(m);
    const b = new CANNON.Body({ mass: m, shape: new CANNON.Box(new CANNON.Vec3(half, 0.12, 0.15)), position: new CANNON.Vec3(x, 0, 0), linearDamping: 0, angularDamping: 0 });
    // Cannon finds the crash; the bounce itself is worked out exactly below
    // (its own contacts are soft, which makes restitution a few percent out).
    b.collisionResponse = false;
    b.linearFactor.set(1, 0, 0);
    b.angularFactor.set(0, 0, 0);
    b.velocity.set(u, 0, 0);
    w.addBody(b);
    return b;
  };
  const a = cart(p.m1, -1.6, p.u1);
  const b = cart(p.m2, 1.6, p.u2);
  let hit: number | null = null;
  a.addEventListener("collide", () => {
    const v1 = a.velocity.x;
    const v2 = b.velocity.x;
    if (v1 - v2 <= 0) return;
    // Newton's law of restitution with momentum kept: v2' − v1' = e (u1 − u2).
    const m = p.m1 + p.m2;
    const mom = p.m1 * v1 + p.m2 * v2;
    a.velocity.x = (mom - p.m2 * p.e * (v1 - v2)) / m;
    b.velocity.x = (mom + p.m1 * p.e * (v1 - v2)) / m;
    // Undo the overlap Cannon found them in, so they just touch.
    const overlap = a.position.x + cartHalf(p.m1) - (b.position.x - cartHalf(p.m2));
    if (overlap > 0) {
      a.position.x -= (overlap * p.m2) / m;
      b.position.x += (overlap * p.m1) / m;
    }
    if (hit === null) hit = w.time;
  });
  const pBefore = p.m1 * p.u1 + p.m2 * p.u2;
  const keBefore = 0.5 * p.m1 * p.u1 ** 2 + 0.5 * p.m2 * p.u2 ** 2;
  const tab = new Table();
  const row = () => {
    const v1 = a.velocity.x;
    const v2 = b.velocity.x;
    return { x1: a.position.x, x2: b.position.x, v1, v2, p: p.m1 * v1 + p.m2 * v2, ke: 0.5 * p.m1 * v1 * v1 + 0.5 * p.m2 * v2 * v2 };
  };
  tab.push(0, row());
  const h = 1 / 960;
  let t = 0;
  for (let i = 0; t < 8; i++) {
    w.step(h);
    t += h;
    if (i % 4 === 3 || (hit !== null && Math.abs(t - hit) < 4 * h)) tab.push(t, row());
    const gone1 = Math.abs(a.position.x) > TRACK + 0.5;
    const gone2 = Math.abs(b.position.x) > TRACK + 0.5;
    // Done once both carts have left the track, or a while after the crash, or if they never meet.
    if ((gone1 && gone2) || (hit !== null && t > hit + 2.5) || (hit === null && (gone1 || gone2) && t > 1)) break;
  }
  const end = row();
  return {
    t: tab.t,
    ch: tab.ch,
    duration: tab.t[tab.t.length - 1],
    events: hit !== null ? [{ t: hit, label: "Crash" }] : [],
    readouts:
      hit !== null
        ? [
            { label: "Velocities after", value: `${round(end.v1)} and ${round(end.v2)} m/s` },
            { label: "Momentum before → after", value: `${round(pBefore)} → ${round(end.p)} kg·m/s` },
            { label: "Kinetic energy lost", value: `${round(keBefore - end.ke)} J (${round(keBefore > 0 ? ((keBefore - end.ke) / keBefore) * 100 : 0, 0)}%)` },
          ]
        : [{ label: "They never meet", value: "The teal cart must catch the orange one" }],
    extent: { minX: -TRACK, maxX: TRACK, minY: 0, maxY: 0.5 },
  };
}

function orbit(p: Record<string, number>): Omit<Run, "sim" | "params"> {
  const GM = 4 * Math.PI * Math.PI * p.star;
  const r0 = p.distance;
  const v0 = p.speed * Math.sqrt(GM / r0);
  // Vis-viva: the orbit's size and period, if it's bound.
  const energy = (v0 * v0) / 2 - GM / r0;
  const bound = energy < 0;
  const a = bound ? -GM / (2 * energy) : Infinity;
  const period = bound ? 2 * Math.PI * Math.sqrt((a * a * a) / GM) : Infinity;
  const duration = bound ? Math.min(12, period * 2) : Math.min(6, (6 * r0) / v0);
  const w = world(0);
  const planet = ball(1, r0, 0, 0.02);
  planet.velocity.set(0, v0, 0);
  w.addBody(planet);
  // The star's pull: GM/r², towards the star at the centre.
  w.addEventListener("preStep", () => {
    const { x, y } = planet.position;
    const r3 = Math.max(1e-4, Math.hypot(x, y)) ** 3;
    planet.applyForce(new CANNON.Vec3((-GM * x) / r3, (-GM * y) / r3, 0));
  });
  const tab = new Table();
  const row = () => {
    const { x, y } = planet.position;
    const r = Math.hypot(x, y);
    const sp = Math.hypot(planet.velocity.x, planet.velocity.y);
    return { px: x, py: y, r, speed: sp, ke: 0.5 * sp * sp, pe: -GM / r };
  };
  tab.push(0, row());
  let t = 0;
  let minR = r0;
  let maxR = r0;
  let crashed = false;
  const base = duration / 30000;
  let next = 0;
  while (t < duration) {
    // Smaller steps close to the star, where it's fastest.
    const r = Math.hypot(planet.position.x, planet.position.y);
    const h = r < 0.3 ? base / 8 : r < 0.6 ? base / 3 : base;
    w.step(h);
    t += h;
    const rr = Math.hypot(planet.position.x, planet.position.y);
    minR = Math.min(minR, rr);
    maxR = Math.max(maxR, rr);
    if (t >= next) {
      tab.push(t, row());
      next = t + duration / 2400;
    }
    if (rr < 0.02 * Math.sqrt(p.star)) {
      crashed = true;
      break;
    }
  }
  const e = bound ? (maxR - minR) / (maxR + minR) : NaN;
  const xs = tab.ch.px;
  const ys = tab.ch.py;
  return {
    t: tab.t,
    ch: tab.ch,
    duration: tab.t[tab.t.length - 1],
    events: crashed ? [{ t, label: "Falls into the star" }] : [],
    readouts: bound
      ? [
          { label: "Period", value: `${round(period)} ${round(period) === "1" ? "year" : "years"}` },
          { label: "Closest and farthest", value: `${round(minR)} and ${round(maxR)} AU` },
          { label: "Eccentricity", value: round(e) },
          { label: "Escape speed here", value: `${round(Math.sqrt(2) * Math.sqrt(GM / r0), 2)} AU/yr` },
        ]
      : [
          { label: "Escapes", value: "It's going faster than escape speed" },
          { label: "Escape speed here", value: `${round(Math.sqrt(2) * Math.sqrt(GM / r0), 2)} AU/yr` },
        ],
    extent: { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) },
  };
}

const RUNNERS: Record<SimId, (p: Record<string, number>) => Omit<Run, "sim" | "params">> = { projectile, pendulum, spring, collision, orbit };

/**
 * The five built-in experiments: what each is, its settings, and its runs.
 * One for the app (a singleton), keeping the runs it has worked out: the
 * same settings give the same table, shared by the editor, the board and
 * lessons.
 */
export class BuiltInExperiments {
  static readonly shared = new BuiltInExperiments();

  /** Every experiment, in the order the picker shows them. */
  readonly ids: readonly SimId[] = LAB_SIMS;

  private readonly cache = new Map<string, Run>();

  private constructor() {}

  /** What an experiment is: its title, settings, quantities and clock. */
  def(sim: SimId): SimDef {
    return SIMS[sim];
  }

  /** A setting from the saved ones, or its default; always inside its range. */
  params(sim: SimId, saved: Record<string, number> = {}): Record<string, number> {
    const out: Record<string, number> = {};
    for (const p of SIMS[sim].params) {
      const v = saved[p.key];
      out[p.key] = typeof v === "number" && Number.isFinite(v) ? Math.min(p.max, Math.max(p.min, v)) : p.value;
    }
    return out;
  }

  /** Run an experiment (remembered). */
  run(sim: SimId, saved: Record<string, number> = {}): Run {
    const params = this.params(sim, saved);
    const key = `${sim}:${JSON.stringify(params)}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const run: Run = { sim, params, ...RUNNERS[sim](params) };
    if (this.cache.size > 40) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, run);
    return run;
  }
}

/** Every channel at time t, read between the two nearest samples. */
export function sampleAt(run: Run, time: number): Record<string, number> {
  const { t } = run;
  const at = Math.min(Math.max(time, t[0]), t[t.length - 1]);
  let lo = 0;
  let hi = t.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (t[mid] <= at) lo = mid;
    else hi = mid;
  }
  const span = t[hi] - t[lo];
  const k = span > 0 ? (at - t[lo]) / span : 0;
  const out: Record<string, number> = { t: at };
  for (const [name, col] of Object.entries(run.ch)) out[name] = col[lo] + (col[hi] - col[lo]) * k;
  return out;
}

/** The time a lab shows when it plays on its own: it loops, holding the end for a moment. */
export function loopTime(run: Run, realSeconds: number, speed = 1): number {
  const scale = runTimeScale(run) * speed;
  const hold = 1.2 * scale;
  const cycle = run.duration + hold;
  const t = (realSeconds * scale) % cycle;
  return Math.min(run.duration, t);
}

/** The quantities a run can graph. */
export const runQuantities = (run: Run): Quantity[] => run.quantities ?? (run.sim === "custom" ? [] : SIMS[run.sim].quantities);
/** Simulated time that passes in one real second at 1×. */
export const runTimeScale = (run: Run): number => run.timeScale ?? (run.sim === "custom" ? 1 : SIMS[run.sim].timeScale);
/** The unit of time on the clock and graphs. */
export const runTimeUnit = (run: Run): string => run.timeUnit ?? (run.sim === "custom" ? "s" : SIMS[run.sim].timeUnit);

/** A quantity's name and unit, for a graph's axis. */
export function quantityOf(run: Run, key: string): Quantity {
  const qs = runQuantities(run);
  return qs.find((q) => q.key === key) ?? qs[0] ?? { key, label: key, unit: "" };
}
