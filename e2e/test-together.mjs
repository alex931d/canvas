// Starting, sharing and studying together, end to end:
//  - Templates: a new board starts blank or laid out (members and the free plan);
//  - Public boards: publish a frame, find it in the gallery, look around it,
//    copy it, make it link-only, report it, review it as an admin, take it down;
//  - Study sessions: one shared timer for two people on a board;
//  - Replay: watch handwriting being written again, and Check math pointing
//    at the line where the mistake starts.
// Run against `npm start` with the mocks (see README).
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
const { BASE, grantMembership, signUp, sql, sleep } = await import("./helpers.mjs");
const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
const SHOTS = process.env.SHOTS;

let failures = 0;
function check(label, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`);
  if (!cond) failures++;
}
async function waitFor(fn, timeout = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await fn().catch(() => false)) return true;
    await sleep(150);
  }
  return false;
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--no-sandbox", "--hide-scrollbars", "--autoplay-policy=no-user-gesture-required"],
  defaultViewport: { width: 1400, height: 900 },
});
const errors = [];
async function newPage(ctx = browser) {
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  return p;
}
const page = await newPage();
const tap = (p, sel) => p.$eval(sel, (b) => b.click());
const text = (p, sel) => p.$eval(sel, (n) => n.innerText ?? "").catch(() => "");
const ready = (p) => p.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 20_000 });
const data = (elements) => JSON.stringify({ version: 2, background: "#ffffff", elements }).replace(/'/g, "''");

const ada = await signUp(page, { name: "Ada Lovelace" });
grantMembership(ada.id);

// ------------------------------------------------------------ templates
await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
await page.click("[data-testid=new-drawing]");
await page.waitForSelector("[data-testid=template-picker]");
const templates = await page.$$eval("[data-testid=template-picker] button", (b) => b.map((x) => x.dataset.testid));
check("New Drawing asks how to start: six ways", templates.length === 6 && templates.includes("template-cornell") && templates.includes("template-week-planner"), templates.join());
check("each template (but blank) has a picture", (await page.$$("[data-testid=template-picker] img")).length === 5);
if (SHOTS) await page.screenshot({ path: `${SHOTS}/templates.png` });
await Promise.all([page.waitForNavigation({ waitUntil: "load" }), tap(page, "[data-testid=template-cornell]")]);
const cornellId = page.url().split("/").pop();
check("Cornell notes opens a board named for it", sql(`select title from drawings where id='${cornellId}'`) === "Cornell notes");
check("laid out: a frame, headings and ruled lines", Number(sql(`select count(*) from drawings, jsonb_array_elements(data->'elements') e where id='${cornellId}' and e->>'type' in ('frame','text','line')`)) > 20);
await ready(page);
if (SHOTS) await page.screenshot({ path: `${SHOTS}/template-cornell.png` });

const free = await newPage(await browser.createBrowserContext());
await free.goto(`${BASE}/local`, { waitUntil: "networkidle0" });
await free.click("main header [data-testid=new-drawing]");
await free.waitForSelector("[data-testid=template-problem-set]");
await tap(free, "[data-testid=template-problem-set]");
check("the free plan gets templates too, kept in the browser", await waitFor(async () => /^\/local\/[0-9a-f-]{36}$/.test(new URL(free.url()).pathname), 10_000));
await ready(free);
check("named for the template", (await free.$eval("header input", (i) => i.value).catch(() => "")) === "Problem set");
await free.close();

// ------------------------------------------------------------ public boards
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDAxMDAwMDAAAANHQEDK+mmyAAAAABJRU5ErkJggg==";
const shown = "11111111-2222-4333-8444-555555555555";
const offBoard = "11111111-2222-4333-8444-666666666666";
const cellsId = sql(
  `insert into drawings (user_id, title, data) values ('${ada.id}', 'Cell biology', '${data([
    { id: "fr", type: "frame", x: 0, y: 0, w: 900, h: 600, title: "The cell", order: 1 },
    { id: "t1", type: "text", x: 40, y: 40, text: "Mitochondria make ATP", color: "#201f24", fontSize: 32, font: "sans" },
    { id: "im", type: "image", x: 40, y: 200, w: 200, h: 200, assetId: shown },
    { id: "far", type: "text", x: 3000, y: 3000, text: "Not in the frame", color: "#201f24", fontSize: 32, font: "sans" },
    { id: "im2", type: "image", x: 3000, y: 3200, w: 200, h: 200, assetId: offBoard },
  ])}') returning id`,
);
for (const a of [shown, offBoard])
  sql(`insert into assets (id, drawing_id, mime_type, bytes, byte_size, width, height) values ('${a}', '${cellsId}', 'image/png', decode('${PNG}', 'base64'), 75, 2, 2)`);

