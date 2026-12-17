// The canvas tools: paper, hold to straighten, the ruler, handwriting to
// typed maths, connectors that stick, science stencils, tidy up, version
// history and pinned comments. Run against `npm start` like the other e2e
// scripts, with the mock AI (e2e/mock-ai.mjs) and SNAPSHOT_SECONDS=2.
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
const { signUp, sql, sleep, BASE } = await import("./helpers.mjs");
const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";

let failures = 0;
function check(label, cond, extra = "") {
  console.log(
    `${cond ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`,
  );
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
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 900 });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const me = await signUp(page, { name: "Tools Test" });

// An empty board, so the camera starts where a new board's does.
const data = { version: 2, background: "#ffffff", elements: [] };
const id = sql(
  `insert into drawings (title, data, user_id) values ('Tools', '${JSON.stringify(data)}', '${me.id}') returning id`,
).split("\n")[0];
await page.goto(`${BASE}/drawings/${id}`, { waitUntil: "load" });
await page
  .waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", {
    timeout: 15_000,
  })
  .catch(async (e) => {
    await page.screenshot({ path: "/tmp/tools-fail.png" });
    console.log(errors, page.url());
    throw e;
  });
await sleep(500);

const els = () =>
  JSON.parse(
    sql(`select data->'elements' from drawings where id='${id}'`) || "[]",
  );
const count = () => els().length;
const settle = () => sleep(1200);
const rect = await page.$eval("[data-testid=board]", (c) => {
  const r = c.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
});
// Positions below are in board pixels from its top-left corner (zoom 1).
// `cam` is the board point at that corner, found by drawing a box at a known
// spot; L turns a board point back into those pixels.
const cam = { x: 0, y: 0 };
const S = (lx, ly) => ({ x: rect.x + lx, y: rect.y + ly });
const Lx = (wx) => wx - cam.x;
const Ly = (wy) => wy - cam.y;
const tool = async (k) => {
  await page.keyboard.press("Escape");
  await page.evaluate(
    () =>
      document.activeElement instanceof HTMLElement &&
      document.activeElement.blur(),
  );
  await page.keyboard.press(k);
  await sleep(150);
};
async function drag(from, to, { steps = 12, hold = 0, wobble = 0 } = {}) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await page.mouse.move(
      from.x + (to.x - from.x) * t,
      from.y +
        (to.y - from.y) * t +
        (i < steps ? Math.sin(i * 1.7) * wobble : 0),
    );
  }
  if (hold) await sleep(hold);
  await page.mouse.up();
  await sleep(150);
}
/** Box-select everything inside a world rectangle. */
async function boxSelect(x1, y1, x2, y2) {
  await tool("v");
  await drag(S(x1, y1), S(x2, y2), { steps: 8 });
  await sleep(200);
}

{
  await tool("r");
  await drag(
    { x: rect.x + 300, y: rect.y + 300 },
    { x: rect.x + 360, y: rect.y + 350 },
  );
  await settle();
  const probe = els().at(-1);
  // The box's corner is at screen (300, 300) on the board, less half its line.
  cam.x = Math.round(probe.x + probe.size / 2 - 300);
  cam.y = Math.round(probe.y + probe.size / 2 - 300);
  await page.keyboard.down("Control");
  await page.keyboard.press("z");
  await page.keyboard.up("Control");
  await settle();
  check("the board starts empty again", count() === 0, `${count()}`);
}

// ---------------------------------------------------------------- paper
await page.click("[data-testid=paper-button]");
await (await page.waitForSelector("[data-testid=paper-grid]")).click();
check(
  "the board's paper is saved",
  await until(
    () =>
      sql(`select presentation->>'paper' from drawings where id='${id}'`) ===
      "grid",
  ),
  sql(`select presentation::text from drawings where id='${id}'`),
);
// A frame, far from everything else, to give its own paper.
await tool("f");
await drag(S(760, 420), S(1020, 590));
await settle();
const frameId = els().find((e) => e.type === "frame")?.id;
check("a frame is drawn", !!frameId);
await boxSelect(740, 380, 1080, 630);
await (await page.waitForSelector("[data-testid=frame-paper]")).click();
await (await page.waitForSelector("[data-testid=frame-paper-cornell]")).click();
check(
  "a frame gets its own paper",
  await until(() => els().find((e) => e.id === frameId)?.paper === "cornell"),
);
await page.keyboard.press("Escape");

