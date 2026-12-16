// The weekly "here's what you studied" email, end to end: last week's
// studying (put in the database, dated last week) comes back as one email
// with the days and streak, cards, tests, boards, course progress and a
// certificate; someone who didn't study gets none; nobody gets it twice; and
// it can be turned off in Settings, from its link (asking first) and with a
// mail app's one-click Unsubscribe.
// Run against `npm start` with WEEKLY_EMAIL_SECONDS=3 and
// WEEKLY_EMAIL_WINDOW_HOURS=168, APP_URL (the links need it) and SMTP_URL
// at e2e/mock-mail.mjs.
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
const { signUp, sql, sleep, inbox, waitForEmail, BASE } =
  await import("./helpers.mjs");
const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";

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
    if (await fn()) return true;
    await sleep(150);
  }
  return false;
}

/** The send time the server sums up to: the latest Sunday 17:00 UTC (src/lib/digest/weekly.ts). */
function weekEnd(now = new Date()) {
  const d = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 17),
  );
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  if (d > now) d.setUTCDate(d.getUTCDate() - 7);
  return d;
}
const end = weekEnd();
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const at = (msBeforeEnd) => new Date(end.getTime() - msBeforeEnd).toISOString();
// Sunday, Saturday and Friday in a row (a streak of 3), and Tuesday on its own.
const SUN = at(HOUR);
const SAT = at(DAY + HOUR);
const FRI = at(2 * DAY + HOUR);
const TUE = at(5 * DAY + HOUR);

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--no-sandbox"],
  defaultViewport: { width: 1280, height: 900 },
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));

// Someone who studied last week…
const mei = await signUp(page, { name: "Mei Tanaka" });
// …and someone who didn't (made with SQL: only the sign-up matters).
const other = await browser.createBrowserContext();
const quiet = await signUp(await other.newPage(), { name: "Quiet Quinn" });
await other.close();
const tenDaysAgo = at(10 * DAY);
sql(
  `update users set created_at = '${tenDaysAgo}' where id in ('${mei.id}', '${quiet.id}')`,
);
sql(`delete from drawings where user_id in ('${mei.id}', '${quiet.id}')`);

sql(`
  insert into drawings (user_id, title, data, updated_at) values ('${mei.id}', 'Trig identities', '{"elements":[]}', '${TUE}');
  insert into flashcards (user_id, front, back, last_reviewed_at, reviews) values
    ('${mei.id}', 'sin²x + cos²x', '1', '${SAT}', 1),
    ('${mei.id}', 'tan x', 'sin x / cos x', '${FRI}', 1),
    ('${mei.id}', 'not this week', '-', '${at(9 * DAY)}', 1);
  insert into ai_tests (user_id, title, settings, questions, progress, created_at, finished_at) values
    ('${mei.id}', 'Limits quiz', '{}', '[]', '{}', '${SUN}', '${SUN}');
  insert into lesson_progress (user_id, course_id, lesson_id, step, completed_at, updated_at) values
    ('${mei.id}', 'precalc', 'weekly-a', 3, '${FRI}', '${FRI}'),
    ('${mei.id}', 'precalc', 'weekly-b', 3, '${SAT}', '${SAT}'),
    ('${mei.id}', 'precalc', 'weekly-old', 3, '${at(20 * DAY)}', '${at(20 * DAY)}');
  insert into course_certificates (id, user_id, course_id, name, issued_at) values
    ('wk${Date.now().toString(36)}', '${mei.id}', 'calc1', 'Mei Tanaka', '${SAT}');
`);
// Both are due for last week's summary.
sql(`delete from weekly_emails where user_id in ('${mei.id}', '${quiet.id}')`);

// ------------------------------------------------------------ the email
const mail = await waitForEmail(mei.email, /your week/i, {
  timeout: 90_000,
}).catch(() => null);
check("the weekly summary arrives", !!mail);
if (!mail) {
  await browser.close();
  console.log("\nweekly: no email, stopping");
  process.exit(1);
}
check(
  "its subject leads with the streak",
  mail.subject === "3 days in a row: your week on Studiables",
  mail.subject,
);
const t = mail.text;
check(
  "it counts last week only",
  /: 2 flashcards, 2 lessons, 1 test and 1 board\./.test(t),
  t.split("\n")[2],
);
check(
  "the days studied",
  /Days studied: Tue, Fri, Sat, Sun/.test(t),
  t.match(/Days studied:.*/)?.[0],
);
check("the streak", /studied 3 days in a row/.test(t));
check("the tests by name", /Tests: Limits quiz/.test(t));
check("the boards by name", /Boards you worked on: Trig identities/.test(t));
const course = t.match(
  /- Pre-calculus: (\d+) of (\d+) lessons done \((\d+) this week\)\. (\S+)/,
);
check(
  "each course's progress, with this week's lessons",
  !!course && course[1] === "3" && Number(course[2]) > 10 && course[3] === "2",
  course?.[0],
);
check(
  "linking to the course",
  course?.[4] === `${BASE}/learn/precalc`,
  course?.[4],
);
check(
  "and the certificate earned",
  /You finished Calculus I\. Your certificate: http:\/\/localhost:3000\/certificates\/wk/.test(
    t,
  ),
  t.match(/You finished.*/)?.[0],
);
check(
  "the HTML has the week strip",
  (mail.html.match(/title="(Tuesday|Friday|Saturday|Sunday): studied"/g) ?? [])
    .length === 4,
);
check("and a progress bar", /width="\d+%"/.test(mail.html));
const unsubscribeHeader = (mail.listUnsubscribe ?? "").replace(/^<|>$/g, "");
check(
  "a mail app's Unsubscribe works in one click (List-Unsubscribe)",
  /\/api\/unsubscribe\/[A-Za-z0-9_-]{20,}$/.test(unsubscribeHeader),
  mail.listUnsubscribe,
);
check(
  "…with the one-click header",
  mail.listUnsubscribePost === "List-Unsubscribe=One-Click",
);
const pageLink = t.match(/Turn it off: (\S+)/)?.[1] ?? "";
check(
  "and the email links to a page that turns it off",
  /\/unsubscribe\/[A-Za-z0-9_-]{20,}$/.test(pageLink),
  pageLink,
);
check(
  "no email address in its links",
  !pageLink.includes("@") && !unsubscribeHeader.includes("@"),
);

