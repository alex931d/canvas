// Voice notes and Photo to board, end to end. Chrome's fake microphone (a
// beep) stands in for a voice; the mock AI (e2e/mock-ai.mjs) types up the
// photo. Run against `npm start` like the other e2e scripts.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
const { signUp, sql, sleep, newBoard, chooseFile } = await import("./helpers.mjs");
const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";

let failures = 0;
function check(label, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`);
  if (!cond) failures++;
}
async function until(fn, timeout = 10_000) {
  const t0 = Date.now();
  let v;
  while (Date.now() - t0 < timeout) {
    v = await fn();
    if (v) return v;
    await sleep(150);
  }
  return v;
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: [
    "--no-sandbox",
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    "--autoplay-policy=no-user-gesture-required",
  ],
});
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 900 });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await signUp(page, { name: "Voice Test" });
await newBoard(page);
await page.waitForFunction(() => /^\/drawings\/[0-9a-f-]{36}$/.test(location.pathname), { timeout: 15_000 });
const id = page.url().split("/drawings/")[1];
await page.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15_000 });
await sleep(500);

const els = () => JSON.parse(sql(`select data->'elements' from drawings where id='${id}'`) || "[]");
const rect = await page.$eval("[data-testid=board]", (c) => {
  const r = c.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
});
const S = (lx, ly) => ({ x: rect.x + lx, y: rect.y + ly });
async function drag(from, to, steps = 12) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++)
    await page.mouse.move(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps + Math.sin(i) * 3);
  await page.mouse.up();
  await sleep(120);
}

// ---------------------------------------------------------------- voice notes
check("the dock has Voice note", (await page.$("[data-testid=tool-dock] [data-items*='Voice note']")) !== null);
await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
await page.keyboard.press("d");
check(
  "D asks where the voice note goes",
  !!(await page.waitForSelector("[data-testid=voice-placing]", { timeout: 4000 }).catch(() => null)),
);
await page.keyboard.press("Escape");
check("Escape cancels it", await until(async () => !(await page.$("[data-testid=voice-placing]")), 3000));

await page.keyboard.press("d");
await page.waitForSelector("[data-testid=voice-placing]");
await page.click("[data-testid=comment-layer]", { offset: { x: 300, y: 500 } });
check("a tap starts recording", !!(await page.waitForSelector("[data-testid=voice-recording]", { timeout: 6000 }).catch(() => null)));
// Write while talking.
await page.keyboard.press("p");
await sleep(600);
await drag(S(500, 250), S(700, 270));
await sleep(700);
await drag(S(500, 320), S(720, 330));
await sleep(1200);
check("the timer counts", /^0:0[2-9]$/.test(await page.$eval("[data-testid=voice-time]", (n) => n.textContent)));
await page.click("[data-testid=voice-stop]");
check("Stop ends the recording", await until(async () => !(await page.$("[data-testid=voice-recording]")), 4000));
const note = await until(() => els().find((e) => e.type === "voice"), 10_000);
check("a voice note is on the board", !!note);
check("it knows how long it is", note && note.duration >= 2.5 && note.duration <= 6, note && `${note.duration} s`);
const strokes = els().filter((e) => e.type === "stroke");
check(
  "the writing done meanwhile falls inside the recording",
  note && strokes.length === 2 && strokes.every((s) => s.ts >= note.recordedAt && s.ts < note.recordedAt + note.duration * 1000),
);
const stored = await until(() => sql(`select mime_type || ' ' || byte_size from assets where id='${note?.assetId}'`), 15_000);
check("the recording is uploaded", /^audio\/(webm|mp4|ogg) \d+$/.test(stored) && Number(stored.split(" ")[1]) > 2000, stored);
const served = await page.evaluate(async (a) => {
  const r = await fetch(`/api/assets/${a}`);
  return `${r.status} ${r.headers.get("content-type")}`;
}, note?.assetId);
check("and can be played back from the server", /^200 audio\//.test(served), served);

// Playing it: a tap on its play button.
await page.keyboard.press("v");
await page.mouse.click(S(300, 500).x, S(300, 500).y);
const playing = await until(() => page.$("[aria-label=Selection] button[aria-label='Pause voice note']"), 5000);
check("tapping its play button plays it", !!playing);
check("the toolbar has its controls", !!(await page.$("[aria-label=Selection] [aria-label='Position in voice note']")));
await page.keyboard.press("Escape");

// The replay plays the voice with the writing.
await page.click("button[aria-label=Export]");
await (await page.waitForSelector("[data-testid=menu-replay]")).click();
check(
  "the replay shows the voice note playing",
  !!(await page.waitForSelector("[data-testid=replay-voice]", { timeout: 8000 }).catch(() => null)),
);
await page.keyboard.press("Escape");
await sleep(400);

// Reloaded: still there, still plays.
await page.reload({ waitUntil: "load" });
await page.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15_000 });
await sleep(800);
check("after a reload the note is still there", els().filter((e) => e.type === "voice").length === 1);

// ---------------------------------------------------------------- photo to board
const dir = mkdtempSync(join(tmpdir(), "photo-"));
const png = await page.evaluate(() => {
  const c = document.createElement("canvas");
  c.width = 1000;
  c.height = 700;
  const x = c.getContext("2d");
  x.fillStyle = "#f6f3ec";
  x.fillRect(0, 0, 1000, 700);
  x.fillStyle = "#23232e";
  x.font = "bold 60px serif";
  x.fillText("Quadratics", 80, 120);
  x.font = "40px serif";
  x.fillText("(a) Solve the equation below.", 80, 220);
  x.fillText("x² − 5x + 6 = 0", 120, 330);
  x.fillText("(x − 2)(x − 3) = 0", 120, 420);
  return c.toDataURL("image/png").split(",")[1];
});
const photo = join(dir, "page.png");
writeFileSync(photo, Buffer.from(png, "base64"));

check("the dock has Photo to board", (await page.$("[data-testid=tool-dock] [data-items*='Photo to board']")) !== null);
const before = els().length;
let chooser = await chooseFile(page, () => page.keyboard.press("u"));
await chooser.accept([photo]);
await page.waitForSelector("[data-testid=trace-box]", { timeout: 10_000 });
check("it opens as ink the first time", (await page.$eval("[data-testid=photo-ink]", (b) => b.getAttribute("aria-checked"))) === "true");
await page.click("[data-testid=photo-typed]");
check("Typed up explains what it does", !!(await page.$("[data-testid=photo-typed-note]")));
await page.click("[data-testid=photo-type-up]");
const typed = await until(() => {
  const now = els();
  return now.length >= before + 4 ? now : null;
}, 15_000);
const texts = (typed ?? []).filter((e) => e.type === "text");
const maths = (typed ?? []).filter((e) => e.type === "math");
check(
  "the heading and question are typed as text",
  texts.some((t) => t.text === "Quadratics") && texts.some((t) => t.text.startsWith("(a) Solve")),
  texts.map((t) => t.text).join(" | "),
);
check(
  "long text is wrapped",
  texts.some((t) => t.text.includes("\n")),
);
check(
  "equations are editable maths, typed plainly",
  maths.some((m) => m.syntax === "plain" && m.source === "x^2 - 5x + 6 = 0"),
);
check(
  "with LaTeX where that's all there is",
  maths.some((m) => m.syntax === "tex" && m.source === "(x-2)(x-3)=0"),
);
check(
  "in reading order, down the page",
  (() => {
    const ys = [texts.find((t) => t.text === "Quadratics"), ...maths].map((e) => e?.y ?? NaN);
    return ys.every((y, i) => i === 0 || y > ys[i - 1]);
  })(),
);
check("the dialog closes", await until(async () => !(await page.$("[data-testid=trace-picture]")), 4000));
const toastText = await until(async () => {
  const all = await page.$$eval("[data-toast]", (ts) => ts.map((t) => t.textContent).join(" | "));
  return /drawing was left out/.test(all) ? all : null;
}, 4000);
check("it says the drawing was left out", !!toastText);
await page.keyboard.down("Control");
await page.keyboard.press("z");
await page.keyboard.up("Control");
check("one undo takes the page back off", await until(() => els().length === before, 5000), `${els().length} vs ${before}`);

chooser = await chooseFile(page, () => page.keyboard.press("u"));
await chooser.accept([photo]);
await page.waitForSelector("[data-testid=trace-box]", { timeout: 10_000 });
check("next time it opens as Typed up", (await page.$eval("[data-testid=photo-typed]", (b) => b.getAttribute("aria-checked"))) === "true");
await page.click("[data-testid=photo-ink]");
await until(
  async () => /^\d+ strokes?/.test(await page.$eval("[role=dialog] [role=status]", (n) => n.textContent).catch(() => "")),
  10_000,
);
await (await page.waitForSelector("xpath/.//*[@role='dialog']//button[normalize-space()='Add to canvas'][not(@disabled)]")).click();
check("As ink still traces it into strokes", await until(() => els().filter((e) => e.type === "stroke").length > 10, 6000));

check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(`\nvoice and photo: ${failures ? `${failures} failed` : "all passed"}`);
process.exit(failures ? 1 : 0);
