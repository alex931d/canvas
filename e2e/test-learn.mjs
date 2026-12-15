// Learn, end to end: the public course pages for visitors, and signing up
// from one straight into the free lesson (no membership); the courses on the
// home page and at /learn; a course in chapters with its free first lesson and
// the rest locked; working through a lesson step by step (an example revealed
// a line at a time, practice that checks numbers, choices and expressions, a
// hint, a solution, more practice, questions about the lesson, then a quiz
// checked all at once); progress kept; buying the course for $13 at (mock)
// Stripe; the next lessons open, with their graphs and a written answer marked
// by the AI; a chapter test failed, then passed (no AI in it); a physics lab
// in another course; and nobody else's AI on a locked lesson.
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

// ------------------------------------------------------------ the public pages
await page.goto(`${BASE}/courses`, { waitUntil: "networkidle0" });
check(
  "visitors can see the courses without an account",
  new URL(page.url()).pathname === "/courses" &&
    /one lesson at a time/.test(await text("[data-testid=courses-title]")),
  page.url(),
);
check(
  "every course is listed, with its price",
  (await page.$$("[data-testid=courses-grid] > li")).length === 8 &&
    /\$13/.test(await text("[data-testid=learn-course-precalc]")),
);
check(
  "and says no membership is needed",
  /No membership needed/i.test(await text("main")),
);
await shot("courses-public");
await tap("[data-testid=learn-course-precalc] a");
await page.waitForSelector("[data-testid=public-course-title]");
check(
  "a course's public page has its whole outline, by chapter",
  (await page.$$("[data-testid^=course-unit-]")).length === 11 &&
    (await page.$$("[data-testid^=course-lesson-]")).length === 50,
);
check(
  "credits the book it follows",
  /Stewart, Redlin and Watson/.test(await text("main")),
);
check(
  "and offers the free lesson to visitors",
  /\/signup\?next=%2Flearn%2Fprecalc%2Fexponents-radicals/.test(
    await page.$eval("[data-testid=public-try]", (a) => a.getAttribute("href")),
  ),
);
await shot("course-public");

// Signing up from there comes back to the lesson (a free account is enough).
const tryHref = await page.$eval("[data-testid=public-try]", (a) =>
  a.getAttribute("href"),
);
const email = `learner-${Date.now()}@example.com`;
for (let attempt = 0; attempt < 4; attempt++) {
  await page.goto(`${BASE}${tryHref}`, { waitUntil: "networkidle0" });
  await page.type("#name", "Pat Learner");
  await page.type("#email", email);
  await page.type("#password", "correct horse battery staple 9");
  await page.click("form button[type=submit]");
  if (await waitFor(async () => !page.url().includes("/signup"), 15000)) break;
  await sleep(10_500); // sign-ups are rate limited
}
await page.waitForSelector("#code", { timeout: 10_000 }).catch(() => {});
check(
  "sign-up keeps where you were going through confirming your email",
  page.url().includes("/verify-email?next=%2Flearn%2Fprecalc%2Fexponents-radicals"),
  page.url(),
);
const me = { id: sql(`select id from users where email = '${email}'`) };
sql(`update users set email_verified = true where id = '${me.id}'`);
await page.reload({ waitUntil: "networkidle0" });
check(
  "and then opens the free lesson",
  new URL(page.url()).pathname === "/learn/precalc/exponents-radicals" &&
    (await has("[data-testid=lesson-player]")),
  page.url(),
);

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
  "grouped into its chapters",
  (await page.$$("[data-testid^=course-unit-]")).length === 11,
);
check(
  "lists its lessons and tests: the first free, the rest locked",
  lessonRows.length === 50 &&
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
  (await text("[data-testid=lesson-title]")) === "Exponents and radicals",
);
check(
  "step 1 of 7: reading",
  /Step 1 of 7 · Read/.test(await text("[data-testid=lesson-progress]")),
  await text("[data-testid=lesson-progress]"),
);
check("math is typeset", await has("[data-testid=lesson-player] .katex"));
await shot("learn-lesson-read");
await tap("[data-testid=lesson-next]");
await tap("[data-testid=lesson-next]");
check(
  "three pages of reading before any math",
  /Step 3 of 7 · Read/.test(await text("[data-testid=lesson-progress]")),
);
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
await tap("[data-testid=lesson-next]");
await page.waitForSelector("[data-testid=q-5-0]");
check("practice", /Practice/.test(await text("[data-testid=lesson-progress]")));

