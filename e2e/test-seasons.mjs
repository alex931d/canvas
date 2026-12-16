// Seasonal themes: the calendar (with the browser's date moved to each
// season), the admin's setting, the decorations on the landing page and in
// the menu, hiding them, and reduced motion.
// Run against `npm run build && npm start` (see README, Tests); uses DATABASE_URL.
import puppeteer from "puppeteer-core";
import { spawnSync } from "node:child_process";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
const { BASE, sleep, sql, signUp, uniqueEmail } = await import("./helpers.mjs");
const { newBoard } = await import("./helpers.mjs");

const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
let failures = 0;
function check(label, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`);
  if (!cond) failures++;
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--no-sandbox"],
  defaultViewport: { width: 1440, height: 900 },
});
const errors = [];

/** A fresh browser whose clock reads `date` (local time), if given. */
async function visitor(date) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  if (date) {
    await page.evaluateOnNewDocument((iso) => {
      const offset = new Date(iso).getTime() - Date.now();
      const Real = Date;
      class Shifted extends Real {
        constructor(...args) {
          super(...(args.length ? args : [Real.now() + offset]));
        }
        static now() {
          return Real.now() + offset;
        }
      }
      window.Date = Shifted;
    }, date);
  }
  return page;
}

/** What seasonal things are on the page once it has settled. */
async function decor(page) {
  await sleep(800);
  return page.evaluate(() => ({
    decor: [...document.querySelectorAll("[data-season-decor]")].map((e) => e.dataset.seasonDecor),
    effects: document.querySelector("[data-season-effects]")?.dataset.seasonEffects ?? null,
    snow: Number(document.querySelector("[data-season-effects] canvas[data-particles-kind=snow]")?.dataset.particles ?? 0),
    petals: Number(document.querySelector("[data-season-effects] canvas[data-particles-kind=petals]")?.dataset.particles ?? 0),
    bats: document.querySelectorAll("[data-season-effects] .season-bat").length,
    scene: document.querySelector("[data-season-scene]")?.dataset.seasonScene ?? null,
    lights: document.querySelectorAll("[data-season-lights]").length,
    toggle: [...document.querySelectorAll("button")].find((b) => /decorations$/.test(b.textContent))?.textContent ?? null,
  }));
}

// An admin to change the setting.
const adminPage = await visitor();
const ada = await signUp(adminPage, { name: "Ada Seasons", email: uniqueEmail("seasons") });
spawnSync("node", ["scripts/role.mjs", "set", ada.email, "admin"]);
async function setMode(mode) {
  // The admin's tab to the front: pages opened since leave it in the
  // background, where the browser holds back its scripts.
  await adminPage.bringToFront();
  // "load", not "networkidle0": the browser refreshes the cached theme in the
  // background, and that request can stay listed as open.
  await adminPage.goto(`${BASE}/admin`, { waitUntil: "load" });
  await adminPage.waitForSelector("#season-title");
  // Pick it once the page has started up: a click before that is lost. The
  // stored mode is the one checked in the page as sent (defaultChecked).
  const stored = await adminPage.waitForFunction(
    (m) => {
      const input = document.querySelector(`input[name=mode][value=${m}]`);
      if (input.defaultChecked) return "stored";
      // Away and back: a click on an option that's already ticked changes nothing.
      document.querySelector("input[name=mode]:not([value=" + m + "])").click();
      input.click();
      const save = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Save theme");
      return save && !save.disabled ? "picked" : false;
    },
    { timeout: 15_000, polling: 250 },
    mode,
  );
  if ((await stored.jsonValue()) === "stored") return ""; // already set
  const button = "xpath/.//button[normalize-space()='Save theme']";
  // The page fetches the new mode for itself (waited for directly: a background
  // refresh of the cached mode can keep the network from ever going quiet).
  const refetched = adminPage.waitForResponse((r) => r.url().endsWith("/api/site/theme"), { timeout: 10_000 }).catch(() => null);
  await adminPage.click(button);
  await adminPage.waitForFunction(() => /^Saved\./.test(document.querySelector("[role=status]")?.textContent ?? ""), { timeout: 10_000 });
  await refetched;
  await sleep(300);
  return adminPage.$eval("[role=status]", (n) => n.textContent);
}

try {
  // ================================================================= the front page
  // The front page has moving pixel-art scenes all year instead of seasonal
  // decorations, so it looks the same whatever the season.
  const december = await visitor("2026-12-10T12:00");
  await december.goto(BASE, { waitUntil: "networkidle0" });
  const front = await decor(december);
  const pixel = await december.evaluate(() => document.querySelectorAll("canvas.pixelated").length);
  check(
    "the front page has pixel-art scenes, not seasonal decorations, even at Christmas",
    front.decor.length === 0 && front.effects === null && front.scene === null && front.lights === 0 && front.toggle === null && pixel === 5,
    JSON.stringify({ ...front, pixel }),
  );
  await december.browserContext().close();

  // ================================================================= the calendar
  // The pricing page keeps the seasonal effects, with a button to hide them.
  await setMode("auto");
  const seasons = [
    ["2026-12-10T12:00", "christmas"],
    ["2026-10-20T12:00", "halloween"],
    ["2027-03-25T12:00", "easter"], // Easter 2027 is March 28
    ["2026-07-01T12:00", null],
  ];
  for (const [date, want] of seasons) {
    const page = await visitor(date);
    await page.goto(`${BASE}/pricing`, { waitUntil: "networkidle0" });
    const d = await decor(page);
    const ok = want ? d.effects === want && !!d.toggle : d.effects === null && d.toggle === null;
    check(`automatic on ${date.slice(0, 10)}: ${want ?? "no theme"}`, ok && d.decor.length === 0, JSON.stringify(d));
    if (want === "christmas") check("Christmas has no snow on the public pages", d.snow === 0, `${d.snow} flakes`);
    if (want === "halloween") check("Halloween has bats flying", d.bats === 3);
    if (want === "easter") check("Easter has spring petals", d.petals > 5, `${d.petals} petals`);
    await page.browserContext().close();
  }

  // Halloween: now and then the lights go out.
  const october = await visitor("2026-10-20T12:00");
  await october.goto(`${BASE}/pricing`, { waitUntil: "networkidle0" });
  await october.evaluate(() => window.dispatchEvent(new Event("canvas:lights-out")));
  await october.waitForSelector("[data-lights-out-overlay=dark]", { timeout: 3000 }).catch(() => {});
  await sleep(1500);
  const darkPage = await october.evaluate(() => {
    const overlay = document.querySelector("[data-lights-out-overlay]");
    const start = [...document.querySelectorAll("a")].find((a) => a.textContent.trim() === "Start drawing");
    const r = start.getBoundingClientRect();
    return {
      dark: document.documentElement.hasAttribute("data-lights-out") && overlay?.dataset.lightsOutOverlay === "dark",
      opacity: Number(getComputedStyle(overlay).opacity),
      clickable: start.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)),
    };
  });
  check("at Halloween the page goes dark now and then", darkPage.dark && darkPage.opacity > 0.9, JSON.stringify(darkPage));
  check("the darkness never takes a click", darkPage.clickable);
  await october.waitForFunction(() => !document.documentElement.hasAttribute("data-lights-out"), { timeout: 10_000 }).catch(() => {});
  check("then the lights come back", !(await october.evaluate(() => document.documentElement.hasAttribute("data-lights-out"))));
  await october.browserContext().close();

  // Reduced motion: nothing flies, falls or goes dark.
  const calmOctober = await visitor("2026-10-20T12:00");
  await calmOctober.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await calmOctober.goto(`${BASE}/pricing`, { waitUntil: "networkidle0" });
  await calmOctober.evaluate(() => window.dispatchEvent(new Event("canvas:lights-out")));
  await sleep(800);
  const calm = await decor(calmOctober);
  const calmDark = await calmOctober.evaluate(() => document.documentElement.hasAttribute("data-lights-out") || !!document.querySelector("[data-lights-out-overlay]"));
  check("with reduced motion nothing flies and the lights stay on", !calmDark && calm.effects === null && calm.bats === 0, JSON.stringify(calm));
  await calmOctober.browserContext().close();
  const head = await fetch(BASE);
  check(
    "the landing page is still prerendered",
    /^1\b/.test(head.headers.get("x-nextjs-prerender") ?? ""),
    head.headers.get("x-nextjs-prerender") ?? "",
  );

  // ================================================================= the admin's setting
  const saved = await setMode("christmas");
  check("admins can show a theme now", /Everyone sees the Christmas theme now/.test(saved), saved);
  check(
    "the setting is stored, with who changed it",
    sql(`select value #>> '{}' from site_settings where key = 'seasonal_theme'`) === "christmas" &&
      sql(`select updated_by from site_settings where key = 'seasonal_theme'`) === ada.id &&
      /Last changed by Ada Seasons/.test(await adminPage.evaluate(() => document.body.innerText)),
  );
  const july = await visitor("2026-07-01T12:00");
  await july.goto(`${BASE}/pricing`, { waitUntil: "networkidle0" });
  const forced = await decor(july);
  check("a chosen theme shows whatever the date", forced.effects === "christmas" && forced.snow === 0, JSON.stringify(forced));

  // Hiding them
  await july.click("xpath/.//button[normalize-space()='Hide Christmas decorations']");
  const hidden = await decor(july);
  await july.reload({ waitUntil: "networkidle0" });
  const afterReload = await decor(july);
  check(
    "Hide Christmas decorations removes them, and it's remembered",
    hidden.effects === null && afterReload.effects === null && afterReload.toggle === "Show Christmas decorations",
    JSON.stringify(afterReload),
  );
  await july.click("xpath/.//button[normalize-space()='Show Christmas decorations']");
  check("Show brings them back", (await decor(july)).effects === "christmas");

  // ================================================================= the menu
  await adminPage.goto(BASE, { waitUntil: "networkidle0" });
  await adminPage.waitForSelector("aside[data-season=christmas]", { timeout: 10_000 }).catch(() => {});
  await sleep(500);
  const menu = await adminPage.evaluate(() => {
    // Next.js keeps recently visited pages in the document, hidden: look at the one on screen.
    const aside = [...document.querySelectorAll("aside")].find((a) => a.checkVisibility());
    const active = aside?.querySelector("a[aria-current=page]");
    return {
      season: aside?.dataset.season ?? null,
      art: aside?.querySelectorAll("[data-season-decor] svg").length ?? 0,
      snow: Number(aside?.querySelector("canvas[data-particles-kind=snow]")?.dataset.particles ?? 0),
      lights: aside?.querySelectorAll("[data-season-lights] [data-bulb]").length ?? 0,
      edge: active ? getComputedStyle(active, "::before").backgroundImage : "",
    };
  });
  check(
    "Christmas leaves the menu alone: no candy canes, lights, stripes or snow",
    menu.season === "christmas" && menu.art === 0 && menu.snow === 0 && menu.lights === 0 && !/repeating-linear-gradient/.test(menu.edge),
    JSON.stringify({ ...menu, edge: menu.edge.slice(0, 40) }),
  );

  // The editor: decorations but nothing moving next to the drawing.
  await newBoard(adminPage);
  await adminPage.waitForSelector("[data-testid=board]", { timeout: 15_000 });
  await sleep(800);
  const editorMenu = await adminPage.evaluate(() => ({
    menu: [...document.querySelectorAll("aside")].some((a) => a.checkVisibility()),
    moving: [...document.querySelectorAll("canvas[data-particles-kind], .season-bat")].filter((n) => n.checkVisibility()).length,
  }));
  check("the editor has no menu, so nothing seasonal falls next to the drawing", !editorMenu.menu && editorMenu.moving === 0, JSON.stringify(editorMenu));

  // Hiding them from the account menu.
  await adminPage.goto(BASE, { waitUntil: "networkidle0" });
  await adminPage.click("aside [data-ui=menu-trigger]");
  await adminPage.waitForSelector("[role=menuitem]");
  await adminPage.click("xpath/.//*[@role='menuitem'][contains(., 'Hide Christmas decorations')]");
  await sleep(500);
  const menuHidden = await adminPage.evaluate(() => ({
    season: [...document.querySelectorAll("aside")].find((a) => a.checkVisibility())?.dataset.season ?? null,
    decor: [...document.querySelectorAll("[data-season-decor]")].filter((e) => e.checkVisibility()).length,
  }));
  check("the account menu hides them for this browser", menuHidden.season === null && menuHidden.decor === 0, JSON.stringify(menuHidden));
  await adminPage.click("aside [data-ui=menu-trigger]");
  await adminPage.waitForSelector("[role=menuitem]");
  await adminPage.click("xpath/.//*[@role='menuitem'][contains(., 'Show Christmas decorations')]");
  await sleep(500);
  check(
    "…and shows them again",
    (await adminPage.evaluate(() => [...document.querySelectorAll("aside")].find((a) => a.checkVisibility())?.dataset.season ?? null)) ===
      "christmas",
  );

  // Halloween and Easter in the menu
  for (const [mode, want] of [
    ["halloween", "bats"],
    ["easter", "petals"],
  ]) {
    await setMode(mode);
    await adminPage.goto(BASE, { waitUntil: "networkidle0" });
    await sleep(800);
    const m = await adminPage.evaluate(() => {
      const aside = [...document.querySelectorAll("aside")].find((a) => a.checkVisibility());
      return {
        season: aside?.dataset.season ?? null,
        bats: aside?.querySelectorAll(".season-bat").length ?? 0,
        petals: Number(aside?.querySelector("canvas[data-particles-kind=petals]")?.dataset.particles ?? 0),
      };
    });
    check(`${mode} in the menu, with ${want}`, m.season === mode && (want === "bats" ? m.bats === 2 : m.petals > 0), JSON.stringify(m));
  }

  // Off
  await setMode("off");
  const offDecember = await visitor("2026-12-10T12:00");
  await offDecember.goto(`${BASE}/pricing`, { waitUntil: "networkidle0" });
  const off = await decor(offDecember);
  check("Off shows nothing, even in December", off.decor.length === 0 && off.effects === null && off.toggle === null, JSON.stringify(off));

  // Only admins
  const support = await visitor();
  const sam = await signUp(support, { name: "Sam Seasons", email: uniqueEmail("seasons-support") });
  spawnSync("node", ["scripts/role.mjs", "set", sam.email, "support"]);
  await support.goto(`${BASE}/admin`, { waitUntil: "networkidle0" });
  await support.waitForSelector("[data-testid=users-table]");
  check("support staff don't get the setting", !(await support.$("#season-title")));
  // The admin's tab to the front: pages opened since leave it in the
  // background, where the browser holds back its scripts.
  await adminPage.bringToFront();
  // "load", not "networkidle0": the browser refreshes the cached theme in the
  // background, and that request can stay listed as open.
  await adminPage.goto(`${BASE}/admin`, { waitUntil: "load" });
  await adminPage.waitForSelector("#season-title");
  sql(`update users set role = 'support' where id = '${ada.id}'`);
  // Once the page has started up (see setMode): pick Christmas over Off.
  await adminPage.waitForFunction(
    () => {
      document.querySelector("input[name=mode][value=off]").click();
      document.querySelector("input[name=mode][value=christmas]").click();
      const save = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Save theme");
      return save && !save.disabled;
    },
    { timeout: 15_000, polling: 250 },
  );
  await adminPage.click("xpath/.//button[normalize-space()='Save theme']");
  await adminPage.waitForSelector("[role=alert]", { timeout: 10_000 }).catch(() => {});
  check(
    "and the server refuses it from anyone who isn't an admin",
    /don't have access/.test(await adminPage.$eval("[role=alert]", (n) => n.textContent).catch(() => "")) &&
      sql(`select value #>> '{}' from site_settings where key = 'seasonal_theme'`) === "off",
  );
  sql(`update users set role = 'admin' where id = '${ada.id}'`);
} finally {
  await setMode("auto").catch((err) => console.error("couldn't put the theme back to automatic:", err.message));
}

console.log("\nerrors:", errors.length ? errors : "none");
check("no page errors", errors.length === 0);
await browser.close();
process.exit(failures ? 1 : 0);
