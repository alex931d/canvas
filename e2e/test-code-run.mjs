// Code you write by hand that runs, end to end (with e2e/mock-ai.mjs):
//  - handwritten pseudocode read by the AI, run as Python a step at a time
//    beside it: the written line about to run lights up, each step says what
//    changed, back and forward, run to a line, the keyboard, playing it
//  - fixing a bug in the panel: the error, its hint, going to it
//  - lists and references (two names, one list), a function's own frame
//  - input(), typed code blocks and text (no AI), recursion's frames
//  - a drawing that isn't code, and opening the panel again
// Run against `npm start` with the mocks (see README).
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";
import { existsSync, readFileSync, rmSync } from "node:fs";

nextEnv.loadEnvConfig(process.cwd());
const { BASE, signUp, sql, sleep } = await import("./helpers.mjs");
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
  args: [
    "--no-sandbox",
    "--autoplay-policy=no-user-gesture-required",
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
  ],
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

const panelText = () => text(page, "[data-testid=trace-panel]");
const count = () => text(page, "[data-testid=trace-count]");
const explain = () => text(page, "[data-testid=trace-explain]");
const traceEl = async (id) => (await live(page, id)).find((e) => e.type === "trace");
const codeCalls = () =>
  existsSync("/tmp/mock-ai-code.log") ? readFileSync("/tmp/mock-ai-code.log", "utf8").trim().split("\n").filter(Boolean).length : 0;
/** A screen pixel of the board, as [r, g, b]. */
const pixel = (x, y) =>
  page.$eval(
    "[data-testid=board]",
    (c, x, y) => {
      const r = c.getBoundingClientRect();
      const k = c.width / r.width;
      const d = c.getContext("2d").getImageData(Math.round((x - r.left) * k), Math.round((y - r.top) * k), 1, 1).data;
      return [d[0], d[1], d[2]];
    },
    x,
    y,
  );
const amber = ([r, g, b]) => r > 200 && g > 170 && b < 200 && r - b > 40;

// ------------------------------------------------------------ handwritten pseudocode
rmSync("/tmp/mock-ai-code.log", { force: true });
await script("code", {});
// Five "lines" of handwriting, 40 units apart, inside 0..300 × 0..200.
const ink = [0, 1, 2, 3, 4].map((i) =>
  stroke(`w${i}`, [
    [20, 15 + i * 40],
    [120 + (i % 2) * 60, 18 + i * 40],
    [200, 15 + i * 40],
  ]),
);
const b1 = board("Pseudocode", ink);
await open(b1);
await selectAll();
check("Run code is offered for handwriting", !!(await page.$("[data-testid=run-code]")));
await page.click("[data-testid=run-code]");
await page.waitForSelector("[data-testid=trace-panel]", { timeout: 10000 });
check("the AI read the selection as a picture", codeCalls() === 1);
let el = await traceEl(b1);
check(
  "a code run is added beside the handwriting",
  !!el && el.x > 200 && Math.abs(el.y - 0) < 40,
  JSON.stringify(el && { x: el.x, y: el.y, w: el.w, h: el.h }),
);
check(
  "with its Python, where each written line is, and that it was pseudocode",
  el?.source.startsWith("total = 0") && el.written.length === 5 && el.map.join(",") === "0,1,2,4" && el.pseudo === true,
);
check("the panel says it came from pseudocode", (await panelText()).includes("from pseudocode"));
check(
  "it starts at step 1, about to run line 1",
  (await count()).startsWith("Step 1 of") && (await text(page, "[data-testid=trace-title]")) === "About to run line 1",
);
const total = Number((await count()).match(/of (\d+)/)?.[1]);
check("each line, and the loop's line each time round, is a step", total === 9, String(total));
await page.screenshot({ path: "/tmp/trace-1.png" });
// The written line about to run is highlighted on the board.
let at;
const lineTop = el.sketch.y + el.written[0].top * el.sketch.h;
const lineBottom = el.sketch.y + el.written[0].bottom * el.sketch.h;
at = await toScreen(el.sketch.x + el.sketch.w - 6, (lineTop + lineBottom) / 2);
check(
  "the written line about to run lights up",
  await waitFor(async () => amber(await pixel(at.x, at.y)), 3000),
  JSON.stringify(await pixel(at.x, at.y)),
);

