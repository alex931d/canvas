// Contrast in light and dark: every page and the editor's panels, dialogs and
// editors, checked for text too close in colour to what's behind it (dark
// ink on a dark fill, pale on pale). Run against `npm run build && npm start`.
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";
import fs from "node:fs";
nextEnv.loadEnvConfig(process.cwd());
const { sleep, signUp, BASE } = await import("./helpers.mjs");
const SCRIPT = fs.readFileSync(new URL("./contrast.js", import.meta.url), "utf8");
async function revealAll(page) {
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < h; y += 500) {
    await page.evaluate((y) => window.scrollTo(0, y), y);
    await new Promise((r) => setTimeout(r, 120));
  }
  await new Promise((r) => setTimeout(r, 900));
}
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox"] });
const results = [];
const only = process.argv[2];
async function audit(page, where, theme) {
  await sleep(700);
  const found = await page.evaluate(SCRIPT).catch((e) => [{ error: e.message }]);
  for (const f of found) results.push({ theme, where, ...f });
}
async function setTheme(page, theme) {
  await page.evaluateOnNewDocument((t) => localStorage.setItem("studiables:theme", t), theme);
}
const clickText = async (page, text) => {
  const [el] = await page.$$(`xpath/.//button[not(@disabled)][contains(normalize-space(), '${text}')]`);
  if (!el) return false;
  await el.click().catch(() => {});
  await sleep(900);
  return true;
};
for (const theme of only ? [only] : ["light", "dark"]) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await setTheme(page, theme);
  for (const path of ["/welcome", "/pricing", "/tools", "/tools/molar-mass", "/tools/equation-balancer", "/tools/periodic-table", "/tools/periodic-table/fe", "/guides", "/guides/algebra-mistakes", "/terms", "/login", "/signup", "/forgot-password", "/local/new"]) {
    await page.goto(BASE + path, { waitUntil: "load" }).catch(() => {});
    await revealAll(page);
    await audit(page, path, theme);
  }
  await signUp(page, { name: `Audit ${theme}` });
  for (const path of ["/", "/goals", "/study", "/workspaces", "/settings", "/membership"]) {
    await page.goto(BASE + path, { waitUntil: "load" });
    await revealAll(page);
    await audit(page, path, theme);
  }
  await page.goto(BASE + "/", { waitUntil: "load" });
  await page.waitForSelector("main form button[type=submit]");
  await sleep(1000);
  await Promise.all([page.waitForNavigation({ waitUntil: "load" }), page.click("main form button[type=submit]")]);
  await page.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])");
  await audit(page, "editor", theme);
  for (const panel of ["Math", "Chemistry", "Study", "AI chat", "Slides"]) {
    if (await clickText(page, panel)) await audit(page, `editor: ${panel}`, theme);
    await page.keyboard.press("Escape"); await sleep(300);
  }
  for (const tab of ["Triangles", "Trig", "Matrices", "Groups", "Permutations", "Circuits", "Forces", "Theorems", "Proofs", "Worksheet"]) {
    if (!(await page.$("[data-ui=side-panel]"))) await clickText(page, "Math");
    const [t] = await page.$$(`xpath/.//*[@role='tab'][contains(normalize-space(), '${tab}')]`);
    if (t) { await t.click(); await audit(page, `math: ${tab}`, theme); }
  }
  await page.keyboard.press("Escape"); await sleep(300);
  if (await clickText(page, "Share")) await audit(page, "share dialog", theme);
  await page.keyboard.press("Escape"); await sleep(300);
  if (await clickText(page, "Export")) await audit(page, "export menu", theme);
  await page.keyboard.press("Escape"); await sleep(300);
  const b = await page.$eval("[data-testid=board]", (e) => e.getBoundingClientRect().toJSON());
  for (const [key, name] of [["g", "graph editor"], ["b", "number line editor"], ["q", "code editor"], ["n", "mind map editor"]]) {
    await page.mouse.click(b.x + 300, b.y + 300);
    await page.keyboard.press("Escape");
    await page.keyboard.press(key);
    await page.mouse.click(b.x + 400 + Math.random() * 300, b.y + 300 + Math.random() * 200);
    await sleep(1200);
    await audit(page, name, theme);
    await page.keyboard.press("Escape"); await sleep(400);
  }
  // tool dock menus
  for (const label of ["Shapes", "Insert"]) {
    const el = await page.$(`[data-testid=tool-dock] [aria-label*='${label}']`);
    if (el) { await el.click(); await audit(page, `dock: ${label}`, theme); await page.keyboard.press("Escape"); }
  }
  await ctx.close();
}
await browser.close();
// One line per element and colour pair.
const seen = new Set();
for (const f of results) {
  const key = `${f.theme}|${f.path}|${f.fg}|${f.bg}`;
  if (seen.has(key)) continue;
  seen.add(key);
  console.log(f.error ? `FAIL  ${f.theme} ${f.where}: ${f.error}` : `FAIL  ${f.theme} ${f.where}: "${f.text}" ${f.ratio}:1 (needs ${f.need}) ${f.fg} on ${f.bg}  ${f.path}`);
}
console.log(results.length ? `\n${seen.size} FAILED` : "PASS  every text checked reads clearly, light and dark\n\nall passed");
process.exit(results.length ? 1 : 0);
