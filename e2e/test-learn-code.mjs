// Learn with code, end to end: the JavaScript course's code steps (run an
// example, change it and run it again, start it again, open it on a canvas)
// and program questions checked by running their tests, in practice, in a
// quiz and in a chapter test.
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
  args: ["--no-sandbox", "--hide-scrollbars"],
  defaultViewport: { width: 1360, height: 900 },
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const shot = async (name) =>
  SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });
const text = (sel) => page.$eval(sel, (n) => n.textContent ?? "");
const has = (sel) => page.$(sel).then(Boolean);
const tap = (sel) => page.$eval(sel, (b) => b.click());
/** Replace what a code editor holds, the way a person would: select all, then type. */
async function setCode(sel, code) {
  await page.click(`${sel} .cm-content`);
  await page.keyboard.down("Control");
  await page.keyboard.press("a");
  await page.keyboard.up("Control");
  await page.keyboard.press("Backspace");
  await page.keyboard.sendCharacter(code);
}
const editorText = (sel) =>
  page.$eval(`${sel} .cm-content`, (n) => n.innerText);

const me = await signUp(page, { name: "Code Learner" });
sql(
  `insert into course_purchases (user_id, course_id, amount) values ('${me.id}', 'javascript', 1300)`,
);

// ------------------------------------------------------------ the course
await page.goto(`${BASE}/learn`, { waitUntil: "networkidle0" });
check(
  "the JavaScript course is listed",
  (await page.content()).includes("Computer science with JavaScript"),
);
await page.goto(`${BASE}/learn/javascript`, { waitUntil: "networkidle0" });
const coursePage = await page.$eval("main", (n) => n.innerText);
check(
  "its page shows the chapters and credits the book it follows",
  /Values, types and operators/.test(coursePage) &&
    /Asynchronous programming/.test(coursePage) &&
    /Eloquent JavaScript/.test(coursePage),
);

// ------------------------------------------------------------ a code step
await page.goto(`${BASE}/learn/javascript/numbers-and-strings`, {
  waitUntil: "networkidle0",
});
for (let i = 0; i < 3; i++) await tap("[data-testid=lesson-next]");
check(
  "the fourth step is a code module",
  await page
    .waitForSelector("[data-testid=learn-code-editor] .cm-content", {
      timeout: 10_000,
    })
    .then(Boolean, () => false),
);
check(
  "its label says Code",
  /Code/.test(await text("[data-testid=lesson-step-title]").catch(() => "")) ||
    /Code/.test(
      await page.$eval("[data-testid=lesson-player]", (n) => n.innerText),
    ),
);
check(
  "before running, the output says what to do",
  /Run it to see/.test(await text("[data-testid=learn-code-output] pre")),
);
await tap("[data-testid=learn-code-run]");
await waitFor(async () =>
  /seconds in a day: 86400/.test(
    await text("[data-testid=learn-code-output] pre"),
  ),
);
const out1 = await text("[data-testid=learn-code-output] pre");
check(
  "running it shows what it logs",
  /^7\n9\n2\n0\.30000000000000004\nconcat\nseconds in a day: 86400\n5$/.test(
    out1,
  ),
  JSON.stringify(out1),
);
await shot("code-step");

await setCode(
  "[data-testid=learn-code-editor]",
  'console.log(`seconds in a week: ${7 * 24 * 60 * 60}`, [NaN, "x"], new Map([["a", 1]]));',
);
await tap("[data-testid=learn-code-run]");
await waitFor(async () =>
  /week/.test(await text("[data-testid=learn-code-output] pre")),
);
const out2 = await text("[data-testid=learn-code-output] pre");
check(
  "changing it and running again shows the new output",
  out2.includes("seconds in a week: 604800"),
  out2,
);
check(
  "values print like a console (NaN stays NaN, Maps show entries)",
  out2.includes('[NaN, "x"] Map(1) {"a" => 1}'),
  out2,
);

