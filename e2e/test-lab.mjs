// The physics lab, end to end: W puts a lab on the canvas and opens it;
// the experiment plays in 3D (three.js) and can be paused, scrubbed and
// turned; sliders and gravity presets change the run (Cannon) and its
// numbers; another experiment, a different graph and no trail are kept
// when it closes; on the board it plays on a loop with its graph; double-
// clicking opens it again; the tool search finds it; the API reads it.
// Run against `npm start` (see README).
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";
import { createHash, randomBytes } from "node:crypto";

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

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--hide-scrollbars"],
  defaultViewport: { width: 1440, height: 900 },
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const shot = async (name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });

const me = await signUp(page, { name: "Ada Newton" });
const token = `stb_${randomBytes(24).toString("base64url")}`;
sql(`insert into api_tokens (user_id, name, token_hash, prefix) values ('${me.id}', 'test', '${createHash("sha256").update(token).digest("hex")}', '${token.slice(0, 10)}')`);
const api = (method, path, body) =>
  fetch(`${BASE}/api/v1${path}`, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
const { id } = await api("POST", "/drawings", { title: "Mechanics" });
const elements = () => JSON.parse(sql(`select data->'elements' from drawings where id='${id}'`) || "[]");
const labs = () => elements().filter((e) => e.type === "lab");

await page.goto(`${BASE}/drawings/${id}`, { waitUntil: "load" });
await page.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15_000 });
await sleep(600);

const text = (sel) => page.$eval(sel, (n) => n.textContent ?? "");
const tap = (sel) => page.$eval(sel, (b) => b.click());
const time = async () => Number((await text("[data-testid=lab-time]")).match(/[\d.]+/)?.[0] ?? NaN);
const readouts = () => text("[data-testid=lab-readouts]");
/** Move a range input to a value, the way a person dragging it would (React sees the input event). */
const slide = (sel, value) =>
  page.$eval(
    sel,
    (n, v) => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      set.call(n, String(v));
      n.dispatchEvent(new Event("input", { bubbles: true }));
    },
    value,
  );
/** How varied a part of the screen is: 0 for a flat colour. */
const variety = async (clip) => {
  const png = await page.screenshot({ clip, encoding: "base64" });
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = new OffscreenCanvas(img.width, img.height);
    const x = c.getContext("2d");
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, img.width, img.height).data;
    const seen = new Set();
    for (let i = 0; i < d.length; i += 16) seen.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4));
    return seen.size;
  }, png);
};

// ------------------------------------------------------------ a new lab
await page.keyboard.press("w");
check("W opens a new physics lab", await waitFor(() => page.$("[data-testid=lab-editor]")));
check("with the projectile picked", (await page.$eval("[data-testid=lab-sim-projectile]", (b) => b.getAttribute("aria-pressed"))) === "true");
check("the experiment is drawn in 3D", await waitFor(() => page.$("[data-testid=lab-view]")));
await sleep(400);
const viewBox = await page.$eval("[data-testid=lab-view]", (n) => n.getBoundingClientRect().toJSON());
check("and isn't blank", (await variety(viewBox)) > 40, await variety(viewBox));
check("its numbers are shown", /Flight time\s*2\.59/.test(await readouts()) && /Range/.test(await readouts()), await readouts());
const t1 = await time();
await sleep(700);
const t2 = await time();
check("it plays", t2 > t1, `${t1} → ${t2}`);
await shot("lab-editor-projectile");

await tap("[data-testid=lab-play]");
await sleep(200);
const p1 = await time();
await sleep(500);
check("pause stops the clock", (await time()) === p1, `${p1} → ${await time()}`);
await slide("[data-testid=lab-scrub]", 1);
await sleep(200);
check("scrubbing moves to that moment", Math.abs((await time()) - 1) < 0.02, await time());

// Settings.
await slide("[data-testid=lab-param-angle]", 30);
await sleep(200);
check("a slider changes the setting", /^30 °/.test(await text("[data-testid=lab-value-angle]")), await text("[data-testid=lab-value-angle]"));
check("and the run: a 30° launch lands at 28.6 m", /Range\s*28\.6 m/.test(await readouts()), await readouts());
await tap("[data-testid=lab-gravity-moon]");
await sleep(200);
check("the Moon preset sets gravity", /1\.62/.test(await text("[data-testid=lab-value-g]")));
check("and it flies about six times as far", /Range\s*17[0-9]\.\d m/.test(await readouts()), await readouts());

// Turn the view.
const before = await variety(viewBox);
await page.mouse.move(viewBox.x + viewBox.width / 2, viewBox.y + viewBox.height / 2);
await page.mouse.down();
await page.mouse.move(viewBox.x + viewBox.width / 2 - 160, viewBox.y + viewBox.height / 2 + 40, { steps: 6 });
await page.mouse.up();
check("dragging turns the camera (Reset view appears)", !!(await page.$("[data-testid=lab-view-reset]")), before);
await tap("[data-testid=lab-view-reset]");
await sleep(100);
check("Reset view puts it back", !(await page.$("[data-testid=lab-view-reset]")));

