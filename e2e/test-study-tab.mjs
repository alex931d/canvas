// The Study tab, end to end: today's numbers, the streak and the calendar;
// adding cards (typed maths, a sketch) and AI-made ones (from a board, its
// PDF pages, a goal step); the review modes (type the answer, back first,
// swipes, cram, weak spots); exam dates; deck tools (rename and merge,
// moving cards, pausing, sharing and copying); decks from finished lessons;
// the cards API; and reduced motion and a phone screen.
// Run against `npm start` with the mocks (see README).
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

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
    await sleep(150);
  }
  return false;
}
const text = (p, sel) => p.$eval(sel, (n) => n.innerText).catch(() => "");
const toasts = (p) => p.$$eval("[data-toast]", (ts) => ts.map((t) => t.innerText).join(" | ")).catch(() => "");
const q = (s) => `$q$${s}$q$`;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const me = await signUp(page, { name: "Robin Reviewer" });
const card = (deck, front, back, extra = "") =>
  sql(
    `insert into flashcards (user_id, deck, front, back, due_at${extra ? `, ${extra.split("=")[0]}` : ""}) values ('${me.id}', ${q(deck)}, ${q(front)}, ${q(back)}, now() - interval '1 hour'${extra ? `, ${extra.split("=")[1]}` : ""}) returning id`,
  ).split("\n")[0];

const bio1 = card("Biology", "What is the powerhouse of the cell?", "The mitochondrion");
const bio2 = card("Biology", "What does the cell membrane do?", "Controls what goes in and out of the cell");
const calc1 = card("Calculus", "Differentiate $x^3$", "$3x^2$");
const calc2 = card("Calculus", "What is $\\int_0^1 2x\\,dx$?", "$1$");
// A history: today, the four days before it, then a gap.
for (const d of [0, 1, 2, 3, 4, 6]) {
  sql(
    `insert into card_reviews (user_id, card_id, deck, grade, ms, at) select '${me.id}', '${bio1}', 'Biology', 'good', 30000, date_trunc('day', now()) + interval '12 hours' - interval '${d} days' from generate_series(1, ${d + 2})`,
  );
}

// ------------------------------------------------------------ today
await page.emulateTimezone("UTC");
await page.goto(`${BASE}/study`, { waitUntil: "networkidle0" });
check(
  "today shows what's due",
  /^Due now\s*4\s/.test(await text(page, "[data-testid=today-due]")),
  await text(page, "[data-testid=today-due]"),
);
check(
  "and what was answered today",
  /Today\s*2/.test(await text(page, "[data-testid=today-done]")),
  await text(page, "[data-testid=today-done]"),
);
check("the streak counts days in a row, up to today", (await page.$eval("[data-testid=today-streak]", (e) => e.dataset.streak)) === "5");
const cells = await page.$$eval("[data-testid=study-calendar] [data-n]", (cs) => cs.map((c) => Number(c.dataset.n)));
check(
  "the calendar has twelve weeks, with the days studied",
  cells.length === 84 && cells.filter((n) => n > 0).length === 6,
  `${cells.length} cells, ${cells.filter((n) => n > 0).length} studied`,
);

// ------------------------------------------------------------ add a card
await page.click("[data-testid=add-card]");
await page.waitForSelector("[data-testid=add-card-dialog]");
await page.$eval("[data-testid=card-deck]", (i) => (i.value = ""));
await page.type("[data-testid=card-deck]", "Physics");
await page.type("[data-testid=card-front]", "Kinetic energy of mass $m$ at speed $v$?");
check("typed maths is previewed as it'll show", await waitFor(async () => !!(await page.$("[data-testid=preview-front] .katex"))));
await page.click("[data-testid=sketch-back]");
const pad = await (await page.waitForSelector("[data-testid=sketch-pad]")).boundingBox();
await page.mouse.move(pad.x + 40, pad.y + 40);
await page.mouse.down();
for (let i = 1; i < 12; i++) await page.mouse.move(pad.x + 40 + i * 25, pad.y + 40 + (i % 3) * 20);
await page.mouse.up();
await page.click("[data-testid=card-save]");
check(
  "a card with a sketch on the back is made in its deck",
  await waitFor(
    () =>
      sql(
        `select deck || '|' || image_side || '|' || (length(image) > 500) from flashcards where user_id='${me.id}' and front like 'Kinetic%'`,
      ) === "Physics|back|true",
  ),
);
await page.waitForSelector("[data-testid=add-card-dialog]", { hidden: true });
await page.click("[data-testid=add-card]");
await page.waitForSelector("[data-testid=add-card-dialog]");
await page.click("[data-testid=card-save]");
check("a card needs both sides", await waitFor(async () => /both sides/.test(await toasts(page))));
await page.keyboard.press("Escape");