await setCode("[data-testid=learn-code-editor]", "console.log(nope);");
await tap("[data-testid=learn-code-run]");
await waitFor(async () =>
  /nope/.test(await text("[data-testid=learn-code-output] pre")),
);
check(
  "an error is shown, not thrown",
  /ReferenceError/.test(await text("[data-testid=learn-code-output] pre")),
);

await setCode("[data-testid=learn-code-editor]", "while (true) {}");
await tap("[data-testid=learn-code-run]");
check(
  "an endless loop is stopped",
  await waitFor(
    async () =>
      /took too long|stopped|time/i.test(
        await text("[data-testid=learn-code-output] pre"),
      ),
    12_000,
  ),
  await text("[data-testid=learn-code-output] pre"),
);

await tap("[data-testid=learn-code-reset]");
await waitFor(async () =>
  (await editorText("[data-testid=learn-code-editor]")).includes(
    "console.log(1 + 2 * 3);",
  ),
);
check(
  "Start again puts the example back and clears the output",
  (await editorText("[data-testid=learn-code-editor]")).includes(
    "console.log(1 + 2 * 3);",
  ) && /Run it to see/.test(await text("[data-testid=learn-code-output] pre")),
);

// Open it on a canvas: a new board in this browser with the code as a block.
await setCode(
  "[data-testid=learn-code-editor]",
  'console.log("from the lesson");',
);
const opened = browser
  .waitForTarget((t) => t.url().includes("/local/"), { timeout: 10_000 })
  .catch(() => null);
await tap("[data-testid=learn-code-canvas]");
const target = await opened;
check("Open on a canvas opens a new board", !!target, target?.url());
if (target) {
  const board = await target.page();
  await board.waitForNetworkIdle({ timeout: 10_000 }).catch(() => {});
  const stored = await board
    .evaluate(
      () =>
        new Promise((resolve) => {
          const id = location.pathname.split("/").pop();
          const req = indexedDB.open("canvas-browser");
          req.onerror = () => resolve(null);
          req.onsuccess = () => {
            const db = req.result;
            const names = [...db.objectStoreNames];
            const tx = db.transaction(names, "readonly");
            const found = [];
            let left = names.length;
            for (const n of names) {
              const all = tx.objectStore(n).getAll();
              all.onsuccess = () => {
                found.push(...all.result);
                if (--left === 0)
                  resolve(
                    JSON.stringify(
                      found.filter((x) => JSON.stringify(x).includes(id)),
                    ),
                  );
              };
            }
          };
        }),
    )
    .catch(() => null);
  check(
    "with the edited code in a JavaScript code block",
    !!stored &&
      stored.includes('console.log(\\"from the lesson\\")') &&
      stored.includes('"type":"code"') &&
      stored.includes('"lang":"javascript"'),
    stored?.slice(0, 200) ?? "no local store found",
  );
  if (SHOTS) await board.screenshot({ path: `${SHOTS}/code-on-canvas.png` });
  await board.close();
}

// ------------------------------------------------------------ a program in practice
await tap("[data-testid=lesson-next]");
await page.waitForSelector("[data-testid=q-4-2-code] .cm-content");
check(
  "a program question starts from its starter code",
  (await editorText("[data-testid=q-4-2-code]")).includes("const minutes = 0;"),
);
check(
  "and its button runs the tests",
  /Run the tests/.test(await text("[data-testid=q-4-2-check]")),
);
await tap("[data-testid=q-4-2-check]");
await page.waitForSelector("[data-testid=q-4-2-tests]", { timeout: 10_000 });
check(
  "the starter fails a test, and says which",
  /1 of 2 tests pass/.test(await text("[data-testid=q-4-2-tests]")) &&
    /minutes is 10080/.test(await text("[data-testid=q-4-2-tests]")),
);
await setCode("[data-testid=q-4-2-code]", "const minutes = 7 * 24 * 60;");
await tap("[data-testid=q-4-2-check]");
await waitFor(async () =>
  /2 of 2 tests pass/.test(await text("[data-testid=q-4-2-tests]")),
);
check(
  "a right program passes every test",
  /2 of 2 tests pass/.test(await text("[data-testid=q-4-2-tests]")),
);
check(
  "and is marked right",
  (await has("[data-testid=q-4-2-verdict]")) &&
    /right|correct|✓|yes/i.test(await text("[data-testid=q-4-2-verdict]")),
  await text("[data-testid=q-4-2-verdict]").catch(() => ""),
);
await setCode("[data-testid=q-4-2-code]", "const minutes = ;");
await tap("[data-testid=q-4-2-check]");
await waitFor(async () =>
  /SyntaxError/.test(await text("[data-testid=q-4-2-tests]")),
);
check(
  "a program that doesn't parse shows the error",
  /SyntaxError/.test(await text("[data-testid=q-4-2-tests]")),
);
await shot("program-practice");

