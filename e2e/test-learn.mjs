// Learn, end to end: the courses on the home page and at /learn; a course
// with its free first lesson and the rest locked; working through a lesson
// step by step (an example revealed a line at a time, practice that checks
// numbers, choices and expressions, a hint, a solution, a written answer
// marked by the AI, more practice, questions about the lesson); progress
// kept; buying the course for $13 at (mock) Stripe; the next lessons open,
// with their graphs and physics labs; and nobody else's AI on a locked lesson.
// Run against `npm start` with the mocks (see README).
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
const { BASE, signUp, sql, sleep } = await import("./helpers.mjs");
const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
const SHOTS = process.env.SHOTS;

let failures = 0;
function check(label, cond, extra = "") {
  console.log(
    `${cond ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`,
  );
  if (!cond) failures++;
}
async function waitFor(fn, timeout = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await fn().catch(() => false)) return true;
    await sleep(120);
  }
  return false;
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: [
    "--no-sandbox",
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
    "--hide-scrollbars",
  ],
  defaultViewport: { width: 1360, height: 900 },
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const shot = async (name) =>
  SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false });
const text = (sel) => page.$eval(sel, (n) => n.textContent ?? "");
const has = (sel) => page.$(sel).then(Boolean);
const tap = (sel) => page.$eval(sel, (b) => b.click());
const typeInto = async (sel, value) => {
  await page.$eval(sel, (n) => (n.value = ""));
  await page.type(sel, value);
};

// A free account: courses don't need the membership.
const me = await signUp(page, { name: "Pat Learner", member: false });

// ------------------------------------------------------------ finding courses
await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
check("the home page lists courses", await has("[data-testid=learn-strip]"));
check(
  "with the price",
  /\$13/.test(await text("[data-testid=learn-course-precalc]")),
  await text("[data-testid=learn-course-precalc]"),
);
await page.goto(`${BASE}/learn`, { waitUntil: "networkidle0" });
check(
  "/learn has the catalog",
  (await text("[data-testid=learn-title]")) === "Learn" &&
    (await has("[data-testid=learn-course-precalc]")),
);
await shot("learn-catalog");

await page.goto(`${BASE}/learn/precalc`, { waitUntil: "networkidle0" });
check(
  "a course page",
  (await text("[data-testid=course-title]")) === "Pre-calculus",
);
const lessonRows = await page.$$eval("[data-testid^=course-lesson-]", (ns) =>
  ns.map((n) => ({ text: n.textContent, link: !!n.querySelector("a") })),
);
check(
  "lists its lessons: the first free, the rest locked",
  lessonRows.length === 10 &&
    lessonRows[0].link &&
    /Free/.test(lessonRows[0].text) &&
    lessonRows.slice(1).every((r) => !r.link),
  JSON.stringify(lessonRows.slice(0, 2)),
);
check(
  "and offers it for $13",
  /\$13/.test(await text("[data-testid=course-buy-box]")),
);
await shot("learn-course");

await page.goto(`${BASE}/learn/precalc/transformations`, {
  waitUntil: "networkidle0",
});
check(
  "a locked lesson sends you back to the course",
  page.url().endsWith("/learn/precalc"),
  page.url(),
);
const locked = await page.evaluate(() =>
  fetch("/api/learn/ai", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      course: "precalc",
      lesson: "transformations",
      action: "ask",
      question: "hi",
      history: [],
    }),
  }).then((r) => r.status),
);
check("and its AI is closed until you buy", locked === 402, locked);

// ------------------------------------------------------------ the free lesson
await tap("[data-testid=course-try]");
await page.waitForSelector("[data-testid=lesson-player]");
check(
  "lesson 1 opens",
  (await text("[data-testid=lesson-title]")) === "Functions",
);
check(
  "step 1 of 4: reading",
  /Step 1 of 4 · Read/.test(await text("[data-testid=lesson-progress]")),
  await text("[data-testid=lesson-progress]"),
);
check("math is typeset", await has("[data-testid=lesson-player] .katex"));
await shot("learn-lesson-read");
await tap("[data-testid=lesson-next]");
await tap("[data-testid=lesson-next]");
await page.waitForSelector("[data-testid=example-next]");
check(
  "the example: reveal it a step at a time",
  /Example/.test(await text("[data-testid=lesson-progress]")),
);
await tap("[data-testid=example-next]");
await tap("[data-testid=example-next]");
check(
  "two steps shown",
  (await page.$$eval("[data-testid=lesson-player] ol li", (ns) => ns.length)) >=
    2,
);
await tap("[data-testid=lesson-next]");
await page.waitForSelector("[data-testid=q-3-0]");
check("practice", /Practice/.test(await text("[data-testid=lesson-progress]")));