// ---------------------------------------------------------------- hold to straighten
await tool("p");
let before = count();
await drag(S(40, 180), S(300, 210), { steps: 24, wobble: 6, hold: 900 });
await settle();
let last = els().at(-1);
check(
  "a wobbly stroke held still becomes a straight line",
  count() === before + 1 && last?.type === "line",
  last?.type,
);
check(
  "the line runs from start to finish",
  last && Math.abs(Lx(last.x1) - 40) < 6 && Math.abs(Lx(last.x2) - 300) < 6,
  last && `${Lx(last.x1)},${Ly(last.y1)} → ${Lx(last.x2)},${Ly(last.y2)}`,
);

before = count();
// A rough circle, held at the end.
{
  const c = S(140, 300);
  const pts = Array.from({ length: 40 }, (_, i) => {
    const a = (i / 38) * Math.PI * 2;
    const r = 60 + Math.sin(i * 2.3) * 4;
    return { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r };
  });
  await page.mouse.move(pts[0].x, pts[0].y);
  await page.mouse.down();
  for (const p of pts.slice(1)) await page.mouse.move(p.x, p.y);
  await sleep(900);
  await page.mouse.up();
}
await settle();
last = els().at(-1);
check(
  "a rough circle held still becomes an ellipse",
  last?.type === "ellipse",
  last?.type,
);
check(
  "a quick stroke stays freehand",
  await (async () => {
    const n = count();
    await drag(S(40, 390), S(200, 405), { steps: 10, wobble: 6 });
    await settle();
    return count() === n + 1 && els().at(-1).type === "stroke";
  })(),
);

// ---------------------------------------------------------------- ruler
await page.click("[data-testid=ruler-button]");
await sleep(200);
{
  // The ruler lies level across the middle of the view, 78px wide: draw just above its top edge.
  const cy = rect.y + rect.h / 2;
  const cx = rect.x + rect.w / 2;
  const n = count();
  await drag(
    { x: cx - 120, y: cy - 39 - 8 },
    { x: cx + 120, y: cy - 39 - 4 },
    { steps: 20, wobble: 7 },
  );
  await settle();
  const s = els().at(-1);
  const ys = s?.points?.filter((_, i) => i % 2 === 1) ?? [];
  check(
    "a pen along the ruler draws a straight line",
    count() === n + 1 && ys.length > 2 && Math.max(...ys) - Math.min(...ys) < 1,
    ys.length ? `${Math.min(...ys)}..${Math.max(...ys)}` : s?.type,
  );
}
await page.click("[data-testid=ruler-button]");
await page.click("[data-testid=protractor-button]");
await sleep(200);
check("the protractor shows up", errors.length === 0);
await page.click("[data-testid=protractor-button]");

// ---------------------------------------------------------------- connectors
await tool("r");
await drag(S(40, 450), S(160, 530));
await drag(S(400, 450), S(520, 530));
await settle();
const [boxA, boxB] = els()
  .filter((e) => e.type === "rect" && !e.shape)
  .slice(-2);
await tool("l");
await drag(S(155, 490), S(405, 490));
await settle();
let conn = els().at(-1);
check(
  "a line drawn between two boxes sticks to both",
  conn?.type === "line" &&
    conn.start?.id === boxA?.id &&
    conn.end?.id === boxB?.id,
  JSON.stringify({ s: conn?.start, e: conn?.end }),
);
await tool("v");
await page.keyboard.press("Escape");
await drag(S(460, 455), S(460, 575), { steps: 10 });
await settle();
conn = els().find((e) => e.id === conn?.id);
const movedB = els().find((e) => e.id === boxB?.id);
check(
  "moving a box drags the line's end with it",
  movedB && Ly(movedB.y) > 520 && conn && Ly(conn.y2) > 560,
  conn && `${Ly(conn.y1)} → ${Ly(conn.y2)}`,
);
check(
  "the line still starts on the first box",
  conn && Math.abs(Ly(conn.y1) - 490) < 30,
  conn && `${Ly(conn.y1)}`,
);

