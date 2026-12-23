// Unit checks for Sketch to simulation (the circuit and forces solvers, and
// reading numbers) and Lecture to board (audio chunks as WAV, the board laid
// out from a lecture plan, and its mind map).
//   npx tsx e2e/test-ai-features-unit.ts
import { solveCircuit } from "../src/lib/sim/circuit";
import { directionWord, motionAt, solveForces } from "../src/lib/sim/forces";
import { si, simModelSchema, type CircuitModel, type ForcesModel, type OpticsModel, type PendulumModel, type ProjectileModel, type SlopeModel, type SpringModel } from "../src/lib/sim/model";
import { pendulumAt, projectileAt, solvePendulum, solveProjectile, solveSlope, solveSpring } from "../src/lib/sim/mechanics";
import { imageWords, solveOptics } from "../src/lib/sim/optics";
import { guessRight, readSim } from "../src/lib/sim/readings";
import { mergeRead, noteEdit } from "../src/lib/sim/merge";
import { GiveUp, RetryAfter, allSegments, piecesLeft, pool, withRetries } from "../src/lib/lecture/saved";
import { keepTranscript } from "../src/lib/lecture/layout";
import { lineAt } from "../src/components/editor/transcript-panel";
import { chunkSamples, encodeWav } from "../src/lib/lecture/audio";
import { lectureLayout, lectureMindmap, transcriptText, type LecturePlan } from "../src/lib/lecture/layout";
import { run as runOrbit } from "../src/lib/mindmap/orbit";

