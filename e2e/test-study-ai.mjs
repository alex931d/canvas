// Studying a framed topic with the AI, end to end: the study panel
// summarises a frame the way it's set up (what to make, length, level,
// style, how many flashcards, a focus) after a thinking animation; the
// summary is kept and comes back after a reload; its flashcards flip in the
// panel, drag onto the canvas, go on one at a time or all together, and are
// saved to the study deck; flashcards on the canvas are made, edited,
// flipped and saved; the full-screen AI test asks one question at a time
// (multiple choice, written answers, a follow-up on a half-right answer,
// hints, skipping), keeps its answers on the server, scores and wraps up,
// and turns what was missed into flashcards. Members only.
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
const lastStudy = () => JSON.parse(readFileSync("/tmp/mock-ai-study.json", "utf8"));
const shot = async (name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"], defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
// A reload right after a change may ask to leave the page; say yes (what was saved is checked after).
page.on("dialog", (d) => void d.accept());

// A member with a drawing: three lines of working inside a frame.
const me = await signUp(page, { name: "Priya Patel" });
const token = `stb_${randomBytes(24).toString("base64url")}`;
sql(`insert into api_tokens (user_id, name, token_hash, prefix) values ('${me.id}', 'test', '${createHash("sha256").update(token).digest("hex")}', '${token.slice(0, 10)}')`);
const api = (method, path, body) =>
  fetch(`${BASE}/api/v1${path}`, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
const { id } = await api("POST", "/drawings", { title: "Algebra notes" });
const added = await api("POST", `/drawings/${id}/items`, {
  items: [{ type: "math", latex: "2x + 3 = 11" }, { type: "math", latex: "2x = 8" }, { type: "math", latex: "x = 4" }],
  place: { x: 0, y: 0 },
});
const g = added.group;
await api("POST", `/drawings/${id}/items`, { items: [{ type: "slide", title: "Linear equations", w: g.w + 160, h: g.h + 160 }], place: { x: g.x - 80, y: g.y - 80 } });
const elements = () => JSON.parse(sql(`select data->'elements' from drawings where id='${id}'`) || "[]");
const cardsOnCanvas = () => elements().filter((e) => e.type === "flashcard");
const aiUses = () => Number(sql(`select coalesce(sum(calls), 0) from ai_usage where user_id='${me.id}'`) || 0);

await page.goto(`${BASE}/drawings/${id}`, { waitUntil: "load" });
await page.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15_000 });
await sleep(600);

// ------------------------------------------------------------ the study panel
await pickMenu(page, "study", "study-button");
await page.waitForSelector("[data-testid=study-panel]");
check("Study opens the study panel", true);
check("with nothing selected, it says how to frame a topic and offers the frames there are", !!(await page.$("[data-testid=study-no-frame]")) && /Linear equations/.test(await page.$eval("[data-testid=study-no-frame]", (n) => n.innerText)));
await page.$$eval("[data-testid=study-no-frame] button", (bs) => bs.find((b) => /Linear equations/.test(b.textContent))?.click());
await page.waitForSelector("[data-testid=study-frame-title]");
check("picking one studies it", (await page.$eval("[data-testid=study-frame-title]", (n) => n.textContent)) === "Linear equations");
check(
  "and selects it on the canvas, where its bar offers Summarise and Test me",
  await waitFor(async () => !!(await page.$("[data-testid=summarise-frame]")) && !!(await page.$("[data-testid=test-frame]"))),
);
check("the settings are open for a frame with no summary yet", !!(await page.$("[data-testid=study-settings]")));

// Set it up: both, short, simpler, 5 cards, term cards, a focus.
const pick = (group, label) =>
  page.$$eval(
    "[data-testid=study-settings] [role=radio]",
    (rs, label) => rs.find((r) => r.textContent.trim() === label)?.click(),
    label,
  );
await pick("length", "Short");
await pick("level", "Simpler");
await pick("cardStyle", "Term");
await page.$eval("[data-testid=study-card-count]", (input) => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  set.call(input, "5");
  input.dispatchEvent(new Event("input", { bubbles: true }));
});
await page.type("#study-focus", "the order of steps");
check("the card count follows the slider", /Flashcards: 5/.test(await page.$eval("[data-testid=study-settings]", (n) => n.innerText)));