// ------------------------------------------------------------ type the answer, back first, swipes
await page.goto(`${BASE}/study?deck=Biology`, { waitUntil: "networkidle0" });
const ready = (p = page) => p.waitForSelector("[data-testid=study-card][data-revealed=false]:not([data-leaving])");
const turned = (p = page) => p.waitForSelector("[data-testid=study-card][data-revealed=true]:not([data-leaving])");
await ready();
await page.click("[data-testid=opt-type]");
const typedBox = await page.waitForSelector("[data-testid=typed-answer]");
const question = await text(page, "[data-testid=face-question]");
const answerFor = /powerhouse/.test(question) ? "mitocondrion" : "photosynthesis happens";
await typedBox.type(answerFor);
await page.keyboard.press("Enter");
await turned();
const verdict = await page.$eval("[data-testid=typed-verdict]", (e) => e.dataset.verdict);
check(
  "a typed answer is checked: a small typo still counts",
  /powerhouse/.test(question) ? verdict === "right" : verdict === "wrong",
  `${verdict} for "${answerFor}"`,
);
const suggested = await page.$$eval("[data-testid^=grade-]", (bs) =>
  bs.filter((b) => /ring-4/.test(b.className)).map((b) => b.dataset.testid),
);
check("and the grade it suggests is highlighted", suggested.length === 1, suggested.join());
await page.keyboard.press("Enter");
check(
  "Enter takes the suggestion, and the answer is logged as typed",
  await waitFor(() =>
    /^(right|wrong)$/.test(sql(`select typed from card_reviews where user_id='${me.id}' and typed is not null order by at desc limit 1`)),
  ),
);
await page.click("[data-testid=opt-type]");
await page.click("[data-testid=opt-reverse]");
await ready();
const reversedQ = await text(page, "[data-testid=face-question]");
check(
  "Back first asks with the answer side",
  /mitochondrion|Controls what goes in/.test(reversedQ) && !/\?/.test(reversedQ.split("\n").slice(2).join(" ")),
  reversedQ.replace(/\s+/g, " "),
);
await page.click("[data-testid=opt-reverse]");
check(
  "the review options are remembered",
  (await page.evaluate(() => localStorage.getItem("studiables:study-options"))) === '{"typeAnswer":false,"reverse":false}',
);

