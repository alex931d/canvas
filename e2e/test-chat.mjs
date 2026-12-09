// The chat on a shared drawing: the owner shares, someone joins, and they
// talk while they draw. Messages arrive live (with an unread badge and a
// toast while the chat is shut), are kept with the drawing, can point at a
// place on the board, and can be deleted by their author or the owner.
// View-only people can chat too. Two people in two browsers.
// Run against `npm run build && npm start` (see README, Tests); uses DATABASE_URL.
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
const { sleep, sql, signUp, BASE } = await import("./helpers.mjs");

const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
let failures = 0;
function check(label, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`);
  if (!cond) failures++;
}
async function waitFor(fn, timeout = 8000) {
  const t0 = Date.now();
  let value;
  while (Date.now() - t0 < timeout) {
    value = await fn().catch(() => null);
    if (value) return value;
    await sleep(100);
  }
  return value;
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
const errors = [];
async function person(name) {
  const page = await (await browser.createBrowserContext()).newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
  const user = await signUp(page, { name });
  return { page, user };
}
const messages = (p) =>
  p.$$eval("[data-testid=drawing-chat-message]", (els) => els.map((e) => e.querySelector(".whitespace-pre-wrap")?.textContent ?? ""));
const toasts = (p) => p.$$eval("[data-toast]", (els) => els.map((e) => e.textContent));
const unread = (p) => p.$eval("[data-testid=drawing-chat-unread]", (e) => e.textContent).catch(() => null);
const camera = (p, id) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null"), `canvas-camera:${id}`);
async function say(p, text) {
  await p.click("[data-testid=drawing-chat-input]");
  await p.type("[data-testid=drawing-chat-input]", text);
  await p.keyboard.press("Enter");
}

// ------------------------------------------------------------ Maya opens a drawing and shares it
const { page: a, user: maya } = await person("Maya Chen");
await Promise.all([a.waitForNavigation({ waitUntil: "load" }), a.click("main form button[type=submit]")]);
await a.waitForFunction(() => /^\/drawings\/[0-9a-f-]{36}$/.test(location.pathname), { timeout: 15_000 });
const id = a.url().split("/drawings/")[1];
await a.waitForSelector("[data-testid=board]");

await sleep(1500);
check("alone on her own drawing, there's no chat button", !(await a.$("[data-testid=drawing-chat-button]")));

const { page: b, user: sam } = await person("Sam Rivera");
sql(`insert into drawing_members (drawing_id, user_id, role) values ('${id}', '${sam.id}', 'viewer')`);
await sleep(4500); // past Maya's first presence round
await b.goto(`${BASE}/drawings/${id}`, { waitUntil: "load" });
await b.waitForSelector("[data-testid=board]");
await a.bringToFront();
check(
  "Maya hears that Sam joined",
  !!(await waitFor(async () => (await toasts(a)).some((t) => t.includes("Sam Rivera joined")), 10_000)),
);

check("with him here, her chat button shows", !!(await waitFor(() => a.$("[data-testid=drawing-chat-button]"))));
await a.click("[data-testid=drawing-chat-button]");
await a.waitForSelector("[data-testid=drawing-chat]");
check("the chat opens, empty", !!(await waitFor(() => a.$("[data-testid=drawing-chat-empty]"))));
check(
  "with an invite button for the owner",
  await a.$eval("[data-testid=drawing-chat-empty]", (e) => e.textContent.includes("Invite someone")),
);
await a.click("[data-testid=drawing-chat-button]");
check("and shuts", !!(await waitFor(async () => !(await a.$("[data-testid=drawing-chat]")))));

// ------------------------------------------------------------ Sam (view only) says hi
await b.bringToFront();
await b.click("[data-testid=drawing-chat-button]");
await b.waitForSelector("[data-testid=drawing-chat-input]");
check("view-only Sam can write in the chat", !(await b.$eval("[data-testid=drawing-chat-input]", (e) => e.disabled)));
await say(b, "Hi Maya! Is step 3 right?");
check("his message shows for him", !!(await waitFor(async () => (await messages(b)).includes("Hi Maya! Is step 3 right?"))));
check("as his own", !!(await b.$("[data-testid=drawing-chat-message][data-mine]")));
check("and the box empties", (await b.$eval("[data-testid=drawing-chat-input]", (e) => e.value)) === "");

check("Maya gets an unread badge", !!(await waitFor(async () => (await unread(a)) === "1")));
check("and a toast with it", (await toasts(a)).some((t) => t.includes("Sam Rivera") && t.includes("Is step 3 right?")));
await a.click("[data-testid=drawing-chat-button]");
check("opening the chat shows it", !!(await waitFor(async () => (await messages(a)).includes("Hi Maya! Is step 3 right?"))));
check("and clears the badge", (await unread(a)) === null);
check("with his name on it", await a.$eval("[data-testid=drawing-chat-message]", (e) => e.textContent.includes("Sam Rivera")));

// ------------------------------------------------------------ Maya points at a place on the board
const board = await a.$eval("[data-testid=board]", (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y };
});
await a.mouse.move(board.x + 300, board.y + 300);
await a.keyboard.down("Space");
await a.mouse.down();
await a.mouse.move(board.x + 100, board.y + 100, { steps: 8 });
await a.mouse.up();
await a.keyboard.up("Space");
await a.mouse.move(board.x + 300, board.y + 300);
await a.mouse.wheel({ deltaY: -300 });
await sleep(500);
await a.click("[data-testid=drawing-chat-point-here]");
check("Point here adds a link to her view", !!(await a.$("[data-testid=drawing-chat-point]")));
await say(a, "Look here, the sign flips");
check("her message lands", !!(await waitFor(async () => (await messages(a)).includes("Look here, the sign flips"))));
check("and the link is used up", !(await a.$("[data-testid=drawing-chat-point]")));
const mayaCam = await camera(a, id);

await b.bringToFront();
check("Sam sees it live (his chat is open)", !!(await waitFor(async () => (await messages(b)).includes("Look here, the sign flips"))));
check("no badge while his chat is open", (await unread(b)) === null);
const samCamBefore = await camera(b, id);
await b.click("[data-testid=drawing-chat-show]");
const samCam = await waitFor(async () => {
  const c = await camera(b, id);
  return c && JSON.stringify(c) !== JSON.stringify(samCamBefore) ? c : null;
});
check(
  "Show me takes him to her view",
  !!samCam && Math.abs(samCam.z - mayaCam.z) < 0.02 && Math.abs(samCam.x - mayaCam.x) < 2 && Math.abs(samCam.y - mayaCam.y) < 2, JSON.stringify({ samCam, mayaCam }));

// ------------------------------------------------------------ kept with the drawing
await b.reload({ waitUntil: "load" });
await b.waitForSelector("[data-testid=board]");
await b.waitForSelector("[data-testid=drawing-chat-button]", { visible: true });
await sleep(500);
await b.click("[data-testid=drawing-chat-button]");
check(
  "after a reload the conversation is still there",
  !!(await waitFor(async () => (await messages(b)).join("|") === "Hi Maya! Is step 3 right?|Look here, the sign flips")),
  (await messages(b)).join("|"),
);
check("Sam can delete his own message only", (await b.$$("[data-testid=drawing-chat-delete]")).length === 1);
check("Maya (the owner) can delete either", (await a.$$("[data-testid=drawing-chat-delete]")).length === 2);

// ------------------------------------------------------------ deleting
await b.hover("[data-testid=drawing-chat-message][data-mine]");
await b.click("[data-testid=drawing-chat-message][data-mine] [data-testid=drawing-chat-delete]");
check("his message goes", !!(await waitFor(async () => (await messages(b)).length === 1)));
check("for Maya too, live", !!(await waitFor(async () => (await messages(a)).join("|") === "Look here, the sign flips")));
check("and from the database", sql(`select count(*) from drawing_messages where drawing_id='${id}'`) === "1");

// ------------------------------------------------------------ the API's rules
const api = (p, path, init) =>
  p.evaluate(
    async (path, init) => {
      const res = await fetch(path, init);
      return { status: res.status, json: await res.json().catch(() => null) };
    },
    path,
    init,
  );
const post = (p, body) =>
  api(p, `/api/drawings/${id}/messages`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
check("an empty message is refused", (await post(b, { body: "   " })).status === 400);
check("so is a very long one", (await post(b, { body: "x".repeat(2001) })).status === 400);
check("and a bad place", (await post(b, { body: "hi", at: { x: "a", y: 0, z: 1 } })).status === 400);
const mayaMsg = sql(`select id from drawing_messages where drawing_id='${id}'`);
check("Sam can't delete Maya's message", (await api(b, `/api/drawings/${id}/messages/${mayaMsg}`, { method: "DELETE" })).status === 403);

const { page: c } = await person("Outsider");
check("someone not on the drawing can't read it", [403, 404].includes((await api(c, `/api/drawings/${id}/messages`)).status));
check("or post to it", [403, 404].includes((await post(c, { body: "hello" })).status));

sql(`delete from drawing_members where drawing_id='${id}' and user_id='${sam.id}'`);
check("once unshared, Sam can't post", [403, 404].includes((await post(b, { body: "still here?" })).status));

// Paging: 60 old messages, 50 a page.
sql(
  `insert into drawing_messages (drawing_id, user_id, body, created_at)
   select '${id}', '${maya.id}', 'old ' || n, now() - interval '1 day' + n * interval '1 second' from generate_series(1, 60) n`,
);
const page1 = await api(a, `/api/drawings/${id}/messages`);
check("a page holds the newest 50, oldest first", page1.json.messages.length === 50 && page1.json.more === true && page1.json.messages.at(-1).body === "Look here, the sign flips");
const page2 = await api(a, `/api/drawings/${id}/messages?before=${encodeURIComponent(page1.json.messages[0].ts)}`);
check("and the next page the rest", page2.json.messages.length === 11 && page2.json.more === false && page2.json.messages[0].body === "old 1");

// Rate limit: a burst of 20, then a wait.
const statuses = [];
for (let i = 0; i < 24; i++) statuses.push((await post(a, { body: `quick ${i}` })).status);
check("sending very fast is slowed down", statuses.includes(429) && statuses.filter((s) => s === 201).length >= 18, statuses.join(","));

check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(failures ? `\n${failures} FAILED` : "\nall passed");
process.exit(failures ? 1 : 0);