const usesBefore = aiUses();
await fetch("http://localhost:4010/__test/study", { method: "POST", body: JSON.stringify({ delay: 1500 }) });
await page.click("[data-testid=study-run]");
const thinking = await page.waitForSelector("[data-testid=study-thinking]", { timeout: 3000 }).then(() => true).catch(() => false);
check("while it works: a picture of the frame with a scan over it, and a thinking animation", thinking && !!(await page.$("[data-testid=study-thinking] .ai-scan")) && !!(await page.$("[data-testid=study-thinking] .ai-dots")));
await shot("study-thinking");
await page.waitForSelector("[data-testid=study-summary]", { timeout: 15_000 });
await fetch("http://localhost:4010/__test/study", { method: "POST", body: "{}" });
const asked = lastStudy();
check("the AI gets a picture of the frame and the equations in it", asked.picture && /2x \+ 3 = 11/.test(asked.user), asked.user.slice(0, 80));
check(
  "and the settings: short, simpler, 5 term cards, the focus",
  /3 to 5 bullet points/.test(asked.system) && /more simply/.test(asked.system) && /exactly 5 flashcards/.test(asked.system) && /focusing on: the order of steps/.test(asked.user),
);
const summaryText = await page.$eval("[data-testid=study-summary]", (n) => n.innerText);
check("the summary has a title, typeset math and key terms", /Solving linear equations/.test(summaryText) && !!(await page.$("[data-testid=study-summary] .katex")) && /Inverse operation/.test(summaryText));
check("it was one AI use", aiUses() === usesBefore + 1, `${usesBefore} -> ${aiUses()}`);
check("and is kept", sql(`select count(*) from ai_summaries where drawing_id='${id}' and user_id='${me.id}'`) === "1");
check("the settings fold away once there's a summary", !(await page.$("[data-testid=study-settings]")));
await shot("study-summary");

// ------------------------------------------------------------ flashcards from the panel
await page.click("[data-testid=study-tab-cards]");
await page.waitForSelector("[data-testid=study-cards]");
check("five flashcards", (await page.$$("[data-testid=study-card]")).length === 5);
await page.click("[data-testid=study-card] .study-card-inner");
check("clicking a card turns it over to the answer", await page.$eval("[data-testid=study-card] .study-card-inner", (b) => b.classList.contains("is-flipped")));
await shot("study-cards");

// Drag one onto the board.
const dropped = await page.evaluate(() => {
  const card = document.querySelectorAll("[data-testid=study-card]")[1];
  const board = document.querySelector("[data-testid=board]");
  const r = board.getBoundingClientRect();
  const dt = new DataTransfer();
  card.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: dt }));
  const at = { clientX: r.left + 300, clientY: r.top + 300 };
  board.parentElement.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
  const ok = board.parentElement.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
  return { types: [...dt.types], prevented: !ok };
});
check("a card can be dragged onto the canvas", dropped.types.includes("application/x-studiables-cards") && dropped.prevented, JSON.stringify(dropped));
check("where it becomes a flashcard on the canvas", await waitFor(() => cardsOnCanvas().length === 1, 8000));
const first = cardsOnCanvas()[0];
check("with the card's question and answer, face up", /isolate/.test(first?.front ?? "") && /on its own/.test(first?.back ?? "") && first?.side === "front", JSON.stringify(first ?? {}).slice(0, 120));

await page.click("[data-testid=place-card]");
check("+ puts one card on the canvas", await waitFor(() => cardsOnCanvas().length === 2));
await page.click("[data-testid=study-place-all]");
check("Put all puts them all on, in rows", await waitFor(() => cardsOnCanvas().length === 7));
const row = cardsOnCanvas().slice(2);
check("laid out in rows of three", new Set(row.map((c) => c.y)).size === 2 && row[0].y === row[1].y && row[0].y === row[2].y);