// Swipe right for Easy.
await page.click("[data-testid=reveal]");
await turned();
const swiped = await page.$eval("[data-testid=face-answer]", (f) => f.innerText);
const box = await (await page.$("[data-testid=study-card]")).boundingBox();
// Near the top of the card: lower down, a tall card runs under the grade buttons.
const grab = { x: box.x + box.width / 2, y: box.y + 110 };
await page.mouse.move(grab.x, grab.y);
await page.mouse.down();
await page.mouse.move(grab.x + 80, grab.y, { steps: 6 });
const tilt = await page.$eval("[data-testid=study-card]", (c) => c.style.transform);
check("a turned card follows a drag, tilting", /translate3d\(80px/.test(tilt) && /rotate\(4\.4/.test(tilt), tilt);
await page.mouse.move(grab.x + 220, grab.y, { steps: 4 });
await page.mouse.up();
const swipedId = /mitochondrion/.test(swiped) ? bio1 : bio2;
check(
  "swiping right grades it Easy",
  await waitFor(() => sql(`select box from flashcards where id='${swipedId}'`) === "2"),
  sql(`select box from flashcards where id='${swipedId}'`),
);

// ------------------------------------------------------------ cram and weak spots
await page.goto(`${BASE}/study?deck=Calculus&mode=cram`, { waitUntil: "networkidle0" });
sql(`update flashcards set due_at = now() + interval '20 days', box = 4 where id in ('${calc1}', '${calc2}')`);
await page.reload({ waitUntil: "networkidle0" });
check(
  "cramming offers a deck's cards even when none are due",
  (await page.$eval("[data-testid=study-session]", (s) => s.dataset.mode)) === "cram" &&
    /2 left/.test(await text(page, "[data-testid=study-progress]")),
);
// Quick answers by key, without waiting for cards to fly off: none is lost.
await ready();
for (const key of [" ", "1", " ", "1"]) {
  await page.keyboard.press(key);
  await sleep(60);
}
check(
  "answers in quick succession all count, while graded cards fly off",
  await waitFor(() => Number(sql(`select count(*) from card_reviews where user_id='${me.id}' and mode='cram'`)) === 2),
);
check("and the session moves on at once", /2 done/.test(await text(page, "[data-testid=study-session]")));
await sleep(400);
check(
  "cram answers don't move the schedule",
  sql(`select count(*) from flashcards where id in ('${calc1}', '${calc2}') and box = 4 and due_at > now() + interval '19 days'`) === "2",
);
// Make calculus a weak spot.
sql(
  `insert into card_reviews (user_id, card_id, deck, grade, mode) select '${me.id}', '${calc1}', 'Calculus', 'again', 'due' from generate_series(1, 3)`,
);
await page.goto(`${BASE}/study`, { waitUntil: "networkidle0" });
const weakList = await text(page, "[data-testid=weak-spots]");
check(
  "weak spots list the cards forgotten most",
  /Differentiate/.test(weakList) && /[45]×/.test(weakList),
  weakList.replace(/\s+/g, " ").slice(0, 160),
);
await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click("[data-testid=review-weak]")]);
check(
  "Review these now starts a weak-spot session",
  (await page.$eval("[data-testid=study-session]", (s) => s.dataset.mode)) === "weak" &&
    /Differentiate/.test(await text(page, "[data-testid=face-question]")),
);

// ------------------------------------------------------------ exam date, rename, merge, move, pause
sql(`update flashcards set due_at = now() + interval '60 days', box = 5 where id='${bio2}'`);
await page.goto(`${BASE}/study?deck=Biology`, { waitUntil: "networkidle0" });
const examDay = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
await page.$eval(
  "[data-testid=exam-date]",
  (el, v) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    set.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  },
  examDay,
);
check(
  "an exam date is kept for the deck",
  await waitFor(() => sql(`select exam_date from decks where user_id='${me.id}' and name='Biology'`) === examDay),
);
const days = Number(sql(`select extract(epoch from due_at - now()) / 86400 from flashcards where id='${bio2}'`));
check("and cards due after it are brought forward", days < 6, `${days.toFixed(1)} days`);
check(
  "the deck shows a countdown",
  await waitFor(async () => /Exam in (9|10) days/.test(await text(page, "[data-testid=exam-countdown]"))),
  await text(page, "[data-testid=exam-countdown]"),
);

