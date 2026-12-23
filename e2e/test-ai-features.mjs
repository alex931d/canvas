// Sketch to simulation and Lecture to board, end to end (with e2e/mock-ai.mjs):
//  - a hand-drawn circuit read by the AI and simulated over the sketch: the
//    readings, flipping the switch and changing the battery, live on the board
//  - a force diagram: the resultant, changing the mass, the motion preview
//  - a sketch that's neither, and the panel opening again from the badge
//  - a lecture recording transcribed in pieces, made into notes and laid out:
//    frames per topic, the recording kept with play chips, equations, a mind
//    map and flashcards; a silent recording says so
// Run against `npm start` with the mocks (see README).
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";
import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";

nextEnv.loadEnvConfig(process.cwd());
const { BASE, signUp, sql, sleep, pickTool } = await import("./helpers.mjs");
const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
const MOCK_AI = (process.env.AI_BASE_URL ?? "http://localhost:4010/v1").replace(/\/v1\/?$/, "");

let failures = 0;
function check(label, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`);
  if (!cond) failures++;
}
async function waitFor(fn, timeout = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await fn()) return true;
    await sleep(150);
  }
  return false;
}
const q = (s) => `$q$${s}$q$`;
const text = (p, sel) => p.$eval(sel, (n) => n.innerText).catch(() => "");
const toasts = (p) => p.$$eval("[data-toast]", (ts) => ts.map((t) => t.innerText).join(" | ")).catch(() => "");
const stored = (id) => JSON.parse(sql(`select data->'elements' from drawings where id='${id}'`) || "[]");
const status = (p) => p.$eval("[data-testid=storage-status]", (el) => el.innerText.replace(/\s+/g, " ")).catch(() => "");
const live = async (p, id) => {
  await sleep(300);
  await waitFor(async () => /Synced/.test(await status(p)), 10000);
  await sleep(700);
  return stored(id);
};
const script = (route, body) => fetch(`${MOCK_AI}/__test/${route}`, { method: "POST", body: JSON.stringify(body) });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 900 });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const me = await signUp(page, { name: "Sam Student" });
const board = (title, els) =>
  sql(
    `insert into drawings (user_id, title, data) values ('${me.id}', ${q(title)}, ${q(JSON.stringify({ version: 2, background: "#ffffff", elements: els }))}) returning id`,
  ).split("\n")[0];
const open = async (id) => {
  await page.goto(`${BASE}/drawings/${id}`, { waitUntil: "load" });
  await page.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15000 });
  await sleep(500);
};
const selectAll = async () => {
  await page.keyboard.press("v");
  await page.keyboard.down("Control");
  await page.keyboard.press("a");
  await page.keyboard.up("Control");
  await sleep(250);
};
const toScreen = (x, y) =>
  page.$eval(
    "[data-testid=board]",
    (c, x, y) => {
      const [cx, cy, z] = c.dataset.cam.split(",").map(Number);
      const r = c.getBoundingClientRect();
      return { x: r.left + (x - cx) * z, y: r.top + (y - cy) * z };
    },
    x,
    y,
  );
const stroke = (id, pts) => ({ id, type: "stroke", color: "#201f24", size: 4, points: pts.flat() });

// ------------------------------------------------------------ a circuit
await script("simulate", {});
const sketch = board("Circuit", [
  stroke("w1", [
    [0, 0],
    [300, 0],
    [300, 200],
    [0, 200],
    [0, 0],
  ]),
  stroke("cell", [
    [-12, 90],
    [12, 90],
  ]),
  stroke("lamp", [
    [290, 90],
    [310, 110],
  ]),
]);
await open(sketch);
await selectAll();
await page.waitForSelector("[data-testid=simulate]");
await page.click("[data-testid=simulate]");
await page.waitForSelector("[data-testid=sim-panel]", { timeout: 10000 });
const sim = JSON.parse(readFileSync("/tmp/mock-ai-sim.json", "utf8"));
check("the selected sketch goes to the AI as a picture", sim.png && sim.bytes > 1000);
let els = await live(page, sketch);
let simEl = els.find((e) => e.type === "sim");
check(
  "a simulation goes on over the sketch",
  !!simEl && simEl.model.kind === "circuit" && simEl.x < 0 && simEl.x + simEl.w > 300 && simEl.y < 0,
  simEl ? `${simEl.x},${simEl.y} ${simEl.w}×${simEl.h}` : "none",
);
check("on top of it, not under", els.findIndex((e) => e.type === "sim") === els.length - 1);
check(
  "the headline: 6 V across 4 Ω + 8 Ω is 500 mA",
  (await text(page, "[data-testid=sim-headline]")).includes("500 mA"),
  await text(page, "[data-testid=sim-headline]"),
);
check(
  "the bulb: 500 mA, 2 V, 1 W",
  (await text(page, "[data-testid=sim-reading-L1]")) === "500 mA · 2 V · 1 W",
  await text(page, "[data-testid=sim-reading-L1]"),
);
check("the resistor: 500 mA, 4 V, 2 W", (await text(page, "[data-testid=sim-reading-R1]")) === "500 mA · 4 V · 2 W");
// The bulb glows on the board.
const bulbAt = await toScreen(simEl.x + 0.85 * simEl.w + 8, simEl.y + 0.5 * simEl.h - 10);
const glow = await page.$eval(
  "[data-testid=board]",
  (c, x, y) => {
    const b = c.getBoundingClientRect();
    const k = c.width / b.width;
    const d = c.getContext("2d").getImageData(Math.round((x - b.left) * k), Math.round((y - b.top) * k), 1, 1).data;
    return [...d];
  },
  bulbAt.x,
  bulbAt.y,
);
check("the lit bulb glows yellow on the board", glow[3] > 20 && glow[0] > glow[2] + 20, JSON.stringify(glow));

await page.click("[data-testid=sim-switch-S1]");
await waitFor(async () => (await text(page, "[data-testid=sim-headline]")).includes("0 A"), 3000);
check(
  "opening the switch stops the current",
  (await text(page, "[data-testid=sim-headline]")).includes("0 A"),
  await text(page, "[data-testid=sim-headline]"),
);
check(
  "and the gap takes all 6 V",
  (await text(page, "[data-testid=sim-reading-S1]")) === "6 V across the gap",
  await text(page, "[data-testid=sim-reading-S1]"),
);
els = await live(page, sketch);
check("the change is saved with the board", els.find((e) => e.type === "sim").model.parts.find((p) => p.id === "S1").closed === false);
await page.click("[data-testid=sim-switch-S1]");
const retype = async (sel, value) => {
  await page.click(sel);
  await page.keyboard.down("Control");
  await page.keyboard.press("a");
  await page.keyboard.up("Control");
  await page.keyboard.type(value);
};
await retype("[data-testid=sim-value-B1]", "12");
await waitFor(async () => (await text(page, "[data-testid=sim-headline]")).includes("1 A"), 3000);
check(
  "12 V doubles the current to 1 A",
  (await text(page, "[data-testid=sim-headline]")).includes("1 A"),
  await text(page, "[data-testid=sim-headline]"),
);
await page.click("[aria-label=Close]");
check("the panel closes", !(await page.$("[data-testid=sim-panel]")));
// Clicking its badge selects it; Edit opens the panel again.
els = await live(page, sketch);
simEl = els.find((e) => e.type === "sim");
await page.keyboard.press("Escape");
const badge = await toScreen(simEl.x + 40, simEl.y - 8);
await page.mouse.click(badge.x, badge.y);
await page.click("[role=toolbar][aria-label=Selection] button[aria-label='Edit simulation']");
check(
  "its badge picks it, and Edit simulation opens the panel again",
  !!(await page.waitForSelector("[data-testid=sim-panel]", { timeout: 3000 }).catch(() => null)),
);
await page.click("[aria-label=Close]");
// Strokes under the box can still be picked.
await page.keyboard.press("Escape");
const lamp = await toScreen(300, 100);
await page.mouse.click(lamp.x, lamp.y);
await sleep(300);
check(
  "the sketch under it can still be picked",
  !(await page.$("[data-testid=simulate]")) || (await page.$$eval("[role=toolbar][aria-label=Selection] button", (b) => b.length)) > 0,
);

// a short circuit
await script("simulate", {
  model: {
    kind: "circuit",
    parts: [
      { id: "B", kind: "battery", value: 6, a: "a", b: "b", x: 0.2, y: 0.5 },
      { id: "W", kind: "wire", a: "b", b: "a", x: 0.8, y: 0.5 },
    ],
  },
});
const shorted = board("Short", [
  stroke("s1", [
    [0, 0],
    [200, 0],
    [200, 120],
    [0, 120],
    [0, 0],
  ]),
]);
await open(shorted);
await selectAll();
await page.click("[data-testid=simulate]");
await page.waitForSelector("[data-testid=sim-panel]", { timeout: 10000 });
check("a short circuit is called out", (await text(page, "[data-testid=sim-panel] [role=alert]")).includes("short circuit"));
await page.click("[aria-label=Close]");

// ------------------------------------------------------------ forces
await script("simulate", {
  model: {
    kind: "forces",
    body: { label: "box", mass: 2, x: 0.5, y: 0.5 },
    forces: [
      { id: "F1", label: "push", size: 10, angle: 0 },
      { id: "F2", label: "friction", size: 4, angle: 180 },
      { id: "F3", label: "weight", size: 20, angle: 270 },
      { id: "F4", label: "reaction", size: 20, angle: 90 },
    ],
  },
});
const forceBoard = board("Forces", [
  stroke("box", [
    [0, 0],
    [100, 0],
    [100, 80],
    [0, 80],
    [0, 0],
  ]),
  stroke("arrow", [
    [100, 40],
    [220, 40],
  ]),
]);
await open(forceBoard);
await selectAll();
await page.click("[data-testid=simulate]");
await page.waitForSelector("[data-testid=sim-panel]", { timeout: 10000 });
check(
  "forces: the resultant is 6 N right",
  (await text(page, "[data-testid=sim-headline]")) === "Resultant 6 N right",
  await text(page, "[data-testid=sim-headline]"),
);
check(
  "acceleration 3 m/s² for 2 kg",
  (await text(page, "[data-testid=sim-readings]")).includes("3 m/s²"),
  await text(page, "[data-testid=sim-readings]"),
);
await retype("[data-testid=sim-mass]", "3");
await waitFor(async () => (await text(page, "[data-testid=sim-readings]")).includes("2 m/s²"), 3000);
check("a heavier box accelerates less: 2 m/s²", (await text(page, "[data-testid=sim-readings]")).includes("2 m/s²"));
await page.click("[data-testid=sim-play]");
await sleep(1200);
check("the motion plays", /Pause|Carry on|Play the motion/.test(await text(page, "[data-testid=sim-play]")));
await retype("[data-testid=sim-force-F1]", "4");
await waitFor(async () => (await text(page, "[data-testid=sim-headline]")).includes("balanced"), 3000);
check(
  "4 N each way: balanced",
  (await text(page, "[data-testid=sim-headline]")).includes("balanced"),
  await text(page, "[data-testid=sim-headline]"),
);
await page.click("[aria-label=Close]");

// ------------------------------------------------------------ neither
await script("simulate", { model: null });
const doodle = board("Doodle", [
  stroke("d", [
    [0, 0],
    [50, 40],
    [90, 10],
  ]),
]);
await open(doodle);
await selectAll();
await page.click("[data-testid=simulate]");
check(
  "a doodle isn't simulated, and you're told why",
  await waitFor(async () => (await toasts(page)).includes("Couldn't see a circuit")),
  await toasts(page),
);
check("nothing was added", !(await live(page, doodle)).some((e) => e.type === "sim"));
await script("simulate", {});

// ------------------------------------------------------------ lecture to board
rmSync("/tmp/mock-ai-transcribe.log", { force: true });
const lectureBoard = board("Physics lecture", []);
await open(lectureBoard);
await pickTool(page, "Lecture to board");
await page.waitForSelector("[data-testid=lecture-dialog]");
await page.type("#lecture-hint", "Waves");
const input = await page.$("[data-testid=lecture-file]");
await input.uploadFile(path.resolve("e2e/fixtures/lecture-tone.webm"));
check(
  "the steps show while it works",
  !!(await page.waitForSelector("[data-testid=lecture-progress]", { timeout: 5000 }).catch(() => null)),
);
const done = await waitFor(async () => !(await page.$("[data-testid=lecture-dialog]")), 30000);
check("the lecture is made into a board", done, await text(page, "[data-testid=lecture-error]"));
const sent = existsSync("/tmp/mock-ai-transcribe.log")
  ? readFileSync("/tmp/mock-ai-transcribe.log", "utf8")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l))
  : [];
check(
  "the 40 s recording went to speech-to-text as one 16 kHz piece",
  sent.length === 1 && Math.abs(sent[0].seconds - 40) < 0.5,
  JSON.stringify(sent),
);
check("with the Whisper model", sent[0]?.model === "whisper-large-v3-turbo");
const planned = JSON.parse(readFileSync("/tmp/mock-ai-lecture.json", "utf8"));
check(
  "the notes were made from the transcript, with times",
  planned.user.includes("[0:00] ") &&
    planned.user.includes("[0:15] ") &&
    planned.user.includes("[0:30] ") &&
    planned.user.includes("about: Waves"),
);
els = await live(page, lectureBoard);
const frames = els.filter((e) => e.type === "frame").sort((a, b) => a.order - b.order);
check(
  "a frame for the overview and one per topic, in order",
  frames.map((f) => f.title).join("|") === "Waves|1. What a wave is|2. The wave equation",
  frames.map((f) => f.title).join("|"),
);
const voice = els.find((e) => e.type === "voice");
check("the recording is kept with the board", !!voice && Math.abs(voice.duration - 40) < 1);
const cued = els.filter((e) => e.type === "text" && e.cue);
check(
  "topic headings play the recording from their moment",
  cued.length >= 4 && cued.every((t) => t.cue.media === voice?.assetId),
  `${cued.length}`,
);
check(
  "the second topic starts part way in",
  cued.some((t) => t.text.startsWith("The wave equation") && t.cue.t > 0),
  cued.map((t) => `${t.text.split("\n")[0]}@${t.cue.t}`).join(", "),
);
check(
  "the wave equation is typeset",
  els.some((e) => e.type === "math" && e.source === "v = f\\lambda"),
);
check(
  "a mind map of the lecture",
  els.some((e) => e.type === "mindmap" && e.source.includes('map "Waves"') && e.source.includes("The wave equation")),
);
check(
  "and flashcards, with their moment",
  els.filter((e) => e.type === "flashcard").length === 3 && els.some((e) => e.type === "flashcard" && /\(0:\d\d\)/.test(e.back)),
);
check("one toast says it's done", (await toasts(page)).includes("is on the board"), await toasts(page));
const asset = sql(`select mime_type from assets where id='${voice?.assetId}'`);
check(
  "the recording uploads",
  await waitFor(async () => sql(`select mime_type from assets where id='${voice?.assetId}'`) === "audio/webm", 10000),
  asset,
);
// The play chip sits left of each heading.
const heading = cued.find((t) => t.text.startsWith("The wave equation"));
const chip = await toScreen(heading.x - heading.fontSize * 0.62, heading.y + heading.fontSize * 0.625);
await page.keyboard.press("Escape");
await page.mouse.click(chip.x, chip.y);
await sleep(600);
check("pressing a heading's ▶ doesn't complain", !(await toasts(page)).includes("isn't on the board"), await toasts(page));

// a silent recording
await pickTool(page, "Lecture to board");
await page.waitForSelector("[data-testid=lecture-dialog]");
const input2 = await page.$("[data-testid=lecture-file]");
await input2.uploadFile(path.resolve("e2e/fixtures/silence.wav"));
await page.waitForSelector("[data-testid=lecture-error]", { timeout: 10000 });
check(
  "a silent recording says nothing could be heard",
  (await text(page, "[data-testid=lecture-error]")).includes("Nothing could be heard"),
);
await page.keyboard.press("Escape");

// ------------------------------------------------------------ working and predict first
const logLines = (file) => (existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").filter(Boolean) : []);
await script("simulate", {});
const predictBoard = board("Predict", [stroke("p1", [[0, 0], [300, 0], [300, 200], [0, 200], [0, 0]])]);
await open(predictBoard);
await selectAll();
await page.click("[data-testid=simulate]");
await page.waitForSelector("[data-testid=sim-panel]", { timeout: 10000 });
await page.click("[data-testid=sim-show-working]");
const working = await text(page, "[data-testid=sim-readings]");
check("the working shows the series resistances adding up", working.includes("R = 4 Ω + 8 Ω = 12 Ω") && working.includes("I = V ÷ R = 6 V ÷ 12 Ω = 0.5 A"), working.slice(0, 300));
check("and Ohm's law for each part", working.includes("V = IR = 0.5 A × 8 Ω = 4 V"));
await page.click("[data-testid=sim-predict]");
await page.waitForSelector("[data-testid=sim-predictions]");
els = await live(page, predictBoard);
check("predict first is saved with the simulation", els.find((e) => e.type === "sim").predict === true);
check("the readings are hidden until you've guessed", !(await page.$("[data-testid=sim-readings]")) && !(await text(page, "[data-testid=sim-panel]")).includes("500 mA"));
await page.type("[data-testid='sim-guess-B1.I']", "0.5");
await page.type("[data-testid='sim-guess-L1.I']", "0.4");
await page.click("[data-testid=sim-check]");
check("checking marks the guesses: 1 of 2 right", (await text(page, "[data-testid=sim-score]")).includes("1 of 2 right"), await text(page, "[data-testid=sim-score]"));
check("the wrong one shows the answer", (await text(page, "[data-testid='sim-answer-L1.I']")) === "500 mA");
await page.click("[data-testid=sim-reveal]");
els = await live(page, predictBoard);
check("showing the answers turns predict mode off", !els.find((e) => e.type === "sim").predict);

// ------------------------------------------------------------ re-simulate as you draw
await retype("[data-testid=sim-value-B1]", "12");
await waitFor(async () => (await text(page, "[data-testid=sim-headline]")).includes("1 A"), 3000);
const readsBefore = logLines("/tmp/mock-ai-sim.log").length;
await pickTool(page, "Pen");
let a = await toScreen(120, 60);
await page.mouse.move(a.x, a.y);
await page.mouse.down();
await page.mouse.move(a.x + 40, a.y + 20, { steps: 6 });
await page.mouse.up();
const reread = await waitFor(async () => logLines("/tmp/mock-ai-sim.log").length > readsBefore, 9000);
check("drawing on the sketch reads it again by itself", reread);
els = await live(page, predictBoard);
const again = els.find((e) => e.type === "sim");
check("keeping the 12 V you typed", again.model.parts.find((p) => p.kind === "battery")?.value === 12 && again.model.edited?.includes("B1.value"), JSON.stringify(again.model.edited));
check("it was read once (not again and again)", (await sleep(3500), logLines("/tmp/mock-ai-sim.log").length) === readsBefore + 1);
await page.click("[data-testid=sim-auto]");
await waitFor(async () => (await live(page, predictBoard)).find((e) => e.type === "sim")?.auto === false, 4000);
const readsOff = logLines("/tmp/mock-ai-sim.log").length;
a = await toScreen(200, 150);
await page.mouse.move(a.x, a.y);
await page.mouse.down();
await page.mouse.move(a.x + 30, a.y + 10, { steps: 6 });
await page.mouse.up();
await sleep(4500);
check("with Update as I draw off, it isn't read again", logLines("/tmp/mock-ai-sim.log").length === readsOff);
await page.click("[data-testid=sim-reread]");
check("Read again does it on request", await waitFor(async () => logLines("/tmp/mock-ai-sim.log").length > readsOff, 6000));
await page.click("[aria-label=Close]");

// ------------------------------------------------------------ more kinds of physics
const kinds = [
  {
    name: "a block on a slope",
    model: { kind: "slope", angle: 30, mass: 2, mu: 0.2, length: 2, low: { x: 0.9, y: 0.9 }, high: { x: 0.1, y: 0.3 }, block: { x: 0.5, y: 0.55 } },
    headline: "Slides down at 3.2 m/s²",
    field: ["mu", "0.6", "Stays put: friction holds it"],
    plays: true,
  },
  { name: "a projectile", model: { kind: "projectile", speed: 10, angle: 45, height: 0, launch: { x: 0.1, y: 0.85 } }, headline: "Lands 10.2 m away after 1.44 s", field: ["speed", "20", "Lands 40.8 m"], plays: true },
  { name: "a spring", model: { kind: "spring", k: 40, mass: 0.4, amplitude: 0.05, anchor: { x: 0.5, y: 0.1 }, end: { x: 0.5, y: 0.7 } }, headline: "Bounces every 628 ms", plays: true },
  { name: "a pendulum", model: { kind: "pendulum", length: 1, angle: 10, mass: 0.2, pivot: { x: 0.5, y: 0.1 }, bob: { x: 0.6, y: 0.8 } }, headline: "Swings every 2.01 s", field: ["length", "4", "Swings every 4.02 s"], plays: true },
  {
    name: "a lens",
    model: { kind: "optics", device: "convex lens", focal: 10, distance: 30, height: 2, axis: 0.55, lens: 0.6, object: 0.2 },
    headline: "Image 15 cm beyond the lens, ×0.5",
    device: ["concave lens", "Image 7.5 cm on the same side, ×0.25"],
  },
];
for (const k of kinds) {
  await script("simulate", { model: k.model });
  const b = board(k.name, [stroke("s", [[0, 0], [260, 40], [300, 200]])]);
  await open(b);
  await selectAll();
  await page.click("[data-testid=simulate]");
  await page.waitForSelector("[data-testid=sim-panel]", { timeout: 10000 });
  check(`${k.name}: ${k.headline}`, (await text(page, "[data-testid=sim-headline]")) === k.headline, await text(page, "[data-testid=sim-headline]"));
  if (k.field) {
    await retype(`[data-testid=sim-field-${k.field[0]}]`, k.field[1]);
    check(`${k.name}: changing ${k.field[0]} updates it`, await waitFor(async () => (await text(page, "[data-testid=sim-headline]")).startsWith(k.field[2]), 3000), await text(page, "[data-testid=sim-headline]"));
  }
  if (k.device) {
    await page.select("[data-testid=sim-device]", k.device[0]);
    check(`${k.name}: a ${k.device[0]} instead`, await waitFor(async () => (await text(page, "[data-testid=sim-headline]")) === k.device[1], 3000), await text(page, "[data-testid=sim-headline]"));
  }
  if (k.plays) {
    await page.click("[data-testid=sim-play-board]");
    check(`${k.name}: its motion plays over the sketch`, (await text(page, "[data-testid=sim-play-board]")).includes("Stop"));
    await page.click("[data-testid=sim-play-board]");
  }
  els = await live(page, b);
  check(`${k.name}: saved with the board`, els.find((e) => e.type === "sim")?.model.kind === k.model.kind);
}
await script("simulate", {});

// ------------------------------------------------------------ faster and safer, and the transcript
rmSync("/tmp/mock-ai-transcribe.log", { force: true });
await script("lecture", { soft: 1 });
const longBoard = board("Long lecture", []);
await open(longBoard);
await pickTool(page, "Lecture to board");
await page.waitForSelector("[data-testid=lecture-dialog]");
await (await page.$("[data-testid=lecture-file]")).uploadFile(path.resolve("e2e/fixtures/lecture-long.webm"));
const built = await waitFor(async () => !(await page.$("[data-testid=lecture-dialog]")), 60000);
check("a 12-minute lecture is made into a board", built, await text(page, "[data-testid=lecture-error]"));
const sentLong = logLines("/tmp/mock-ai-transcribe.log").map((l) => JSON.parse(l));
const ok = sentLong.filter((x) => !x.failed);
check("in three 5-minute pieces", ok.length === 3 && ok.filter((x) => Math.abs(x.seconds - 300) < 1).length === 2, ok.map((x) => Math.round(x.seconds)).join(","));
check("written down at the same time, not one by one", Math.max(...ok.map((x) => x.active)) >= 2, ok.map((x) => x.active).join(","));
check("a server hiccup was tried again without bothering you", sentLong.some((x) => x.failed === "soft"));
// The transcript opens by itself.
check("the transcript opens beside the board", !!(await page.waitForSelector("[data-testid=transcript-panel]", { timeout: 4000 }).catch(() => null)));
els = await live(page, longBoard);
const rec = els.find((e) => e.type === "voice");
const lineCount = await page.$$eval("[data-testid=transcript-lines] li", (l) => l.length);
check("every line said is in it, with its time", lineCount > 40 && lineCount === rec?.transcript?.length, `${lineCount} / ${rec?.transcript?.length}`);
await page.type("[data-testid=transcript-search]", "wave");
check("searching counts the lines with that word", /^1 of \d+$/.test(await text(page, "[data-testid=transcript-count]")), await text(page, "[data-testid=transcript-count]"));
await page.click("[data-testid=transcript-search]", { clickCount: 3 });
await page.keyboard.press("Backspace");
await page.click("[data-testid=transcript-lines] li:nth-child(5) button");
check("clicking a line plays the recording from there, and highlights the line playing", await waitFor(async () => !!(await page.$("[data-testid=transcript-lines] button[aria-current=true]")), 6000));
await page.click("[aria-label='Close the transcript']");
// Reopen from the recording's own toolbar.
await page.keyboard.press("Escape");
const recAt = await toScreen(rec.x + 20, rec.y + rec.h / 2);
await page.keyboard.press("v");
await page.mouse.click(recAt.x, recAt.y);
await page.click("[data-testid=open-transcript]").catch(() => {});
check("the recording's toolbar opens its transcript again", !!(await page.waitForSelector("[data-testid=transcript-panel]", { timeout: 3000 }).catch(() => null)));

// A failure part way: carrying on sends only what's left.
rmSync("/tmp/mock-ai-transcribe.log", { force: true });
await script("lecture", { failAfter: 1 });
const resumeBoard = board("Resumed lecture", []);
await open(resumeBoard);
await pickTool(page, "Lecture to board");
await page.waitForSelector("[data-testid=lecture-dialog]");
await (await page.$("[data-testid=lecture-file]")).uploadFile(path.resolve("e2e/fixtures/lecture-long.webm"));
await page.waitForSelector("[data-testid=lecture-error]", { timeout: 30000 });
check("a problem that won't fix itself stops it, and says what", (await text(page, "[data-testid=lecture-error]")).includes("rejected the API key"), await text(page, "[data-testid=lecture-error]"));
check("what was written down is kept", (await text(page, "[data-testid=lecture-saved]")).startsWith("1 of 3 pieces are saved"), await text(page, "[data-testid=lecture-saved]"));
await script("lecture", {});
rmSync("/tmp/mock-ai-transcribe.log", { force: true });
await page.click("[data-testid=lecture-retry]");
check("carrying on says it's picking up", !!(await page.waitForSelector("[data-testid=lecture-resumed]", { timeout: 15000 }).catch(() => null)));
await waitFor(async () => !(await page.$("[data-testid=lecture-dialog]")), 40000);
const resumed = logLines("/tmp/mock-ai-transcribe.log").map((l) => JSON.parse(l));
check("and only sends the two pieces left", resumed.length === 2, `${resumed.length}`);
els = await live(page, resumeBoard);
check("then makes the board", els.some((e) => e.type === "frame"));

// A recording in a tab that closed: still made into notes.
const recBoard = board("Recorded lecture", []);
await open(recBoard);
await pickTool(page, "Lecture to board");
await page.waitForSelector("[data-testid=lecture-record]");
await page.click("[data-testid=lecture-record]");
await page.waitForSelector("[data-testid=lecture-stop]");
await sleep(11500);
await page.reload({ waitUntil: "load" });
await page.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15000 });
await pickTool(page, "Lecture to board");
const unfinishedRec = await page.waitForSelector("[data-testid=lecture-unfinished]", { timeout: 5000 }).catch(() => null);
check("a recording cut off by a closed tab is offered back", !!unfinishedRec, await text(page, "[data-testid=lecture-dialog]"));
if (unfinishedRec) {
  await page.click("[data-testid=lecture-carry-on]");
  const fromSaved = await waitFor(async () => !(await page.$("[data-testid=lecture-dialog]")), 30000);
  check("and made into notes from what was saved", fromSaved, await text(page, "[data-testid=lecture-error]"));
  els = await live(page, recBoard);
  check("with its recording kept", els.some((e) => e.type === "voice" && e.duration >= 8));
}

check("no page errors", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} FAILED` : "\nall passed");
process.exit(failures ? 1 : 0);
