import { solveCircuit } from "./circuit";
import { directionWord, solveForces } from "./forces";
import { solvePendulum, solveProjectile, solveSlope, solveSpring } from "./mechanics";
import { G, PART_LABELS, si, type CircuitModel, type SimModel } from "./model";
import { imageWords, isMirror, solveOptics } from "./optics";

/*
 * Every kind of simulation as a list of readings: each with its value, the
 * working that gets there (the formula, the numbers in it, the answer), and
 * whether it's one a student can predict first. The panel, predict mode and
 * the board's badge all read from here. Pure, for the unit tests.
 */

export type Reading = {
  /** Stable within a model: "L1.I", "resultant", "range". */
  id: string;
  label: string;
  /** NaN for a reading that's words ("slides", "virtual, upright…"). */
  value: number;
  unit: string;
  /** Shown instead of the number. */
  text?: string;
  working: string[];
  /** Worth guessing before you look (predict mode). */
  predict?: boolean;
};

export type SimReadings = { ok: boolean; message?: string; headline: string; readings: Reading[] };

/** A number to 3 significant figures, without trailing zeros. */
export const n3 = (v: number) => String(Number(v.toPrecision(3)));
const deg = (v: number) => `${n3(v)}°`;

/** How a reading is shown: "0.5 A" (with a prefix), or its words. */
export function shown(r: Reading): string {
  return r.text ?? si(r.value, r.unit);
}

/** Is a guess right? Within 5% (or a hair of zero), signs ignored. */
export function guessRight(guess: number, r: Reading): boolean {
  if (!Number.isFinite(r.value) || !Number.isFinite(guess)) return false;
  const a = Math.abs(r.value);
  return Math.abs(Math.abs(guess) - a) <= Math.max(0.05 * a, 1e-3) * (1 + 1e-9);
}

const cache = new WeakMap<SimModel, SimReadings>();

export function readSim(model: SimModel): SimReadings {
  let r = cache.get(model);
  if (!r) {
    r = compute(model);
    cache.set(model, r);
  }
  return r;
}