await page.click("[data-testid=rename-deck]");
await page.waitForSelector("[data-testid=deck-name]");
await page.$eval("[data-testid=deck-name]", (i) => (i.value = ""));
await page.type("[data-testid=deck-name]", "Cell biology");
await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click("[data-testid=deck-rename-save]")]);
check(
  "renaming a deck moves its cards, history and exam date",
  sql(`select count(*) from flashcards where user_id='${me.id}' and deck='Cell biology'`) === "2" &&
    sql(`select name from decks where user_id='${me.id}' and exam_date is not null`) === "Cell biology" &&
    sql(`select count(*) from card_reviews where user_id='${me.id}' and deck='Biology'`) === "0",
);
await page.click("[data-testid=rename-deck]");
await page.waitForSelector("[data-testid=deck-name]");
await page.$eval("[data-testid=deck-name]", (i) => (i.value = ""));
await page.type("[data-testid=deck-name]", "Physics");
check("naming it after another deck offers to merge", /Merge decks/.test(await text(page, "[data-testid=deck-rename-save]")));
await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click("[data-testid=deck-rename-save]")]);
check(
  "merging puts both decks' cards together",
  sql(`select count(*) from flashcards where user_id='${me.id}' and deck='Physics'`) === "3" &&
    sql(`select count(*) from flashcards where user_id='${me.id}' and deck='Cell biology'`) === "0",
);

// Split: move two cards to a new deck.
const rows = await page.$$("[data-testid=card-row]");
const pick = [];
for (const r of rows) {
  const t = await r.evaluate((n) => n.innerText);
  if (/powerhouse|membrane/.test(t)) pick.push(r);
}
for (const r of pick) await (await r.$("input[type=checkbox]")).click();
check("ticking cards shows how many are chosen", /2 chosen/.test(await text(page, "[data-testid=cards-chosen]")));
await page.click("[data-testid=move-chosen]");
await page.waitForSelector("[data-testid=move-deck]");
await page.type("[data-testid=move-deck]", "Cells");
await page.click("[data-testid=move-save]");
check(
  "moving them splits them into a new deck",
  await waitFor(() => sql(`select count(*) from flashcards where user_id='${me.id}' and deck='Cells'`) === "2"),
);

sql(`update flashcards set due_at = now() - interval '1 minute' where user_id='${me.id}'`);
await page.goto(`${BASE}/study?deck=Cells`, { waitUntil: "networkidle0" });
const before = Number((await text(page, "[data-testid=today-due]")).match(/\d+/)[0]);
await page.click("button[aria-label^='Actions for']");
await (await page.waitForSelector("[data-testid=pause-card]")).click();
check(
  "pausing a card leaves it out of reviews",
  await waitFor(() => sql(`select count(*) from flashcards where user_id='${me.id}' and suspended`) === "1"),
);
await page.reload({ waitUntil: "networkidle0" });
check(
  "the due count drops, and the card says Paused",
  Number((await text(page, "[data-testid=today-due]")).match(/\d+/)[0]) === before - 1 &&
    (await page.$$("[data-testid=card-row][data-paused=true]")).length === 1,
);

// ------------------------------------------------------------ sharing
await page.click("[data-testid=share-deck]");
await page.click("[data-testid=share-switch]");
const link = await waitFor(async () => /\/decks\//.test(await text(page, "[data-testid=share-link]"))).then(() =>
  text(page, "[data-testid=share-link]"),
);
check("sharing a deck gives a link", /\/decks\/[\w-]{8,}$/.test(link), link);
const anon = await browser.createBrowserContext();
const ap = await anon.newPage();
await ap.goto(link, { waitUntil: "networkidle0" });
check(
  "anyone with the link sees the cards",
  /Cells/.test(await text(ap, "[data-testid=shared-deck]")) &&
    /2 flashcards, shared by Robin/.test(await text(ap, "[data-testid=shared-deck]")),
);
const friend = await signUp(ap, { name: "Fran Friend" });
await ap.goto(link, { waitUntil: "networkidle0" });
await Promise.all([ap.waitForNavigation({ waitUntil: "networkidle0" }), ap.click("[data-testid=copy-deck]")]);
check(
  "a member copies them into their own Study tab",
  sql(`select count(*) from flashcards where user_id='${friend.id}' and deck='Cells'`) === "2" && ap.url().includes("deck=Cells"),
);
await ap.goto(link, { waitUntil: "networkidle0" });
await Promise.all([ap.waitForNavigation({ waitUntil: "networkidle0" }), ap.click("[data-testid=copy-deck]")]);
check("copying again doesn't double them", sql(`select count(*) from flashcards where user_id='${friend.id}'`) === "2");
await page.click("[data-testid=share-switch]");
await waitFor(() => sql(`select count(*) from decks where share_id is not null and user_id='${me.id}'`) === "0");
await ap.goto(link, { waitUntil: "networkidle0" });
check("turning sharing off ends the link", !(await ap.$("[data-testid=shared-deck]")));
await anon.close();
await page.keyboard.press("Escape");