await page.click("[data-testid=trace-next]");
check("stepping says what changed", (await explain()) === "total is set to 0.", await explain());
check(
  "and moves the highlight to the next line of code",
  (await text(page, "[data-testid=trace-code] [aria-current=true]")).includes("for i in range(1, 4):"),
);
check("the first written line isn't lit any more", await waitFor(async () => !amber(await pixel(at.x, at.y)), 3000));
const line2 = await toScreen(el.sketch.x + el.sketch.w - 6, el.sketch.y + ((el.written[1].top + el.written[1].bottom) / 2) * el.sketch.h);
check("the FOR line is lit instead", await waitFor(async () => amber(await pixel(line2.x, line2.y)), 3000));
await page.click("[data-testid=trace-next]");
check("going round the loop: i is set", (await explain()) === "i is set to 1.", await explain());
await page.click("[data-testid=trace-next]");
check("and total changes", (await explain()) === "total changes from 0 to 1.", await explain());
await page.click("[data-testid=trace-back]");
check("stepping back goes back", (await explain()).includes("i is set to 1"));
await page.click("[data-testid=trace-last]");
check("at the end it's finished", (await text(page, "[data-testid=trace-title]")) === "Finished");
check("and shows what was printed", (await text(page, "[data-testid=trace-output]")).trim() === "6");
await page.screenshot({ path: "/tmp/trace-2.png" });
await page.click("[data-testid=trace-line-3]");
check(
  "clicking a line runs to it",
  (await text(page, "[data-testid=trace-code] [aria-current=true]")).includes("total = total + i") &&
    (await count()).startsWith("Step 3 of"),
  await count(),
);
await page.click("[data-testid=trace-line-3]");
check("clicking it again runs to the next time round", (await count()).startsWith("Step 5 of"), await count());
// Keyboard.
await page.focus("[data-testid=trace-next]");
await page.keyboard.press("ArrowRight");
check("→ steps forward", (await count()).startsWith("Step 6 of"), await count());
await page.keyboard.press("ArrowLeft");
await page.keyboard.press("ArrowLeft");
check("← steps back", (await count()).startsWith("Step 4 of"), await count());
await page.click("[data-testid=trace-first]");
await page.select("[data-testid=trace-speed]", "fast");
await page.click("[data-testid=trace-play]");
check("playing steps by itself", await waitFor(async () => (await count()).startsWith(`Step ${total} of`), 6000), await count());
check("and stops at the end", (await text(page, "[data-testid=trace-play]")).includes("Play again"));

// Fixing a bug in the panel: an error, explained.
await page.click("[data-testid=trace-edit]");
await page.click("[data-testid=trace-source]", { clickCount: 3 });
await page.$eval("[data-testid=trace-source]", (t) => t.select());
await page.keyboard.press("Backspace");
await page.type("[data-testid=trace-source]", "total = 0\nfor i in range(1, 4):\n    total = total + i\nprint(totl)");
await page.click("[data-testid=trace-apply]");
await page.waitForSelector("[data-testid=trace-error]");
check(
  "a mistake shows the error and its line",
  (await text(page, "[data-testid=trace-error]")).includes("NameError on line 4: name 'totl' is not defined"),
  await text(page, "[data-testid=trace-error]"),
);
check(
  "with a hint",
  (await text(page, "[data-testid=trace-hint]")).includes("Did you mean total?"),
  await text(page, "[data-testid=trace-hint]"),
);
check("and it starts again from step 1", (await count()).startsWith("Step 1 of"));
await page.click("[data-testid=trace-goto-error]");
check("Go to the error jumps to it", (await text(page, "[data-testid=trace-title]")) === "NameError on line 4");
el = await traceEl(b1);
check("the fixed code is saved with the board", el.source.endsWith("print(totl)"));
await page.screenshot({ path: "/tmp/trace-3.png" });

// ------------------------------------------------------------ lists, references and functions
await script("code", {
  reply: {
    kind: "code",
    language: "python",
    written: [
      { text: "a = [1, 2]", top: 0.05, bottom: 0.15 },
      { text: "b = a", top: 0.2, bottom: 0.3 },
      { text: "b.append(3)", top: 0.35, bottom: 0.45 },
      { text: "def double(n):", top: 0.5, bottom: 0.6 },
      { text: "    return n * 2", top: 0.65, bottom: 0.75 },
      { text: "print(double(len(a)))", top: 0.8, bottom: 0.9 },
    ],
    python: ["a = [1, 2]", "b = a", "b.append(3)", "def double(n):", "    return n * 2", "print(double(len(a)))"].map((code, i) => ({
      code,
      from: i + 1,
    })),
  },
});
const b2 = board("Lists", ink);
await open(b2);
await selectAll();
await page.click("[data-testid=run-code]");
await page.waitForSelector("[data-testid=trace-panel]", { timeout: 10000 });
check("Python is run as written (not marked pseudocode)", !(await panelText()).includes("from pseudocode"));
for (let k = 0; k < 3; k++) await page.click("[data-testid=trace-next]");
check("changing the list through b says both names see it", (await explain()) === "The list in a and b is now [1, 2, 3].", await explain());
await page.click("[data-testid=trace-next]");
check("defining a function says so", (await explain()) === "double is defined: a function, run when it's called.", await explain());
await page.click("[data-testid=trace-next]");
check("a function call opens its own frame", (await explain()) === "Calling double(n = 3): a new box for its variables.", await explain());
await page.click("[data-testid=trace-next]");
check("then runs inside it", (await explain()) === "Now inside double.", await explain());
await page.click("[data-testid=trace-next]");
check("and says what it gives back", (await explain()) === "double gives back 6.", await explain());
await page.screenshot({ path: "/tmp/trace-4.png" });
await page.click("[data-testid=trace-last]");
check("then prints it", (await text(page, "[data-testid=trace-output]")).trim() === "6");