await page.click("[data-testid=study-save-all]");
check("Save to my deck keeps them in the study deck", await waitFor(() => sql(`select count(*) from flashcards where user_id='${me.id}' and drawing_id='${id}'`) === "5"));
await page.click("[data-testid=study-tab-saved]");
check("and My cards shows them, to put on the canvas too", await waitFor(async () => (await page.$$("[data-testid=study-saved] [data-testid=study-card]")).length === 5));

await page.click("[data-testid=study-tab-summary]");
await page.click("[data-testid=study-add-summary]");
check(
  "the summary goes on the canvas as a note",
  await waitFor(() => elements().some((e) => e.type === "text" && /Solving linear equations/.test(e.text) && /x on its own/.test(e.text))),
);

// ------------------------------------------------------------ kept for next time
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15_000 });
await sleep(600);
const usesNow = aiUses();
await pickMenu(page, "study", "study-button");
await page.waitForSelector("[data-testid=study-no-frame]");
await page.$$eval("[data-testid=study-no-frame] button", (bs) => bs.find((b) => /Linear equations/.test(b.textContent))?.click());
check("after a reload, the frame's summary is back without asking the AI again", await waitFor(() => page.$("[data-testid=study-summary]")) && aiUses() === usesNow);
check("with its settings remembered", /Summarise again/.test(await page.$eval("[data-testid=study-run]", (b) => b.textContent)));
check("the cards on the canvas survived the reload", cardsOnCanvas().length === 7);
await page.click("[data-testid=study-settings-toggle]");
check("Settings opens again with the choices it was made with", /Flashcards: 5/.test(await page.$eval("[data-testid=study-settings]", (n) => n.innerText)));

// ------------------------------------------------------------ a flashcard of your own
await page.keyboard.press("Escape");
// Close the panel (Escape may already have).
await sleep(500);
if (await page.$("[data-testid=study-panel]")) await page.keyboard.press("Escape");
await page.waitForFunction(() => !document.querySelector("[data-testid=study-panel]"), { timeout: 5000 });
await sleep(300);
await page.keyboard.press("/");
await page.waitForSelector("[data-testid=tool-search]");
await page.keyboard.type("flashcard on");
await sleep(150);
await page.keyboard.press("Enter");
check("tool search adds a blank flashcard and opens its editor", !!(await waitFor(() => page.$("[data-testid=flashcard-editor]"))));
await page.type("[data-testid=card-front]", "What is $3^2$?");
await page.type("[data-testid=card-back]", "9");
await page.click("[data-testid=card-done]");
check("Done writes the card", await waitFor(() => cardsOnCanvas().some((c) => c.front === "What is $3^2$?" && c.back === "9")));
await page.waitForSelector("[data-testid=flip-card]");
await page.click("[data-testid=flip-card]");
check("Flip turns it over", await waitFor(() => cardsOnCanvas().find((c) => c.back === "9")?.side === "back"));
const deckBefore = Number(sql(`select count(*) from flashcards where user_id='${me.id}'`));
await page.click("[data-testid=save-card]");
check("Save to deck keeps it in the study deck", await waitFor(() => Number(sql(`select count(*) from flashcards where user_id='${me.id}'`)) === deckBefore + 1));
// Double-clicking a card flips it back.
const box = await page.$eval("[data-testid=flip-card]", (b) => {
  const r = b.closest("[role=toolbar]").getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.bottom + 70 };
});
await page.mouse.click(box.x, box.y, { count: 2 });
check("double-clicking a card flips it", await waitFor(() => cardsOnCanvas().find((c) => c.back === "9")?.side === "front"));
await shot("canvas-cards");