// A number: wrong, then right.
await typeInto("[data-testid=q-5-0-input]", "10");
await tap("[data-testid=q-5-0-check]");
check(
  "a wrong number is marked wrong",
  /Not quite/.test(await text("[data-testid=q-5-0-verdict]")),
);
await tap("[data-testid=q-5-0-show-solution]");
check(
  "the solution can be shown",
  await has("[data-testid=q-5-0-solution] .katex"),
);
await typeInto("[data-testid=q-5-0-input]", "9");
await tap("[data-testid=q-5-0-check]");
check(
  "the right number is marked right",
  /Right/.test(await text("[data-testid=q-5-0-verdict]")),
);
await typeInto("[data-testid=q-5-1-input]", "8");
await tap("[data-testid=q-5-1-check]");
// An expression, in a different but equal form.
await typeInto("[data-testid=q-5-2-input]", "x*x");
await tap("[data-testid=q-5-2-check]");
check(
  "an expression is right in any equal form",
  /Right/.test(await text("[data-testid=q-5-2-verdict]")),
);
// A hint from the AI, which doesn't see the answer as the student's.
await tap("[data-testid=q-5-3-hint]");
check(
  "the AI gives a hint",
  await waitFor(() => has("[data-testid=q-5-3-hint-text]")),
);
const hintAsked = JSON.parse(
  (await import("node:fs")).readFileSync("/tmp/mock-ai-learn.json", "utf8"),
);
check(
  "asking about this question, told never to reveal the answer",
  /sqrt\{50\}/.test(hintAsked.user) &&
    /Never give the final answer/.test(hintAsked.system),
  hintAsked.user.slice(0, 80),
);
// A choice.
await tap("[data-testid=q-5-3-choice-1]");
await tap("[data-testid=q-5-3-check]");
check(
  "a choice is checked",
  /Right/.test(await text("[data-testid=q-5-3-verdict]")),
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
await page.type("[data-testid=ask-input]", "Why is a^0 equal to 1?");
await tap("[data-testid=ask-send]");
check(
  "ask about the lesson: an answer",
  await waitFor(() => has("[data-testid=ask-answer]")),
);
const asked = JSON.parse(
  (await import("node:fs")).readFileSync("/tmp/mock-ai-learn.json", "utf8"),
);
check(
  "the AI was given the lesson, but not the quiz",
  /Lesson: Exponents and radicals/.test(asked.system) &&
    /Radicals and fractional exponents/.test(asked.system) &&
    !/Rationalize/.test(asked.system),
);
await shot("learn-ask");

// The closing quiz: answered first, then checked all at once.
await tap("[data-testid=lesson-next]");
await page.waitForSelector("[data-testid=quiz]");
check(
  "the lesson ends with a quiz, with no hints and no tutor",
  /Quiz/.test(await text("[data-testid=lesson-progress]")) &&
    !(await has("[data-testid=ask-open]")) &&
    !(await has("[data-testid=quiz] [data-testid$=-hint]")),
);
check(
  "you can't finish before checking it",
  await page.$eval("[data-testid=lesson-finish]", (b) => b.disabled),
);
await typeInto("[data-testid=quiz-0-input]", "0.5");
await tap("[data-testid=quiz-check]");
check(
  "it asks for every answer first",
  !(await has("[data-testid=quiz-score]")),
);
await typeInto("[data-testid=quiz-1-input]", "9");
await typeInto("[data-testid=quiz-2-input]", "x^(1/2)*x^(3/2)");
await tap("[data-testid=quiz-3-choice-0]");
await tap("[data-testid=quiz-4-choice-0]");
await tap("[data-testid=quiz-check]");
check(
  "then scores them together",
  await waitFor(async () =>
    /4 of 5 right \(80%\)/.test(await text("[data-testid=quiz-score]")),
  ),
  await text("[data-testid=quiz-score]").catch(() => ""),
);
check(
  "with the wrong one marked and its solution open",
  /Not right/.test(await text("[data-testid=quiz-4-verdict]")) &&
    (await has("[data-testid=quiz-4-solution]")) &&
    !(await has("[data-testid=quiz-0-solution]")),
);
await shot("learn-quiz");

await tap("[data-testid=lesson-finish]");
check(
  "finishing shows a summary",
  await waitFor(() => has("[data-testid=lesson-done]")),
);
check(
  "with the scores",
  /4 of 4 practice questions right/.test(
    await text("[data-testid=lesson-done]"),
  ) && /Quiz: 4 of 5/.test(await text("[data-testid=lesson-done]")),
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
        `select completed_at is not null from lesson_progress where user_id='${me.id}' and lesson_id='exponents-radicals'`,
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
    50,
);
check(
  "with your progress",
  /1 of 50 done/.test(await text("[data-testid=course-progress]")),
);
await shot("learn-owned");

// Lesson 2 is next.
await tap("[data-testid=course-continue]");
check(
  "Continue opens lesson 2",
  await waitFor(
    async () =>
      (await text("[data-testid=lesson-title]")) ===
      "Algebraic and rational expressions",
  ),
);

// A graph with sliders.
await page.goto(`${BASE}/learn/precalc/equations`, { waitUntil: "networkidle0" });
for (let i = 0; i < 3; i++) await tap("[data-testid=lesson-next]");
await page.waitForSelector("[data-testid=learn-graph]");
const before = await page.$eval("[data-testid=learn-graph]", (c) =>
  c.toDataURL(),
);
await page.$eval("[data-testid=learn-graph-param-c]", (n) => {
  const set = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  ).set;
  set.call(n, "1");
  n.dispatchEvent(new Event("input", { bubbles: true }));
});
await sleep(200);
check(
  "a graph's slider changes it",
  (await text("[data-testid=learn-graph-value-c]")) === "1" &&
    (await page.$eval("[data-testid=learn-graph]", (c) => c.toDataURL())) !==
      before,
);
await shot("learn-graph");

