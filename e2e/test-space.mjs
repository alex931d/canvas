// The study space, end to end: light and dark themes (picked, kept after a
// reload, put on before the page draws); the dashboard's cover, name and
// line, and your own cover picture; courses (made, filing drawings under
// them, filtering, deleting); goals planned by the AI tutor from a
// description, a photo of homework or a flashcard deck; Test me on a step,
// a timed test with its countdown, and a score that masters the step; a
// frame test that counts towards a goal; the tutor's check-in; and that
// it's all members only and private. Run against `npm start` with the
// mock AI (see README).
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

nextEnv.loadEnvConfig(process.cwd());
const { BASE, signUp, sql, sleep } = await import("./helpers.mjs");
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
    if (await fn()) return true;
    await sleep(120);
  }
  return false;
}
const lastStudy = () => JSON.parse(readFileSync("/tmp/mock-ai-study.json", "utf8"));
const shot = async (p, name) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png` });
/** Wait for any dialog to finish closing, so the next click lands. */
const noDialog = async (p = page) => {
  await p.waitForFunction(() => !document.querySelector("[role=dialog], [role=alertdialog]"), { timeout: 8000 }).catch(() => {});
  await sleep(250);
};
/** Click whatever matches now (the page may have just re-rendered). */
const tap = async (sel, p = page) => {
  await p.waitForSelector(sel);
  await p.$eval(sel, (b) => b.click());
};
const text = (p, sel) => p.$eval(sel, (n) => n.innerText).catch(() => "");

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"], defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const me = await signUp(page, { name: "Priya Patel" });
const aiUses = () => Number(sql(`select coalesce(sum(calls), 0) from ai_usage where user_id='${me.id}'`) || 0);
const home = async () => {
  await page.goto(`${BASE}/`, { waitUntil: "load" });
  await page.waitForSelector("[data-testid=space-title]", { timeout: 15_000 });
  // Hydrated once the clock is ticking.
  await page.waitForFunction(() => !/--/.test(document.querySelector("[data-testid=clock-time]")?.textContent ?? "--"), { timeout: 15_000 }).catch(() => {});
};

// ------------------------------------------------------------ themes
await home();
await sleep(800);
check("the dashboard opens in the light theme", await page.evaluate(() => !document.documentElement.classList.contains("dark")));
await page.$eval("[data-testid=theme-picker] [data-theme-choice=dark]", (b) => b.click());
check("choosing Dark turns the page dark at once", await page.evaluate(() => document.documentElement.classList.contains("dark") && getComputedStyle(document.body).backgroundColor === "rgb(19, 19, 21)"));
await page.reload({ waitUntil: "domcontentloaded" });
check("and it's dark from the first paint after a reload", await page.evaluate(() => document.documentElement.dataset.theme === "dark"));
await page.waitForSelector("[data-testid=space-title]");
await sleep(800);
check("the menu turns dark with the page", await page.evaluate(() => [...document.querySelectorAll("aside")].some((a) => a.checkVisibility() && getComputedStyle(a).backgroundColor === "rgb(19, 19, 21)")));
await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
await page.$eval("[data-testid=theme-picker] [data-theme-choice=system]", (b) => b.click());
check("Same as device follows the device (light)", await page.evaluate(() => !document.documentElement.classList.contains("dark")));
await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]);
check("and turns dark when the device does", await waitFor(() => page.evaluate(() => document.documentElement.classList.contains("dark"))));
await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
await page.$eval("[data-testid=theme-picker] [data-theme-choice=light]", (b) => b.click());

// ------------------------------------------------------------ the space
check("the space is named after you, with a line under it", (await text(page, "[data-testid=space-title]")) === "Priya's study space");
check("the week's strip shows seven days, today outlined", (await page.$$("[data-testid=week-strip] li")).length === 7 && (await waitFor(() => page.$("[data-testid=week-strip] li[aria-label$='(today)'] .ring-1"))));
await tap("[data-testid=edit-space]");
await page.waitForSelector("#space-title");
await page.$$eval("[aria-label=Cover] [role=radio]", (rs) => rs.find((r) => r.getAttribute("aria-label") === "Neon alley").click());
await page.$$eval("[aria-label=Icon] [role=radio]", (rs) => rs.find((r) => r.getAttribute("aria-label") === "🧠").click());
await page.$eval("#space-title", (i) => (i.value = ""));
await page.type("#space-title", "Exam season HQ");
await page.$eval("#space-quote", (i) => (i.value = ""));
await page.type("#space-quote", "One step at a time.");
await tap("[data-testid=space-save]");
check("changing the cover, icon, name and line saves them", await waitFor(async () => (await text(page, "[data-testid=space-title]")) === "Exam season HQ"));
const coverSrc = await page.$eval("header img", (i) => i.getAttribute("src"));
check("with the animated neon cover", coverSrc === "/covers/neon.webp", coverSrc);
// Your own picture.
await noDialog();
await tap("[data-testid=edit-space]");
await page.waitForSelector("[data-testid=cover-file]");
const PICTURE = `${process.cwd()}/public/covers/ocean-small.webp`;
const input = await page.$("[data-testid=cover-file]");
await input.uploadFile(PICTURE);
check("your own picture uploads", await waitFor(() => page.$("img[alt='Your picture']")));
await tap("[data-testid=space-save]");
check("and becomes the cover", await waitFor(() => page.$eval("header img", (i) => i.getAttribute("src").startsWith("/api/space/cover")).catch(() => false)));
const coverStatus = await page.evaluate(() => fetch("/api/space/cover").then((r) => r.status));
check("served to you", coverStatus === 200);

// ------------------------------------------------------------ courses
await noDialog();
await tap("[data-testid=new-course]");
await page.waitForSelector("[data-testid=course-name]");
await page.type("[data-testid=course-name]", "Pre-calculus");
await page.$$eval("[aria-label=Colour] [role=radio]", (rs) => rs.find((r) => r.getAttribute("aria-label") === "lavender").click());
await tap("[data-testid=course-save]");
check("a new course shows as a card and in the notes' filter", await waitFor(async () => (await page.$$("[data-testid=course-card]")).length === 1 && /pre-calculus/i.test(await text(page, "[data-testid=notes-filter]"))));
const courseId = sql(`select id from courses where user_id='${me.id}'`);
sql(`insert into drawings (user_id, title, data) values ('${me.id}', 'Unit circle', '{"version":2,"elements":[]}')`);
await home();
await page.click("[data-testid=note-course]");
await waitFor(() => page.$$eval("[role=menuitemradio]", (items) => items.some((i) => /Pre-calculus/.test(i.textContent))));
await page.$$eval("[role=menuitemradio]", (items) => items.find((i) => /Pre-calculus/.test(i.textContent)).click());
check("a drawing can be filed under it", await waitFor(() => sql(`select course_id from drawings where title='Unit circle' and user_id='${me.id}'`) === courseId));
await page.goto(`${BASE}/?course=${courseId}`, { waitUntil: "load" });
await page.waitForSelector("[data-testid=notes]");
check("filtering by the course shows its notes", /Unit circle/.test(await text(page, "[data-testid=notes]")));
check("and its card counts them", /Notes\s*1/.test(await text(page, "[data-testid=course-card]")));
await shot(page, "dashboard");

// ------------------------------------------------------------ a goal, planned by the tutor
await home();
let before = aiUses();
await fetch("http://localhost:4010/__test/study", { method: "POST", body: JSON.stringify({ delay: 1500 }) });
await tap("[data-testid=new-goal]");
await page.waitForSelector("[data-testid=goal-title]");
await page.type("[data-testid=goal-title]", "Learn pre-calculus");
await page.type("#goal-why", "For calculus in September");
await page.$eval("[data-testid=goal-date]", (i) => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  set.call(i, "2027-06-01");
  i.dispatchEvent(new Event("input", { bubbles: true }));
});
await page.select("#goal-course", courseId);
await page.click("[data-testid=goal-plan]");
check("planning shows the tutor at work", !!(await page.waitForSelector("[data-testid=goal-planning]", { timeout: 3000 }).catch(() => null)));
await page.waitForSelector("[data-testid=goal-title]:not(input)", { timeout: 15_000 });
await fetch("http://localhost:4010/__test/study", { method: "POST", body: "{}" });
const goalId = sql(`select id from goals where user_id='${me.id}' order by created_at desc limit 1`);
check("then the goal's page, with the tutor's steps", (await page.$$("[data-testid=goal-step]")).length === 4 && page.url().endsWith(`/goals/${goalId}`));
check("the tutor got the goal, why and deadline", /Learn pre-calculus/.test(lastStudy().user) && /September/.test(lastStudy().user) && /2027-06-01/.test(lastStudy().user));
check("planning was one AI use", aiUses() === before + 1);
check("filed under the course", sql(`select course_id from goals where id='${goalId}'`) === courseId);
check("the first step is next", /next/.test(await page.$eval("[data-testid=goal-step]", (n) => n.innerText)));
await shot(page, "goal");

// ------------------------------------------------------------ Test me on a step, timed
before = aiUses();
const steps = await page.$$("[data-testid=step-test]");
await steps[0].click();
await page.waitForSelector("[data-testid=test-setup]");
await page.$$eval("[data-testid=test-minutes] [role=radio]", (rs) => rs.find((r) => r.textContent.trim() === "5 min").click());
await page.$eval("[data-testid=test-setup] input[type=range]", (input) => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  set.call(input, "3");
  input.dispatchEvent(new Event("input", { bubbles: true }));
});
await page.$$eval("[data-testid=test-setup] [role=radio]", (rs) => rs.find((r) => r.textContent.trim() === "Multiple choice").click());
// This device's clock is two minutes behind the server's: the countdown must still start at 5:00.
await page.evaluate(() => {
  const real = Date.now.bind(Date);
  Date.now = () => real() - 120_000;
});
await page.click("[data-testid=test-start]");
await page.waitForSelector("[data-testid=test-question]", { timeout: 15_000 });
check("a test on a step needs no picture: it's planned from the step", !lastStudy().picture && /This step: Functions and notation/.test(lastStudy().user) && /timed test: 5 minutes/.test(lastStudy().system));
check("a timed test counts down from its limit, even when the device's clock is off", /^\s*(5:00|4:[45]\d)/.test(await text(page, "[data-testid=test-timer]")), await text(page, "[data-testid=test-timer]"));
for (let i = 0; i < 3; i++) {
  await page.waitForSelector("[data-testid=test-choice]:not([disabled])", { timeout: 10_000 });
  await page.keyboard.press("2");
  await waitFor(async () => (await page.$$("[data-testid=test-feedback]")).length === i + 1, 8000);
}
await page.waitForSelector("[data-testid=test-done]", { timeout: 10_000 });
check("all right: the step is mastered", /Step mastered: Functions and notation/.test(await text(page, "[data-testid=test-goal-step]")));
check("and the time it took shows", /Took \d+:\d\d of 5:00/.test(await text(page, "[data-testid=test-time-taken]")), await text(page, "[data-testid=test-time-taken]"));
check("the test was one AI use", aiUses() === before + 1, `${before} -> ${aiUses()}`);
await page.click("[data-testid=test-close]");
check("closing it shows the step mastered, with its best score", await waitFor(async () => (await page.$eval("[data-testid=goal-step]", (n) => n.dataset.status)) === "mastered" && /100%/.test(await text(page, "[data-testid=step-best]"))));
check("and the goal's progress moves on", /1 of 4 mastered/.test(await text(page, "[data-testid=goal-progress]")));

// Time running out.
const steps2 = await page.$$("[data-testid=step-test]");
await steps2[1].click();
await page.waitForSelector("[data-testid=test-start]");
await page.click("[data-testid=test-start]");
await page.waitForSelector("[data-testid=test-question]", { timeout: 15_000 });
const timedId = sql(`select id from ai_tests where user_id='${me.id}' order by created_at desc limit 1`);
check("the time limit is kept from last time", sql(`select time_limit from ai_tests where id='${timedId}'`) === "300");
sql(`update ai_tests set created_at = now() - interval '6 minutes' where id='${timedId}'`);
await page.waitForSelector("[data-testid=test-choice]:not([disabled])", { timeout: 10_000 });
await page.keyboard.press("2");
await page.waitForSelector("[data-testid=test-done]", { timeout: 10_000 });
check("an answer after time ran out ends the test", await waitFor(async () => /Time's up/.test(await page.$$eval("[data-testid=test-feedback]", (f) => f.at(-1).innerText))));
check("the rest count as skipped, and it says time ran out", /Time ran out/.test(await text(page, "[data-testid=test-time-taken]")) && sql(`select progress->>'timedOut' from ai_tests where id='${timedId}'`) === "true");
check("a low score leaves the step being learnt", /score 80% to master it/.test(await text(page, "[data-testid=test-goal-step]")));
await page.click("[data-testid=test-close]");
check("so it's Learning", await waitFor(async () => (await page.$$eval("[data-testid=goal-step]", (ns) => ns[1].dataset.status)) === "learning"));

// Marking a step by hand.
const statusButtons = await page.$$("[data-testid=step-status]");
await statusButtons[3].click();
await page.$$eval("[role=menuitemradio]", (items) => items.find((i) => /Mastered/.test(i.textContent)).click());
check("a step can be marked by hand", await waitFor(async () => (await page.$$eval("[data-testid=goal-step]", (ns) => ns[3].dataset.status)) === "mastered"));

// The tutor's check-in.
before = aiUses();
await page.click("[data-testid=check-in]");
check("Check in: the tutor writes what to do next", await waitFor(async () => /transformations/i.test(await text(page, "[data-testid=tutor-note]")) && aiUses() === before + 1));
check("and it's kept", /transformations/i.test(sql(`select tutor_note from goals where id='${goalId}'`)));

// ------------------------------------------------------------ the dashboard shows it all
await home();
check("the goal tracker shows the goal's progress", /Learn pre-calculus/.test(await text(page, "[data-testid=goals]")) && /2\/4/.test(await text(page, "[data-testid=goals]")));
check("recent tests list both tests with their scores", (await page.$$("[data-testid=recent-tests] li")).length === 2);
check("start here offers a test on the next step", /Transformations/.test(await text(page, "[data-testid=start-here]")) && /Test me/.test(await text(page, "[data-testid=quick-test]")));
check("the course card counts the goal", /Goals\s*1/.test(await text(page, "[data-testid=course-card]")));

// ------------------------------------------------------------ goals from homework and flashcards
await tap("[data-testid=new-goal]");
await page.waitForSelector("[data-testid=goal-source-homework]");
await page.click("[data-testid=goal-source-homework]");
const photo = await page.$("[data-testid=goal-photo]");
await photo.uploadFile(PICTURE);
await page.waitForSelector("img[alt='Your homework']");
await page.click("[data-testid=goal-plan]");
await page.waitForSelector("[data-testid=goal-title]:not(input)", { timeout: 15_000 });
check("a goal from a photo of homework: the tutor reads the photo", lastStudy().picture && /Solving linear equations/.test(await text(page, "[data-testid=goal-title]")));
check("and the goal says where it came from", sql(`select source from goals where user_id='${me.id}' order by created_at desc limit 1`) === "homework");

sql(`insert into flashcards (user_id, deck, front, back) values ('${me.id}', 'Algebra', '2x + 3 = 11', 'x = 4'), ('${me.id}', 'Algebra', 'Inverse of +3', '−3')`);
await home();
await tap("[data-testid=new-goal]");
await page.waitForSelector("[data-testid=goal-source-flashcards]");
await page.click("[data-testid=goal-source-flashcards]");
await page.waitForSelector("[data-testid=goal-deck]");
await page.click("[data-testid=goal-plan]");
await page.waitForSelector("[data-testid=goal-title]:not(input)", { timeout: 15_000 });
check("a goal from a flashcard deck: the tutor gets its cards", /Q: 2x \+ 3 = 11 \| A: x = 4/.test(lastStudy().user) && /Know my algebra cards/.test(await text(page, "[data-testid=goal-title]")));

// ------------------------------------------------------------ a ready-made course track
await home();
await tap("[data-testid=new-goal]");
await page.waitForSelector("[data-testid=goal-source-track]");
await page.click("[data-testid=goal-source-track]");
await page.click("[data-testid=goal-track-absalg]");
const usesBeforeTrack = aiUses();
await page.click("[data-testid=goal-plan]");
await page.waitForSelector("[data-testid=goal-title]:not(input)", { timeout: 15_000 });
check(
  "a course track starts with its steps, using no AI",
  /Abstract Algebra/.test(await text(page, "[data-testid=goal-title]")) &&
    (await page.$$("[data-testid=goal-step]")).length === 12 &&
    aiUses() === usesBeforeTrack &&
    sql(`select source from goals where user_id='${me.id}' order by created_at desc limit 1`) === "track",
);

// ------------------------------------------------------------ a frame test counts towards a goal
const token = `stb_${randomBytes(24).toString("base64url")}`;
sql(`insert into api_tokens (user_id, name, token_hash, prefix) values ('${me.id}', 'test', '${createHash("sha256").update(token).digest("hex")}', '${token.slice(0, 10)}')`);
const api = (method, path, body) =>
  fetch(`${BASE}/api/v1${path}`, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
const { id: drawingId } = await api("POST", "/drawings", { title: "Polynomials" });
const added = await api("POST", `/drawings/${drawingId}/items`, { items: [{ type: "math", latex: "x^2 - 5x + 6 = 0" }], place: { x: 0, y: 0 } });
const gr = added.group;
await api("POST", `/drawings/${drawingId}/items`, { items: [{ type: "slide", title: "Roots", w: gr.w + 160, h: gr.h + 160 }], place: { x: gr.x - 80, y: gr.y - 80 } });
await page.goto(`${BASE}/drawings/${drawingId}`, { waitUntil: "load" });
await page.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15_000 });
await sleep(500);
await pickMenu(page, "study", "study-button");
await page.waitForSelector("[data-testid=study-no-frame]");
await page.$$eval("[data-testid=study-no-frame] button", (bs) => bs[0].click());
await page.waitForSelector("[data-testid=study-test]");
await page.click("[data-testid=study-test]");
await page.waitForSelector("[data-testid=test-goal]");
const polyStep = sql(`select s.id from goal_steps s join goals g on g.id = s.goal_id where g.id='${goalId}' and s.title='Polynomials'`);
await page.select("[data-testid=test-goal]", polyStep);
await page.$$eval("[data-testid=test-minutes] [role=radio]", (rs) => rs.find((r) => r.textContent.trim() === "None").click());
await page.click("[data-testid=test-start]");
await page.waitForSelector("[data-testid=test-question]", { timeout: 15_000 });
check("a frame test can count towards a goal step", sql(`select goal_step_id from ai_tests where user_id='${me.id}' order by created_at desc limit 1`) === polyStep);
check("an untimed test has no countdown", !(await page.$("[data-testid=test-timer]")));
for (let i = 0; i < 3; i++) {
  await page.waitForSelector("[data-testid=test-choice]:not([disabled])", { timeout: 10_000 });
  await page.keyboard.press("2");
  await waitFor(async () => (await page.$$("[data-testid=test-feedback]")).length === i + 1, 8000);
}
await page.waitForSelector("[data-testid=test-done]", { timeout: 10_000 });
check("and masters it", /Step mastered: Polynomials/.test(await text(page, "[data-testid=test-goal-step]")) && sql(`select status from goal_steps where id='${polyStep}'`) === "mastered");

// From the canvas: the framed homework becomes a goal.
await page.click("[data-testid=test-close]");
await waitFor(async () => !(await page.$("[data-testid=test-modal]")));
await page.waitForSelector("[data-testid=study-goal]");
await page.click("[data-testid=study-goal]");
await page.waitForSelector("[data-testid=goal-title]", { timeout: 15_000 });
check("Make it a goal: the tutor plans one from the frame's picture", lastStudy().picture && /x\^2 - 5x \+ 6 = 0/.test(lastStudy().user) && /\/goals\//.test(page.url()));
check("linked to its drawing", sql(`select drawing_id from goals where user_id='${me.id}' order by created_at desc limit 1`) === drawingId);

// ------------------------------------------------------------ dark everywhere
await page.evaluate(() => localStorage.setItem("studiables:theme", "dark"));
await page.goto(`${BASE}/goals/${goalId}`, { waitUntil: "load" });
await page.waitForSelector("[data-testid=goal-step]");
check("goal pages are dark too", await page.evaluate(() => getComputedStyle(document.body).backgroundColor === "rgb(19, 19, 21)"));
await shot(page, "goal-dark");
await page.goto(`${BASE}/drawings/${drawingId}`, { waitUntil: "load" });
await page.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15_000 });
check("and the canvas's panels", await page.$eval("[data-testid=tool-dock]", (d) => getComputedStyle(d).backgroundColor !== "rgb(255, 255, 255)"));
await shot(page, "canvas-dark");
await page.evaluate(() => localStorage.setItem("studiables:theme", "light"));

// ------------------------------------------------------------ settings
await page.goto(`${BASE}/settings`, { waitUntil: "load" });
await page.waitForSelector("[data-testid=appearance]");
await sleep(500);
await page.$$eval("[data-testid=appearance] [role=radio]", (rs) => rs.find((r) => /Dark/.test(r.textContent)).click());
check("Settings has the theme too", await waitFor(() => page.evaluate(() => document.documentElement.classList.contains("dark"))));
await page.$$eval("[data-testid=appearance] [role=radio]", (rs) => rs.find((r) => /Light/.test(r.textContent)).click());

// ------------------------------------------------------------ members only, and private
const other = await browser.createBrowserContext();
const op = await other.newPage();
await signUp(op, { name: "Free Fred", member: false });
const statuses = await op.evaluate(
  async (gid) => [
    (await fetch("/api/goals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: "x y", source: { kind: "text" } }) })).status,
    (await fetch(`/api/goals/${gid}`, { method: "DELETE" })).status,
    (await fetch("/api/space/cover")).status,
  ],
  goalId,
);
check("goals need the membership, and others' goals and covers aren't reachable", statuses[0] === 402 && (statuses[1] === 402 || statuses[1] === 404) && statuses[2] === 404, statuses.join(","));
await op.goto(`${BASE}/`, { waitUntil: "load" });
await op.waitForSelector("[data-testid=space-title]", { timeout: 15_000 });
check(
  "the free plan's home has the same look, with its plan notice",
  !!(await waitFor(() => op.$("[data-testid=free-plan]"))) && /Free's study space/.test(await op.$eval("[data-testid=space-title]", (n) => n.innerText)),
  `${op.url()} ${await op.$eval("[data-testid=space-title]", (n) => n.innerText).catch(() => "-")}`,
);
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