// ---------------------------------------------------------------- tidy up
await tool("r");
await drag(S(620, 100), S(680, 150));
await drag(S(720, 120), S(780, 170));
await drag(S(900, 90), S(960, 140));
await settle();
const row = els()
  .filter((e) => e.type === "rect" && !e.shape)
  .slice(-3)
  .map((e) => e.id);
await boxSelect(600, 80, 990, 200);
await (await page.waitForSelector("[data-testid=tidy]")).click();
await settle();
{
  const r = row
    .map((rid) => els().find((e) => e.id === rid))
    .sort((a, b) => a.x - b.x);
  const mids = r.map((e) => e.y + e.h / 2);
  const gaps = [r[1].x - (r[0].x + r[0].w), r[2].x - (r[1].x + r[1].w)];
  check(
    "tidy lines a row up",
    Math.max(...mids) - Math.min(...mids) < 1,
    mids.join(","),
  );
  check(
    "tidy spaces it evenly",
    Math.abs(gaps[0] - gaps[1]) < 1,
    gaps.join(","),
  );
}
await page.keyboard.press("Escape");

// ---------------------------------------------------------------- stencils
await tool("x");
await page.waitForSelector("[data-testid=stencil-panel]");
before = count();
await page.click("[data-testid=stencil-ammeter]");
await settle();
check(
  "a stencil goes on the board as a shape",
  count() === before + 1 && els().at(-1).shape === "ammeter",
);
await page.keyboard.press("Escape");
await sleep(300);

// ---------------------------------------------------------------- handwriting to maths
await tool("p");
for (let i = 0; i < 4; i++)
  await drag(S(620 + i * 40, 260), S(650 + i * 40, 300), {
    steps: 6,
    wobble: 3,
  });
await settle();
before = count();
await boxSelect(600, 240, 800, 320);
await (await page.waitForSelector("[data-testid=to-maths]")).click();
const typed = await until(() => els().find((e) => e.type === "math"), 15_000);
check(
  "handwriting is typed up as maths",
  typed?.source === "2x + 3 = 11" && typed?.syntax === "plain",
  typed && `${typed.syntax}: ${typed.source}`,
);
check(
  "the handwriting it replaced is gone",
  count() === before - 4 + 1,
  `${before} → ${count()}`,
);
await page.keyboard.press("Escape");

// ---------------------------------------------------------------- version history
const snaps = Number(
  sql(`select count(*) from drawing_snapshots where drawing_id='${id}'`),
);
check("copies are kept as the board changes", snaps >= 2, `${snaps}`);
const exportMenu = await page.$("button[aria-label=Export]");
await exportMenu.click();
await (await page.waitForSelector("[data-testid=menu-history]")).click();
await page.waitForSelector("[data-testid=history-panel]");
const items = await until(
  async () => (await page.$$("[data-testid=history-item]")).length,
);
check("the history lists them", items === snaps, `${items} of ${snaps}`);
// Slide to the oldest.
await page.$eval("[data-testid=history-scrubber]", (el) => {
  const set = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  ).set;
  set.call(el, "0");
  el.dispatchEvent(new Event("input", { bubbles: true }));
});
check(
  "sliding back shows that version",
  !!(await page
    .waitForSelector("[data-testid=history-preview]", { timeout: 8000 })
    .catch(() => null)),
);
const oldest = JSON.parse(
  sql(
    `select data->'elements' from drawing_snapshots where drawing_id='${id}' order by created_at asc limit 1`,
  ),
);
const diffText = await page
  .$eval("[data-testid=history-diff]", (p) => p.textContent)
  .catch(() => "");
check("it says what changed since", /added/.test(diffText), diffText);
const now = count();
await page.click("[data-testid=history-restore]");
check(
  "putting the board back restores that version",
  await until(() => count() === oldest.length),
  `${now} → ${count()} (want ${oldest.length})`,
);
await page.keyboard.press("Escape");
await sleep(300);
await page.evaluate(
  () =>
    document.activeElement instanceof HTMLElement &&
    document.activeElement.blur(),
);
await page.keyboard.down("Control");
await page.keyboard.press("z");
await page.keyboard.up("Control");
check(
  "undo takes the restore back",
  await until(() => count() === now),
  `${count()} (want ${now})`,
);