let passed = 0;
let failed = 0;
function check(label: string, cond: boolean, extra = "") {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL  ${label}${extra ? `  (${extra})` : ""}`);
  }
}
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// ---------------------------------------------------------------- circuits

const part = (id: string, kind: CircuitModel["parts"][number]["kind"], a: string, b: string, value = 0, closed = true) => ({
  id,
  kind,
  label: "",
  value,
  closed,
  a,
  b,
  x: 0.5,
  y: 0.5,
});

// 6 V across 10 Ω and 20 Ω in series: 0.2 A, 2 V and 4 V.
const series: CircuitModel = {
  kind: "circuit",
  parts: [part("B", "battery", "n0", "n1", 6), part("R1", "resistor", "n1", "n2", 10), part("R2", "resistor", "n2", "n0", 20)],
};
const s1 = solveCircuit(series);
check("a series circuit solves", s1.ok);
if (s1.ok) {
  check("the current is 6 V / 30 Ω = 0.2 A", near(s1.total, 0.2), `${s1.total}`);
  check("10 Ω takes 2 V and 20 Ω takes 4 V", near(s1.parts.get("R1")!.voltage, 2) && near(s1.parts.get("R2")!.voltage, 4));
  check("the same current runs through both", near(s1.parts.get("R1")!.current, 0.2) && near(s1.parts.get("R2")!.current, 0.2));
  check("the battery shows its own voltage", near(s1.parts.get("B")!.voltage, 6));
  check("power: 0.2 A × 4 V = 0.8 W in the 20 Ω", near(s1.parts.get("R2")!.power, 0.8));
}

// 12 V across two 6 Ω in parallel: 3 Ω total, 4 A, 2 A each.
const parallel: CircuitModel = {
  kind: "circuit",
  parts: [
    part("B", "battery", "a", "b", 12),
    part("R1", "resistor", "b", "a", 6),
    part("R2", "resistor", "b", "a", 6),
    part("A", "ammeter", "b", "b2", 0),
    part("R3", "resistor", "b2", "a", 1e6),
  ],
};
const s2 = solveCircuit(parallel);
check("a parallel circuit solves", s2.ok);
if (s2.ok) {
  check("two 6 Ω in parallel draw 4 A from 12 V (plus a trickle)", near(s2.total, 4, 1e-4), `${s2.total}`);
  check("2 A through each branch", near(s2.parts.get("R1")!.current, 2) && near(s2.parts.get("R2")!.current, 2));
}

// An open switch stops the current; the gap takes the whole voltage.
const open: CircuitModel = {
  kind: "circuit",
  parts: [part("B", "battery", "n0", "n1", 9), part("S", "switch", "n1", "n2", 0, false), part("L", "bulb", "n2", "n0", 3)],
};
const s3 = solveCircuit(open);
check("an open switch: no current", s3.ok && Math.abs(s3.total) < 1e-6 && Math.abs(s3.parts.get("L")!.current) < 1e-6);
check("and 9 V across the gap", s3.ok && near(Math.abs(s3.parts.get("S")!.voltage), 9, 1e-3), s3.ok ? `${s3.parts.get("S")!.voltage}` : "");
const closed = solveCircuit({ ...open, parts: open.parts.map((p) => (p.id === "S" ? { ...p, closed: true } : p)) });
check("closing it lights the bulb: 9 V / 3 Ω = 3 A", closed.ok && near(closed.parts.get("L")!.current, 3, 1e-4));

// A voltmeter across a resistor reads its voltage and takes no current.
const metered: CircuitModel = { kind: "circuit", parts: [...series.parts, part("V", "voltmeter", "n1", "n2")] };
const s4 = solveCircuit(metered);
check(
  "a voltmeter reads the voltage across what it's beside",
  s4.ok && near(s4.parts.get("V")!.voltage, 2) && s4.parts.get("V")!.current === 0,
);

// A wire straight across the battery is a short circuit.
const short = solveCircuit({
  kind: "circuit",
  parts: [part("B", "battery", "n0", "n1", 6), part("W", "wire", "n1", "n0"), part("R", "resistor", "n1", "n0", 10)],
});
check("a wire across the battery is a short circuit", !short.ok && short.reason === "short");
check(
  "no battery: nothing flows",
  (() => {
    const r = solveCircuit({ kind: "circuit", parts: [part("R", "resistor", "a", "b", 10)] });
    return !r.ok && r.reason === "empty";
  })(),
);
// Two wires side by side are fine (not a short).
const twoWires = solveCircuit({
  kind: "circuit",
  parts: [
    part("B", "battery", "n0", "n1", 6),
    part("W1", "wire", "n1", "n2"),
    part("W2", "wire", "n1", "n2"),
    part("R", "resistor", "n2", "n0", 3),
  ],
});
check(
  "two wires side by side aren't a short",
  twoWires.ok && near(twoWires.total, 2, 1e-4),
  twoWires.ok ? `${twoWires.total}` : twoWires.reason,
);

// ---------------------------------------------------------------- forces

const force = (id: string, size: number, angle: number) => ({ id, label: id, size, angle });
const pushed: ForcesModel = {
  kind: "forces",
  body: { label: "box", mass: 2, x: 0.5, y: 0.5 },
  forces: [force("push", 10, 0), force("friction", 4, 180)],
};
const f1 = solveForces(pushed);
check("10 N right and 4 N left: 6 N right", near(f1.size, 6) && near(f1.angle!, 0) && !f1.balanced);
check("a = F / m = 3 m/s²", near(f1.accel, 3));
check("after 2 s from rest: 6 m, 6 m/s", near(motionAt(f1, 2, 2).x, 6) && near(motionAt(f1, 2, 2).speed, 6));
const hanging: ForcesModel = {
  kind: "forces",
  body: { label: "lamp", mass: 1, x: 0.5, y: 0.5 },
  forces: [force("weight", 9.8, 270), force("tension", 9.8, 90)],
};
const f2 = solveForces(hanging);
check("weight and an equal tension balance", f2.balanced && f2.angle === null && f2.accel === 0);
const corner = solveForces({ kind: "forces", body: { label: "x", mass: 1, x: 0, y: 0 }, forces: [force("a", 3, 0), force("b", 4, 90)] });
check("3 N right and 4 N up make 5 N, 53° up from the right", near(corner.size, 5) && near(corner.angle!, 53.13010235, 1e-6));
check(
  "directions in words",
  directionWord(0) === "right" &&
    directionWord(90) === "up" &&
    directionWord(225) === "down and to the left" &&
    directionWord(null) === "balanced",
);

// ---------------------------------------------------------------- slopes

const slope = (angle: number, mu: number, mass = 2): SlopeModel => ({ kind: "slope", angle, mass, mu, length: 2, low: { x: 0.9, y: 0.9 }, high: { x: 0.1, y: 0.3 }, block: { x: 0.5, y: 0.6 } });
const sl = solveSlope(slope(30, 0));
check("smooth 30° slope: a = g sin 30° = 4.9 m/s²", near(sl.accel, 4.9) && sl.slides);
check("weight 19.6 N; normal reaction W cos 30° = 17.0 N", near(sl.weight, 19.6) && near(sl.normal, 19.6 * Math.cos(Math.PI / 6)));
check("2 m from rest: t = √(2s/a) ≈ 0.904 s", near(sl.time!, Math.sqrt(4 / 4.9)));
const rough = solveSlope(slope(30, 0.2));
check("μ = 0.2: a = g(sin 30° − 0.2 cos 30°) ≈ 3.20 m/s²", near(rough.accel, 9.8 * (0.5 - 0.2 * Math.cos(Math.PI / 6))), `${rough.accel}`);
const stuck = solveSlope(slope(20, 0.5));
check("μ = 0.5 holds a 20° slope: it stays, friction = W sin 20°", !stuck.slides && stuck.accel === 0 && near(stuck.friction, stuck.along) && stuck.time === null);

// ---------------------------------------------------------------- projectiles

const throwIt = (speed: number, angle: number, height = 0): ProjectileModel => ({ kind: "projectile", speed, angle, height, launch: { x: 0.1, y: 0.8 } });
const p45 = solveProjectile(throwIt(10, 45));
check("10 m/s at 45° from the ground: range v²/g = 10.2 m", near(p45.range, 100 / 9.8, 1e-6));
check("time in the air 2u sin θ / g = 1.44 s", near(p45.time, (2 * 10 * Math.sin(Math.PI / 4)) / 9.8));
check("highest point u² sin² θ / 2g = 2.55 m", near(p45.peak, (100 * 0.5) / (2 * 9.8)));
const cliff = solveProjectile(throwIt(5, 0, 20));
check("thrown level off a 20 m cliff: falls for √(2h/g) = 2.02 s, lands 10.1 m out", near(cliff.time, Math.sqrt(40 / 9.8)) && near(cliff.range, 5 * Math.sqrt(40 / 9.8)));
check("it's on the ground when it lands, and at the top half way (from the ground)", near(projectileAt(throwIt(10, 45), p45, p45.time).y, 0, 1e-6) && near(projectileAt(throwIt(10, 45), p45, p45.time / 2).y, p45.peak));

// ---------------------------------------------------------------- springs and pendulums

const spring: SpringModel = { kind: "spring", k: 40, mass: 0.4, amplitude: 0.05, anchor: { x: 0.5, y: 0.1 }, end: { x: 0.5, y: 0.7 } };
const sp = solveSpring(spring);
check("spring: T = 2π√(m/k) = 2π√0.01 = 0.628 s", near(sp.period, 2 * Math.PI * 0.1));
check("it stretches mg/k = 9.8 cm holding still", near(sp.stretch, 0.098));
check("fastest Aω = 0.05 × 10 = 0.5 m/s", near(sp.maxSpeed, 0.5));
const pend: PendulumModel = { kind: "pendulum", length: 1, angle: 10, mass: 0.2, pivot: { x: 0.5, y: 0.1 }, bob: { x: 0.6, y: 0.8 } };
const pe = solvePendulum(pend);
check("1 m pendulum: T ≈ 2π√(1/9.8) = 2.01 s", near(pe.simple, 2 * Math.PI * Math.sqrt(1 / 9.8)) && pe.period > pe.simple && pe.period < pe.simple * 1.003);
check("a wide swing takes longer (60°: about 7% more)", (() => {
  const wide = solvePendulum({ ...pend, angle: 60 });
  return wide.period / wide.simple > 1.065 && wide.period / wide.simple < 1.08;
})());
check("it starts at its full swing and is straight down a quarter of the way through", near(pendulumAt(pend, pe, 0), 10) && Math.abs(pendulumAt(pend, pe, pe.period / 4)) < 1e-9);

// ---------------------------------------------------------------- lenses and mirrors

const lens = (device: OpticsModel["device"], focal: number, distance: number): OpticsModel => ({ kind: "optics", device, focal, distance, height: 2, axis: 0.5, lens: 0.6, object: 0.2 });
const far = solveOptics(lens("convex lens", 10, 30));
check("convex f = 10, object at 30: image at 15 cm, real", far.ok && near(far.v, 15) && far.real);
check("upside down, half size", far.ok && near(far.m, -0.5) && !far.upright && !far.bigger && imageWords(far) === "real, upside down and smaller");
const magnifier = solveOptics(lens("convex lens", 10, 5));
check("inside the focal length: a virtual, upright, bigger image at −10 cm (a magnifying glass)", magnifier.ok && near(magnifier.v, -10) && !magnifier.real && magnifier.upright && near(magnifier.m, 2));
const diverging = solveOptics(lens("concave lens", 10, 10));
check("concave lens: always virtual, upright and smaller (−5 cm, ×0.5)", diverging.ok && near(diverging.v, -5) && !diverging.real && near(diverging.m, 0.5));
const mirror = solveOptics(lens("concave mirror", 10, 20));
check("concave mirror at 2f: real image at 2f, same size, upside down", mirror.ok && near(mirror.v, 20) && near(mirror.m, -1) && imageWords(mirror) === "real, upside down and the same size");
check("an object at the focus makes no image", !solveOptics(lens("convex lens", 10, 10)).ok);

// ---------------------------------------------------------------- working and predictions

const seriesRead = readSim(series);
const total = seriesRead.readings.find((r) => r.id === "B.I")!;
check("the circuit's working adds the series resistances", total.working[0] === "In series the resistances add: R = 10 Ω + 20 Ω = 30 Ω" && total.working[1] === "I = V ÷ R = 6 V ÷ 30 Ω = 0.2 A", total.working.join(" / "));
check("each resistor shows V = IR", seriesRead.readings.find((r) => r.id === "R2.V")?.working[0] === "V = IR = 0.2 A × 20 Ω = 4 V");
const parallelRead = readSim(parallel);
check("a parallel circuit works back from V ÷ I instead", parallelRead.readings[0].working[0].startsWith("The whole circuit acts like R = V ÷ I"));
const forceRead = readSim(pushed);
check("forces: the resultant's working is Pythagoras", forceRead.readings.find((r) => r.id === "resultant")?.working[0] === "R = √(across² + up²) = √(6² + 0²) = 6 N");
check("and a = F ÷ m", forceRead.readings.find((r) => r.id === "accel")?.working[0] === "a = F ÷ m = 6 N ÷ 2 kg = 3 m/s²");
check("the slope explains why it stays", readSim(slope(20, 0.5)).readings.find((r) => r.id === "friction")!.working[1].includes("holds") || readSim(slope(20, 0.5)).readings.find((r) => r.id === "friction")!.working[1].includes("stays"));
check("a lens's working uses 1/f = 1/u + 1/v", readSim(lens("convex lens", 10, 30)).readings.find((r) => r.id === "v")!.working[0].startsWith("1/f = 1/u + 1/v"));
check("every kind has readings to predict", [series, pushed, slope(30, 0), throwIt(10, 45), spring, pend, lens("convex lens", 10, 30)].every((m) => readSim(m).readings.some((r) => r.predict)));
const r02 = total;
check("a guess within 5% is right", guessRight(0.21, r02) && guessRight(0.19, r02) && !guessRight(0.22, r02) && !guessRight(NaN, r02));
check("every new kind passes the schema", [slope(30, 0.2), throwIt(10, 45), spring, pend, lens("convex mirror", 5, 8)].every((m) => simModelSchema.safeParse(m).success));

// ---------------------------------------------------------------- re-reading keeps your changes

const edited = noteEdit({ ...series, parts: series.parts.map((p) => (p.id === "R1" ? { ...p, value: 50 } : p)) }, "R1.value");
check("a change is noted once", noteEdit(edited, "R1.value").edited!.length === 1);
// The AI reads it again with new ids and a bulb added; R1 is drawn in about the same place.
const reread: CircuitModel = {
  kind: "circuit",
  parts: [
    { ...part("P1", "battery", "a", "b", 6), x: 0.5, y: 0.5 },
    { ...part("P2", "resistor", "b", "c", 10), x: 0.52, y: 0.48 },
    { ...part("P3", "resistor", "c", "d", 20), x: 0.9, y: 0.9 },
    { ...part("P4", "bulb", "d", "a", 4), x: 0.1, y: 0.1 },
  ],
};
const merged = mergeRead(edited, reread) as CircuitModel;
check("re-reading keeps the 50 Ω you typed for the resistor drawn there", merged.parts.find((p) => p.id === "P2")?.value === 50 && merged.edited?.[0] === "P2.value", JSON.stringify(merged.parts.map((p) => [p.id, p.value])));
check("and takes the rest (and the new bulb) from the drawing", merged.parts.find((p) => p.id === "P3")?.value === 20 && merged.parts.some((p) => p.kind === "bulb"));
check("nothing changed by hand: the new reading as it is", mergeRead(series, reread) === reread);
const slopeEdited = noteEdit({ ...slope(30, 0.2), mu: 0.4 }, "mu");
const slopeAgain = mergeRead(slopeEdited, slope(35, 0.1)) as SlopeModel;
check("a slope keeps the friction you set, and takes the new angle", slopeAgain.mu === 0.4 && slopeAgain.angle === 35);
check("a different kind of diagram starts fresh", mergeRead(slopeEdited, throwIt(5, 10)).kind === "projectile");

// ---------------------------------------------------------------- numbers with units

check("0.2 A", si(0.2, "A") === "200 mA", si(0.2, "A"));
check("6 V", si(6, "V") === "6 V");
check("1500 Ω", si(1500, "Ω") === "1.5 kΩ", si(1500, "Ω"));
check("0 stays 0", si(0, "W") === "0 W");
check("three significant figures", si(1 / 3, "A") === "333 mA" && si(12.345, "V") === "12.3 V", `${si(1 / 3, "A")} ${si(12.345, "V")}`);

// ---------------------------------------------------------------- lecture audio

const rate = 16000;
const samples = new Float32Array(rate * 25); // 25 s
for (let i = 0; i < samples.length; i++) samples[i] = Math.sin((i / rate) * 2 * Math.PI * 440) * 0.5;
const chunks = chunkSamples(samples, rate, 10);
check("25 s in 10 s chunks: three, the last 5 s", chunks.length === 3 && chunks[2].samples.length === rate * 5 && chunks[1].offset === 10);
const wav = encodeWav(chunks[0].samples, rate);
const view = new DataView(wav);
const tag = (o: number) => String.fromCharCode(...new Uint8Array(wav, o, 4));
check(
  "a chunk becomes a 16-bit mono WAV",
  tag(0) === "RIFF" &&
    tag(8) === "WAVE" &&
    view.getUint16(22, true) === 1 &&
    view.getUint32(24, true) === rate &&
    view.getUint16(34, true) === 16,
);
check("its length is right", wav.byteLength === 44 + rate * 10 * 2 && view.getUint32(40, true) === rate * 10 * 2);
check(
  "samples are scaled to 16 bits",
  Math.abs(view.getInt16(44 + 2 * 4, true) - Math.round(Math.sin((4 / rate) * 2 * Math.PI * 440) * 0.5 * 32767)) <= 1,
);

// ---------------------------------------------------------------- lecture layout

const plan: LecturePlan = {
  title: "Waves",
  summary: "What waves are, how they're measured, and the wave equation.",
  topics: [
    {
      title: "What a wave is",
      start: 0,
      points: ["A wave carries energy, not matter", "Transverse and longitudinal waves"],
      equations: [],
      terms: [{ term: "Amplitude", meaning: "The biggest distance from rest", at: 40 }],
    },
    {
      title: "The wave equation",
      start: 312,
      points: ["Speed is frequency times wavelength"],
      equations: [{ latex: "v = f\\lambda", note: "the wave equation", at: 330 }],
      terms: [],
    },
  ],
  cards: [
    { front: "What does a wave carry?", back: "Energy, not matter", at: 20 },
    { front: "Write the wave equation", back: "v = fλ", at: 330 },
  ],
};
const segments = [
  { start: 0, end: 4.2, text: "Today we're looking at waves." },
  { start: 312, end: 318, text: "Now the wave equation." },
];
check(
  "the transcript goes to the AI with times",
  transcriptText(segments).startsWith("[0:00] Today") && transcriptText(segments).includes("[5:12] Now"),
);
const map = lectureMindmap(plan);
const ran = runOrbit(map);
check("the mind map's Orbit code runs", ran.ok, ran.ok ? "" : ran.error.message);
if (ran.ok)
  check(
    "the map has the lecture in the middle and a branch per topic",
    ran.map.root.label === "Waves" && ran.map.root.children.length === 2,
    ran.map.root.label,
  );
const parts = lectureLayout(plan, {
  media: { id: "rec1", kind: "voice", duration: 600 },
  math: (latex) => ({ width: latex.length * 0.5, height: 1.2 }),
});
const frames = parts.filter((p) => p.type === "frame");
check("one frame for the overview and one per topic", frames.length === 3, `${frames.length}`);
check(
  "frames in order, titled",
  frames.map((f) => (f as { title: string }).title).join("|") === "Waves|1. What a wave is|2. The wave equation",
);
const cued = parts.filter((p) => p.type === "text" && (p as { cue?: { t: number } }).cue);
check(
  "each topic heading plays the recording from its moment",
  cued.some((p) => (p as { cue: { t: number; media: string } }).cue.t === 312 && (p as { cue: { media: string } }).cue.media === "rec1"),
);
check("the overview lists the topics, each with its moment", cued.filter((p) => (p as { cue: { t: number } }).cue.t === 0).length >= 2);
const eq = parts.find((p) => p.type === "math") as { source: string; syntax: string } | undefined;
check("equations are typeset as LaTeX", eq?.source === "v = f\\lambda" && eq.syntax === "tex");
check("flashcards come with it", parts.filter((p) => p.type === "flashcard").length === 2);
check(
  "the recording's player is on the overview",
  parts.some((p) => p.type === "voice"),
);
check(
  "a mind map sits beside the overview",
  parts.some((p) => p.type === "mindmap"),
);
const noMedia = lectureLayout(plan, { media: null, math: () => ({ width: 3, height: 1 }) });
check(
  "without a recording kept, times are written in, not played",
  !noMedia.some((p) => p.type === "text" && (p as { cue?: unknown }).cue) &&
    noMedia.some((p) => p.type === "text" && /5:12/.test((p as { text: string }).text)),
);
check(
  "everything fits inside its frame",
  (() => {
    for (const f of frames as { x: number; y: number; w: number; h: number }[]) {
      const inside = parts.filter(
        (p) =>
          p.type === "text" &&
          (p as { x: number }).x >= f.x &&
          (p as { x: number }).x < f.x + f.w &&
          (p as { y: number }).y >= f.y &&
          (p as { y: number }).y < f.y + f.h,
      );
      if (!inside.length) return false;
    }
    return true;
  })(),
);

// ---------------------------------------------------------------- faster and safer transcription

const asyncChecks = (async () => {
  // At most three at once.
  let running = 0;
  let most = 0;
  const done: number[] = [];
  await pool([0, 1, 2, 3, 4, 5, 6], 3, async (i) => {
    running++;
    most = Math.max(most, running);
    await new Promise((r) => setTimeout(r, 5 + (i % 3) * 3));
    done.push(i);
    running--;
  });
  check("pieces go three at a time", most === 3 && done.length === 7);
  // The first error stops new ones and comes out at the end.
  const started: number[] = [];
  const err = await pool([0, 1, 2, 3, 4, 5], 2, async (i) => {
    started.push(i);
    await new Promise((r) => setTimeout(r, 2));
    if (i === 1) throw new Error("boom");
  }).catch((e) => e);
  check("a failure stops new pieces starting, and is reported", err instanceof Error && err.message === "boom" && started.length < 6, started.join(","));
  // Retries: a dropped connection is tried again, waiting longer each time.
  const waits: number[] = [];
  let tries = 0;
  const got = await withRetries(
    async () => {
      if (++tries < 3) throw new TypeError("network");
      return "ok";
    },
    { wait: async (ms) => void waits.push(ms) },
  );
  check("a dropped connection is tried again, backing off", got === "ok" && tries === 3 && waits.join(",") === "1500,3000");
  const waited: number[] = [];
  let busy = 0;
  await withRetries(
    async () => {
      if (++busy < 2) throw new RetryAfter("busy", 7000);
      return 1;
    },
    { wait: async (ms) => void waited.push(ms) },
  );
  check("'too many requests' waits as long as it asks", waited.join(",") === "7000");
  let refused = 0;
  const gaveUp = await withRetries(
    async () => {
      refused++;
      throw new GiveUp("bad key");
    },
    { wait: async () => {} },
  ).catch((e) => e);
  check("a problem retrying won't fix isn't retried", gaveUp instanceof GiveUp && refused === 1);
  let always = 0;
  await withRetries(
    async () => {
      always++;
      throw new Error("down");
    },
    { wait: async () => {}, tries: 4 },
  ).catch(() => {});
  check("it gives up after four tries", always === 4);
})();
const job = { key: "k", name: "n", savedAt: 0, total: 4, pieces: { 0: [{ start: 0, end: 1, text: "a" }], 2: [{ start: 600, end: 601, text: "c" }] } };
check("carrying on sends only the pieces not written down", piecesLeft(job, 4).join(",") === "1,3" && piecesLeft(null, 2).join(",") === "0,1");
check("pieces come back together in order", allSegments({ ...job, pieces: { 2: [{ start: 600, end: 601, text: "c" }], 0: [{ start: 0, end: 1, text: "a" }] } }).map((x) => x.text).join("") === "ac");

// ---------------------------------------------------------------- the transcript panel

const kept = keepTranscript([{ start: 1.234, end: 0.5, text: "  hello  " }]);
check("a kept transcript is tidied", kept[0].start === 1.2 && kept[0].end === 1.2 && kept[0].text === "hello");
const lines = [{ start: 0 }, { start: 4 }, { start: 9 }];
check("the line playing is the last one started", lineAt(lines, 0) === 0 && lineAt(lines, 5) === 1 && lineAt(lines, 30) === 2 && lineAt([], 3) === -1);

void asyncChecks.then(() => {
  console.log(`ai features: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
});
