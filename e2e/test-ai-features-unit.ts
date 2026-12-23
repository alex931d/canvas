// Unit checks for Sketch to simulation (the circuit and forces solvers, and
// reading numbers) and Lecture to board (audio chunks as WAV, the board laid
// out from a lecture plan, and its mind map).
//   npx tsx e2e/test-ai-features-unit.ts
import { solveCircuit } from "../src/lib/sim/circuit";
import { directionWord, motionAt, solveForces } from "../src/lib/sim/forces";
import { si, type CircuitModel, type ForcesModel } from "../src/lib/sim/model";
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

console.log(`ai features: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
