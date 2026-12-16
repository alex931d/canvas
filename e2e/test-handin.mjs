// Handing work in and keeping on working, end to end:
//  - Export: the whole board as PNG, every frame as the pages of a PDF, and
//    a mind map from its own toolbar button;
//  - Certificates: finishing a course issues one, private until shared,
//    with the name on it changeable, a share picture, and the course page
//    pointing to it;
//  - Offline: a board opened once opens again with no connection, a change
//    made offline is saved and reaches the server once back online, and a
//    page that needs the network shows what can still be opened.
// Run against a production build (`npm run build && npm start`, the
// service worker is only registered there) with the mocks (see README).
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
const { BASE, grantMembership, pickTool, signUp, sql, sleep } =
  await import("./helpers.mjs");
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
    await sleep(150);
  }
  return false;
}
const has = (cmd) => {
  try {
    execFileSync("which", [cmd], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--no-sandbox", "--hide-scrollbars"],
  defaultViewport: { width: 1400, height: 900 },
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const tap = (sel) => page.$eval(sel, (b) => b.click());
const text = (sel) => page.$eval(sel, (n) => n.textContent ?? "");

const me = await signUp(page, { name: "Ada Lovelace" });
grantMembership(me.id);

// ------------------------------------------------------------ export
const frame = (id, x, title, order) => ({
  id,
  type: "frame",
  x,
  y: 0,
  w: 640,
  h: 400,
  title,
  order,
});
const words = (id, x, y, t) => ({
  id,
  type: "text",
  x,
  y,
  text: t,
  color: "#201f24",
  fontSize: 40,
  font: "sans",
});
const box = (id, x, y, fill) => ({
  id,
  type: "rect",
  x,
  y,
  w: 200,
  h: 120,
  color: "#201f24",
  size: 3,
  fill,
});
const data = (elements) =>
  JSON.stringify({ version: 2, background: "#fbfaf7", elements }).replace(
    /'/g,
    "''",
  );
const boardId = sql(
  `insert into drawings (user_id, title, data) values ('${me.id}', 'Hand in: week 3', '${data(
    [
      frame("f2", 760, "Answers", 2),
      frame("f1", 0, "Question", 1),
      words("t1", 40, 40, "Question 1"),
      box("r1", 60, 160, "#d27a2c"),
      words("t2", 800, 40, "Answer"),
      box("r2", 820, 160, "#277c78"),
    ],
  )}') returning id`,
);
const downloads = mkdtempSync(join(tmpdir(), "export-"));
const cdp = await page.createCDPSession();
await cdp.send("Browser.setDownloadBehavior", {
  behavior: "allow",
  downloadPath: downloads,
});
/** The next file to land in the downloads folder. */
async function download(act) {
  const before = new Set(readdirSync(downloads));
  await act();
  let file = null;
  await waitFor(async () => {
    file =
      readdirSync(downloads).find(
        (f) => !before.has(f) && !f.endsWith(".crdownload"),
      ) ?? null;
    return !!file && statSync(join(downloads, file)).size > 0;
  }, 20_000);
  return file ? join(downloads, file) : null;
}

await page.goto(`${BASE}/drawings/${boardId}`, { waitUntil: "load" });
await page.waitForSelector(
  "[data-testid=tool-dock]:not([aria-disabled=true])",
  { timeout: 15_000 },
);
await page.click("button[aria-label=Export]");
await page.waitForSelector("[data-testid=menu-export]");
await tap("[data-testid=menu-export]");
await page.waitForSelector("[data-testid=export-dialog]");
check(
  "Export opens a dialog with a preview of the whole board",
  await page.$("[data-testid=export-preview]").then(Boolean),
);
check(
  "it offers the board, a frame and both frames",
  !!(await page.$("[data-testid=export-what-frame]")) &&
    /All 2 frames/.test(await text("[data-testid=export-what-frames]")),
);
if (SHOTS)
  await (
    await page.$("[role=dialog]")
  ).screenshot({ path: `${SHOTS}/export-dialog.png` });
const png = await download(() => tap("[data-testid=export-download]"));
const pngBytes = png ? readFileSync(png) : Buffer.alloc(0);
check(
  "the board downloads as a PNG named after it",
  !!png &&
    png.toLowerCase().endsWith("hand-in-week-3.png") &&
    pngBytes.subarray(1, 4).toString() === "PNG",
  png ?? "nothing",
);
const pngW = pngBytes.length > 24 ? pngBytes.readUInt32BE(16) : 0;
check(
  "sharp: twice the board's size",
  pngW > 2 * 1400 && pngW < 2 * 1500 + 200,
  `${pngW}px wide`,
);

await page.click("button[aria-label=Export]");
await page.waitForSelector("[data-testid=menu-export]");
await tap("[data-testid=menu-export]");
await page.waitForSelector("[data-testid=export-what-frames]");
await tap("[data-testid=export-what-frames]");
await waitFor(async () =>
  /2 pages/.test(await text("[data-testid=export-summary]")),
);
check(
  "every frame makes a PDF page each",
  /2 pages/.test(await text("[data-testid=export-summary]")),
  await text("[data-testid=export-summary]"),
);
check(
  "and only PDF can hold them",
  await page.$eval("[data-testid=export-format-png]", (b) => b.disabled),
);
await tap("[data-testid=export-paper-letter]");
const pdf = await download(() => tap("[data-testid=export-download]"));
check(
  "the frames download as a PDF",
  !!pdf &&
    pdf.endsWith(".pdf") &&
    readFileSync(pdf).subarray(0, 5).toString() === "%PDF-",
  pdf ?? "nothing",
);
if (pdf && has("pdfinfo")) {
  const info = execFileSync("pdfinfo", [pdf]).toString();
  check(
    "with two Letter pages, sideways for wide frames",
    /Pages:\s+2/.test(info) && /Page size:\s+792 x 612/.test(info),
    info.replace(/\n/g, " | "),
  );
  check("and the board's title", /Title:\s+Hand in: week 3/.test(info));
}
if (pdf && has("pdftoppm")) {
  execFileSync("pdftoppm", [
    "-r",
    "30",
    "-f",
    "2",
    "-l",
    "2",
    pdf,
    join(downloads, "p"),
  ]);
  const ppm = readFileSync(
    join(
      downloads,
      readdirSync(downloads).find(
        (f) => f.startsWith("p-") && f.endsWith(".ppm"),
      ),
    ),
  );
  // The answer frame's teal box: some teal pixels on page 2.
  let teal = 0;
  const head = ppm.toString("latin1", 0, 30).split(/\s+/);
  for (
    let i = ppm.length - Number(head[1]) * Number(head[2]) * 3;
    i < ppm.length;
    i += 3
  )
    if (ppm[i] < 80 && ppm[i + 1] > 100 && ppm[i + 2] > 100) teal++;
  check(
    "page 2 is the second frame in slide order (its teal box)",
    teal > 50,
    `${teal} teal pixels`,
  );
}

// A mind map: select it and export it from its toolbar.
const mapId = sql(
  `insert into drawings (user_id, title, data) values ('${me.id}', 'Cells', '${data(
    [
      {
        id: "m1",
        type: "mindmap",
        x: 0,
        y: 0,
        w: 600,
        h: 320,
        source:
          'map "Cells" do\n  node "Nucleus"\n  node "Membrane"\n  node "Mitochondria"\nend',
      },
    ],
  )}') returning id`,
);
await page.goto(`${BASE}/drawings/${mapId}`, { waitUntil: "load" });
await page.waitForSelector(
  "[data-testid=tool-dock]:not([aria-disabled=true])",
  { timeout: 15_000 },
);
await pickTool(page, "Select").catch(() => {});
const canvasBox = await page.$eval("canvas", (c) => {
  const r = c.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
await page.mouse.click(canvasBox.x, canvasBox.y);
check(
  "a selected mind map has an Export button",
  await page
    .waitForSelector("[data-testid=export-selection]", { timeout: 5000 })
    .then(Boolean, () => false),
);
await tap("[data-testid=export-selection]");
await page.waitForSelector("[data-testid=export-what-selection]");
check(
  "which exports this mind map",
  /This mind map/.test(await text("[data-testid=export-what-selection]")) &&
    (await page.$eval("[data-testid=export-what-selection]", (b) =>
      b.getAttribute("aria-checked"),
    )) === "true",
);
await tap("[data-testid=export-bg-transparent]");
const mapPng = await download(() => tap("[data-testid=export-download]"));
const mapBytes = mapPng ? readFileSync(mapPng) : Buffer.alloc(0);
check(
  "as cells-mind-map.png, with no background",
  !!mapPng &&
    mapPng.toLowerCase().endsWith("cells-mind-map.png") &&
    mapBytes[25] === 6,
  `${mapPng} colour type ${mapBytes[25]}`,
);

// ------------------------------------------------------------ certificates
const plan = JSON.parse(
  execFileSync("npx", ["tsx", "e2e/course-plan.mts", "javascript"]).toString(),
);
sql(
  `insert into course_purchases (user_id, course_id, amount) values ('${me.id}', 'javascript', 1300)`,
);
const last = "values-test";
const rows = plan
  .filter((l) => l.id !== last)
  .map((l) => {
    const answers = Object.fromEntries(
      Array.from({ length: l.questions }, (_, i) => [`${l.quizAt}.${i}`, true]),
    );
    return `('${me.id}', 'javascript', '${l.id}', ${l.steps - 1}, '${JSON.stringify(answers)}', now())`;
  });
sql(
  `insert into lesson_progress (user_id, course_id, lesson_id, step, answers, completed_at) values ${rows.join(", ")}`,
);
await page.goto(`${BASE}/learn/javascript`, { waitUntil: "networkidle0" });
check(
  "one lesson left: no certificate yet",
  !(await page.$("[data-testid=course-certificate]")),
);

await page.goto(`${BASE}/learn/javascript/${last}`, {
  waitUntil: "networkidle0",
});
await tap("[data-testid=lesson-next]");
await page.waitForSelector("[data-testid=quiz]");
const setCode = async (sel, code) => {
  await page.click(`${sel} .cm-content`);
  await page.keyboard.down("Control");
  await page.keyboard.press("a");
  await page.keyboard.up("Control");
  await page.keyboard.press("Backspace");
  await page.keyboard.sendCharacter(code);
};
await page.type("[data-testid=quiz-0-input]", "8");
await page.type("[data-testid=quiz-1-input]", "1");
for (let i = 2; i < 8; i++) await tap(`[data-testid=quiz-${i}-choice-0]`);
await setCode(
  "[data-testid=quiz-8-code]",
  "const n = 7;\nconst message = `${n} squared is ${n * n}`;",
);
await setCode(
  "[data-testid=quiz-9-code]",
  'const day = "Sun";\nconst isWeekend = day === "Sat" || day === "Sun";',
);
await tap("[data-testid=quiz-check]");
await page.waitForSelector("[data-testid=quiz-score]", { timeout: 15_000 });
await page.waitForSelector("[data-testid=lesson-finish]:not([disabled])");
await tap("[data-testid=lesson-finish]");
check(
  "passing the last test says the course is finished, with the certificate",
  await page
    .waitForSelector("[data-testid=course-certificate-link]", {
      timeout: 15_000,
    })
    .then(Boolean, () => false),
);
const certPath = await page
  .$eval("[data-testid=course-certificate-link]", (a) => a.getAttribute("href"))
  .catch(() => "");
const certId = certPath.split("/").pop();
check(
  "one certificate, in the database",
  sql(
    `select count(*) from course_certificates where user_id='${me.id}' and course_id='javascript'`,
  ) === "1",
);

await page.goto(`${BASE}${certPath}`, { waitUntil: "networkidle0" });
check(
  "it names them and the course",
  (await text("[data-testid=certificate-name]")) === "Ada Lovelace" &&
    /Computer science with JavaScript/.test(
      await text("[data-testid=certificate-course]"),
    ),
);
check(
  "with every chapter test's score",
  (await page.$$eval("[data-testid=certificate-tests] li", (l) => l.length)) ===
    9,
);
check(
  "and starts private",
  /Only you can see this/.test(
    await text("[data-testid=certificate-share-state]"),
  ),
);
if (SHOTS)
  await page.screenshot({ path: `${SHOTS}/certificate.png`, fullPage: true });

const stranger = await browser.createBrowserContext();
const away = await stranger.newPage();
/** What someone else gets at the link: 200 with the certificate, or "not found" (streamed pages can't change their status, so it's the page that says so). */
const look = async () => {
  await away.goto(`${BASE}${certPath}`, { waitUntil: "networkidle0" });
  return (await away.$("[data-testid=certificate]")) ? 200 : 404;
};
check("someone else can't see it while it's private", (await look()) === 404);

await page
  .click(
    "[data-testid=certificate-share] , [data-testid=certificate-share] button",
  )
  .catch(() => tap("[data-testid=certificate-share]"));
await waitFor(async () =>
  /Anyone with the link/.test(
    await text("[data-testid=certificate-share-state]"),
  ),
);
check(
  "sharing it shows the link to copy",
  /Anyone with the link/.test(
    await text("[data-testid=certificate-share-state]"),
  ) &&
    (
      await page.$eval("[data-testid=certificate-url]", (i) => i.value)
    ).endsWith(certPath),
);
check(
  "now anyone with the link can see it",
  (await look()) === 200 &&
    (await away.$eval(
      "[data-testid=certificate-name]",
      (n) => n.textContent,
    )) === "Ada Lovelace",
);
check(
  "without the owner's controls",
  !(await away.$("[data-testid=certificate-controls]")),
);
check(
  "and with a way to take the course",
  (await away.$eval("[data-testid=certificate-course-link]", (a) =>
    a.getAttribute("href"),
  )) === "/courses/javascript",
);
const og = await away
  .$eval('meta[property="og:image"]', (m) => m.content)
  .catch(() => null);
const ogRes = og ? await fetch(og.replace(/^https?:\/\/[^/]+/, BASE)) : null;
check(
  "its share picture is an image",
  !!ogRes &&
    ogRes.status === 200 &&
    /image\/png/.test(ogRes.headers.get("content-type") ?? ""),
  og ?? "no og:image",
);
check(
  "and search engines are asked to leave it out",
  /noindex/.test(
    (await away
      .$eval('meta[name="robots"]', (m) => m.content)
      .catch(() => "")) ?? "",
  ),
);

await page.$eval("[data-testid=certificate-name-input]", (i) => (i.value = ""));
await page.click("[data-testid=certificate-name-input]", { clickCount: 3 });
await page.keyboard.type("Augusta Ada King");
await tap("[data-testid=certificate-name-save]");
await waitFor(
  async () =>
    (await text("[data-testid=certificate-name]")) === "Augusta Ada King",
);
check(
  "the name on it can be changed",
  (await text("[data-testid=certificate-name]")) === "Augusta Ada King",
);

await page.goto(`${BASE}/learn/javascript`, { waitUntil: "networkidle0" });
check(
  "the course page links to it",
  (await page
    .$eval("[data-testid=course-certificate]", (a) => a.getAttribute("href"))
    .catch(() => "")) === certPath,
);

await page.goto(`${BASE}${certPath}`, { waitUntil: "networkidle0" });
await tap("[data-testid=certificate-share]");
await waitFor(async () =>
  /Only you can see this/.test(
    await text("[data-testid=certificate-share-state]"),
  ),
);
check("stopping sharing hides it again", (await look()) === 404);
const res = await page.evaluate(
  async (id) =>
    (
      await fetch(`/api/learn/certificates/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      })
    ).status,
  certId,
);
check(
  "an empty change is refused politely",
  res === 404 || res === 400,
  String(res),
);
await stranger.close();

// ------------------------------------------------------------ offline
const offlineId = sql(
  `insert into drawings (user_id, title, data) values ('${me.id}', 'Train notes', '${data([words("w1", 0, 0, "Before the tunnel")])}') returning id`,
);
await page.goto(`${BASE}/drawings/${offlineId}`, { waitUntil: "load" });
check(
  "the service worker takes over",
  await page
    .evaluate(() => navigator.serviceWorker.ready.then(() => true))
    .catch(() => false),
);
// The first visit wasn't through it; this one is, and keeps the page.
await page.reload({ waitUntil: "load" });
await page.waitForSelector(
  "[data-testid=tool-dock]:not([aria-disabled=true])",
  { timeout: 15_000 },
);
check(
  "the board is kept on this device",
  await waitFor(() =>
    page.evaluate(
      (p) =>
        caches
          .match(location.origin + p, { cacheName: "canvas-pages-v1" })
          .then(Boolean),
      `/drawings/${offlineId}`,
    ),
  ),
);

// No connection, for the page and for the service worker alike.
// Every service worker of this browser context (not the stranger's, closed now).
await page.browserContext().waitForTarget((t) => t.type() === "service_worker");
const workers = await Promise.all(
  page
    .browserContext()
    .targets()
    .filter((t) => t.type() === "service_worker")
    .map((t) => t.createCDPSession()),
);
const network = async (online) => {
  for (const w of workers) {
    await w.send("Network.enable");
    await w.send(
      "Network.emulateNetworkConditions",
      online
        ? {
            offline: false,
            latency: 0,
            downloadThroughput: -1,
            uploadThroughput: -1,
          }
        : {
            offline: true,
            latency: 0,
            downloadThroughput: 0,
            uploadThroughput: 0,
          },
    );
  }
  await page.setOfflineMode(!online);
};
await network(false);

await page.reload({ waitUntil: "domcontentloaded" });
check(
  "with no connection the board still opens",
  await page
    .waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", {
      timeout: 20_000,
    })
    .then(Boolean, () => false),
);
check(
  "and says it's offline, calmly",
  await page
    .waitForSelector("[data-testid=editor-offline]", { timeout: 20_000 })
    .then(Boolean, () => false),
  JSON.stringify(
    await page.evaluate(async () => ({
      statuses: [...document.querySelectorAll("[role=status]")].map(
        (x) => x.innerText,
      ),
      onLine: navigator.onLine,
      get: await fetch("/api/learn/progress").then(
        (r) => r.status,
        (e) => e.message,
      ),
      storage: document.querySelector("[data-testid=storage-status]")
        ?.innerText,
      controlled: !!navigator.serviceWorker.controller,
    })),
  ),
);
if (SHOTS) await page.screenshot({ path: `${SHOTS}/offline-board.png` });

// Draw a line with no connection.
await pickTool(page, "Pen");
const area = await page.$eval("[data-testid=tool-dock]", () => {
  const c = [...document.querySelectorAll("canvas")].sort(
    (a, b) => b.width * b.height - a.width * a.height,
  )[0];
  const r = c.getBoundingClientRect();
  return { x: r.left + r.width * 0.4, y: r.top + r.height * 0.6 };
});
await page.mouse.move(area.x, area.y);
await page.mouse.down();
for (let i = 1; i <= 10; i++)
  await page.mouse.move(area.x + i * 18, area.y + Math.sin(i) * 20);
await page.mouse.up();
await sleep(1500);
const countOnServer = () =>
  Number(
    sql(
      `select jsonb_array_length(data->'elements') from drawings where id='${offlineId}'`,
    ),
  );
check(
  "the line is kept on this device, not yet on the server",
  countOnServer() === 1,
);
const pending = await page.evaluate(async (uid) => {
  const db = await new Promise((r) => {
    const q = indexedDB.open(`canvas-local:${uid}`);
    q.onsuccess = () => r(q.result);
    q.onerror = () => r(null);
  });
  if (!db || !db.objectStoreNames.contains("outbox")) return -1;
  return new Promise((r) => {
    const q = db.transaction("outbox").objectStore("outbox").count();
    q.onsuccess = () => r(q.result);
  });
}, me.id);
check("the change waits in this device's outbox", pending > 0, String(pending));

await page
  .goto(`${BASE}/learn`, { waitUntil: "domcontentloaded" })
  .catch(() => {});
check(
  "a page that needs the network shows the offline page",
  await page
    .waitForSelector("[data-testid=offline-page]", { timeout: 10_000 })
    .then(Boolean, () => false),
);
check(
  "which lists the boards this device can open",
  await waitFor(
    async () => /Train notes/.test(await text("[data-testid=offline-boards]")),
    5000,
  ),
  await text("[data-testid=offline-page]").catch(() => ""),
);
if (SHOTS) await page.screenshot({ path: `${SHOTS}/offline-page.png` });

// Back online: the line reaches the server.
await network(true);
await page.goto(`${BASE}/drawings/${offlineId}`, { waitUntil: "load" });
check(
  "back online, the offline change syncs",
  await waitFor(async () => countOnServer() === 2, 20_000),
  String(countOnServer()),
);

// Signing out forgets the saved boards.
await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
await page.click("button[aria-label^='Account:']");
await page.waitForSelector("[role=menuitem]");
await Promise.all([
  page.waitForNavigation({ waitUntil: "networkidle0" }).catch(() => {}),
  page.click("xpath/.//div[@role='menuitem'][contains(., 'Sign out')]"),
]);
await sleep(500);
check(
  "signing out forgets the boards kept for offline",
  !(await page.evaluate(
    (p) => caches.match(location.origin + p).then(Boolean),
    `/drawings/${offlineId}`,
  )) &&
    !(await page.evaluate(() => localStorage.getItem("canvas-offline-boards"))),
);

check("no page errors", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} FAILED` : "\nall passed");
process.exit(failures ? 1 : 0);
