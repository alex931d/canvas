// The physics lab, end to end.
// A custom experiment: W puts a lab on the canvas, opening the projectile
// as Lua; it runs (in a worker) and plays in 3D; the toolbox adds a ball, a
// spring and a push, drags and changes things, and the code says so; code
// typed in runs, its mistakes show on their line, an endless loop is
// stopped; another starting experiment can replace it; Done keeps it, the
// board plays it, double-clicking opens it again and the API reads it.
// A lab made before custom experiments still works as it was, and can be
// turned into Lua with the same settings.
// Run against `npm start` (see README).
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";
import { createHash, randomBytes, randomUUID } from "node:crypto";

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
  defaultViewport: { width: 1440, height: 1000 },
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
const readouts = () => text("[data-testid=lab-readouts]").catch(() => "");
const code = () => page.$eval("[data-testid=lab-code]", (n) => n.innerText);
/** Wait for the code's run to come back from the worker. */
const settled = async () => {
  await sleep(300);
  await waitFor(async () => !(await page.$("[data-testid=lab-working]")), 12_000);
  await sleep(150);
};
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
const bodyAt = (name) => page.evaluate((n) => window.__labBody?.(n) ?? null, name);
/** Type into a number box and press Enter. */
const typeNumber = async (sel, value) => {
  await page.click(sel);
  await sleep(80);
  await page.keyboard.type(String(value));
  await page.keyboard.press("Enter");
};
/** Put the cursor at the end of the code and type. */
const typeCode = async (s) => {
  await page.click("[data-testid=lab-code]");
  await page.keyboard.down("Control");
  await page.keyboard.press("End");
  await page.keyboard.up("Control");
  await page.keyboard.type(s);
};

// ------------------------------------------------------------ a new lab: a custom experiment
await page.keyboard.press("w");
check("W opens a new physics lab", await waitFor(() => page.$("[data-testid=lab-editor]")));
check("as a custom experiment, starting from the projectile", await waitFor(async () => (await page.$eval("[data-testid=lab-template-projectile]", (b) => b.getAttribute("aria-pressed")).catch(() => null)) === "true"));
check("the experiment is drawn in 3D", await waitFor(() => page.$("[data-testid=lab-view]")));
await settled();
await sleep(400);
const viewBox = await page.$eval("[data-testid=lab-view]", (n) => n.getBoundingClientRect().toJSON());
check("and isn't blank", (await variety(viewBox)) > 40, await variety(viewBox));
check("its Lua ran: the numbers it shows", /Range\s*33\.0/.test(await readouts()) && /Highest point\s*8\.2/.test(await readouts()), await readouts());
const t1 = await time();
await sleep(700);
check("it plays", (await time()) > t1, `${t1} → ${await time()}`);
await tap("[data-testid=lab-play]");
await sleep(200);
const p1 = await time();
await sleep(400);
check("pause stops the clock", (await time()) === p1);
await slide("[data-testid=lab-scrub]", 1);
await sleep(200);
check("scrubbing moves to that moment", Math.abs((await time()) - 1) < 0.03, await time());
await shot("lab-custom-projectile");

