// The AI chat beside a drawing, end to end: Ask AI on a selection opens the
// chat with a picture of it; quick prompts and typed questions get answers
// (Markdown and typeset math) after a thinking animation; follow-ups carry
// the conversation; answers go onto the canvas as notes; the chat is kept
// per person per drawing and comes back after a reload; Clear deletes it;
// a busy AI offers Try again; it's members only, and private.
// Run against `npm start` with the mock AI (see README).
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

nextEnv.loadEnvConfig(process.cwd());
const { BASE, signUp, sql, sleep } = await import("./helpers.mjs");
const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
const SHOTS = process.env.SHOTS; // a folder to save screenshots in, if set

let failures = 0;
function check(label, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`);
  if (!cond) failures++;
}
async function waitFor(fn, timeout = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await fn()) return true;
    await sleep(120);
  }
  return false;
}
const lastChat = () => JSON.parse(readFileSync("/tmp/mock-ai-chat.json", "utf8"));
const MOCK_AI = "http://localhost:4010";

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"], defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

// A member with a drawing holding three lines of working (one slip).
const me = await signUp(page, { name: "Priya Patel" });
const token = `stb_${randomBytes(24).toString("base64url")}`;
sql(`insert into api_tokens (user_id, name, token_hash, prefix) values ('${me.id}', 'test', '${createHash("sha256").update(token).digest("hex")}', '${token.slice(0, 10)}')`);
const api = (method, path, body) =>
  fetch(`${BASE}/api/v1${path}`, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
const { id } = await api("POST", "/drawings", { title: "Linear equations" });
await api("POST", `/drawings/${id}/items`, { items: [{ type: "math", latex: "2x + 3 = 11" }, { type: "math", latex: "2x = 14" }, { type: "math", latex: "x = 7" }], place: { x: -300, y: -100 } });
const elements = () => JSON.parse(sql(`select data->'elements' from drawings where id='${id}'`) || "[]");
const rows = () => sql(`select count(*) from ai_chat_messages where drawing_id='${id}'`);

await page.goto(`${BASE}/drawings/${id}`, { waitUntil: "load" });
await page.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15_000 });
await sleep(600);

// ------------------------------------------------------------ Ask AI on a selection
await page.click("[data-testid=menu-study]");
check("the Study menu has the AI chat", !!(await page.waitForSelector("[data-testid=ai-chat-button]:not([data-locked])", { visible: true }).catch(() => null)));
await page.keyboard.press("Escape");
await page.click("[data-testid=board]", { offset: { x: 1100, y: 600 } });
await page.keyboard.down("Control");
await page.keyboard.press("a");
await page.keyboard.up("Control");
const ask = await page.waitForSelector("[data-testid=ask-ai]", { timeout: 5000 }).catch(() => null);
check("selecting work offers Ask AI", !!ask);
await ask?.click();
await page.waitForSelector("[data-testid=ai-chat-panel]", { timeout: 8000 });
// Wait for the panel to finish sliding in, so buttons in it stay put when clicked.
await page.waitForFunction(() => {
  const r = document.querySelector("[data-testid=ai-chat-panel]")?.getBoundingClientRect();
  return r && Math.abs(r.right - innerWidth) < 1;
}, { timeout: 5000 }).catch(() => {});
const attached = await page.waitForSelector("[data-testid=ai-chat-attachment] img", { timeout: 5000 }).then((el) => el.evaluate((i) => i.src.slice(0, 22))).catch(() => "");
check("it opens the chat with a picture of the selection", /^data:image\/(webp|png)/.test(attached), attached);
check("a new chat explains what to do", /Draw a loop around your work/.test(await page.$eval("[data-testid=ai-chat-panel]", (p) => p.innerText).catch(() => "")));
if (SHOTS) await page.screenshot({ path: `${SHOTS}/chat-attached.png` });

const quick = await page.$("xpath/.//*[@data-testid='ai-chat-attachment']//button[normalize-space()='Check my work']");
await quick.click();
const thinking = await page.waitForSelector("[data-testid=ai-thinking]", { timeout: 3000 }).then(() => true).catch(() => false);
const scanning = !!(await page.$(".ai-scan"));
if (SHOTS) await page.screenshot({ path: `${SHOTS}/chat-thinking.png` });
check("while it thinks: the question, a scan over the picture, and a thinking animation", thinking && scanning);
const answered = await page.waitForSelector("[data-testid=ai-chat-answer]", { timeout: 15_000 }).then(() => true).catch(() => false);
const answer = await page.$eval("[data-testid=ai-chat-answer]", (a) => ({ text: a.innerText, katex: a.querySelectorAll(".katex").length, display: a.querySelectorAll(".katex-display, .katex-mathml").length, bold: a.querySelector("strong")?.textContent, items: a.querySelectorAll("li").length })).catch(() => null);
check(
  "the answer comes back with Markdown and typeset math",
  answered && /You asked: Check my work/.test(answer?.text) && answer.katex >= 3 && answer.bold === "Line 2" && answer.items === 2,
  JSON.stringify(answer),
);
const sent = lastChat();
check("the AI got the picture and the question, as plain text (not JSON mode)", sent.picture && /Check my work/.test(sent.question) && !sent.jsonMode && sent.turns === 0);
check("the picture is gone from the box once sent", !(await page.$("[data-testid=ai-chat-attachment]")));
check("both are saved with the drawing, the question with its picture", rows() === "2" && sql(`select count(*) from ai_chat_messages where drawing_id='${id}' and role='user' and image like 'data:image/%'`) === "1");
if (SHOTS) await page.screenshot({ path: `${SHOTS}/chat-answer.png` });

// ------------------------------------------------------------ a follow-up, typed
await page.type("[data-testid=ai-chat-input]", "Why do I subtract 3?");
await page.keyboard.press("Enter");
await waitFor(async () => (await page.$$("[data-testid=ai-chat-answer]")).length === 2, 15_000);
const follow = lastChat();
check(
  "a follow-up carries the conversation, without sending the old picture again",
  follow.question === "Why do I subtract 3?" && !follow.picture && follow.turns === 2 && /I showed you a picture/.test(follow.history[0].content) && follow.history[1].role === "assistant",
  JSON.stringify({ turns: follow.turns, picture: follow.picture }),
);

// ------------------------------------------------------------ onto the canvas
const before = elements().length;
await page.click("[data-testid=ai-chat-add]");
check("Add to canvas puts the answer on the drawing as a sticky note", await waitFor(async () => elements().length === before + 2, 6000));
const note = elements().find((e) => e.type === "text" && /You asked/.test(e.text));
check("with the math readable as text", !!note && /x = 8\/2 = 4/.test(note.text) && note.font === "hand", note?.text?.slice(0, 80));

// ------------------------------------------------------------ kept, and private
await page.reload({ waitUntil: "load" });
await page.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15_000 });
await pickMenu(page, "study", "ai-chat-button");
const restored = await waitFor(async () => (await page.$$("[data-testid=ai-chat-answer]")).length === 2, 8000);
const pictures = await page.$$eval("[data-testid=ai-chat-question] img", (i) => i.length);
check("after a reload the conversation is still there, picture and all", restored && pictures === 1);

const ctxB = await browser.createBrowserContext();
const other = await ctxB.newPage();
await signUp(other, { name: "Sam Lee" });
const peek = await other.evaluate((id) => fetch(`/api/drawings/${id}/chat`).then((r) => r.status), id);
check("someone else can't read it", peek === 404, String(peek));
await ctxB.close();

// ------------------------------------------------------------ a busy AI
await fetch(`${MOCK_AI}/__test/busy`, { method: "POST", body: JSON.stringify({ times: 6 }) }); // three tries for each of the two models
await page.type("[data-testid=ai-chat-input]", "And x = 4?");
await page.keyboard.press("Enter");
const failed = await page.waitForSelector("[data-testid=ai-chat-failed]", { timeout: 20_000 }).then(() => true).catch(() => false);
const failedText = await page.$eval("[data-testid=ai-chat-failed]", (f) => f.innerText).catch(() => "");
check("when the AI is busy it says so and offers Try again", failed && /busy/i.test(failedText) && /Try again/.test(failedText), failedText.slice(0, 120));
check("and nothing half-done is saved", rows() === "4");
await (await page.$("xpath/.//*[@data-testid='ai-chat-failed']//button[contains(., 'Try again')]")).click();
check("Try again asks again", await waitFor(async () => (await page.$$("[data-testid=ai-chat-answer]")).length === 3, 15_000) && rows() === "6");

// ------------------------------------------------------------ clearing
await page.click("[data-testid=ai-chat-clear]");
await page.waitForSelector("[data-ui=confirm]");
await page.click("xpath/.//*[@data-ui='confirm']//button[normalize-space()='Clear chat']");
check("Clear deletes the conversation", await waitFor(async () => !!(await page.$("[data-testid=ai-chat-empty]")), 5000) && rows() === "0");
check("no errors in the page", errors.length === 0, errors.join(" | "));

// ------------------------------------------------------------ members only
const ctxC = await browser.createBrowserContext();
const free = await ctxC.newPage();
await free.setViewport({ width: 1440, height: 900 });
await signUp(free, { name: "Free Person", member: false });
await free.goto(`${BASE}/local/new`, { waitUntil: "load" });
await free.waitForFunction(() => /^\/local\/(?!new$)/.test(location.pathname), { timeout: 15_000 });
await free.waitForSelector("[data-testid=menu-study]", { timeout: 15_000 });
await free.click("[data-testid=menu-study]");
check("on the free plan the AI chat is marked for members", !!(await free.waitForSelector("[data-testid=ai-chat-button][data-locked]", { visible: true }).catch(() => null)));
await free.click("[data-testid=ai-chat-button]");
const offer = await free.waitForSelector("xpath/.//*[contains(., 'The AI chat is part of the membership')]", { timeout: 5000 }).then(() => true).catch(() => false);
check("and offers the membership instead of opening", offer && !(await free.$("[data-testid=ai-chat-panel]")));
await ctxC.close();

await browser.close();
console.log(failures ? `\n${failures} problem(s)` : "\nproblems: none");
process.exit(failures ? 1 : 0);

/** Choose an entry from one of the board's top bar menus (File, Tools or Study). */
async function pickMenu(p, menu, item) {
  await p.click(`[data-testid=menu-${menu}]`);
  await p.waitForSelector(`[data-testid=${item}]`, { visible: true });
  await p.click(`[data-testid=${item}]`);
}