// ------------------------------------------------------------ the test
await page.keyboard.press("Escape");
await pickMenu(page, "study", "study-button");
await page.waitForSelector("[data-testid=study-test]");
await page.click("[data-testid=study-test]");
await page.waitForSelector("[data-testid=test-setup]");
check("Test me opens the test full screen, on a setup screen", await page.$eval("[data-testid=test-modal]", (m) => { const r = m.getBoundingClientRect(); return r.width === innerWidth && r.height === innerHeight; }));
await page.$eval("[data-testid=test-setup] input[type=range]", (input) => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  set.call(input, "3");
  input.dispatchEvent(new Event("input", { bubbles: true }));
});
const usesBeforeTest = aiUses();
await fetch("http://localhost:4010/__test/study", { method: "POST", body: JSON.stringify({ delay: 1200 }) });
await page.click("[data-testid=test-start]");
check("starting shows the notes being read", !!(await page.waitForSelector("[data-testid=test-thinking]", { timeout: 3000 }).catch(() => null)));
await page.waitForSelector("[data-testid=test-question]", { timeout: 15_000 });
await fetch("http://localhost:4010/__test/study", { method: "POST", body: "{}" });
const planAsked = lastStudy();
check("the AI plans 3 questions from a picture of the frame, with the summary's cards", planAsked.picture && /exactly 3 questions/.test(planAsked.system) && /Flashcards they already have/.test(planAsked.user));
check("the tutor says hello first", await waitFor(async () => /linear equations/i.test(await page.$eval("[data-testid=test-intro]", (n) => n.innerText))));
check("progress shows three questions", (await page.$$("[data-testid=test-progress] li")).length === 3);
const testId = sql(`select id from ai_tests where user_id='${me.id}' order by created_at desc limit 1`);
const raw = await page.evaluate((t) => fetch(`/api/tests/${t}`).then((r) => r.text()), testId);
check("the answers stay on the server", !/"answer"|"explain"|"hint"/.test(raw) && /"choices"/.test(raw), raw.slice(0, 120));

// Q1: multiple choice, answered with a key.
await page.waitForSelector("[data-testid=test-choice]:not([disabled])", { timeout: 8000 });
await shot("test-question");
await page.keyboard.press("2");
const fb1 = await page.waitForSelector("[data-testid=test-feedback][data-verdict=correct]", { timeout: 8000 }).then(() => true).catch(() => false);
check("pressing 2 picks B, and the tutor says it's right", fb1);
check("the first progress mark turns green", await page.$eval("[data-testid=test-progress] li", (li) => li.className.includes("bg-green")));

// Q2: written; half right, then a follow-up.
await page.waitForSelector("[data-testid=test-input]:not([disabled])", { timeout: 8000 });
await page.type("[data-testid=test-input]", "to get half of it");
await page.keyboard.press("Enter");
check("a half-right answer gets a follow-up question", !!(await page.waitForSelector("[data-testid=test-feedback][data-verdict=partly]", { timeout: 8000 }).catch(() => null)) && /follow-up/i.test(await page.$$eval("[data-testid=test-question]", (qs) => qs.at(-1).innerText)));
await page.waitForSelector("[data-testid=test-input]:not([disabled])", { timeout: 8000 });
await page.type("[data-testid=test-input]", "it undoes the +3 so 2x is alone");
await page.keyboard.press("Enter");
check("answering the follow-up well counts it right", await waitFor(async () => (await page.$$("[data-testid=test-feedback][data-verdict=correct]")).length === 2));

// Q3: a hint, then a wrong answer.
await page.waitForSelector("[data-testid=test-hint]:not([disabled])", { timeout: 8000 });
await page.click("[data-testid=test-hint]");
check("Hint gives a hint", !!(await page.waitForSelector("[data-testid=test-hint]", { timeout: 6000 })) && /Undo the/.test(await page.$$eval("[data-testid=test-hint]", (h) => h.map((n) => n.innerText).join(" ")).catch(() => "")) || !!(await page.waitForFunction(() => [...document.querySelectorAll("[data-testid=test-thread] [data-testid=test-hint]")].length > 0, { timeout: 6000 }).catch(() => null)));
check("only one hint a question", await waitFor(() => page.$eval("footer [data-testid=test-hint]", (b) => b.disabled)));
await page.waitForSelector("[data-testid=test-choice]:not([disabled])", { timeout: 8000 });
await page.keyboard.press("1");
check("a wrong answer shows the right one", !!(await page.waitForSelector("[data-testid=test-feedback][data-verdict=wrong]", { timeout: 8000 }).catch(() => null)) && /Answer:\s*4/.test(await page.$eval("[data-testid=test-feedback][data-verdict=wrong]", (n) => n.innerText)));

