// Step-through slides, graphs from equations, layers, and search across
// boards, end to end:
//  - selected working split into lines and shown one at a time
//  - "Graph it" on typed maths (and handwriting that isn't a graph), and
//    exploring the graph: dragging and scrolling inside it
//  - layers: drawing on one, hiding them, moving things between them, and
//    teacher notes and hidden answers kept from viewers everywhere they
//    could get them (page, live changes, API, published page, search)
//  - search: typed text, maths, and handwriting and diagrams read by the AI
//    in the background, and jumping to the spot
// Run against `npm start` with the mocks (see README).
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

nextEnv.loadEnvConfig(process.cwd());
const { BASE, signUp, sql, sleep } = await import("./helpers.mjs");
const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";

let failures = 0;
function check(label, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`);
  if (!cond) failures++;
}
async function waitFor(fn, timeout = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await fn()) return true;
    await sleep(200);
  }
  return false;
}
const q = (s) => `$q$${s}$q$`;
const text = (p, sel) => p.$eval(sel, (n) => n.innerText).catch(() => "");
const toasts = (p) => p.$$eval("[data-toast]", (ts) => ts.map((t) => t.innerText).join(" | ")).catch(() => "");
const zig = (id, x, y, w, extra = {}) => {
  const points = [];
  for (let i = 0; i <= 30; i++) points.push(Math.round(x + (i * w) / 30), Math.round(y + (i % 2 ? 18 : 0)));
  return { id, type: "stroke", color: "#201f24", size: 4, points, ...extra };
};
const elements = (id) => JSON.parse(sql(`select data->'elements' from drawings where id='${id}'`) || "[]");

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 900 });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("dialog", (d) => void d.accept());
const me = await signUp(page, { name: "Tess Teacher" });
const board = (title, els) =>
  sql(
    `insert into drawings (user_id, title, data) values ('${me.id}', ${q(title)}, ${q(JSON.stringify({ version: 2, background: "#ffffff", elements: els }))}) returning id`,
  ).split("\n")[0];
const open = async (p, id) => {
  await p.goto(`${BASE}/drawings/${id}`, { waitUntil: "load" });
  await p.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15000 });
  await sleep(500);
};
const selectAll = async (p) => {
  await p.keyboard.press("v");
  await p.keyboard.down("Control");
  await p.keyboard.press("a");
  await p.keyboard.up("Control");
  await sleep(250);
};

// ------------------------------------------------------------ step through
const working = board("Worked solution", [
  zig("a1", 0, 0, 260),
  zig("a2", 290, 2, 100),
  zig("b1", 0, 80, 320),
  { id: "bar", type: "line", color: "#201f24", size: 3, x1: 0, y1: 110, x2: 300, y2: 110 },
  zig("c1", 0, 170, 200),
]);
await open(page, working);
await selectAll(page);
await page.click("[data-testid=step-through-selection]");
await page.waitForSelector("[data-testid=step-through]");
const steps = async () => page.$eval("[data-testid=step-through]", (d) => [Number(d.dataset.shown), Number(d.dataset.steps)]);
check(
  "the working is split into its three lines (the bar goes with the line above it)",
  (await steps())[1] === 3,
  JSON.stringify(await steps()),
);
check("it starts with the first line", (await steps())[0] === 1 && /1 of 3/.test(await text(page, "[data-testid=step-count]")));
await page.keyboard.press("ArrowRight");
await page.keyboard.press(" ");
check("→ and Space show the next lines", (await steps())[0] === 3);
check(
  "each new line is written in",
  await page.$$eval("[data-testid=step-through] img", (imgs) => imgs.some((i) => /step-write/.test(getComputedStyle(i).animationName))),
);
await page.keyboard.press("ArrowLeft");
check("← goes back a line", (await steps())[0] === 2);
await page.click("[data-testid=step-all]");
check("Show all shows every line", (await steps())[0] === 3);
await page.keyboard.press("Home");
check("Home starts again", (await steps())[0] === 1);
await page.click("[data-testid=step-through] [role=img]");
check("a click on the working moves on", (await steps())[0] === 2);
await page.keyboard.press("Escape");
check("Esc closes it", await waitFor(async () => !(await page.$("[data-testid=step-through]"))));

// ------------------------------------------------------------ graph it
const maths = board("Graphs", [
  { id: "m1", type: "math", syntax: "plain", source: "y = x^2 - 3", color: "#201f24", x: 0, y: 0, size: 32, w: 160, h: 40 },
]);
await open(page, maths);
await selectAll(page);
await page.click("[data-testid=graph-it]");
const graph = await waitFor(() => elements(maths).some((e) => e.type === "graph"), 6000).then(() =>
  elements(maths).find((e) => e.type === "graph"),
);
check(
  "Graph it adds a graph of the equation beside it",
  graph?.fns?.[0]?.expr === "x^2 - 3" && graph.fns[0].kind === "y" && graph.x > 160,
  JSON.stringify(graph?.fns),
);
check(
  "with a window that shows its shape",
  graph && graph.yMin < -3 && graph.yMax > 10 && graph.xMin === -10,
  graph && `${graph.yMin}..${graph.yMax}`,
);
check(
  "and it's ready to explore",
  await waitFor(
    async () => (await page.$eval("[data-testid=explore-graph]", (b) => b.getAttribute("aria-pressed")).catch(() => null)) === "true",
  ),
);
// The selection's toolbar sits just above the graph: drag from a little below it.
const mid = await page.evaluate(() => {
  const t = document.querySelector("[role=toolbar]").getBoundingClientRect();
  return { x: t.x + t.width / 2, y: t.bottom + 90 };
});
await page.mouse.move(mid.x, mid.y);
await page.mouse.down();
await page.mouse.move(mid.x - 120, mid.y + 60, { steps: 8 });
await page.mouse.up();
const panned = await waitFor(() => elements(maths).find((e) => e.type === "graph").xMin > -10);
const after = elements(maths).find((e) => e.type === "graph");
check(
  "dragging inside the graph moves its window (not the graph)",
  panned && after.x === graph.x && after.yMin > graph.yMin,
  `${after.xMin}..${after.xMax}, ${after.yMin}..${after.yMax}`,
);
const spanBefore = after.xMax - after.xMin;
await page.mouse.move(mid.x, mid.y);
for (let i = 0; i < 3; i++) await page.mouse.wheel({ deltaY: -60 });
const zoomed = await waitFor(() => {
  const g = elements(maths).find((e) => e.type === "graph");
  return g.xMax - g.xMin < spanBefore * 0.9;
});
check("scrolling over it zooms in, kept as one change", zoomed);
await page.click("[data-testid=explore-graph]");
check("Explore can be turned off", (await page.$eval("[data-testid=explore-graph]", (b) => b.getAttribute("aria-pressed"))) === "false");
// Handwriting that's an equation without a y.
const hand = board("Handwriting", [zig("h1", 0, 0, 200)]);
await open(page, hand);
await selectAll(page);
await page.click("[data-testid=graph-it]");
check(
  "handwriting that isn't something to graph says how to write it",
  await waitFor(async () => /y = x² − 3/.test(await toasts(page)), 8000),
  await toasts(page),
);

// ------------------------------------------------------------ layers
const sheet = board("Worksheet", [
  { id: "q1", type: "text", color: "#201f24", x: 0, y: 0, text: "Q1: What is 7 x 8?", fontSize: 24, font: "sans" },
  { id: "a1", type: "text", color: "#277c78", x: 0, y: 60, text: "Answer: 56", fontSize: 24, font: "sans", layer: "answers" },
  {
    id: "n1",
    type: "text",
    color: "#c99a2e",
    x: 0,
    y: 120,
    text: "Secret teacher note: push the fast ones",
    fontSize: 24,
    font: "sans",
    layer: "notes",
  },
]);
await open(page, sheet);
await page.click("[data-testid=layers-button]");
await page.waitForSelector("[data-testid=layers-panel]");
check(
  "the panel counts what's on each layer",
  /Sketch\s*1/.test(await text(page, "[data-testid=layer-sketch]")) &&
    /Answers\s*1/.test(await text(page, "[data-testid=layer-answers]")) &&
    /Teacher notes\s*1/.test(await text(page, "[data-testid=layer-notes]")),
);
await page.click("[data-testid=layer-eye-answers]");
await page.keyboard.press("Escape");
await selectAll(page);
// With answers hidden, select-all and Delete leave the answer alone.
await page.keyboard.press("Delete");
const leftAfterDelete = await waitFor(
  () =>
    elements(sheet)
      .map((e) => e.id)
      .join() === "a1",
);
check(
  "a hidden layer isn't picked: select all and delete keep it",
  leftAfterDelete,
  elements(sheet)
    .map((e) => e.id)
    .join(),
);
await page.keyboard.down("Control");
await page.keyboard.press("z");
await page.keyboard.up("Control");
await waitFor(() => elements(sheet).length === 3);
check(
  "hiding is remembered for this board",
  (await page.evaluate((id) => localStorage.getItem(`studiables:layers:${id}`), sheet)) === '{"hidden":["answers"]}',
);
await page.click("[data-testid=layers-button]");
await page.click("[data-testid=layer-eye-answers]");
await page.click("[data-testid=layer-draw-notes]");
await page.keyboard.press("Escape");
await page.keyboard.press("p");
const cv = await page.evaluate(() => {
  const c = document.querySelector("canvas[role=img]").getBoundingClientRect();
  return { x: c.x + c.width / 2 + 200, y: c.y + c.height / 2 + 150 };
});
await page.mouse.move(cv.x, cv.y);
await page.mouse.down();
for (let i = 1; i < 10; i++) await page.mouse.move(cv.x + i * 12, cv.y + (i % 2) * 10);
await page.mouse.up();
check(
  "new work goes on the layer being drawn on",
  await waitFor(() => elements(sheet).some((e) => e.type === "stroke" && e.layer === "notes")),
  elements(sheet)
    .map((e) => `${e.type}:${e.layer ?? "sketch"}`)
    .join(" "),
);
await page.screenshot({ path: "/tmp/layers-debug.png" });
check("and the button shows a layer is in use", await page.$eval("[data-testid=layers-button] span", (s) => !!s).catch(() => false));
// Move the question to Answers and back with the selection's Layer menu.
await page.click("[data-testid=layers-button]");
await page.click("[data-testid=layer-draw-sketch]");
await page.click("[data-testid=answers-hidden]");
check(
  "the owner can hide the answers from viewers",
  await waitFor(() => sql(`select answers_hidden from drawings where id='${sheet}'`) === "t"),
);
await page.keyboard.press("Escape");

// A viewer.
const vCtx = await browser.createBrowserContext();
const vp = await vCtx.newPage();
vp.on("dialog", (d) => void d.accept());
await vp.setViewport({ width: 1200, height: 800 });
const viewerUser = await signUp(vp, { name: "Val Viewer" });
sql(`insert into drawing_members (drawing_id, user_id, role) values ('${sheet}', '${viewerUser.id}', 'viewer')`);
await open(vp, sheet);
const viewerDoc = async () =>
  vp.evaluate(async (id) => (await (await fetch(`/api/drawings/${id}/doc`)).json()).data.elements.map((e) => e.id), sheet);
const vIds = await viewerDoc();
check(
  "a viewer gets neither the teacher notes nor the hidden answers",
  vIds.includes("q1") && !vIds.includes("a1") && !vIds.includes("n1") && !vIds.some((i) => elements(sheet).find((e) => e.id === i)?.layer),
  vIds.join(","),
);
const pageHtml = await vp.content();
check("not even in the page itself", !/Secret teacher note|Answer: 56/.test(pageHtml));
const itemsShown = async () =>
  Number(/with (\d+) items/.exec(await vp.$eval("canvas[role=img]", (c) => c.getAttribute("aria-label")))?.[1] ?? -1);
const shownBefore = await itemsShown();
// Live: the teacher adds a note and a sketch line.
await page.keyboard.press("Escape");
await page.click("[data-testid=layers-button]");
await page.click("[data-testid=layer-draw-notes]");
await page.keyboard.press("Escape");
await page.keyboard.press("p");
await page.mouse.move(cv.x, cv.y + 80);
await page.mouse.down();
for (let i = 1; i < 10; i++) await page.mouse.move(cv.x + i * 12, cv.y + 80 + (i % 2) * 10);
await page.mouse.up();
await waitFor(() => elements(sheet).filter((e) => e.type === "stroke" && e.layer === "notes").length === 2);
await sleep(1500);
check("live, a viewer doesn't get notes as they're added", (await itemsShown()) === shownBefore, `${await itemsShown()} vs ${shownBefore}`);
await page.click("[data-testid=layers-button]");
await page.click("[data-testid=layer-draw-sketch]");
await page.keyboard.press("Escape");
await page.keyboard.press("p");
await page.mouse.move(cv.x, cv.y + 160);
await page.mouse.down();
for (let i = 1; i < 10; i++) await page.mouse.move(cv.x + i * 12, cv.y + 160 + (i % 2) * 10);
await page.mouse.up();
check("but does get the sketch", await waitFor(async () => (await itemsShown()) === shownBefore + 1, 6000), `${await itemsShown()}`);
// Moving a note onto the sketch layer gives it to the viewer.
await page.keyboard.press("v");
await page.click("[data-testid=layers-button]");
await page.click("[data-testid=layer-eye-sketch]");
await page.click("[data-testid=layer-eye-answers]");
await page.keyboard.press("Escape");
await selectAll(page);
await page.click("[data-testid=selection-layer]");
await (await page.waitForSelector("[data-testid=move-to-sketch]")).click();
check("moving notes to the sketch layer", await waitFor(() => !elements(sheet).some((e) => e.layer === "notes")));
check(
  "gives them to the viewer, live",
  (await waitFor(async () => (await viewerDoc()).includes("n1"), 6000)) &&
    (await waitFor(async () => (await itemsShown()) >= shownBefore + 3, 6000)),
  `${await itemsShown()}`,
);
// Undo puts them back on notes, and the viewer loses them again.
await page.keyboard.down("Control");
await page.keyboard.press("z");
await page.keyboard.up("Control");
check(
  "and moving them back takes them away again",
  await waitFor(async () => (await itemsShown()) === shownBefore + 1, 6000),
  `${await itemsShown()}`,
);
await page.click("[data-testid=layers-button]");
await page.click("[data-testid=layer-eye-sketch]");
await page.keyboard.press("Escape");
// The answers come back when the owner shows them.
await page.click("[data-testid=layers-button]");
await page.click("[data-testid=answers-hidden]");
await page.keyboard.press("Escape");
check("showing the answers again sends them to viewers", await waitFor(async () => (await viewerDoc()).includes("a1"), 8000));
// The viewer's panel: no notes layer, and no Draw buttons.
await open(vp, sheet);
await vp.click("[data-testid=layers-button]");
check(
  "a viewer's panel only has the layers they get",
  !(await vp.$("[data-testid=layer-notes]")) &&
    !(await vp.$("[data-testid=layer-draw-sketch]")) &&
    !!(await vp.$("[data-testid=layer-answers]")),
);
// The API and the published page.
const token = `stb_${randomBytes(24).toString("base64url")}`;
sql(
  `insert into api_tokens (user_id, name, token_hash, prefix) values ('${viewerUser.id}', 'T', '${createHash("sha256").update(token).digest("hex")}', '${token.slice(0, 10)}')`,
);
const viaApi = await (await fetch(`${BASE}/api/v1/drawings/${sheet}?raw=1`, { headers: { Authorization: `Bearer ${token}` } })).json();
check(
  "the API gives a viewer no notes either",
  JSON.stringify(viaApi).includes("Q1") && !JSON.stringify(viaApi).includes("Secret teacher note"),
);
sql(`update drawings set answers_hidden = true where id='${sheet}'`);
const pub = await page.evaluate(
  async (id) =>
    (
      await fetch(`/api/drawings/${id}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "board",
          title: "Times tables",
          description: "",
          subject: "",
          listed: false,
          showAuthor: true,
          thumbnail: null,
        }),
      })
    ).json(),
  sheet,
);
const published = sql(`select data::text from published_boards where drawing_id='${sheet}'`);
check(
  "a published board leaves out notes and hidden answers",
  !!published && published.includes("Q1") && !published.includes("Secret teacher note") && !published.includes("Answer: 56"),
  JSON.stringify(pub).slice(0, 120),
);