// ------------------------------------------------------------ input()
await script("code", {
  reply: {
    kind: "code",
    language: "python",
    written: [{ text: "x", top: 0, bottom: 0.5 }],
    python: [
      { code: "name = input('Name? ')", from: 1 },
      { code: "print('Hi ' + name)", from: 1 },
    ],
  },
});
const b3 = board("Input", ink);
await open(b3);
await selectAll();
await page.click("[data-testid=run-code]");
await page.waitForSelector("[data-testid=trace-inputs]", { timeout: 10000 });
check("a program that asks for input says it's waiting", !!(await page.$("[data-testid=trace-needs-input]")));
await page.type("[data-testid=trace-inputs]", "Ada");
await page.click("[data-testid=trace-count]");
await page.click("[data-testid=trace-last]");
check(
  "with the input given, it runs on",
  (await text(page, "[data-testid=trace-output]")).trim() === "Name? Ada\nHi Ada",
  await text(page, "[data-testid=trace-output]"),
);
el = await traceEl(b3);
check("the input is saved with it", el.inputs === "Ada");

// ------------------------------------------------------------ typed code, without the AI
const callsBefore = codeCalls();
const b4 = board("Typed", [
  {
    id: "c1",
    type: "code",
    x: 0,
    y: 0,
    w: 360,
    h: 160,
    lang: "python",
    source: "def fact(n):\n    if n <= 1:\n        return 1\n    return n * fact(n - 1)\nprint(fact(3))",
  },
  { id: "t1", type: "text", x: 0, y: 260, text: "for k in range(2):\n    print(k)", color: "#201f24", fontSize: 18, font: "mono" },
]);
await open(b4);
const codeAt = await toScreen(180, 60);
await page.keyboard.press("v");
await page.mouse.click(codeAt.x, codeAt.y);
await page.waitForSelector("[data-testid=run-code]");
await page.click("[data-testid=run-code]");
await page.waitForSelector("[data-testid=trace-panel]");
check("a Python code block runs without asking the AI", codeCalls() === callsBefore);
const calls = [];
for (let k = 0; k < 40 && !(await count()).startsWith(`Step ${Number((await count()).match(/of (\d+)/)?.[1])} of`); k++) {
  await page.click("[data-testid=trace-next]");
  const e = await explain();
  if (e.startsWith("Calling")) calls.push(e);
}
check(
  "recursion: a frame for each call",
  calls.join(" | ") ===
    "Calling fact(n = 3): a new box for its variables. | Calling fact(n = 2): a new box for its variables. | Calling fact(n = 1): a new box for its variables.",
  calls.join(" | "),
);
check("and the answer", (await text(page, "[data-testid=trace-output]")).trim() === "6");
el = (await live(page, b4)).find((e) => e.type === "trace");
check("its lines light up on the code block itself", el.sketch.x === 0 && el.written.length === 5 && el.map.join(",") === "0,1,2,3,4");
await page.click("[aria-label=Close]");
await page.keyboard.press("Escape");
const textAt = await toScreen(30, 270);
await page.mouse.click(textAt.x, textAt.y);
await page.waitForSelector("[data-testid=run-code]");
await page.click("[data-testid=run-code]");
await page.waitForSelector("[data-testid=trace-panel]");
await page.click("[data-testid=trace-last]");
check("typed text runs too", (await text(page, "[data-testid=trace-output]")).trim() === "0\n1");

// ------------------------------------------------------------ not code; opening again
await script("code", { reply: null });
const b5 = board("Doodle", ink);
await open(b5);
await selectAll();
await page.click("[data-testid=run-code]");
check(
  "a drawing that isn't code says so",
  await waitFor(async () => (await toasts(page)).includes("Couldn't see code there"), 8000),
  await toasts(page),
);
check("and adds nothing", !(await live(page, b5)).some((e) => e.type === "trace"));

await open(b1);
el = (await live(page, b1)).find((e) => e.type === "trace");
const cardAt = await toScreen(el.x + el.w / 2, el.y + el.h / 2);
await page.keyboard.press("v");
await page.mouse.click(cardAt.x, cardAt.y, { count: 2 });
check(
  "double-clicking the card opens its panel again",
  !!(await page.waitForSelector("[data-testid=trace-panel]", { timeout: 4000 }).catch(() => null)),
);

check("no page errors", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