// ------------------------------------------------------------ ready decks: lessons and goals
sql(
  `insert into lesson_progress (user_id, course_id, lesson_id, completed_at) values ('${me.id}', 'precalc', 'exponents-radicals', now())`,
);
const goal = sql(`insert into goals (user_id, title) values ('${me.id}', 'Pass calculus') returning id`).split("\n")[0];
sql(`insert into goal_steps (goal_id, position, title, detail) values ('${goal}', 0, 'Limits', 'What a limit is and how to evaluate one')`);
await page.goto(`${BASE}/study`, { waitUntil: "networkidle0" });
const readyText = await text(page, "[data-testid=ready-decks]");
check(
  "a finished lesson's questions are ready to add",
  /Exponents and radicals[\s\S]*9 cards for “Pre-calculus”/.test(readyText),
  readyText.replace(/\s+/g, " ").slice(0, 200),
);
await (await page.$("[data-testid=ready-lesson] button")).click();
check(
  "adding them makes the cards, with the worked answer",
  await waitFor(
    () => sql(`select count(*) from flashcards where user_id='${me.id}' and source_ref like 'course:precalc:exponents-radicals:%'`) === "9",
  ),
);
check("and they're not offered again", await waitFor(async () => !(await page.$("[data-testid=ready-lesson]"))));

await (await page.$("[data-testid=ready-step] button")).click();
await page.waitForSelector("[data-testid=ai-cards-dialog]");
check("a goal step opens the AI card maker for it", /Limits/.test(await text(page, "[data-testid=ai-cards-dialog]")));
await page.click("[data-testid=ai-suggest]");
await page.waitForSelector("[data-testid=ai-suggestion]");
const suggestions = await page.$$("[data-testid=ai-suggestion]");
check("the AI suggests cards to keep or skip", suggestions.length >= 2 && /limit/i.test(await text(page, "[data-testid=ai-suggestions]")));
await (await suggestions[1].$("[data-testid=ai-skip]")).click();
await page.click("[data-testid=ai-add]");
check(
  "only the kept ones are made, in the goal's deck",
  await waitFor(
    () => sql(`select count(*) from flashcards where user_id='${me.id}' and deck='Pass calculus'`) === String(suggestions.length - 1),
  ),
);

