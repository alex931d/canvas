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
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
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
  (await text(page, "[data-testid=sim-results]")).includes("3 m/s²"),
  await text(page, "[data-testid=sim-results]"),
);
await retype("[data-testid=sim-mass]", "3");
await waitFor(async () => (await text(page, "[data-testid=sim-results]")).includes("2 m/s²"), 3000);
check("a heavier box accelerates less: 2 m/s²", (await text(page, "[data-testid=sim-results]")).includes("2 m/s²"));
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

check("no page errors", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} FAILED` : "\nall passed");
process.exit(failures ? 1 : 0);
