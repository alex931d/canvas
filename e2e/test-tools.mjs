// The public tools and guides (/tools, /guides): open without an account,
// have titles and descriptions for search engines, calculate correctly,
// keep the input in the address, fit a phone, and are in the sitemap.
// Run against `npm start` (see README).
import puppeteer from "puppeteer-core";
import { BASE, sleep } from "./helpers.mjs";

const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
let failures = 0;
function check(label, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`);
  if (!cond) failures++;
}

const PAGES = [
  "/tools",
  "/tools/molar-mass",
  "/tools/equation-balancer",
  "/tools/periodic-table",
  "/tools/periodic-table/iron",
  "/guides/algebra-mistakes",
  "/guides/balancing-equations-mistakes",
  "/assistants",
];
for (const path of PAGES) {
  const res = await fetch(BASE + path, { redirect: "manual" });
  const html = await res.text();
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
  const description = html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
  check(`${path} opens without an account, with a title and description`, res.status === 200 && / · Studiables$/.test(title) && description.length > 60, `${res.status} ${title}`);
}
const sitemap = await (await fetch(`${BASE}/sitemap.xml`)).text();
check("the sitemap lists the tools, guides and all 118 elements", PAGES.every((p) => sitemap.includes(`${p}</loc>`)) && (sitemap.match(/\/tools\/periodic-table\/[a-z]+<\/loc>/g) ?? []).length === 118);
const robots = await (await fetch(`${BASE}/robots.txt`)).text();
check("robots.txt points to the sitemap and keeps drawings out", /Sitemap: .*\/sitemap\.xml/.test(robots) && /Disallow: \/drawings\//.test(robots));

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
const errors = [];
async function open(path, viewport = { width: 1280, height: 900 }) {
  const page = await browser.newPage();
  await page.setViewport(viewport);
  page.on("pageerror", (e) => errors.push(`${path}: ${e.message}`));
  await page.goto(BASE + path, { waitUntil: "load" });
  await sleep(600);
  return page;
}
const result = (page) => page.$eval("[aria-live=polite]", (e) => e.innerText);
async function retype(page, text) {
  const input = await page.$("input");
  await input.click();
  await page.keyboard.down("Control");
  await page.keyboard.press("a");
  await page.keyboard.up("Control");
  await page.keyboard.type(text, { delay: 15 });
  await sleep(400);
}

const mm = await open("/tools/molar-mass?f=NaCl");
check("a link opens the calculator on its formula", /Molar mass of NaCl[\s\S]*58\.440/.test(await result(mm)));
await retype(mm, "Ca(OH)2");
check(
  "typing a formula gives its molar mass and keeps it in the address",
  /74\.09\d/.test(await result(mm)) && new URL(mm.url()).searchParams.get("f") === "Ca(OH)2" && (await mm.evaluate(() => document.activeElement?.tagName)) === "INPUT",
);
await retype(mm, "Xx2");
check("a wrong symbol says so", /isn't an element symbol|element/i.test(await result(mm)));

const bal = await open("/tools/equation-balancer");
await retype(bal, "C3H8 + O2 -> CO2 + H2O");
check("the balancer balances and shows the check", /C₃H₈ \+ 5O₂ → 3CO₂ \+ 4H₂O/.test(await result(bal)) && (await bal.$$("tbody tr")).length === 3);
await retype(bal, "Fe^3+ + Cu -> Fe^2+ + Cu^2+");
check("ionic equations balance charge too", /2Fe³⁺ \+ Cu → 2Fe²⁺ \+ Cu²⁺/.test(await result(bal)) && /Charge/.test(await result(bal)));

const table = await open("/tools/periodic-table");
check("the periodic table links all 118 elements", (await table.$$('ol[aria-label="Periodic table"] a')).length === 118);

for (const path of ["/tools/molar-mass", "/tools/periodic-table", "/guides/algebra-mistakes"]) {
  const phone = await open(path, { width: 360, height: 740 });
  check(`${path} fits a 360 px phone`, (await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth)) === 0);
}
check("no script errors", errors.length === 0, errors.join(" | "));

await browser.close();
console.log(failures ? `\n${failures} problem(s)` : "\nproblems: none");
process.exit(failures ? 1 : 0);