// ------------------------------------------------------------ the quiz, with a program in it
await tap("[data-testid=lesson-next]");
await page.waitForSelector("[data-testid=quiz]");
await page.type("[data-testid=quiz-0-input]", "13");
await page.type("[data-testid=quiz-1-input]", "15");
await tap("[data-testid=quiz-2-choice-0]");
await tap("[data-testid=quiz-3-choice-0]");
await tap("[data-testid=quiz-check]");
await page.waitForSelector("[data-testid=quiz-score]", { timeout: 10_000 });
check(
  "an unchanged program counts as wrong in the quiz",
  /4 of 5|4\/5|80/.test(await text("[data-testid=quiz-score]")),
  await text("[data-testid=quiz-score]"),
);
check(
  "with its test results shown",
  /1 of 2 tests pass/.test(
    await text("[data-testid=quiz-4-tests]").catch(() => ""),
  ),
);
await tap("[data-testid=quiz-retry]");
await page.waitForSelector("[data-testid=quiz-4-code] .cm-content");
check(
  "trying again starts the program over",
  (await editorText("[data-testid=quiz-4-code]")).includes('const label = "";'),
);
await page.type("[data-testid=quiz-0-input]", "13");
await page.type("[data-testid=quiz-1-input]", "15");
await tap("[data-testid=quiz-2-choice-0]");
await tap("[data-testid=quiz-3-choice-0]");
await setCode("[data-testid=quiz-4-code]", "const label = `Total: ${6 * 7}`;");
await tap("[data-testid=quiz-check]");
await waitFor(async () =>
  /5 of 5|5\/5|100/.test(await text("[data-testid=quiz-score]")),
);
check(
  "all right, the program included",
  /5 of 5|5\/5|100/.test(await text("[data-testid=quiz-score]")),
  await text("[data-testid=quiz-score]"),
);
await shot("quiz-done");

// ------------------------------------------------------------ a chapter test with async programs
await page.goto(`${BASE}/learn/javascript/async-test`, {
  waitUntil: "networkidle0",
});
await tap("[data-testid=lesson-next]");
await page.waitForSelector("[data-testid=quiz]");
for (let i = 0; i < 8; i++) {
  if (i === 3) await page.type("[data-testid=quiz-3-input]", "16");
  else await tap(`[data-testid=quiz-${i}-choice-0]`);
}
await setCode(
  "[data-testid=quiz-8-code]",
  "async function loadAll(ids, load) { return Promise.all(ids.map((id) => load(id))); }",
);
await setCode(
  "[data-testid=quiz-9-code]",
  "function firstToFinish(tasks) { return Promise.any(tasks.map((t) => t())); }",
);
await tap("[data-testid=quiz-check]");
check(
  "the chapter test runs async tests and passes",
  await waitFor(
    async () =>
      (await has("[data-testid=test-done]")) ||
      /10 of 10|100/.test(await text("[data-testid=quiz-score]")),
    15_000,
  ),
);
const done = await page.$eval("main", (n) => n.innerText);
check("with a full score", /10 of 10|100%/.test(done), done.slice(0, 300));
await waitFor(
  async () =>
    sql(
      `select count(*) from lesson_progress where user_id='${me.id}' and course_id='javascript'`,
    ) !== "0",
  5000,
).catch(() => {});
await shot("test-done");

check("no page errors", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} FAILED` : "\nall passed");
process.exit(failures ? 1 : 0);
