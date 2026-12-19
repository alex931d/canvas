// PDF to write on: importing a PDF (pages become frames with the page locked
// underneath), writing on it with the pen, the select tool and the eraser
// passing over the pages, unlocking a page, and a bad file.
// Run against `npm start` (see README).
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";
import { writeFileSync } from "node:fs";

nextEnv.loadEnvConfig(process.cwd());
const { BASE, signUp, sql, sleep, newBoard, pickTool } = await import("./helpers.mjs");
const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";

let failures = 0;
function check(label, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`);
  if (!cond) failures++;
}
async function waitFor(fn, timeout = 10000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await fn()) return true;
    await sleep(200);
  }
  return false;
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });

// A three-page worksheet, made with Chrome's own PDF printer: yellow pages.
const maker = await browser.newPage();
await maker.setContent(
  `<style>@page{size:A5;margin:0}body{margin:0}section{height:210mm;background:#ffe14d;-webkit-print-color-adjust:exact;print-color-adjust:exact;font:32px sans-serif;padding:20mm;box-sizing:border-box;page-break-after:always}</style>` +
    [1, 2, 3].map((n) => `<section>Question ${n}</section>`).join(""),
);
const pdfPath = "/tmp/e2e-worksheet.pdf";
writeFileSync(pdfPath, await maker.pdf({ format: "A5", printBackground: true }));
writeFileSync("/tmp/e2e-not-a.pdf", "%PDF-1.4 this is not really a pdf");
await maker.close();

const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 900 });
const me = await signUp(page, { name: "Pdf Tester" });
await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
await newBoard(page);
const id = page.url().split("/").pop();
await pickTool(page, "Pen");

const elements = () => JSON.parse(sql(`select data->'elements' from drawings where id='${id}'`) || "[]");
const input = await page.waitForSelector("[data-testid=pdf-input]");
await input.uploadFile(pdfPath);
const imported = await waitFor(() => elements().filter((e) => e.type === "image" && e.locked).length === 3, 20000);
const els = elements();
check(
  "a 3-page PDF becomes 3 frames, each with its page locked under it",
  imported && els.filter((e) => e.type === "frame").length === 3,
  els.map((e) => e.type).join(","),
);
const frames = els.filter((e) => e.type === "frame");
const pages = els.filter((e) => e.type === "image");
check(
  "frames are titled after the file and numbered",
  frames.every((f) => /page \d/.test(f.title)) && frames[2].title.endsWith("page 3"),
  frames.map((f) => f.title).join(" | "),
);
check(
  "each page sits exactly in its frame",
  pages.every((p, i) => p.x === frames[i].x && p.y === frames[i].y && p.w === frames[i].w && p.h === frames[i].h),
);
check("pages are stacked downwards with a gap", frames[1].y > frames[0].y + frames[0].h && frames[2].y > frames[1].y + frames[1].h);
const penOn = await page.$eval("[data-tool=Pen]", (b) => b.getAttribute("aria-pressed")).catch(() => null);
check("it switches to the pen, ready to write", penOn === "true", String(penOn));

// The page is drawn on the paper layer, under the ink.
const paperPixel = () =>
  page.evaluate(() => {
    const c = document.querySelector("canvas[aria-hidden]");
    const d = c.getContext("2d").getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data;
    return [...d];
  });
const before = await paperPixel();
check("the page shows on the paper layer", before[0] > 200 && before[1] > 180 && before[2] < 140, before.join(","));

// Writing on it.
const box = await page.$eval("canvas[role=img]", (c) => {
  const r = c.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
});
const cx = box.x + box.w / 2;
const cy = box.y + box.h / 2;
await page.mouse.move(cx - 80, cy);
await page.mouse.down();
for (let i = 0; i <= 10; i++) await page.mouse.move(cx - 80 + i * 16, cy + Math.sin(i) * 10);
await page.mouse.up();
check(
  "the pen writes on the page",
  await waitFor(() => elements().some((e) => e.type === "stroke" || e.type === "path" || e.type === "freehand"), 8000),
  elements()
    .map((e) => e.type)
    .join(","),
);

// The select tool goes through the locked page.
await pickTool(page, "Select");
await page.mouse.click(cx + 150, cy + 120);
await sleep(300);
check("clicking a locked page with the select tool doesn't pick it up", !(await page.$("[data-testid=ask-ai]")));
// A marquee over the page doesn't take it either.
await page.mouse.move(cx + 100, cy + 60);
await page.mouse.down();
await page.mouse.move(cx + 200, cy + 160, { steps: 6 });
await page.mouse.up();
await sleep(300);
check("nor does dragging a box over it", !(await page.$("[data-testid=ask-ai]")));

// The pixel eraser rubs out ink, not the page.
await pickTool(page, "Eraser");
await page.click("xpath/.//button[normalize-space()='Pixels']");
await page.mouse.move(cx - 90, cy);
await page.mouse.down();
for (let i = 0; i <= 12; i++) await page.mouse.move(cx - 90 + i * 16, cy + (i % 2) * 6);
await page.mouse.up();
await sleep(500);
const after = await paperPixel();
check(
  "the pixel eraser leaves the page as it was",
  Math.abs(after[0] - before[0]) < 8 && Math.abs(after[2] - before[2]) < 8,
  after.join(","),
);

// Unlocking a page from its frame.
await pickTool(page, "Select");
const view = await page.evaluate(() => document.querySelector("canvas[role=img]").getAttribute("aria-label"));
await page.keyboard.down("Control");
await page.keyboard.press("a");
await page.keyboard.up("Control");
await sleep(300);
const frameOnly = await page.evaluate(() => !!document.querySelector("[data-testid=unlock-page]"));
check("selecting the frames (with the ink) offers to unlock their pages", frameOnly, view);
if (frameOnly) {
  await page.click("[data-testid=unlock-page]");
  check(
    "unlocking makes the pages movable again",
    await waitFor(() => elements().filter((e) => e.type === "image" && e.locked).length === 0, 8000),
  );
}

// A broken file says so.
await input.uploadFile("/tmp/e2e-not-a.pdf");
const toast = await waitFor(
  async () => /PDF/.test(await page.evaluate(() => [...document.querySelectorAll("[data-toast]")].map((t) => t.innerText).join(" | "))),
  10000,
);
check(
  "a broken PDF gets a message, not a crash",
  toast,
  await page.evaluate(() => [...document.querySelectorAll("[data-toast]")].map((t) => t.innerText).join(" | ")),
);
void me;

await browser.close();
console.log(failures ? `\n${failures} problem(s)` : "\nproblems: none");
process.exit(failures ? 1 : 0);
