// Geometry tools in the browser: the compass and set square, snapping to
// graph paper, chalkboard paper and the new templates. Run against
// `npm start` like the other e2e scripts.
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
const { signUp, sql, sleep, newBoard, BASE } = await import("./helpers.mjs");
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

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 900 });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await signUp(page, { name: "Geometry Test" });
await newBoard(page);
await page.waitForFunction(() => /^\/drawings\/[0-9a-f-]{36}$/.test(location.pathname), { timeout: 15_000 });
let id = page.url().split("/drawings/")[1];
await page.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15_000 });
await sleep(500);

const els = () => JSON.parse(sql(`select data->'elements' from drawings where id='${id}'`) || "[]");
const rect = await page.$eval("[data-testid=board]", (c) => c.getBoundingClientRect().toJSON());
// Board pixels from its top-left (zoom 1); `cam` is the board point there, found with a probe box.
const cam = { x: 0, y: 0 };
const S = (lx, ly) => ({ x: rect.x + lx, y: rect.y + ly });
const W = (lx, ly) => ({ x: lx + cam.x, y: ly + cam.y });
const tool = async (k) => {
  await page.keyboard.press("Escape");
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press(k);
  await sleep(150);
};
async function drag(from, to, { steps = 14, alt = false, path } = {}) {
  if (alt) await page.keyboard.down("Alt");
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const q = path ? path(t) : { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    await page.mouse.move(q.x, q.y);
  }
  await page.mouse.up();
  if (alt) await page.keyboard.up("Alt");
  await sleep(150);
}
const undo = async () => {
  await page.keyboard.down("Control");
  await page.keyboard.press("z");
  await page.keyboard.up("Control");
  await sleep(300);
};
const settle = () => sleep(1100);
const paper = async (kind) => {
  await page.click("[data-testid=paper-button]");
  await (await page.waitForSelector(`[data-testid=paper-${kind}]`)).click();
  await sleep(300);
};
/** The colour of the board on screen at a point: the ink canvas over the paper and background. */
const pixel = (p) =>
  page.evaluate(({ x, y }) => {
    const c = document.querySelector("[data-testid=board]");
    const r = c.getBoundingClientRect();
    const dpr = c.width / r.width;
    const d = c.getContext("2d").getImageData(Math.round((x - r.x) * dpr), Math.round((y - r.y) * dpr), 1, 1).data;
    return [...d];
  }, p);

{
  await tool("r");
  await drag(S(300, 300), S(360, 350));
  await settle();
  const probe = els().at(-1);
  cam.x = Math.round(probe.x + probe.size / 2 - 300);
  cam.y = Math.round(probe.y + probe.size / 2 - 300);
  await undo();
  await settle();
  check("the board starts empty", els().length === 0);
}

// ---------------------------------------------------------------- chalkboard
check(
  "the paper menu has Chalkboard",
  !!(await (async () => {
    await paper("chalkboard");
    return until(() => sql(`select presentation->>'paper' from drawings where id='${id}'`) === "chalkboard");
  })()),
);
const slate = await page.$eval("[data-testid=board]", (c) => getComputedStyle(c.parentElement).backgroundColor);
check("the board turns slate", slate === "rgb(36, 52, 46)", slate);
await tool("p");
await drag(S(150, 250), S(450, 250), { steps: 20 });
await settle();
const ink = els().at(-1);
check("the ink is stored as it was drawn", ink?.type === "stroke" && ink.color === "#201f24", ink?.color);
const shown = await pixel(S(300, 250));
check("but shown as chalk", shown[3] > 200 && shown[0] > 200 && shown[1] > 200, shown.join(","));
await paper("dots");
await until(() => sql(`select presentation->>'paper' from drawings where id='${id}'`) === "dots");
await sleep(300);
const back = await pixel(S(300, 250));
check("and dark again on paper", back[3] > 200 && back[0] < 80, back.join(","));
await undo();
await settle();