function compute(model: SimModel): SimReadings {
  switch (model.kind) {
    case "circuit":
      return circuitReadings(model);
    case "forces": {
      const r = solveForces(model);
      const terms = (f: (a: number) => number, name: string) =>
        model.forces.map((x) => `${n3(x.size)} ${name} ${n3(x.angle)}°`).join(" + ") +
        ` = ${model.forces.map((x) => n3(x.size * f((x.angle * Math.PI) / 180))).join(" + ")}`;
      return {
        ok: true,
        headline: r.balanced ? "Forces balanced: no resultant" : `Resultant ${si(r.size, "N")} ${directionWord(r.angle)}`,
        readings: [
          {
            id: "fx",
            label: "Across (to the right)",
            value: r.fx,
            unit: "N",
            working: [`Add each force's across part, F cos θ:`, terms(Math.cos, "cos"), `= ${n3(r.fx)} N`],
          },
          {
            id: "fy",
            label: "Up",
            value: r.fy,
            unit: "N",
            working: [`Add each force's up part, F sin θ:`, terms(Math.sin, "sin"), `= ${n3(r.fy)} N`],
          },
          {
            id: "resultant",
            label: "Resultant force",
            value: r.size,
            unit: "N",
            text: r.balanced ? "none: balanced" : undefined,
            predict: true,
            working: r.balanced
              ? ["The forces cancel: across and up both add to 0.", "So there's no resultant, and no acceleration."]
              : [
                  `R = √(across² + up²) = √(${n3(r.fx)}² + ${n3(r.fy)}²) = ${n3(r.size)} N`,
                  `Its direction: ${deg(r.angle ?? 0)} from pointing right (${directionWord(r.angle)}).`,
                ],
          },
          {
            id: "accel",
            label: "Acceleration",
            value: r.accel,
            unit: "m/s²",
            predict: true,
            working: [`a = F ÷ m = ${n3(r.size)} N ÷ ${n3(model.body.mass)} kg = ${n3(r.accel)} m/s²`],
          },
        ],
      };
    }
    case "slope": {
      const r = solveSlope(model);
      const th = deg(model.angle);
      return {
        ok: true,
        headline: r.slides ? `Slides down at ${si(r.accel, "m/s²")}` : "Stays put: friction holds it",
        readings: [
          {
            id: "weight",
            label: "Weight",
            value: r.weight,
            unit: "N",
            working: [`W = mg = ${n3(model.mass)} kg × ${G} N/kg = ${n3(r.weight)} N`],
          },
          {
            id: "along",
            label: "Weight down the slope",
            value: r.along,
            unit: "N",
            working: [`W sin θ = ${n3(r.weight)} × sin ${th} = ${n3(r.along)} N`],
          },
          {
            id: "normal",
            label: "Normal reaction",
            value: r.normal,
            unit: "N",
            working: [`R = W cos θ = ${n3(r.weight)} × cos ${th} = ${n3(r.normal)} N`],
          },
          {
            id: "friction",
            label: "Friction",
            value: r.friction,
            unit: "N",
            working: [
              `The most friction can be: μR = ${n3(model.mu)} × ${n3(r.normal)} = ${n3(r.maxFriction)} N`,
              r.slides
                ? `${n3(r.along)} N down the slope is more, so it slides, and friction is ${n3(r.maxFriction)} N.`
                : `That's enough to hold ${n3(r.along)} N, so friction matches it and the block stays.`,
            ],
          },
          {
            id: "accel",
            label: "Acceleration down the slope",
            value: r.accel,
            unit: "m/s²",
            predict: true,
            working: r.slides
              ? [
                  `F = W sin θ − μR = ${n3(r.along)} − ${n3(r.maxFriction)} = ${n3(r.net)} N`,
                  `a = F ÷ m = ${n3(r.net)} ÷ ${n3(model.mass)} = ${n3(r.accel)} m/s²`,
                ]
              : ["It doesn't move, so there's no acceleration."],
          },
          ...(r.time !== null && r.speed !== null
            ? [
                {
                  id: "time",
                  label: `Time to slide ${n3(model.length)} m`,
                  value: r.time,
                  unit: "s",
                  working: [`s = ½at², so t = √(2s ÷ a) = √(2 × ${n3(model.length)} ÷ ${n3(r.accel)}) = ${n3(r.time)} s`],
                },
                {
                  id: "speed",
                  label: "Speed at the bottom",
                  value: r.speed,
                  unit: "m/s",
                  working: [`v = at = ${n3(r.accel)} × ${n3(r.time)} = ${n3(r.speed)} m/s`],
                },
              ]
            : []),
        ],
      };
    }
    case "projectile": {
      const r = solveProjectile(model);
      const th = deg(model.angle);
      return {
        ok: true,
        headline: `Lands ${si(r.range, "m")} away after ${si(r.time, "s")}`,
        readings: [
          {
            id: "ux",
            label: "Speed across",
            value: r.ux,
            unit: "m/s",
            working: [`uₓ = u cos θ = ${n3(model.speed)} × cos ${th} = ${n3(r.ux)} m/s (it stays this the whole way)`],
          },
          {
            id: "uy",
            label: "Speed up at launch",
            value: r.uy,
            unit: "m/s",
            working: [`uᵧ = u sin θ = ${n3(model.speed)} × sin ${th} = ${n3(r.uy)} m/s`],
          },
          {
            id: "time",
            label: "Time in the air",
            value: r.time,
            unit: "s",
            predict: true,
            working: [
              `Height: h + uᵧt − ½gt² = 0, so ${n3(model.height)} + ${n3(r.uy)}t − ${G / 2}t² = 0`,
              `t = (uᵧ + √(uᵧ² + 2gh)) ÷ g = (${n3(r.uy)} + √(${n3(r.uy)}² + 2 × ${G} × ${n3(model.height)})) ÷ ${G} = ${n3(r.time)} s`,
            ],
          },
          {
            id: "peak",
            label: "Highest point above the ground",
            value: r.peak,
            unit: "m",
            predict: true,
            working:
              r.uy > 0
                ? [
                    `It rises uᵧ² ÷ 2g = ${n3(r.uy)}² ÷ (2 × ${G}) = ${n3(r.peak - model.height)} m`,
                    `above the ${n3(model.height)} m it started at: ${n3(r.peak)} m`,
                  ]
                : ["It's thrown level or down, so its highest point is where it starts."],
          },
          {
            id: "range",
            label: "Distance across",
            value: r.range,
            unit: "m",
            predict: true,
            working: [`x = uₓt = ${n3(r.ux)} × ${n3(r.time)} = ${n3(r.range)} m`],
          },
          {
            id: "landing",
            label: "Speed landing",
            value: r.landing,
            unit: "m/s",
            working: [
              `vᵧ = uᵧ − gt = ${n3(r.uy)} − ${G} × ${n3(r.time)} = ${n3(r.uy - G * r.time)} m/s`,
              `v = √(uₓ² + vᵧ²) = ${n3(r.landing)} m/s`,
            ],
          },
        ],
      };
    }
    case "spring": {
      const r = solveSpring(model);
      return {
        ok: true,
        headline: `Bounces every ${si(r.period, "s")}`,
        readings: [
          {
            id: "stretch",
            label: "Stretch holding it still",
            value: r.stretch,
            unit: "m",
            working: [`kx = mg, so x = mg ÷ k = ${n3(model.mass)} × ${G} ÷ ${n3(model.k)} = ${n3(r.stretch)} m`],
          },
          {
            id: "period",
            label: "Time for one bounce (period)",
            value: r.period,
            unit: "s",
            predict: true,
            working: [`T = 2π√(m ÷ k) = 2π√(${n3(model.mass)} ÷ ${n3(model.k)}) = ${n3(r.period)} s`],
          },
          {
            id: "frequency",
            label: "Bounces a second (frequency)",
            value: r.frequency,
            unit: "Hz",
            working: [`f = 1 ÷ T = 1 ÷ ${n3(r.period)} = ${n3(r.frequency)} Hz`],
          },
          {
            id: "maxSpeed",
            label: "Fastest, through the middle",
            value: r.maxSpeed,
            unit: "m/s",
            working: [`ω = √(k ÷ m) = ${n3(r.omega)} rad/s`, `v = Aω = ${n3(model.amplitude)} × ${n3(r.omega)} = ${n3(r.maxSpeed)} m/s`],
          },
        ],
      };
    }
    case "pendulum": {
      const r = solvePendulum(model);
      return {
        ok: true,
        headline: `Swings every ${si(r.period, "s")}`,
        readings: [
          {
            id: "period",
            label: "Time for one swing there and back",
            value: r.period,
            unit: "s",
            predict: true,
            working: [
              `For small swings, T = 2π√(L ÷ g) = 2π√(${n3(model.length)} ÷ ${G}) = ${n3(r.simple)} s`,
              ...(model.angle > 15 ? [`Swinging ${deg(model.angle)} out makes it a little longer: ${n3(r.period)} s`] : []),
              "The mass doesn't change it.",
            ],
          },
          { id: "frequency", label: "Swings a second", value: r.frequency, unit: "Hz", working: [`f = 1 ÷ T = ${n3(r.frequency)} Hz`] },
          {
            id: "maxSpeed",
            label: "Fastest, at the bottom",
            value: r.maxSpeed,
            unit: "m/s",
            predict: true,
            working: [
              `It drops h = L(1 − cos θ) = ${n3(model.length)} × (1 − cos ${deg(model.angle)}) = ${n3(r.rise)} m`,
              `½mv² = mgh, so v = √(2gh) = ${n3(r.maxSpeed)} m/s`,
            ],
          },
        ],
      };
    }
    case "optics": {
      const r = solveOptics(model);
      const thing = isMirror(model) ? "mirror" : "lens";
      if (!r.ok) {
        return {
          ok: true,
          headline: "No image: the object's at the focal point",
          readings: [
            {
              id: "image",
              label: "Image",
              value: NaN,
              unit: "",
              text: imageWords(r),
              working: [`u = f = ${n3(model.focal)} cm: 1/v = 1/f − 1/u = 0, so v is infinite.`],
            },
          ],
        };
      }
      return {
        ok: true,
        headline: `Image ${n3(Math.abs(r.v))} cm ${r.real ? (isMirror(model) ? "in front" : "beyond the lens") : isMirror(model) ? "behind the mirror" : "on the same side"}, ×${n3(Math.abs(r.m))}`,
        readings: [
          {
            id: "v",
            label: `Image distance from the ${thing}`,
            value: r.v,
            unit: "cm",
            text: `${n3(Math.abs(r.v))} cm${r.real ? "" : " (virtual)"}`,
            predict: true,
            working: [
              `1/f = 1/u + 1/v (real is positive; f is ${r.f > 0 ? "+" : "−"} for a ${model.device})`,
              `1/v = 1/${n3(r.f)} − 1/${n3(model.distance)} = ${n3(1 / r.v)}`,
              `v = ${n3(r.v)} cm${r.real ? ": positive, so the image is real" : ": negative, so the image is virtual"}`,
            ],
          },
          {
            id: "m",
            label: "Magnification",
            value: r.m,
            unit: "",
            text: `×${n3(Math.abs(r.m))}`,
            predict: true,
            working: [
              `m = −v ÷ u = −${n3(r.v)} ÷ ${n3(model.distance)} = ${n3(r.m)}`,
              r.m < 0 ? "Negative: upside down." : "Positive: the right way up.",
            ],
          },
          {
            id: "height",
            label: "Image height",
            value: r.height,
            unit: "cm",
            text: `${n3(Math.abs(r.height))} cm`,
            working: [`h' = m × h = ${n3(r.m)} × ${n3(model.height)} = ${n3(r.height)} cm`],
          },
          { id: "nature", label: "The image is", value: NaN, unit: "", text: imageWords(r), working: [] },
        ],
      };
    }
  }
}