// ------------------------------------------------------------ AI cards from a board with a PDF
const jpeg = readFileSync(new URL("../public/icons/icon-512.png", import.meta.url));
const pageAsset = randomUUID();
const drawing = sql(
  `insert into drawings (user_id, title, data) values ('${me.id}', 'Cell notes', ${q(
    JSON.stringify({
      version: 2,
      background: "#ffffff",
      elements: [
        { id: "t1", type: "text", x: 0, y: 0, text: "Mitochondria make ATP", color: "#201f24", size: 24 },
        { id: "p1", type: "image", assetId: pageAsset, x: 0, y: 100, w: 400, h: 560, locked: true },
      ],
    }),
  )}) returning id`,
).split("\n")[0];
sql(
  `insert into assets (id, drawing_id, mime_type, bytes, byte_size, width, height) values ('${pageAsset}', '${drawing}', 'image/png', decode('${jpeg.toString("base64")}', 'base64'), ${jpeg.length}, 512, 512)`,
);
const handwriting = sql(
  `insert into drawings (user_id, title, data) values ('${me.id}', 'Scribbles', '{"version":2,"background":"#ffffff","elements":[{"id":"s","type":"stroke","points":[[0,0,0.5],[10,10,0.5]],"color":"#000","size":3}]}') returning id`,
).split("\n")[0];
await page.reload({ waitUntil: "networkidle0" });
await page.click("[data-testid=ai-cards]");
await page.waitForSelector("[data-testid=ai-cards-dialog]");
check("boards with a PDF are marked", /PDF/.test(await text(page, `[data-testid=ai-board-${drawing}]`)));
await page.click(`[data-testid=ai-board-${handwriting}]`);
await page.click("[data-testid=ai-suggest]");
check(
  "a handwriting-only board says to make cards from a frame on it",
  (await waitFor(async () => /handwriting/.test(await text(page, "[data-testid=ai-problem]")))) &&
    !!(await page.$(`[data-testid=ai-problem] a[href="/drawings/${handwriting}"]`)),
);
await page.click(`[data-testid=ai-board-${drawing}]`);
await page.click("[data-testid=ai-suggest]");
await page.waitForSelector("[data-testid=ai-suggestion]");
const sent = JSON.parse(readFileSync("/tmp/mock-ai-study.json", "utf8"));
check("the AI gets the board's typed text and its PDF pages as pictures", /Mitochondria make ATP/.test(sent.user) && sent.picture === true);
const n = (await page.$$("[data-testid=ai-suggestion]")).length;
await page.click("[data-testid=ai-add]");
check(
  "accepted cards go in the board's deck, linked to it",
  await waitFor(
    () => sql(`select count(*) from flashcards where user_id='${me.id}' and deck='Cell notes' and drawing_id='${drawing}'`) === String(n),
  ),
);

// ------------------------------------------------------------ the API
const token = `stb_${randomBytes(24).toString("base64url")}`;
sql(
  `insert into api_tokens (user_id, name, token_hash, prefix) values ('${me.id}', 'Cards', '${createHash("sha256").update(token).digest("hex")}', '${token.slice(0, 10)}')`,
);
const api = (method, path, body) =>
  fetch(`${BASE}/api/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
const made = await api("POST", "/cards", {
  deck: "Spanish",
  cards: [
    { front: "el gato", back: "the cat" },
    { front: "el perro", back: "the dog" },
  ],
});
const madeBody = await made.json();
check("POST /api/v1/cards adds cards to a deck", made.status === 201 && madeBody.made === 2);
const again = await (await api("POST", "/cards", { deck: "Spanish", cards: [{ front: "el gato", back: "the cat" }] })).json();
check("and skips ones already there", again.made === 0 && again.skipped === 1);
const listed = await (await api("GET", "/cards?deck=Spanish&due=1")).json();
check(
  "GET /api/v1/cards lists a deck's due cards",
  listed.cards.length === 2 && listed.cards.every((c) => c.deck === "Spanish" && c.dueAt),
);

// ------------------------------------------------------------ reduced motion, finishing, a phone
const rm = await browser.newPage();
await rm.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
const cookies = await page.cookies();
await rm.setCookie(...cookies);
await rm.goto(`${BASE}/study?deck=Spanish`, { waitUntil: "networkidle0" });
for (let i = 0; i < 2; i++) {
  await ready(rm);
  await rm.keyboard.press(" ");
  await turned(rm);
  await rm.keyboard.press("3");
}
check(
  "with reduced motion, cards still go by and the session finishes",
  await waitFor(async () => !!(await rm.$("[data-testid=study-done]"))),
);
const confettiDrawn = await rm.$eval("[data-testid=confetti]", (c) => c.width > 300 && c.width !== 300).catch(() => false);
check("without confetti", !confettiDrawn);
await rm.close();

const phone = await browser.newPage();
await phone.setCookie(...cookies);
await phone.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await phone.goto(`${BASE}/study`, { waitUntil: "networkidle0" });
const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
check("on a phone, nothing is wider than the screen", overflow <= 0, `${overflow}px`);
await phone.screenshot({ path: "/tmp/study-phone.png" });
await phone.close();

check("no errors in the page", errors.length === 0, errors.join(" | ").slice(0, 300));
await browser.close();
console.log(failures ? `\n${failures} problem(s)` : "\nproblems: none");
process.exit(failures ? 1 : 0);