// ---------------------------------------------------------------- snap to graph paper
await paper("graph");
await tool("l");
await drag(S(205, 207), S(417, 331));
await settle();
let line = els().at(-1);
const onGrid = (v) => Math.abs(v / 24 - Math.round(v / 24)) < 1e-6;
check(
  "a line on graph paper starts and ends on grid corners",
  line?.type === "line" && [line.x1, line.y1, line.x2, line.y2].every(onGrid),
  line && `${line.x1},${line.y1} → ${line.x2},${line.y2}`,
);
await tool("l");
await drag(S(205, 407), S(417, 531), { alt: true });
await settle();
line = els().at(-1);
check("holding Alt draws freely", line?.type === "line" && ![line.x1, line.y1].every(onGrid), line && `${line.x1},${line.y1}`);
await tool("r");
await drag(S(605, 207), S(700, 290));
await settle();
const box = els().at(-1);
check("shapes snap too", box?.type === "rect" && [box.x, box.y, box.w, box.h].every(onGrid), box && `${box.x},${box.y} ${box.w}×${box.h}`);
await tool("p");
await page.mouse.click(S(803, 309).x, S(803, 309).y);
await settle();
const dotEl = els().at(-1);
check(
  "a pen dot lands on a grid corner",
  dotEl?.type === "stroke" && onGrid(dotEl.points[0]) && onGrid(dotEl.points[1]),
  dotEl && dotEl.points.slice(0, 2).join(","),
);
// Switched off in the paper menu, nothing snaps.
await page.click("[data-testid=paper-button]");
await (await page.waitForSelector("[data-testid=grid-snap]")).click();
await page.keyboard.press("Escape");
await tool("l");
await drag(S(905, 207), S(1017, 331));
await settle();
line = els().at(-1);
check("with snapping off, lines go where they're drawn", line?.type === "line" && !onGrid(line.x1), line && `${line.x1}`);
check("and it stays off on this device", (await page.evaluate(() => localStorage.getItem("grid-snap"))) === "off");
await page.click("[data-testid=paper-button]");
await (await page.waitForSelector("[data-testid=grid-snap]")).click();
await page.keyboard.press("Escape");
await paper("dots");

// ---------------------------------------------------------------- compass
const mid = { x: rect.width / 2, y: rect.height / 2 };
await page.click("[data-testid=compass-button]");
await sleep(200);
const needle = W(mid.x + 160, mid.y);
await tool("p");
let before = els().length;
// A quarter turn, starting on the circle (radius 120).
await drag(S(mid.x + 160 + 121, mid.y), null, {
  steps: 24,
  path: (t) => {
    const a = (-t * Math.PI) / 2;
    return S(mid.x + 160 + (121 + Math.sin(t * 9) * 4) * Math.cos(a), mid.y + (121 + Math.sin(t * 9) * 4) * Math.sin(a));
  },
});
await settle();
let arc = els().at(-1);
/** The circle through a stroke's first, middle and last points, and each point's distance from its centre. */
const radii = (s) => {
  const n = s.points.length / 2;
  const P = (i) => ({ x: s.points[2 * i], y: s.points[2 * i + 1] });
  const [a, b, c] = [P(0), P(Math.floor(n / 2)), P(n - 1)];
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  const sq = (q) => q.x * q.x + q.y * q.y;
  const o = {
    x: (sq(a) * (b.y - c.y) + sq(b) * (c.y - a.y) + sq(c) * (a.y - b.y)) / d,
    y: (sq(a) * (c.x - b.x) + sq(b) * (a.x - c.x) + sq(c) * (b.x - a.x)) / d,
  };
  const near = Math.hypot(o.x - needle.x, o.y - needle.y) < 4;
  const out = [];
  for (let i = 0; i < n; i++) out.push(near ? Math.hypot(P(i).x - o.x, P(i).y - o.y) : NaN);
  return out;
};
let rs = arc?.type === "stroke" ? radii(arc) : [];
check(
  "the compass draws an arc round its needle",
  els().length === before + 1 && rs.length > 5 && rs.every((r) => Math.abs(r - 120) < 0.3),
  rs.length ? `${Math.min(...rs).toFixed(1)}–${Math.max(...rs).toFixed(1)}` : arc?.type,
);
// Its radius knob, just past the pencil: drag it out to 200.
await drag(S(mid.x + 160 + 144, mid.y), S(mid.x + 160 + 200, mid.y), { steps: 8 });
before = els().length;
await drag(S(mid.x + 160, mid.y + 201), null, {
  steps: 20,
  path: (t) => {
    const a = Math.PI / 2 + (t * Math.PI) / 3;
    return S(mid.x + 160 + 200 * Math.cos(a), mid.y + 200 * Math.sin(a));
  },
});
await settle();
arc = els().at(-1);
rs = arc?.type === "stroke" ? radii(arc) : [];
check(
  "dragging its pencil end sets the radius",
  els().length === before + 1 && rs.length > 5 && rs.every((r) => Math.abs(r - 200) < 2),
  rs.length ? `${rs[0].toFixed(1)}` : "",
);
await page.click("[data-testid=compass-button]");