await page.goto(`${BASE}/drawings/${cellsId}`, { waitUntil: "load" });
await ready(page);
await page.click("button[aria-label=Share]");
await page.waitForSelector("[data-testid=share-publish]");
await tap(page, "[data-testid=share-publish]");
await page.waitForSelector("[data-testid=publish-dialog]");
await tap(page, "[data-testid=publish-what-frame]");
await waitFor(async () => (await page.$eval("[data-testid=publish-title]", (i) => i.value)) === "The cell");
check("publishing a frame takes its title", (await page.$eval("[data-testid=publish-title]", (i) => i.value)) === "The cell");
check("with a preview", !!(await page.$("[data-testid=publish-preview]")));
await page.type("[data-testid=publish-subject]", "Biology");
await page.type("[data-testid=publish-description]", "What's inside a cell, and what each part does.");
if (SHOTS) await (await page.$("[role=dialog]")).screenshot({ path: `${SHOTS}/publish-dialog.png` });
await tap(page, "[data-testid=publish-go]");
await page.waitForSelector("[data-testid=publish-live]", { timeout: 10_000 });
const boardUrl = await page.$eval("[data-testid=publish-url]", (i) => i.value);
const boardId = boardUrl.split("/").pop();
check("it's published, with a link", /\/boards\/[a-z0-9]{10}$/.test(boardUrl), boardUrl);
const snap = JSON.parse(sql(`select data::text from published_boards where id='${boardId}'`));
check("the snapshot is the frame and what's on it, not the rest", snap.elements.some((e) => e.id === "t1") && !snap.elements.some((e) => e.id === "far"));

const visitor = await newPage(await browser.createBrowserContext());
await visitor.goto(`${BASE}/boards`, { waitUntil: "networkidle0" });
check("it's in the study guides", (await text(visitor, "[data-testid=boards-list]")).includes("The cell"));
check("filtered by its subject", (await text(visitor, "[data-testid=boards-filters]")).includes("Biology"));
await visitor.goto(`${BASE}/boards?q=inside+a+cell`, { waitUntil: "networkidle0" });
check("searching finds it by its description", (await text(visitor, "[data-testid=boards-list]")).includes("The cell"));
await visitor.goto(`${BASE}/boards/${boardId}`, { waitUntil: "networkidle0" });
check("its page: title, byline, and the board to look around", (await text(visitor, "[data-testid=board-title]")) === "The cell" && /By Ada Lovelace/.test(await text(visitor, "[data-testid=board-byline]")) && !!(await visitor.$("[data-testid=board-viewer] canvas")));
check("the words on it are on the page too", (await text(visitor, "[data-testid=board-text]")).includes("Mitochondria make ATP"));
check("listed boards can be indexed", /index/.test(await visitor.$eval('meta[name="robots"]', (m) => m.content).catch(() => "index")) && !/noindex/.test(await visitor.$eval('meta[name="robots"]', (m) => m.content).catch(() => "")));
const status = (u) => visitor.evaluate(async (u) => (await fetch(u)).status, u);
check("its picture is served to anyone", (await status(`/api/public/boards/${boardId}/assets/${shown}`)) === 200);
check("but not a picture from elsewhere on the board", (await status(`/api/public/boards/${boardId}/assets/${offBoard}`)) === 404);
check("and its thumbnail", (await status(`/api/public/boards/${boardId}/thumbnail`)) === 200);
check("a view is counted", Number(sql(`select views from published_boards where id='${boardId}'`)) >= 1);
if (SHOTS) await visitor.screenshot({ path: `${SHOTS}/public-board.png`, fullPage: true });
await tap(visitor, "[data-testid=board-copy]");
check("someone without an account copies it into their browser", await waitFor(async () => /^\/local\/[0-9a-f-]{36}$/.test(new URL(visitor.url()).pathname), 10_000));

