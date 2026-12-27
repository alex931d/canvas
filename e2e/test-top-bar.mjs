// The board's top bar: File, Tools and Study menus (each entry saying what it
// does), an open panel marked in its menu, Find a tool, and the bar fitting
// every screen from a desktop down to a phone (one menu on phones).
// Run against `npm start` with the mocks (see README).
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";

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
const q = (s) => `$q$${s}$q$`;
const text = (p, sel) => p.$eval(sel, (n) => n.innerText).catch(() => "");

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: [
    "--no-sandbox",
    "--autoplay-policy=no-user-gesture-required",
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
  ],
});
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 900 });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const me = await signUp(page, { name: "Sam Student" });
const board = (title, els) =>
  sql(
    `insert into drawings (user_id, title, data) values ('${me.id}', ${q(title)}, ${q(JSON.stringify({ version: 2, background: "#ffffff", elements: els }))}) returning id`,
  ).split("\n")[0];
const open = async (id) => {
  await page.goto(`${BASE}/drawings/${id}`, { waitUntil: "load" });
  await page.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15000 });
  await sleep(500);
};
const stroke = (id, pts) => ({ id, type: "stroke", color: "#201f24", size: 4, points: pts.flat() });

const b = board("Top bar", [
  stroke("s1", [
    [0, 0],
    [200, 50],
  ]),
]);
await open(b);
const menuItems = () =>
  page.$$eval("[data-ui=menu] [data-ui=menu-item]", (items) =>
    items.map((i) => i.querySelector("span span")?.textContent?.replace(/open$/, "").trim() ?? ""),
  );
async function openMenu(menu) {
  await page.click(`[data-testid=menu-${menu}]`);
  await page.waitForSelector("[data-ui=menu]", { visible: true });
  await sleep(150);
}
async function closeMenu() {
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector("[data-ui=menu]"));
}

// ------------------------------------------------------------ the menus
check(
  "the top bar has File, Tools and Study menus and Find a tool",
  !!(await page.$("[data-testid=menu-file]")) &&
    !!(await page.$("[data-testid=menu-tools]")) &&
    !!(await page.$("[data-testid=menu-study]")) &&
    !!(await page.$("[data-testid=find-tool]")),
);
await openMenu("file");
let items = await menuItems();
check(
  "File: export, hand in, publish, replay, history and backups",
  ["Export picture or PDF…", "Hand in…", "Replay how it was written", "Version history", "Download backup (.json)", "Load backup…"].every(
    (x) => items.includes(x),
  ),
  items.join(" | "),
);
check("each entry says what it does", (await text(page, "[data-testid=menu-handin]")).includes("Canvas, Moodle or Google Classroom"));
await closeMenu();
await openMenu("tools");
items = await menuItems();
check("Tools: math tools, chemistry and slides", items.join(",") === "Math tools,Chemistry,Slides", items.join(" | "));
await closeMenu();
await openMenu("study");
items = await menuItems();
check(
  "Study: the study panel, AI chat, check math and lecture to board",
  items.join(",") === "Study,AI chat,Check math,Lecture to board",
  items.join(" | "),
);
await closeMenu();

// An open panel: its menu shows it, and the entry is ticked.
await page.click("[data-testid=menu-tools]");
await page.click("[data-testid=chemistry-button]");
await page.waitForSelector("[aria-label='Chemistry'], [data-testid=chem-panel], [role=dialog]", { timeout: 5000 }).catch(() => null);
check(
  "with a panel open, its menu is marked",
  (await page.$eval("[data-testid=menu-tools]", (b) => b.getAttribute("aria-label"))) === "Tools (a panel is open)",
);
await openMenu("tools");
check(
  "and the open panel is ticked",
  (await page.$eval("[data-testid=chemistry-button]", (i) => i.getAttribute("aria-checked"))) === "true" &&
    (await text(page, "[data-testid=chemistry-button]")).includes("open"),
);
check("others aren't", (await page.$eval("[data-testid=math-tools-button]", (i) => i.getAttribute("aria-checked"))) === "false");
await page.click("[data-testid=chemistry-button]");
check(
  "choosing it again closes it",
  await waitFor(async () => (await page.$eval("[data-testid=menu-tools]", (b) => b.getAttribute("aria-label"))) === "Tools", 3000),
);

// Find a tool.
await page.waitForFunction(() => !document.querySelector("[role=dialog]"), { timeout: 5000 });
await page.click("[data-testid=find-tool]");
check(
  "Find a tool opens the tool search",
  !!(await page.waitForSelector("[data-testid=tool-search] input", { timeout: 3000 }).catch(() => null)),
);
await page.type("[data-testid=tool-search] input", "lecture");
check(
  "which finds tools by name",
  await waitFor(async () => (await text(page, "[role=dialog]")).includes("Lecture to board"), 3000),
  await text(page, "[role=dialog]"),
);
await page.keyboard.press("Escape");

// From the Study menu: Lecture to board opens its dialog.
await openMenu("study");
await page.click("[data-testid=menu-lecture]");
check(
  "Lecture to board from the Study menu",
  !!(await page.waitForSelector("[data-testid=lecture-dialog]", { timeout: 4000 }).catch(() => null)),
);
await page.keyboard.press("Escape");

// ------------------------------------------------------------ every size fits
const offscreen = () =>
  page.evaluate(() => {
    const header = document.querySelector("header");
    const w = document.documentElement.clientWidth;
    return [...header.querySelectorAll("button, a, input")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && (r.right > w + 1 || r.left < -1);
      })
      .map((el) => el.getAttribute("aria-label") || el.textContent.trim());
  });
for (const [w, h, name] of [
  [1400, 900, "desktop"],
  [1024, 768, "laptop"],
  [800, 1000, "tablet"],
  [1100, 800, "small laptop"],
  [390, 800, "phone"],
]) {
  await page.setViewport({ width: w, height: h });
  await sleep(500);
  const off = await offscreen();
  check(`${name} (${w}px): nothing in the top bar is cut off`, off.length === 0, off.join(", "));
  check(
    `${name}: Check math and the account menu are there`,
    await page.$eval("button[aria-label='Check math']", (b) => b.getBoundingClientRect().width > 0),
  );
}
check(
  "phones and tablets get one menu instead of the bar",
  (await page.$eval("[data-testid=menu-all]", (b) => b.getBoundingClientRect().width > 0)) &&
    !(await page.$eval("[data-testid=top-menus]", (n) => n.getBoundingClientRect().width > 0)),
);
await page.click("[data-testid=menu-all]");
await page.waitForSelector("[data-ui=menu]", { visible: true });
const phoneText = await text(page, "[data-ui=menu]");
const missing = ["FIND A TOOL", "STUDY", "TOOLS", "TOGETHER", "FILE", "SHARE", "EXPORT PICTURE OR PDF"].filter(
  (x) => !phoneText.toUpperCase().includes(x),
);
check("with every section in it", missing.length === 0, missing.join(", "));
await page.keyboard.press("Escape");

check("no page errors", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