// Another experiment.
await tap("[data-testid=lab-sim-pendulum]");
await sleep(300);
check("picking the pendulum resets its settings", /^1\.50 m|^1\.5 m/.test(await text("[data-testid=lab-value-length]")), await text("[data-testid=lab-value-length]"));
check("and shows its period", /Period \(measured\)\s*2\.(4\d|5\d?) s/.test(await readouts()), await readouts());
await page.select("[data-testid=lab-graph-select]", "energy");
await tap("[data-testid=lab-trail]");
await shot("lab-editor-pendulum");
for (const sim of ["spring", "collision", "orbit"]) {
  await tap(`[data-testid=lab-sim-${sim}]`);
  await sleep(500);
  const v = await variety(viewBox);
  check(`the ${sim} draws`, v > 30, v);
  await shot(`lab-editor-${sim}`);
}
await tap("[data-testid=lab-sim-pendulum]");
await sleep(200);
await page.select("[data-testid=lab-graph-select]", "energy");
await tap("[data-testid=lab-trail]");
await tap("[data-testid=lab-done]");
check("Done closes the lab", await waitFor(async () => !(await page.$("[data-testid=lab-editor]"))));
check(
  "and keeps it: pendulum, energy graph, no trail",
  await waitFor(() => labs().length === 1 && labs()[0].sim === "pendulum" && labs()[0].graph === "energy" && labs()[0].trail === false, 6000),
  JSON.stringify(labs()[0] ?? {}).slice(0, 240),
);

// ------------------------------------------------------------ on the board
await page.keyboard.press("Escape");
await sleep(1500);
const board = await page.$eval("[data-testid=board]", (n) => n.getBoundingClientRect().toJSON());
const lab = labs()[0];
// Where the lab is on screen: the camera is in the board's dataset for tests, or read from a click.
const screen = await page.evaluate((l) => {
  const cam = window.__boardCamera?.();
  return cam ? { x: (l.x - cam.x) * cam.z, y: (l.y - cam.y) * cam.z, w: l.w * cam.z, h: l.h * cam.h } : null;
}, lab);
const clip = screen ? { x: board.x + screen.x, y: board.y + screen.y, width: screen.w, height: screen.h } : { x: board.x + board.width * 0.2, y: board.y + board.height * 0.2, width: board.width * 0.6, height: board.height * 0.6 };
const a = await page.screenshot({ clip, encoding: "base64" });
await sleep(600);
const b = await page.screenshot({ clip, encoding: "base64" });
check("on the board, the lab plays on a loop", a !== b);
check("and is drawn (3D and graph)", (await variety(clip)) > 60, await variety(clip));
await shot("lab-board");

// Selected: it offers editing, not the math check.
await page.mouse.click(clip.x + clip.width * 0.3, clip.y + clip.height * 0.5);
const bar = await page.waitForSelector("[role=toolbar][aria-label=Selection]", { timeout: 3000 }).then((b) => b.evaluate((n) => n.textContent)).catch(() => "");
const barLabels = await page.$$eval("[role=toolbar][aria-label=Selection] [aria-label]", (ns) => ns.map((n) => n.getAttribute("aria-label")).join(" "));
check("a selected lab offers Edit lab, not the math check", !/Check math/.test(bar) && /Edit lab/.test(bar + barLabels), bar + barLabels);
// Double-click opens it again.
await page.mouse.click(clip.x + clip.width * 0.3, clip.y + clip.height * 0.5, { count: 2 });
check("double-clicking opens it again", await waitFor(() => page.$("[data-testid=lab-editor]")));
check("as it was left", (await page.$eval("[data-testid=lab-sim-pendulum]", (b) => b.getAttribute("aria-pressed"))) === "true");
await page.keyboard.press("Escape");
await waitFor(async () => !(await page.$("[data-testid=lab-editor]")));

// The tool search finds it.
await page.keyboard.press("/");
await page.waitForSelector("[data-testid=tool-search] input");
await page.type("[data-testid=tool-search] input", "pendulum");
await sleep(200);
const found = await page.$$eval("[data-testid=tool-search-option]", (ns) => ns.map((n) => n.textContent));
check("the tool search finds the physics lab", found.some((t) => /Physics lab/.test(t)), found.join(" | "));
await page.keyboard.press("Escape");

// The API.
const read = await api("GET", `/drawings/${id}`);
check("the API reads it back", (read.elements ?? read.drawing?.elements ?? []).some((e) => e.type === "lab" && e.sim === "pendulum"), JSON.stringify(read).slice(0, 200));

check("no errors on the page", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