// ---------------------------------------------------------------- set square
await page.click("[data-testid=set-square-button]");
await sleep(200);
// Its right angle is a third of its size (360) left of and below the middle.
const corner = { x: mid.x - 120, y: mid.y + 120 };
before = els().length;
await drag(S(corner.x + 40, corner.y + 6), S(corner.x + 300, corner.y + 18), { steps: 16 });
await settle();
let s = els().at(-1);
const ys = s?.points?.filter((_, i) => i % 2 === 1) ?? [];
check(
  "a pen along the set square's base draws straight",
  els().length === before + 1 && ys.length > 2 && Math.max(...ys) - Math.min(...ys) < 0.2,
  ys.length ? `${Math.min(...ys)}..${Math.max(...ys)}` : "",
);
await drag(S(corner.x - 6, corner.y - 40), S(corner.x - 20, corner.y - 300), { steps: 16 });
await settle();
s = els().at(-1);
const xs = s?.points?.filter((_, i) => i % 2 === 0) ?? [];
check("and along its upright side, a perpendicular", xs.length > 2 && Math.max(...xs) - Math.min(...xs) < 0.2);
// Its button swaps it to 30°–60°: its long side then rises at 30°.
await page.mouse.click(S(corner.x + 360 / 3.2, corner.y - 360 / 3.2).x, S(corner.x + 360 / 3.2, corner.y - 360 / 3.2).y);
await sleep(200);
const H = 360 / Math.sqrt(3);
// Away from the turning knob beside the middle of that side.
const yAt = (x) => -H * (1 - x / 360);
await drag(S(corner.x + 90, corner.y + yAt(90) - 4), S(corner.x + 300, corner.y - 40), { steps: 12 });
await settle();
s = els().at(-1);
const slope = s?.points ? Math.atan2(-(s.points.at(-1) - s.points[1]), s.points.at(-2) - s.points[0]) : NaN;
check(
  "swapped, its long side draws at 30°",
  Math.abs(Math.abs((slope * 180) / Math.PI) - 30) < 0.5,
  `${((slope * 180) / Math.PI).toFixed(2)}°`,
);
await page.click("[data-testid=set-square-button]");

// ---------------------------------------------------------------- templates
async function fromTemplate(t) {
  await page.goto(BASE, { waitUntil: "networkidle0" });
  await page.click("main [data-testid=new-drawing]");
  const card = await page.waitForSelector(`[data-testid=template-${t}]`, { timeout: 10_000 });
  await Promise.all([page.waitForNavigation({ waitUntil: "load" }), card.click()]);
  await page.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15_000 });
  id = page.url().split("/drawings/")[1];
  await sleep(600);
}
await fromTemplate("periodic-table");
{
  const all = els();
  const symbols = new Set(all.filter((e) => e.type === "text").map((e) => e.text));
  check(
    "the periodic table template has every element",
    ["H", "He", "Fe", "Au", "U", "Og"].every((x) => symbols.has(x)) && all.filter((e) => e.type === "rect").length >= 128,
  );
  check("it's titled for what it is", sql(`select title from drawings where id='${id}'`) === "Periodic table");
}
await fromTemplate("unit-circle");
check("the unit circle template marks the special angles", els().filter((e) => e.type === "text" && /π/.test(e.text)).length === 15);
await fromTemplate("axes");
{
  const f = els().find((e) => e.type === "frame");
  check("coordinate axes are a frame on graph paper", f?.paper === "graph");
  // Draw a line across its middle: it snaps to the frame's grid.
  const view = await page.$eval("[data-testid=board]", (c) => c.getBoundingClientRect().toJSON());
  await tool("l");
  await drag(
    { x: view.x + view.width / 2 + 7, y: view.y + view.height / 2 + 5 },
    { x: view.x + view.width / 2 + 93, y: view.y + view.height / 2 - 61 },
  );
  await settle();
  const l = els().at(-1);
  check(
    "and a line drawn in it snaps to its squares",
    l?.type === "line" && [l.x1, l.y1, l.x2, l.y2].every(onGrid),
    l && `${l.x1},${l.y1} → ${l.x2},${l.y2}`,
  );
}

check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(`\ngeometry tools (browser): ${failures ? `${failures} failed` : "all passed"}`);
process.exit(failures ? 1 : 0);