await page.waitForSelector("[data-testid=test-done]", { timeout: 10_000 });
await sleep(1500);
await shot("test-done");
check("at the end: the score (1 + ¾ + 0)", /1\.75\s*out of 3/.test(await page.$eval("[data-testid=test-score]", (n) => n.innerText)), await page.$eval("[data-testid=test-score]", (n) => n.innerText));
check("and the tutor's wrap-up with what to review", /undo/i.test(await page.$eval("[data-testid=test-done]", (n) => n.innerText)) && /Inverse operations/.test(await page.$eval("[data-testid=test-done]", (n) => n.innerText)));
check("the progress marks: right, right, wrong", (await page.$$eval("[data-testid=test-progress] li", (ls) => ls.map((l) => (l.className.includes("bg-green") ? "g" : l.className.includes("bg-red") ? "r" : "?")).join(""))) === "ggr");
check("the whole test was one AI use", aiUses() === usesBeforeTest + 1, `${usesBeforeTest} -> ${aiUses()}`);
check("and is finished on the server", sql(`select finished_at is not null from ai_tests where id='${testId}'`) === "t");
const before = cardsOnCanvas().length;
await page.click("[data-testid=test-missed-cards]");
check("what was missed becomes flashcards on the canvas", await waitFor(() => cardsOnCanvas().length === before + 1 && cardsOnCanvas().some((c) => /what is \$x\$/.test(c.front) && c.back === "4")));
check("and the test closes", await waitFor(async () => !(await page.$("[data-testid=test-modal]"))));

// Leaving a test halfway asks first.
await page.waitForSelector("[data-testid=study-test]");
await page.click("[data-testid=study-test]");
await page.waitForSelector("[data-testid=test-start]");
await page.click("[data-testid=test-start]");
await page.waitForSelector("[data-testid=test-question]", { timeout: 15_000 });
await page.keyboard.press("Escape");
check("Escape in the middle of a test asks before stopping", !!(await waitFor(() => page.$("[role=alertdialog]"))));
await page.$$eval("[role=alertdialog] button", (bs) => bs.find((b) => b.textContent.trim() === "Keep going")?.click());
await sleep(300);
check("Keep going carries on", !!(await page.$("[data-testid=test-modal]")));
await page.click("[data-testid=test-close]");
await page.$$eval("[role=alertdialog] button", (bs) => bs.find((b) => b.textContent.trim() === "Stop")?.click());
check("Stop closes it", await waitFor(async () => !(await page.$("[data-testid=test-modal]"))));

// ------------------------------------------------------------ members only, and private
const other = await browser.createBrowserContext();
const op = await other.newPage();
await signUp(op, { name: "Free Fred", member: false });
const res = await op.evaluate(
  (d) => fetch(`/api/drawings/${d}/summaries`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).then((r) => r.status),
  id,
);
check("someone who can't see the drawing can't summarise it", res === 404 || res === 402 || res === 403, String(res));
const peek = await op.evaluate((t) => fetch(`/api/tests/${t}`).then((r) => r.status), testId);
check("nor see someone else's test", peek === 404, String(peek));
await op.goto(`${BASE}/local/new`, { waitUntil: "load" });
await op.waitForSelector("[data-testid=menu-study]", { timeout: 15_000 });
await op.click("[data-testid=menu-study]");
await op.waitForSelector("[data-testid=study-button]:not([data-disabled])", { visible: true, timeout: 15_000 });
check("on the free plan Study shows a lock", !!(await op.$("[data-testid=study-button][data-locked]")));
await op.click("[data-testid=study-button]");
check("and offers the membership", await waitFor(() => op.$eval("[data-testid=upgrade-dialog]", (d) => d.dataset.feature === "study-ai").catch(() => false)));
await other.close();

check("no page errors", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} FAILED` : "\nall passed");
process.exit(failures ? 1 : 0);

/** Choose an entry from one of the board's top bar menus (File, Tools or Study). */
async function pickMenu(p, menu, item) {
  await p.click(`[data-testid=menu-${menu}]`);
  await p.waitForSelector(`[data-testid=${item}]`, { visible: true });
  await p.click(`[data-testid=${item}]`);
}