// A number: wrong, then right.
await typeInto("[data-testid=q-3-0-input]", "10");
await tap("[data-testid=q-3-0-check]");
check(
  "a wrong number is marked wrong",
  /Not quite/.test(await text("[data-testid=q-3-0-verdict]")),
);
await tap("[data-testid=q-3-0-show-solution]");
check(
  "the solution can be shown",
  /8 \+ 6/.test(await text("[data-testid=q-3-0-solution]")) ||
    (await has("[data-testid=q-3-0-solution] .katex")),
);
await typeInto("[data-testid=q-3-0-input]", "14");
await tap("[data-testid=q-3-0-check]");
check(
  "the right number is marked right",
  /Right/.test(await text("[data-testid=q-3-0-verdict]")),
);
// A choice.
await tap("[data-testid=q-3-1-choice-1]");
await tap("[data-testid=q-3-1-check]");
check(
  "a choice is checked",
  /Right/.test(await text("[data-testid=q-3-1-verdict]")),
);
// An expression, in a different but equal form.
await typeInto("[data-testid=q-3-2-input]", "x^2 - 2x + 1");
await tap("[data-testid=q-3-2-check]");
check(
  "an expression is right in any equal form",
  /Right/.test(await text("[data-testid=q-3-2-verdict]")),
);
// A hint from the AI, which doesn't see the answer as the student's.
await tap("[data-testid=q-3-3-hint]");
check(
  "the AI gives a hint",
  await waitFor(() => has("[data-testid=q-3-3-hint-text]")),
);
const hintAsked = JSON.parse(
  sql("select 1") &&
    (await import("node:fs")).readFileSync("/tmp/mock-ai-learn.json", "utf8"),
);
check(
  "asking about this question, told never to reveal the answer",
  /inverse of/.test(hintAsked.user) &&
    /Never give the final answer/.test(hintAsked.system),
  hintAsked.user.slice(0, 80),
);
await typeInto("[data-testid=q-3-3-input]", "(x-8)/4");
await tap("[data-testid=q-3-3-check]");
check(
  "and the inverse is right",
  /Right/.test(await text("[data-testid=q-3-3-verdict]")),
);
await shot("learn-practice");

// More practice from the AI.
await tap("[data-testid=more-practice]");
check(
  "more practice: three new questions",
  await waitFor(
    async () =>
      (await page.$$("[data-testid^=extra-][data-testid$=-input]")).length ===
      3,
  ),
);
await typeInto("[data-testid=extra-1-input]", "42");
await tap("[data-testid=extra-1-check]");
check(
  "checked on the spot",
  /Right/.test(await text("[data-testid=extra-1-verdict]")),
);
await typeInto("[data-testid=extra-2-input]", "It isn't one-to-one.");
await tap("[data-testid=extra-2-check]");
check(
  "a written one is marked by the AI",
  await waitFor(() => has("[data-testid=extra-2-verdict]")),
);

// Ask about the lesson.
await tap("[data-testid=ask-open]");
await page.waitForSelector("[data-testid=ask-input]");
await page.type(
  "[data-testid=ask-input]",
  "Why can't a function give two outputs?",
);
await tap("[data-testid=ask-send]");
check(
  "ask about the lesson: an answer",
  await waitFor(() => has("[data-testid=ask-answer]")),
);
const asked = JSON.parse(
  (await import("node:fs")).readFileSync("/tmp/mock-ai-learn.json", "utf8"),
);
check(
  "the AI was given the lesson",
  /Lesson: Functions/.test(asked.system) &&
    /Composition and inverses/.test(asked.system),
);
await shot("learn-ask");

await tap("[data-testid=lesson-finish]");
check(
  "finishing shows a summary",
  await waitFor(() => has("[data-testid=lesson-done]")),
);
check(
  "with the score",
  /4 of 4 practice questions right/.test(
    await text("[data-testid=lesson-done]"),
  ),
  await text("[data-testid=lesson-done]"),
);
check(
  "and asks to buy for the rest",
  /free lesson/.test(await text("[data-testid=lesson-done]")),
);
check(
  "progress is saved",
  await waitFor(
    async () =>
      sql(
        `select completed_at is not null from lesson_progress where user_id='${me.id}' and lesson_id='functions'`,
      ) === "t",
  ),
);