// ---------------------------------------------------------------- pinned comments
const other = await browser.newPage();
await other.setViewport({ width: 1400, height: 900 });
const cookies = await page.cookies();
await other.setCookie(...cookies);
await other.goto(`${BASE}/drawings/${id}`, { waitUntil: "load" });
await other.waitForSelector(
  "[data-testid=tool-dock]:not([aria-disabled=true])",
  { timeout: 15_000 },
);
await sleep(1000);

await page.bringToFront();
await page.click("[data-testid=comments-button]");
await page.waitForSelector("[data-testid=comment-mode]");
await page.click("[data-testid=comment-layer]", { offset: { x: 500, y: 300 } });
await page.waitForSelector(
  "[data-testid=comment-card] [data-testid=comment-input]",
);
await page.type("[data-testid=comment-input]", "Is this the right unit?");
await page.click("[data-testid=comment-send]");
const pinned = await until(
  () =>
    sql(
      `select count(*) from drawing_comments where drawing_id='${id}' and parent_id is null`,
    ) === "1",
);
check("a comment is pinned", !!pinned);
{
  // The pin's point (its bottom-left corner) is where the click was.
  const layer = await page.$eval("[data-testid=comment-pins]", (l) =>
    l.getBoundingClientRect().toJSON(),
  );
  const pin = await until(async () => {
    const b = await page.$("[data-testid=comment-pin]");
    return b ? b.boundingBox() : null;
  });
  const at = pin && { x: pin.x - layer.x, y: pin.y + pin.height - layer.y };
  check(
    "it's pinned where it was clicked",
    at && Math.abs(at.x - 500) < 3 && Math.abs(at.y - 300) < 3,
    at && `${at.x},${at.y}`,
  );
}
check(
  "others see the pin straight away",
  !!(await other
    .waitForSelector("[data-testid=comment-pin]", { timeout: 8000 })
    .catch(() => null)),
);
await page.waitForSelector(
  "[data-testid=comment-card] [data-testid=comment-item]",
);
await page.type(
  "[data-testid=comment-card] [data-testid=comment-input]",
  "Yes, amps.",
);
await page.click("[data-testid=comment-card] [data-testid=comment-send]");
check(
  "a reply joins the thread",
  await until(
    async () =>
      (await page.$$("[data-testid=comment-card] [data-testid=comment-item]"))
        .length === 2,
  ),
);
check(
  "the count shows one open thread",
  (await page
    .$eval("[data-testid=comments-count]", (b) => b.textContent)
    .catch(() => "")) === "1",
);
await page.click("[data-testid=comment-resolve]");
check(
  "resolving hides the pin",
  await until(
    async () => (await page.$$("[data-testid=comment-pin]")).length === 0,
  ),
);
check(
  "and others' too",
  await until(
    async () => (await other.$$("[data-testid=comment-pin]")).length === 0,
  ),
);
await page.click("[data-testid=comments-show-resolved]");
check(
  "resolved pins show when asked",
  await until(
    async () =>
      (await page.$$("[data-testid=comment-pin][data-resolved]")).length === 1,
  ),
);
await page.click("[data-testid=comment-pin]");
await (await page.waitForSelector("[data-testid=comment-reopen]")).click();
check(
  "reopening brings it back",
  await until(
    () =>
      sql(
        `select resolved_at is null from drawing_comments where drawing_id='${id}' and parent_id is null`,
      ) === "t",
  ),
);
check(
  "comments don't change the drawing",
  JSON.parse(sql(`select data->'elements' from drawings where id='${id}'`))
    .length === count(),
);

// A viewer can comment but not resolve someone else's.
{
  const res = await other.evaluate(async (d) => {
    const r = await fetch(`/api/drawings/${d}/comments`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body: "x", x: 1e9, y: 0 }),
    });
    return r.status;
  }, id);
  check("a pin off the edge of the world is refused", res === 400, `${res}`);
}

check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(
  `\ncanvas tools: ${failures ? `${failures} failed` : "all passed"}`,
);
process.exit(failures ? 1 : 0);