// A written answer, marked by the AI.
await page.goto(`${BASE}/learn/precalc/trig-identities`, {
  waitUntil: "networkidle0",
});
for (let i = 0; i < 5; i++) await tap("[data-testid=lesson-next]");
await page.waitForSelector("[data-testid=q-5-3-input]");
await page.type(
  "[data-testid=q-5-3-input]",
  "Over sin x cos x the top is sin^2 x + cos^2 x = 1, and 2 sin x cos x = sin 2x, so it is 2/sin 2x = sec x csc x",
);
await tap("[data-testid=q-5-3-check]");
check(
  "a written answer is marked by the AI",
  await waitFor(async () =>
    /Right/.test(await text("[data-testid=q-5-3-verdict]")),
  ),
);
check("with feedback", /sin/.test(await text("[data-testid=q-5-3-feedback]")));

// ------------------------------------------------------------ a chapter test
await page.goto(`${BASE}/learn/precalc/test-fundamentals`, {
  waitUntil: "networkidle0",
});
check(
  "a chapter test has no AI tutor",
  !(await has("[data-testid=ask-open]")),
);
const testAsk = await page.evaluate(() =>
  fetch("/api/learn/ai", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      course: "precalc",
      lesson: "test-fundamentals",
      action: "ask",
      question: "What's the answer to number 1?",
      history: [],
    }),
  }).then((r) => r.status),
);
check("and its AI says no, even when asked directly", testAsk === 403, testAsk);
await tap("[data-testid=lesson-next]");
await page.waitForSelector("[data-testid=quiz]");
const testAnswers = [
  "8", "x^4", 1, "x/(x-3)", "-1.5", "3", 1, 0, "5", "-x/2 + 3",
];
const answerTest = async (right) => {
  for (const [i, a] of testAnswers.entries()) {
    if (typeof a === "number")
      await tap(`[data-testid=quiz-${i}-choice-${right || i > 2 ? a : (a + 1) % 2}]`);
    else await typeInto(`[data-testid=quiz-${i}-input]`, right || i > 4 ? a : "0");
  }
  await tap("[data-testid=quiz-check]");
  await page.waitForSelector("[data-testid=quiz-score]");
};
await answerTest(false);
check(
  "a test below 70% doesn't pass",
  /You need 70% to pass/.test(await text("[data-testid=quiz-score]")),
  await text("[data-testid=quiz-score]"),
);
await tap("[data-testid=lesson-finish]");
check(
  "the result says so",
  await waitFor(async () =>
    /Not passed yet/.test(await text("[data-testid=test-done]")),
  ),
);
await sleep(800);
check(
  "and it isn't marked done",
  sql(
    `select coalesce(completed_at::text, 'open') from lesson_progress where user_id='${me.id}' and lesson_id='test-fundamentals'`,
  ) === "open",
);
const cheat = await page.evaluate(() =>
  fetch("/api/learn/progress", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      course: "precalc",
      lesson: "test-fundamentals",
      step: 1,
      answers: { "1.0": false },
      done: true,
    }),
  }).then((r) => r.status),
);
check(
  "even when the browser claims it is",
  cheat === 200 &&
    sql(
      `select coalesce(completed_at::text, 'open') from lesson_progress where user_id='${me.id}' and lesson_id='test-fundamentals'`,
    ) === "open",
);
await tap("[data-testid=test-review]");
await page.waitForSelector("[data-testid=quiz-check]");
check(
  "trying again starts fresh, showing the last score",
  /Last time: 5 of 10/.test(await text("[data-testid=quiz]")),
);
await answerTest(true);
check(
  "passing it",
  /10 of 10 right \(100%\)\. Passed!/.test(
    await text("[data-testid=quiz-score]"),
  ),
  await text("[data-testid=quiz-score]"),
);
await shot("learn-test");
await tap("[data-testid=lesson-finish]");
check(
  "the result: passed",
  await waitFor(async () =>
    /Test passed/.test(await text("[data-testid=test-done]")),
  ),
);
check(
  "now it's done",
  await waitFor(
    async () =>
      sql(
        `select completed_at is not null from lesson_progress where user_id='${me.id}' and lesson_id='test-fundamentals'`,
      ) === "t",
  ),
);
await page.goto(`${BASE}/learn/precalc`, { waitUntil: "networkidle0" });
check(
  "and the course page shows it passed",
  /Passed 100%/.test(
    await text("[data-testid=course-test-test-fundamentals]").catch(() => ""),
  ),
);

// ------------------------------------------------------------ a physics lab, in another course
sql(
  `insert into course_purchases (user_id, course_id, amount) values ('${me.id}', 'physics1', 1300)`,
);
await page.goto(`${BASE}/learn/physics1/shm`, { waitUntil: "networkidle0" });
await tap("[data-testid=lesson-next]");
check(
  "a lesson's physics lab opens",
  await waitFor(
    () => has("[data-testid=learn-lab] [data-testid=lab-view]"),
    10000,
  ),
);
check(
  "set up as the lesson says",
  /20/.test(await text("[data-testid=lab-value-k]").catch(() => "")),
  await text("[data-testid=lab-value-k]").catch(() => ""),
);
check(
  "without the experiment picker",
  !(await has("[data-testid=learn-lab] [data-testid=lab-sim-orbit]")),
);
await sleep(500);
await shot("learn-lab");

await page.goto(`${BASE}/learn`, { waitUntil: "networkidle0" });
check(
  "the catalog shows it as yours, with progress",
  /2 of 50 done/.test(await text("[data-testid=learn-course-precalc]")),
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