await sleep(7000); // two more passes
check(
  "it's sent once a week, not every pass",
  (await inbox(mei.email)).filter((m) => /your week/i.test(m.subject))
    .length === 1,
);
check(
  "nobody gets an empty one",
  (await inbox(quiet.email)).filter((m) => /your week/i.test(m.subject))
    .length === 0,
);
check(
  "(their week is marked done)",
  sql(
    `select last_week is not null from weekly_emails where user_id = '${quiet.id}'`,
  ) === "t",
);

// ------------------------------------------------------------ turning it off
const off = () =>
  sql(`select off from weekly_emails where user_id = '${mei.id}'`);
await page.goto(`${BASE}/settings#emails`, { waitUntil: "networkidle0" });
const sw = await page.waitForSelector("[data-testid=weekly-email]", {
  timeout: 10_000,
});
check(
  "Settings shows it on",
  (
    await sw.evaluate(
      (e) => e.getAttribute("aria-checked") ?? e.getAttribute("data-state"),
    )
  ).match(/true|checked/) !== null,
);
await sw.click();
check("switching it off in Settings", await waitFor(async () => off() === "t"));
await sw.click();
check("…and on again", await waitFor(async () => off() === "f"));

// The link in the email asks first: opening it changes nothing.
const visitor = await (await browser.createBrowserContext()).newPage(); // not signed in
await visitor.goto(pageLink, { waitUntil: "networkidle0" });
check(
  "the email's link opens a page that asks",
  !!(await visitor.$("[data-testid=unsubscribe-ask]")),
);
check("opening it changes nothing", off() === "f");
check(
  "it doesn't show the whole address",
  !(await visitor.content()).includes(mei.email),
);
await visitor.click("[data-testid=unsubscribe-confirm]");
await visitor
  .waitForSelector("[data-testid=unsubscribe-done]", { timeout: 8000 })
  .catch(() => null);
check("“Stop the weekly email” turns it off, no sign-in needed", off() === "t");
await visitor.click("[data-testid=unsubscribe-undo]");
await visitor
  .waitForSelector("[data-testid=unsubscribe-ask]", { timeout: 8000 })
  .catch(() => null);
check("“Turn it back on” does", off() === "f");
await visitor.goto(`${BASE}/unsubscribe/not-a-real-token-at-all-123`, {
  waitUntil: "networkidle0",
});
check(
  "a broken link says so",
  !!(await visitor.$("[data-testid=unsubscribe-invalid]")),
);

// One click from a mail app: a POST from another server, no Origin, no cookie.
const oneClick = await fetch(
  unsubscribeHeader || `${BASE}/api/unsubscribe/missing-header-xxxxxxxxxxxx`,
  {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: "List-Unsubscribe=One-Click",
  },
);
check(
  "one-click unsubscribe (a POST from the mail provider)",
  oneClick.status === 200 && off() === "t",
  String(oneClick.status),
);
const bad = await fetch(`${BASE}/api/unsubscribe/not-a-real-token-at-all-123`, {
  method: "POST",
});
check("a made-up token does nothing", bad.status === 404);
const get = await fetch(
  unsubscribeHeader || `${BASE}/api/unsubscribe/missing-header-xxxxxxxxxxxx`,
  { redirect: "manual" },
);
check(
  "opening the header's link in a browser goes to the page",
  get.status === 303 &&
    /\/unsubscribe\//.test(get.headers.get("location") ?? ""),
);

// Off means off, even for a week not yet sent.
sql(`update weekly_emails set last_week = null where user_id = '${mei.id}'`);
await sleep(7000);
check(
  "once off, no more weekly emails",
  (await inbox(mei.email)).filter((m) => /your week/i.test(m.subject))
    .length === 1,
);

check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(`\nweekly: ${failures ? `${failures} failed` : "all passed"}`);
process.exit(failures ? 1 : 0);