function circuitReadings(model: CircuitModel): SimReadings {
  const res = solveCircuit(model);
  if (!res.ok) return { ok: false, message: res.message, headline: res.reason === "short" ? "Short circuit!" : "No battery", readings: [] };
  const out: Reading[] = [];
  const battery = model.parts.find((p) => p.kind === "battery")!;
  const name = (p: CircuitModel["parts"][number]) => (p.label ? `${PART_LABELS[p.kind]} ${p.label}` : PART_LABELS[p.kind]);
  const total = Math.abs(res.total);
  const emf = model.parts.filter((p) => p.kind === "battery").reduce((s, p) => s + p.value, 0);
  const series = seriesLoop(model);
  out.push({
    id: `${battery.id}.I`,
    label: "Current from the battery",
    value: total,
    unit: "A",
    predict: true,
    working:
      series && total > 0
        ? [
            `In series the resistances add: R = ${series.map((p) => `${n3(p.value)} Ω`).join(" + ")} = ${n3(series.reduce((s, p) => s + p.value, 0))} Ω`,
            `I = V ÷ R = ${n3(emf)} V ÷ ${n3(series.reduce((s, p) => s + p.value, 0))} Ω = ${n3(total)} A`,
          ]
        : total > 0
          ? [
              `The whole circuit acts like R = V ÷ I = ${n3(emf)} V ÷ ${n3(total)} A = ${n3(emf / total)} Ω`,
              "(Branches in parallel share the current; each branch gets V ÷ R of its own.)",
            ]
          : ["The circuit is broken (an open switch or a gap), so no current flows."],
  });
  for (const p of model.parts) {
    const r = res.parts.get(p.id);
    if (!r) continue;
    const I = Math.abs(r.current);
    const V = Math.abs(r.voltage);
    if (p.kind === "resistor" || p.kind === "bulb") {
      out.push({
        id: `${p.id}.V`,
        label: `Voltage across the ${name(p).toLowerCase()}`,
        value: V,
        unit: "V",
        working: [`V = IR = ${n3(I)} A × ${n3(p.value)} Ω = ${n3(V)} V`],
      });
      out.push({
        id: `${p.id}.I`,
        label: `Current through the ${name(p).toLowerCase()}`,
        value: I,
        unit: "A",
        predict: p.kind === "bulb",
        working: [`I = V ÷ R = ${n3(V)} V ÷ ${n3(p.value)} Ω = ${n3(I)} A`, `Power: P = VI = ${n3(V)} × ${n3(I)} = ${n3(V * I)} W`],
      });
    } else if (p.kind === "ammeter") {
      out.push({
        id: `${p.id}.I`,
        label: `${name(p)} reads`,
        value: I,
        unit: "A",
        predict: true,
        working: ["An ammeter reads the current flowing through it, in series.", `= ${n3(I)} A`],
      });
    } else if (p.kind === "voltmeter") {
      out.push({
        id: `${p.id}.V`,
        label: `${name(p)} reads`,
        value: V,
        unit: "V",
        predict: true,
        working: ["A voltmeter reads the voltage between the two points it's joined to.", `= ${n3(V)} V`],
      });
    } else if (p.kind === "switch" && !p.closed) {
      out.push({
        id: `${p.id}.V`,
        label: `Across the open ${name(p).toLowerCase()}`,
        value: V,
        unit: "V",
        working: ["No current flows, so nothing else takes any voltage: it all appears across the gap.", `= ${n3(V)} V`],
      });
    }
  }
  return { ok: true, headline: `Live circuit: ${si(total, "A")} from the battery`, readings: out };
}

/** The resistors and bulbs, if the circuit is one simple loop (every junction joins exactly two parts); else null. */
function seriesLoop(model: CircuitModel): CircuitModel["parts"] | null {
  const loop = model.parts.filter((p) => p.kind !== "voltmeter");
  if (loop.some((p) => p.kind === "switch" && !p.closed)) return null;
  if (model.parts.filter((p) => p.kind === "battery").length !== 1) return null;
  const degree = new Map<string, number>();
  for (const p of loop) for (const j of [p.a, p.b]) degree.set(j, (degree.get(j) ?? 0) + 1);
  if ([...degree.values()].some((d) => d !== 2)) return null;
  return loop.filter((p) => p.kind === "resistor" || p.kind === "bulb");
}