// A member's copy brings the picture along.
const bob = await newPage(await browser.createBrowserContext());
const bobUser = await signUp(bob, { name: "Bob" });
grantMembership(bobUser.id);
await bob.goto(`${BASE}/boards/${boardId}`, { waitUntil: "networkidle0" });
await tap(bob, "[data-testid=board-copy]");
check("a member's copy goes in their account", await waitFor(async () => /^\/drawings\//.test(new URL(bob.url()).pathname), 10_000));
const copyId = new URL(bob.url()).pathname.split("/").pop();
check("with the picture copied too", sql(`select count(*) from assets where drawing_id='${copyId}'`) === "1");

// Link-only.
await page.$eval("[data-testid=publish-listed]", (b) => b.click());
await tap(page, "[data-testid=publish-go]");
await waitFor(async () => /link-only/.test(await text(page, "[data-testid=publish-live]")));
check("link-only, it says so", /link-only/.test(await text(page, "[data-testid=publish-live]")));
await visitor.goto(`${BASE}/boards`, { waitUntil: "networkidle0" });
check("and leaves the study guides", !(await text(visitor, "main")).includes("The cell"));
await visitor.goto(`${BASE}/boards/${boardId}`, { waitUntil: "networkidle0" });
check("but the link still works, kept out of search", (await text(visitor, "[data-testid=board-title]")) === "The cell" && /noindex/.test(await visitor.$eval('meta[name="robots"]', (m) => m.content)));

// Reports: two already in, a third hides it.
sql(`insert into board_reports (board_id, reporter, reason) values ('${boardId}', 'r1', 'spam'), ('${boardId}', 'r2', 'spam')`);
await tap(visitor, "[data-testid=board-report]");
await visitor.waitForSelector("[data-testid=report-dialog]");
await tap(visitor, "[data-testid=report-copied]");
await tap(visitor, "[data-testid=report-send]");
await waitFor(async () => sql(`select hidden_at is not null from published_boards where id='${boardId}'`) === "t");
check("three reports hide it", sql(`select hidden_at is not null from published_boards where id='${boardId}'`) === "t");
await visitor.goto(`${BASE}/boards/${boardId}`, { waitUntil: "networkidle0" });
check("so its page is gone", !(await visitor.$("[data-testid=board-title]")));
sql(`update users set role='admin' where id='${bobUser.id}'`);
await bob.goto(`${BASE}/admin`, { waitUntil: "networkidle0" });
check("an admin sees it to review", (await text(bob, "[data-testid=reported-boards]")).includes("The cell"));
await bob.click("xpath/.//*[@data-testid='reported-boards']//button[normalize-space()='Keep it up']");
await waitFor(async () => sql(`select hidden_at is null from published_boards where id='${boardId}'`) === "t");
check("keeping it puts it back", sql(`select hidden_at is null from published_boards where id='${boardId}'`) === "t");
check("and is in the audit log", await waitFor(async () => sql(`select count(*) from audit_events where action='board.kept' and user_id='${ada.id}'`) === "1"));

await tap(page, "[data-testid=publish-remove]");
await tap(page, "[data-testid=publish-remove]");
await waitFor(async () => sql(`select count(*) from published_boards where id='${boardId}'`) === "0");
check("taking it down asks twice, then removes it", sql(`select count(*) from published_boards where id='${boardId}'`) === "0");
await page.keyboard.press("Escape");

// ------------------------------------------------------------ study sessions
const sharedId = sql(`insert into drawings (user_id, title, data) values ('${ada.id}', 'Revision', '${data([])}') returning id`);
sql(`insert into drawing_members (drawing_id, user_id, role) values ('${sharedId}', '${bobUser.id}', 'editor')`);
await page.goto(`${BASE}/drawings/${sharedId}`, { waitUntil: "load" });
await bob.goto(`${BASE}/drawings/${sharedId}`, { waitUntil: "load" });
await Promise.all([ready(page), ready(bob)]);
await sleep(1000);
await page.click("[data-testid=session-button]");
await page.waitForSelector("[data-testid=session-start]");
await tap(page, "[data-testid=session-start]");
check("starting the timer shows it", await page.waitForSelector("[data-testid=session-pill]", { timeout: 5000 }).then(Boolean, () => false));
check("for the other person too, the same time", await waitFor(async () => /^2[45]:\d\d/.test(await text(bob, "[data-testid=session-pill]")), 8000), await text(bob, "[data-testid=session-pill]"));
if (SHOTS) await page.screenshot({ path: `${SHOTS}/session.png` });
await tap(page, "[data-testid=session-pause]");
check("pausing pauses it for everyone", await waitFor(async () => /‖/.test(await text(bob, "[data-testid=session-pill]")), 8000));
await bob.click("[data-testid=session-button]");
await bob.waitForSelector("[data-testid=session-skip]");
await tap(bob, "[data-testid=session-skip]");
await page.click("[data-testid=session-button]").catch(() => {});
check("either of them can skip to the break", await waitFor(async () => /Break/.test(await text(page, "[data-testid=session-phase]")) || /Break/.test(await text(bob, "[data-testid=session-phase]")), 8000));
check("the break is 5 minutes", await waitFor(async () => /^5:00/.test(await text(page, "[data-testid=session-pill]")), 8000), await text(page, "[data-testid=session-pill]"));
await tap(bob, "[data-testid=session-stop]");
check("stopping ends it for everyone", await waitFor(async () => !(await page.$("[data-testid=session-pill]")), 8000));
check("one row while it ran, none now", sql(`select count(*) from drawing_sessions where drawing_id='${sharedId}'`) === "0");
await page.keyboard.press("Escape");
await bob.keyboard.press("Escape");

// ------------------------------------------------------------ replay and the mistake
const T = Date.now() - 60_000;
const stroke = (id, x, y, ts, dur) => ({ id, type: "stroke", color: "#201f24", size: 4, points: [x, y, x + 30, y - 20, x + 60, y, x + 90, y - 15], ts, dur });
const workId = sql(
  `insert into drawings (user_id, title, data) values ('${ada.id}', 'Solve 2x + 3 = 11', '${data([
    stroke("s1", 100, 100, T, 500),
    stroke("s2", 220, 100, T + 600, 500),
    stroke("s3", 100, 200, T + 1500, 700),
    stroke("s4", 220, 200, T + 2400, 400),
    stroke("s5", 100, 300, T + 3000, 600),
  ])}') returning id`,
);
await page.goto(`${BASE}/drawings/${workId}`, { waitUntil: "load" });
await ready(page);
await page.click("button[aria-label=Export]");
await page.waitForSelector("[data-testid=menu-replay]");
await tap(page, "[data-testid=menu-replay]");
await page.waitForSelector("[data-testid=replay]");
check("Replay shows the board being written", /of 5/.test(await text(page, "[data-testid=replay-step]")));
await tap(page, "[data-testid=replay-speed-8]");
check("it plays through to the end", await waitFor(async () => !!(await page.$("[data-testid=replay-again]")), 10_000));
await tap(page, "[data-testid=replay-back]");
await tap(page, "[data-testid=replay-back]");
check("and steps back stroke by stroke", /Step 3 of 5/.test(await text(page, "[data-testid=replay-step]")), await text(page, "[data-testid=replay-step]"));
if (SHOTS) await (await page.$("[role=dialog]")).screenshot({ path: `${SHOTS}/replay.png` });
await page.keyboard.press("Escape");

// Check math numbers the lines; the mock says line 2 is wrong.
await page.click("[data-testid=tool-dock]");
await page.keyboard.down("Control");
await page.keyboard.press("a");
await page.keyboard.up("Control");
await page.waitForSelector("[data-testid=replay-selection]", { timeout: 5000 });
check("a selection with handwriting can be replayed", !!(await page.$("[data-testid=replay-selection]")));
await page.click("xpath/.//button[contains(., 'Check math')]");
check("Check math says which line the first mistake is on", await page.waitForSelector("[data-testid=math-mistake]", { timeout: 15_000 }).then(Boolean, () => false));
check("line 2", /line 2/.test(await text(page, "[data-testid=math-mistake]")));
const sent = JSON.parse((await import("node:fs")).readFileSync("/tmp/mock-ai-text.json", "utf8"));
check("the checker was told the 3 lines are numbered", sent.lines === 3, JSON.stringify(sent.lines));
await tap(page, "[data-testid=math-replay]");
await page.waitForSelector("[data-testid=replay]");
check("Replay to it starts at the mistake, marked", await page.waitForSelector("[data-testid=replay-mistake]", { timeout: 5000 }).then(Boolean, () => false));
check("which is the third stroke, the first on line 2", /Step 2 of 5/.test(await text(page, "[data-testid=replay-step]")), await text(page, "[data-testid=replay-step]"));
if (SHOTS) await (await page.$("[role=dialog]")).screenshot({ path: `${SHOTS}/replay-mistake.png` });
await page.keyboard.press("Escape");
await page.waitForSelector("[data-testid=math-circle]");
const before = Number(sql(`select jsonb_array_length(data->'elements') from drawings where id='${workId}'`));
await tap(page, "[data-testid=math-circle]");
check(
  "Circle it puts a red box round that line",
  await waitFor(async () => sql(`select count(*) from drawings, jsonb_array_elements(data->'elements') e where id='${workId}' and e->>'type'='rect' and e->>'color'='#c94736'`) === "1", 10_000),
  String(before),
);

// New strokes remember when they were written.
await page.keyboard.press("Escape");
const { pickTool } = await import("./helpers.mjs");
await pickTool(page, "Pen");
const area = await page.$eval("[data-testid=tool-dock]", () => {
  const c = [...document.querySelectorAll("canvas")].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  const r = c.getBoundingClientRect();
  return { x: r.left + r.width * 0.7, y: r.top + r.height * 0.3 };
});
await page.mouse.move(area.x, area.y);
await page.mouse.down();
for (let i = 1; i <= 8; i++) {
  await page.mouse.move(area.x + i * 12, area.y + (i % 2) * 10);
  await sleep(30);
}
await page.mouse.up();
check(
  "a new stroke keeps when it was written and how long it took",
  await waitFor(
    async () =>
      sql(`select count(*) from drawings, jsonb_array_elements(data->'elements') e where id='${workId}' and e->>'type'='stroke' and (e->>'ts')::bigint > ${T + 30_000} and (e->>'dur')::int > 100`) === "1",
    10_000,
  ),
);

check("no page errors", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} FAILED` : "\nall passed");
process.exit(failures ? 1 : 0);