// ------------------------------------------------------------ buying
await page.goto(`${BASE}/learn/precalc`, { waitUntil: "networkidle0" });
await Promise.all([
  page.waitForNavigation({ waitUntil: "networkidle0" }),
  tap("[data-testid=buy-course]"),
]);
check(
  "Buy goes to checkout",
  /\/c\/pay\//.test(page.url()) && /US\$13\.00 once/.test(await page.content()),
  page.url(),
);
await Promise.all([
  page.waitForNavigation({ waitUntil: "networkidle0" }),
  page.click("#pay"),
]);
check(
  "paying comes back to the course",
  (await has("[data-testid=course-bought]")) &&
    page.url().includes("/learn/precalc"),
  page.url(),
);
check(
  "recorded once, for $13",
  await waitFor(
    async () =>
      sql(
        `select count(*)||':'||max(amount) from course_purchases where user_id='${me.id}' and course_id='precalc'`,
      ) === "1:1300",
  ),
);
await sleep(1500); // the webhook arrives too
check(
  "the webhook doesn't buy it twice",
  sql(`select count(*) from course_purchases where user_id='${me.id}'`) === "1",
);
check(
  "every lesson is open now",
  (await page.$$eval("[data-testid^=course-lesson-] a", (ns) => ns.length)) ===
    10,
);
check(
  "with your progress",
  /1 of 10 lessons done/.test(await text("[data-testid=course-progress]")),
);
await shot("learn-owned");

// Lesson 2: a graph with sliders.
await tap("[data-testid=course-continue]");
check(
  "Continue opens lesson 2",
  await waitFor(
    async () => (await text("[data-testid=lesson-title]")) === "Moving graphs",
  ),
);
await tap("[data-testid=lesson-next]");
await page.waitForSelector("[data-testid=learn-graph]");
const before = await page.$eval("[data-testid=learn-graph]", (c) =>
  c.toDataURL(),
);
await page.$eval("[data-testid=learn-graph-param-h]", (n) => {
  const set = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  ).set;
  set.call(n, "-3");
  n.dispatchEvent(new Event("input", { bubbles: true }));
});
await sleep(200);
check(
  "a graph's slider changes it",
  (await text("[data-testid=learn-graph-value-h]")) === "-3" &&
    (await page.$eval("[data-testid=learn-graph]", (c) => c.toDataURL())) !==
      before,
);
await shot("learn-graph");

// A lesson with a physics lab.
await page.goto(`${BASE}/learn/precalc/trig-graphs`, {
  waitUntil: "networkidle0",
});
await tap("[data-testid=lesson-next]");
await tap("[data-testid=lesson-next]");
check(
  "the trig lesson has a spring lab",
  await waitFor(
    () => has("[data-testid=learn-lab] [data-testid=lab-view]"),
    10000,
  ),
);
check(
  "set up as the lesson says",
  /4 N\/m|16 N\/m/.test(await text("[data-testid=learn-lab]")) ||
    /16/.test(await text("[data-testid=lab-value-k]")),
  await text("[data-testid=lab-value-k]").catch(() => ""),
);
check(
  "without the experiment picker",
  !(await has("[data-testid=learn-lab] [data-testid=lab-sim-orbit]")),
);
await sleep(500);
await shot("learn-lab");

// A written answer, marked by the AI.
await page.goto(`${BASE}/learn/precalc/trig-identities`, {
  waitUntil: "networkidle0",
});
await tap("[data-testid=lesson-next]");
await tap("[data-testid=lesson-next]");
await page.waitForSelector("[data-testid=q-2-2-input]");
await page.type(
  "[data-testid=q-2-2-input]",
  "Expand to sin^2 x + 2 sin x cos x + cos^2 x = 1 + sin 2x",
);
await tap("[data-testid=q-2-2-check]");
check(
  "a written answer is marked by the AI",
  await waitFor(async () =>
    /Right/.test(await text("[data-testid=q-2-2-verdict]")),
  ),
);
check("with feedback", /sin/.test(await text("[data-testid=q-2-2-feedback]")));

await page.goto(`${BASE}/learn`, { waitUntil: "networkidle0" });
check(
  "the catalog shows it as yours, with progress",
  /1 of 10 done/.test(await text("[data-testid=learn-course-precalc]")),
  await text("[data-testid=learn-course-precalc]"),
);

// ------------------------------------------------------------ someone else
const other = await browser.createBrowserContext();
const p2 = await other.newPage();
await signUp(p2, { name: "Not Paid", member: false });
const status = await p2.evaluate(() =>
  fetch("/api/learn/ai", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      course: "precalc",
      lesson: "lines",
      action: "practice",
      avoid: [],
    }),
  }).then((r) => r.status),
);
check("someone who hasn't bought it can't use its AI", status === 402, status);
const saved = await p2.evaluate(() =>
  fetch("/api/learn/progress", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      course: "precalc",
      lesson: "lines",
      step: 3,
      answers: {},
      done: true,
    }),
  }).then((r) => r.status),
);
check("or save progress in it", saved === 402, saved);

check("no errors on the pages", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