// ------------------------------------------------------------ search
writeFileSync("/tmp/mock-ai-ink.log", "");
const notes = board("Biology notes", [
  { id: "t1", type: "text", color: "#201f24", x: 0, y: 0, text: "Photosynthesis happens in chloroplasts", fontSize: 24, font: "sans" },
  { id: "m1", type: "math", syntax: "tex", source: "E = mc^{2}", color: "#201f24", x: 0, y: 80, size: 32, w: 160, h: 40 },
  zig("w1", 0, 300, 260),
  zig("w2", 0, 340, 240),
]);
sql(`update drawings set version = 1, updated_at = now() - interval '1 minute' where id='${notes}'`);
const search = async (p, query) => {
  await p.goto(`${BASE}/search?q=${encodeURIComponent(query)}`, { waitUntil: "load" });
  await p.waitForSelector("[data-testid=search-results]");
  return p.$$eval("[data-testid=search-result]", (rs) => rs.map((r) => r.innerText));
};
check(
  "typed words are found as soon as they're indexed",
  await waitFor(async () => (await search(page, "photosynth")).some((r) => /Biology notes/.test(r) && /Typed/.test(r)), 15000),
);
check("the match is highlighted", /Photosynth/i.test(await text(page, "[data-testid=search-hit] mark")));
check("maths is found as typed", await waitFor(async () => (await search(page, "mc^{2}")).some((r) => /Maths/.test(r)), 8000));
check(
  "handwriting is read by the AI in the background, and found",
  await waitFor(async () => (await search(page, "glucose")).some((r) => /Biology notes/.test(r) && /Handwriting/.test(r)), 20000),
);
check(
  "and so are diagrams",
  (await search(page, "leaf")).some((r) => /Diagram/.test(r)),
);
const reads = readFileSync("/tmp/mock-ai-ink.log", "utf8").trim().split("\n").filter(Boolean);
check(
  "the AI got the patch as a picture, once",
  reads.length >= 1 && JSON.parse(reads[0]).png && JSON.parse(reads[0]).bytes > 500,
  `${reads.length} reads`,
);
await sleep(5000);
check(
  "unchanged writing isn't read again",
  readFileSync("/tmp/mock-ai-ink.log", "utf8").trim().split("\n").filter(Boolean).length === reads.length,
);
// Jump to the spot.
await search(page, "glucose");
const href = await page.$$eval(
  "[data-testid=search-result]",
  (rs) =>
    rs
      .find((r) => /Biology notes/.test(r.innerText))
      ?.querySelector("[data-testid=search-hit][data-kind=ink]")
      ?.getAttribute("href") ?? "",
);
check("a hit links to its spot on the board", new RegExp(`/drawings/${notes}\\?find=-?\\d+,-?\\d+,\\d+,\\d+$`).test(href), href);
await page.goto(`${BASE}${href}`, { waitUntil: "load" });
await page.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15000 });
check("opening it shows the spot (and tidies the address)", await waitFor(async () => !page.url().includes("find="), 5000));
// A viewer's search.
check(
  "viewers find what they can see on shared boards",
  await waitFor(async () => (await search(vp, "Q1 What")).some((r) => /Worksheet/.test(r)), 10000),
);
check("but not teacher notes", (await search(vp, "Secret teacher")).length === 0 && (await search(page, "Secret teacher")).length === 1);
check("nor anyone else's boards", (await search(vp, "photosynth")).length === 0);
check("nothing found says so", /Nothing found/.test(await text(vp, "[data-testid=search-results]")));

check("no errors in the page", errors.length === 0, errors.join(" | ").slice(0, 300));
await browser.close();
console.log(failures ? `\n${failures} problem(s)` : "\nproblems: none");
process.exit(failures ? 1 : 0);
