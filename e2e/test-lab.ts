// Unit checks for the physics lab (run by Cannon, cannon-es): each experiment against the textbook
// answer (range and height of a launch, a pendulum's period, a spring's
// period and energy, momentum in a crash, Kepler's third law).
//   npm run test:unit
import { BuiltInExperiments, loopTime, sampleAt } from "../src/lib/lab/physics";

const LABS = BuiltInExperiments.shared;
const runSim = (sim: Parameters<typeof LABS.run>[0], p?: Record<string, number>) => LABS.run(sim, p);
import { drawLabGraph } from "../src/lib/lab/graph";

let failed = 0;
let passed = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === undefined ? "" : `  (${typeof detail === "string" ? detail : JSON.stringify(detail)})`}`);
}
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
const last = (a: number[]) => a[a.length - 1];

// ---- projectile
{
  const r = runSim("projectile", { speed: 20, angle: 45, height: 0, g: 9.81, drag: 0 });
  const range = (20 * 20 * Math.sin(Math.PI / 2)) / 9.81;
  const top = (20 * Math.sin(Math.PI / 4)) ** 2 / (2 * 9.81);
  const time = (2 * 20 * Math.sin(Math.PI / 4)) / 9.81;
  check("a 45° launch lands at v²/g", near(last(r.ch.x), range, 0.02), [last(r.ch.x), range]);
  check("and rises to (v sin θ)²/2g", near(Math.max(...r.ch.y), top, 0.01), [Math.max(...r.ch.y), top]);
  check("and is in the air 2v sin θ / g", near(r.duration, time, 0.005), [r.duration, time]);
  check("it ends on the ground", Math.abs(last(r.ch.y)) < 1e-9);
  const moon = runSim("projectile", { speed: 20, angle: 45, height: 0, g: 1.62, drag: 0 });
  check("on the Moon it goes about six times as far", near(last(moon.ch.x) / last(r.ch.x), 9.81 / 1.62, 0.01));
  const air = runSim("projectile", { speed: 20, angle: 45, height: 0, g: 9.81, drag: 0.02 });
  check("air resistance shortens it", last(air.ch.x) < last(r.ch.x) * 0.9, last(air.ch.x));
  const flat = runSim("projectile", { speed: 10, angle: 0, height: 0 });
  check("flat from the ground: done at once, no errors", flat.duration < 0.01 && flat.t.length >= 1);
  const cliff = runSim("projectile", { speed: 10, angle: 0, height: 20, g: 9.81, drag: 0 });
  check("off a 20 m cliff: falls for √(2h/g)", near(cliff.duration, Math.sqrt(40 / 9.81), 0.005), cliff.duration);
  check("its readouts", r.readouts.map((x) => x.label).join(", ") === "Flight time, Range, Highest point, Landing speed", r.readouts);
}

// ---- pendulum
{
  const r = runSim("pendulum", { length: 1, angle: 5, mass: 1, g: 9.81, damping: 0 });
  const T = 2 * Math.PI * Math.sqrt(1 / 9.81);
  const measured = Number(r.readouts[0].value.split(" ")[0]);
  check("a small swing takes 2π√(L/g)", near(measured, T, 0.01), [measured, T]);
  const big = runSim("pendulum", { length: 1, angle: 90, mass: 1, g: 9.81, damping: 0 });
  const bigT = Number(big.readouts[0].value.split(" ")[0]);
  // A 90° swing takes about 1.18 times the small-swing period.
  check("a 90° swing takes about 18% longer", near(bigT / T, 1.18, 0.01), bigT / T);
  const e = r.ch.energy;
  // Cannon steps semi-implicitly and holds the string with a constraint: energy wobbles, but under 1%.
  check("without damping, energy is kept (within 1%)", Math.max(...e) - Math.min(...e) < 0.01 * e[0], [Math.min(...e), Math.max(...e)]);
  const damped = runSim("pendulum", { length: 1, angle: 30, damping: 0.3 });
  check("with damping, it loses energy", last(damped.ch.energy) < damped.ch.energy[0] * 0.5);
  check("the bob hangs below the pivot", Math.max(...r.ch.by) < 0);
}

// ---- spring
{
  const r = runSim("spring", { mass: 2, k: 50, amplitude: 0.3, damping: 0 });
  const T = 2 * Math.PI * Math.sqrt(2 / 50);
  check("period is 2π√(m/k)", r.readouts[0].value === `${T.toFixed(2)} s`, r.readouts[0].value);
  const atT = sampleAt(r, T);
  check("after one period it's back where it started", near(atT.x, 0.3, 1e-3), atT.x);
  const half = sampleAt(r, T / 2);
  check("half way, it's at the other side", near(half.x, -0.3, 1e-3), half.x);
  check("energy is ½kA²", near(r.ch.energy[0], 0.5 * 50 * 0.09, 1e-9));
  const e = r.ch.energy;
  check("and stays that way (within 0.5%)", Math.max(...e) - Math.min(...e) < 0.005 * e[0], [Math.min(...e), Math.max(...e)]);
}

// ---- collision
{
  const el = runSim("collision", { m1: 1, u1: 2, m2: 1, u2: 0, e: 1 });
  const crash = el.events.find((x) => x.label === "Crash");
  check("the carts crash", !!crash);
  const after = sampleAt(el, el.duration);
  check("equal masses, elastic: they swap speeds", near(after.v1, 0, 1e-9) && near(after.v2, 2, 1e-9), after);
  const p = el.ch.p;
  check("momentum is kept the whole time", Math.max(...p) - Math.min(...p) < 1e-9);
  const ke = el.ch.ke;
  check("an elastic crash keeps the kinetic energy", Math.max(...ke) - Math.min(...ke) < 1e-9);
  const stick = runSim("collision", { m1: 1, u1: 3, m2: 2, u2: 0, e: 0 });
  const s = sampleAt(stick, stick.duration);
  check("e = 0: they move on together at the shared speed", near(s.v1, 1, 1e-9) && near(s.v2, 1, 1e-9), s);
  check("and two thirds of the energy goes", /66\.?\d*%|67%/.test(stick.readouts[2].value), stick.readouts[2].value);
  check("they don't pass through each other", stick.ch.x1.every((x, i) => x < stick.ch.x2[i]));
  const apart = runSim("collision", { u1: -2, u2: 2 });
  check("moving apart, they never meet", apart.events.length === 0 && apart.readouts[0].label === "They never meet");
}

// ---- orbit
{
  const r = runSim("orbit", { star: 1, distance: 1, speed: 1 });
  check("Earth's orbit takes a year", r.readouts[0].value === "1 year", r.readouts[0].value);
  const rs = r.ch.r;
  check("a circular orbit keeps its distance", Math.max(...rs) - Math.min(...rs) < 0.002, [Math.min(...rs), Math.max(...rs)]);
  const ell = runSim("orbit", { star: 1, distance: 1, speed: 0.8 });
  const a = (1 + Math.min(...ell.ch.r)) / 2;
  const T = Number(ell.readouts[0].value.split(" ")[0]);
  check("Kepler's third law: T² = a³", near(T * T, a ** 3, 0.01), [T, a]);
  check("it comes closer than it started", Math.min(...ell.ch.r) < 0.6);
  const esc = runSim("orbit", { distance: 1, speed: 1.45 });
  check("above √2 × circular speed, it escapes", esc.readouts[0].label === "Escapes" && last(esc.ch.r) > 3, last(esc.ch.r));
  const heavy = runSim("orbit", { star: 4 / 1, distance: 1, speed: 1 });
  check("star mass is held to its range", heavy.params.star === 3);
}

// ---- shared
{
  check("settings outside their range are held to it", LABS.params("projectile", { angle: 200, speed: -5 }).angle === 90 && LABS.params("projectile", { speed: -5 }).speed === 1);
  check("unknown settings are ignored", !("foo" in LABS.params("spring", { foo: 3 })));
  check("the same settings give the same run", runSim("spring", { k: 30 }) === runSim("spring", { k: 30 }));
  const r = runSim("spring");
  check("sampling clamps to the run", sampleAt(r, -5).t === 0 && sampleAt(r, 1e9).t === r.duration);
  check("looping holds the end, then starts again", loopTime(r, r.duration + 0.5) === r.duration && loopTime(r, r.duration + 1.3) < 0.2);
  for (const sim of LABS.ids) {
    const run = runSim(sim);
    const def = LABS.def(sim);
    const missing = def.quantities.filter((q) => !run.ch[q.key]);
    check(`${sim}: every quantity is recorded, and nothing is NaN`, !missing.length && Object.values(run.ch).every((c) => c.every(Number.isFinite)), missing);
    check(`${sim}: its graph is one of its quantities`, def.quantities.some((q) => q.key === def.graph));
  }
}

// ---- the graph draws without throwing (with a stub context)
{
  const calls: string[] = [];
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (_t, k) => (k === "measureText" ? () => ({ width: 10 }) : typeof k === "string" && /^[a-z]/.test(k) ? (...a: unknown[]) => calls.push(String(k)) && a : undefined),
    set: () => true,
  }) as unknown as CanvasRenderingContext2D;
  let threw = false;
  try {
    for (const sim of LABS.ids) for (const q of LABS.def(sim).quantities) drawLabGraph(ctx, runSim(sim), q.key, 1, { x: 0, y: 0, w: 300, h: 200 });
  } catch (e) {
    threw = true;
    console.log(e);
  }
  check("every quantity's graph draws", !threw && calls.includes("stroke"));
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
