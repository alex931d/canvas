// Voice notes: the replay plays the writing done while one was recorded at
// its real pace, starting with the voice; the note's drawing helpers.
// Run: npx tsx e2e/test-voice.ts
import { audioAt, buildTimeline, sceneAt, stepAt } from "../src/lib/canvas/replay";
import { assetIdsOf, drawingDataSchema, isAssetElement, type CanvasElement } from "../src/lib/canvas/schema";
import { clock, onVoicePlay, voiceBars } from "../src/lib/canvas/voice";

let failures = 0;
function check(label: string, cond: boolean, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`);
  if (!cond) failures++;
}

const T = 1_765_000_000_000;
const stroke = (id: string, ts?: number, dur = 400): CanvasElement =>
  ({ id, type: "stroke", color: "#000", size: 3, points: [0, 0, 10, 10, 20, 0], ...(ts ? { ts, dur } : {}) }) as CanvasElement;
const voice = {
  id: "v1",
  type: "voice",
  assetId: "6f1f7a3e-5a55-4b4f-9a4e-0f6f0f6f0f6f",
  x: 0,
  y: 0,
  w: 236,
  h: 60,
  duration: 5,
  recordedAt: T,
  color: "#201f24",
} as CanvasElement;

// Written before, then two strokes while talking, the note itself (added on Stop), then more writing.
const els = [stroke("a", T - 60_000), stroke("b", T + 1000, 400), stroke("c", T + 3000, 300), voice, stroke("d", T + 20_000)];
const tl = buildTimeline(els);
const at = (id: string) => tl.steps[tl.byId.get(id)!];
const s0 = tl.audio[0]?.start ?? NaN;

check("the voice note is in the replay's sound", tl.audio.length === 1 && tl.audio[0].duration === 5000);
check("it starts after what was written before", s0 > at("a").end, `${s0} vs ${at("a").end}`);
check("the note shows up as its voice starts", at("v1").start === s0);
check(
  "writing while talking keeps its real timing",
  at("b").start - s0 === 1000 && at("c").start - s0 === 3000,
  `${at("b").start - s0}, ${at("c").start - s0}`,
);
check("and its real speed", at("b").end - at("b").start === 400);
check("later writing waits for the voice to finish", at("d").start >= s0 + 5000, `${at("d").start} vs ${s0 + 5000}`);
check(
  "steps are in start order",
  tl.steps.every((s, i) => i === 0 || s.start >= tl.steps[i - 1].start),
);
check("stepping still finds the right step", tl.steps[stepAt(tl, at("c").start + 1)].id === "c");
check("halfway through, the voice is 2 s in", audioAt(tl, s0 + 2000)[0]?.offset === 2000);
check("outside its stretch nothing sounds", audioAt(tl, s0 - 1).length === 0 && audioAt(tl, s0 + 5001).length === 0);
{
  const scene = sceneAt(els, tl, s0 + 1500).map((e) => e.id);
  check(
    "mid-voice, the board shows what was written so far",
    scene.includes("a") && scene.includes("v1") && !scene.includes("c") && !scene.includes("d"),
    scene.join(","),
  );
}
{
  const none = buildTimeline([stroke("a", T), { ...voice, recordedAt: undefined } as CanvasElement]);
  check("a note without a recording time just appears in turn", none.audio.length === 0 && none.steps.length === 2);
}

check(
  "a drawing with a voice note in it is valid",
  drawingDataSchema.safeParse({ version: 2, background: "#ffffff", elements: [voice] }).success,
);
check(
  "a lecture recording can be an hour long (Lecture to board)",
  drawingDataSchema.safeParse({ version: 2, background: "#ffffff", elements: [{ ...voice, duration: 3600 }] }).success,
);
check(
  "but not over three hours",
  !drawingDataSchema.safeParse({ version: 2, background: "#ffffff", elements: [{ ...voice, duration: 4 * 3600 }] }).success,
);
check(
  "its recording is one of the drawing's files",
  isAssetElement(voice) && assetIdsOf([voice]).has((voice as { assetId: string }).assetId),
);

check("lengths read like a clock", clock(0) === "0:00" && clock(65) === "1:05" && clock(599.6) === "10:00");
const bars = voiceBars("v1");
check(
  "a note's look is the same each time",
  JSON.stringify(bars) === JSON.stringify(voiceBars("v1")) && JSON.stringify(bars) !== JSON.stringify(voiceBars("v2")),
);
check(
  "its bars are a sensible height",
  bars.every((b) => b >= 0.2 && b <= 1),
);
const v = voice as Extract<CanvasElement, { type: "voice" }>;
check("tapping the play button plays it", onVoicePlay(v, { x: 30, y: 30 }));
check("tapping the middle doesn't", !onVoicePlay(v, { x: 140, y: 30 }));

console.log(`\nvoice: ${failures ? `${failures} failed` : "all passed"}`);
process.exit(failures ? 1 : 0);