// The world's settings write the code.
await tap("[data-testid=lab-gravity-moon]");
await settled();
check("the Moon preset changes world { gravity } in the code", /world \{ gravity = 1\.62/.test(await code()), (await code()).split("\n")[1]);
check("and the run: in its 3 s it's still rising, past 30 m", Number((await readouts()).match(/Highest point\s*([\d.]+)/)?.[1]) > 30, await readouts());

// ------------------------------------------------------------ building with the toolbox
await tap("[data-testid=lab-template-blank]");
check("picking Blank once the experiment is changed asks first", await waitFor(() => page.$("[data-testid=lab-template-confirm]"), 2000));
await page.$$eval("[data-testid=lab-template-confirm] button", (bs) => bs.find((b) => b.textContent === "Replace").click());
await settled();
check("then replaces it", /A physics experiment in Lua/.test(await code()));

await tap("[data-testid=lab-tool-ball]");
check("a tool says what to do", /Click where the ball goes/.test(await text("[data-testid=lab-hint]")));
await page.mouse.click(viewBox.x + viewBox.width * 0.7, viewBox.y + viewBox.height * 0.35);
await settled();
check("clicking the view adds a ball to the code", /ball \{ name = "ball2", x = [\d.]+, y = [\d.]+, radius = 0\.25, mass = 1, color = "orange" \}/.test(await code()), await code());
check("and selects it", /Ball\s*“ball2”/.test(await text("[data-testid=lab-body-panel]")));

await typeNumber("[data-testid=lab-prop-mass]", 3);
await settled();
check("changing its mass changes the code", /name = "ball2"[^\n]*mass = 3/.test(await code()));
await typeNumber("[data-testid=lab-prop-vx]", -2);
await settled();
check("so does giving it a starting velocity", /name = "ball2"[^\n]*vx = -2/.test(await code()));

// Pull its velocity handle out to the right and up: it starts moving that way.
const h0 = await bodyAt("__handle");
check("a selected ball has a velocity handle", !!h0, JSON.stringify(h0));
await page.mouse.move(h0.x, h0.y);
await page.mouse.down();
await page.mouse.move(h0.x + 90, h0.y - 60, { steps: 8 });
await page.mouse.up();
await settled();
const vel = (await code()).match(/name = "ball2"[^\n]*vx = ([-\d.]+), vy = ([-\d.]+)/);
check("pulling it sets a starting velocity up and to the right", !!vel && Number(vel[1]) > 0 && Number(vel[2]) > 0, vel?.[0]);
await typeNumber("[data-testid=lab-prop-vx]", -2);
await settled();
await typeNumber("[data-testid=lab-prop-vy]", 0);
await settled();

// Drag it.
const b2 = await bodyAt("ball2");
const x0 = Number((await code()).match(/name = "ball2", x = ([-\d.]+)/)?.[1]);
check("the ball is on screen", !!b2 && b2.x > viewBox.x && b2.x < viewBox.x + viewBox.width, JSON.stringify(b2));
await page.mouse.move(b2.x, b2.y);
await page.mouse.down();
await page.mouse.move(b2.x - 120, b2.y, { steps: 8 });
await page.mouse.up();
await settled();
const x1 = Number((await code()).match(/name = "ball2", x = ([-\d.]+)/)?.[1]);
check("dragging it moves it in the code (to the left)", x1 < x0 - 0.3, `${x0} → ${x1}`);

// A spring from the first ball to a point above it.
await tap("[data-testid=lab-tool-spring]");
const b1 = await bodyAt("ball");
await page.mouse.click(b1.x, b1.y);
await sleep(200);
check("the spring asks for its other end", /Now click another body/.test(await text("[data-testid=lab-hint]")));
await page.mouse.click(b1.x, viewBox.y + viewBox.height * 0.08);
await settled();
check("and ties it to a point", /spring \{ a = "ball", x = [-\d.]+, y = [\d.]+, k = 20 \}/.test(await code()), await code());
check("it's listed with its stiffness", !!(await page.$("[data-testid=lab-tie-spring]")));
await typeNumber("[data-testid=lab-prop-spring-k]", 50);
await settled();
check("whose stiffness writes the code", /spring \{[^}]*k = 50/.test(await code()));

// A push on ball2.
await tap("[data-testid=lab-tool-push]");
const b2b = await bodyAt("ball2");
await page.mouse.click(b2b.x, b2b.y);
await settled();
check("Push adds a steady force on it", /force \{ on = "ball2", fx = 5, fy = 0 \}/.test(await code()));
await shot("lab-custom-built");

// Delete ball2: its push goes with it. (Where it is now: the push may have changed the camera.)
const b2c = await bodyAt("ball2");
await page.mouse.click(b2c.x, b2c.y);
await sleep(150);
await page.keyboard.press("Delete");
await settled();
check("Delete takes the ball and its push out of the code", !/ball2/.test(await code()), await code());
check("the experiment still runs", !(await page.$("[data-testid=lab-error]")));

// Undo brings it back.
await tap("[data-testid=lab-undo]");
await settled();
check("undo brings it back", /ball2/.test(await code()));

// ------------------------------------------------------------ writing code
await tap("[data-testid=lab-tab-code]");
await sleep(200);
await typeCode('\nfor i = 1, 4 do\nbox { x = -2 + i * 0.7, y = 3 + i }\nend\nprint("hello from Lua")\n');
await settled();
check("code typed in runs: four more boxes", (await page.evaluate(() => [1, 2, 3, 4].map((i) => !!window.__labBody?.(`box${i}`)).every(Boolean))));
check("print() shows under the experiment", /hello from Lua/.test(await text("[data-testid=lab-output]").catch(() => "")));
await tap("[data-testid=lab-tab-build]");
const bx = await bodyAt("box2");
await page.mouse.click(bx.x, bx.y);
await sleep(200);
check("a box the code makes in a loop is the code's to change", /made by the code/.test(await text("[data-testid=lab-body-panel]")));
await tap("[data-testid=lab-tab-code]");

// A mistake, while it runs.
await typeCode('\nfunction hit(a, b)\nlocal oops = nil + 1\nend\n');
await settled();
const err = await text("[data-testid=lab-error]").catch(() => "");
check("a mistake shows its line and when it happened", /^Line \d+, at t = \d\.\d\d s:.*arithmetic on a nil value/.test(err), err);
check("and is underlined in the code", !!(await page.$(".cm-lintRange-error")));
for (let i = 0; i < 4; i++) {
  await page.keyboard.down("Control");
  await page.keyboard.press("z");
  await page.keyboard.up("Control");
}
await settled();
check("undo in the code takes it away again", !(await page.$("[data-testid=lab-error]")), await code());

// An endless loop is stopped.
await typeCode("\nwhile true do end\n");
check("an endless loop is stopped, with a reason", await waitFor(async () => /never ends/.test(await text("[data-testid=lab-error]").catch(() => "")), 16_000));
check("and the last version that worked stays on show", (await variety(viewBox)) > 30);
for (let i = 0; i < 3; i++) {
  await page.keyboard.down("Control");
  await page.keyboard.press("z");
  await page.keyboard.up("Control");
}
await settled();
check("after undo it runs again", !(await page.$("[data-testid=lab-error]")));
await shot("lab-custom-code");

// ------------------------------------------------------------ another starting experiment
await tap("[data-testid=lab-template-pendulum]");
check("replacing your own experiment asks first", await waitFor(() => page.$("[data-testid=lab-template-confirm]"), 2000));
await page.$$eval("[data-testid=lab-template-confirm] button", (bs) => bs.find((b) => b.textContent === "Replace").click());
await settled();
check("then the pendulum replaces it", /rod \{ a = "bob", x = 0, y = 3 \}/.test(await code()));
await slide("[data-testid=lab-scrub]", 7.9);
await sleep(200);
check("and times its swing: about 2.5 s", /Period\s*2\.(4\d|5\d?)/.test(await readouts()), await readouts());
await page.select("[data-testid=lab-graph-select]", "total.energy");
await tap("[data-testid=lab-trail]");
await tap("[data-testid=lab-done]");
check("Done closes the lab", await waitFor(async () => !(await page.$("[data-testid=lab-editor]"))));
check(
  "and keeps it: the Lua, the energy graph, no trail",
  await waitFor(() => labs().length === 1 && /rod \{ a = "bob"/.test(labs()[0].source ?? "") && labs()[0].graph === "total.energy" && labs()[0].trail === false, 6000),
  JSON.stringify(labs()[0] ?? {}).slice(0, 240),
);

// ------------------------------------------------------------ on the board
await page.keyboard.press("Escape");
await sleep(2500);
const board = await page.$eval("[data-testid=board]", (n) => n.getBoundingClientRect().toJSON());
const clip = { x: board.x + board.width * 0.2, y: board.y + board.height * 0.2, width: board.width * 0.6, height: board.height * 0.6 };
const a = await page.screenshot({ clip, encoding: "base64" });
await sleep(600);
const b = await page.screenshot({ clip, encoding: "base64" });
check("on the board, the custom lab plays on a loop", a !== b);
check("and is drawn (3D and graph)", (await variety(clip)) > 60, await variety(clip));
await shot("lab-board");
await page.mouse.click(board.x + board.width / 2, board.y + board.height / 2, { count: 2 });
check("double-clicking opens it again", await waitFor(() => page.$("[data-testid=lab-custom]")));
check("as it was left", /rod \{ a = "bob"/.test(await code().catch(() => "")));
await page.keyboard.press("Escape");
await waitFor(async () => !(await page.$("[data-testid=lab-editor]")));

// The tool search finds it; the API reads it.
await page.keyboard.press("/");
await page.waitForSelector("[data-testid=tool-search] input");
await page.type("[data-testid=tool-search] input", "physics");
await sleep(200);
const found = await page.$$eval("[data-testid=tool-search-option]", (ns) => ns.map((n) => n.textContent));
check("the tool search finds the physics lab", found.some((t) => /Physics lab/.test(t)), found.join(" | "));
await page.keyboard.press("Escape");
const read = await api("GET", `/drawings/${id}`);
check("the API reads it back, code and all", (read.elements ?? read.drawing?.elements ?? []).some((e) => e.type === "lab" && /rod \{/.test(e.code ?? e.source ?? "")), JSON.stringify(read).slice(0, 300));

// ------------------------------------------------------------ a lab from before custom experiments
const oldLab = {
  id: randomUUID(),
  type: "lab",
  x: -2000,
  y: 0,
  w: 720,
  h: 400,
  sim: "projectile",
  params: { speed: 18, angle: 30, height: 0, g: 9.81, drag: 0 },
  graph: "y",
  trail: true,
  vectors: true,
  speed: 1,
  view: { yaw: 0, pitch: 0 },
};
sql(`update drawings set data = jsonb_set(data, '{elements}', '${JSON.stringify([oldLab])}'::jsonb) where id='${id}'`);
await page.reload({ waitUntil: "load" });
await page.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15_000 });
await sleep(1200);
// Select it (the only thing there) and open it from the selection's toolbar.
await page.keyboard.down("Control");
await page.keyboard.press("a");
await page.keyboard.up("Control");
await page.waitForSelector("[role=toolbar][aria-label=Selection]", { timeout: 4000 }).catch(() => null);
await page.$$eval("[role=toolbar][aria-label=Selection] [aria-label]", (ns) => ns.find((n) => /Edit lab/.test(n.getAttribute("aria-label")))?.click());
check("an older lab opens as it was", await waitFor(() => page.$("[data-testid=lab-sim-projectile]"), 6000));
await sleep(300);
check("its sliders still work: a 30° launch lands at 28.6 m", /Range\s*28\.6 m/.test(await readouts()), await readouts());
await slide("[data-testid=lab-param-angle]", 45);
await sleep(200);
check("and change the run", /Range\s*33(\.0\d?)? m/.test(await readouts()), await readouts());
await slide("[data-testid=lab-param-angle]", 30);
await sleep(200);
await tap("[data-testid=lab-make-own]");
check("Build on it turns it into a custom experiment", await waitFor(() => page.$("[data-testid=lab-custom]")));
await settled();
check("with the same settings as Lua", /vx = 15\.588, vy = 9/.test(await code().catch(() => "")) || /vx = 15\.588/.test(await page.$eval("[data-testid=lab-code]", (n) => n.innerText).catch(() => "")));
check("and the same result", /Range\s*28\.6/.test(await readouts()), await readouts());
await tap("[data-testid=lab-done]");
check("which is kept", await waitFor(() => labs().length === 1 && /vx = 15\.588/.test(labs()[0].source ?? ""), 6000));

check("no errors on the page", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
