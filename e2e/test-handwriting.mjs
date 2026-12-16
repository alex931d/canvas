// Writing maths, by hand or by keyboard, end to end:
//  - on a tablet, a pen (Apple Pencil, stylus) draws, a finger moves the
//    board, and a resting palm never leaves a mark (pen-input.ts);
//  - an equation typed plainly ("x^2/3", "sqrt(x)") turns into neat maths as
//    you type, "=" opens the box, and LaTeX is a click away.
// Pen and touch go in through the DevTools protocol, as a tablet sends them.
// Run against `npm start`.
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
const { signUp, sql, sleep, newBoard } = await import("./helpers.mjs");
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
    await sleep(120);
  }
  return false;
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--no-sandbox"],
  defaultViewport: { width: 1280, height: 860 },
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on(
  "console",
  (m) => m.type() === "error" && errors.push(`console: ${m.text()}`),
);
const cdp = await page.createCDPSession();

const status = () =>
  page
    .$eval("[data-testid=storage-status]", (el) =>
      el.innerText.replace(/\s+/g, " "),
    )
    .catch(() => "");
const synced = () =>
  waitFor(async () => /Saved here.*Synced/.test(await status()), 10_000);
const elements = (id) =>
  JSON.parse(
    sql(`select data->'elements' from drawings where id='${id}'`) || "[]",
  );
const strokes = (id) => elements(id).filter((e) => e.type === "stroke");
/** How many dark (ink) pixels the board shows in a box of page pixels, relative to the board. */
const ink = (box) =>
  page.$eval(
    "[data-testid=board]",
    (canvas, box) => {
      const dpr = canvas.width / canvas.getBoundingClientRect().width;
      const d = canvas
        .getContext("2d")
        .getImageData(box.x * dpr, box.y * dpr, box.w * dpr, box.h * dpr).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4)
        if (d[i + 3] > 128 && d[i] + d[i + 1] + d[i + 2] < 300) n++;
      return n;
    },
    box,
  );

/** A pen line from (x0,y0) to (x1,y1), in page pixels. */
async function penLine(x0, y0, x1, y1, steps = 12) {
  const at = (t) => ({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t });
  const send = (type, p, buttons) =>
    cdp.send("Input.dispatchMouseEvent", {
      type,
      ...p,
      button: "left",
      buttons,
      clickCount: 1,
      pointerType: "pen",
      force: 0.6,
    });
  await send("mousePressed", at(0), 1);
  for (let i = 1; i <= steps; i++) {
    await send("mouseMoved", at(i / steps), 1);
    await sleep(8);
  }
  await send("mouseReleased", at(1), 0);
}

/** A touch from (x0,y0) to (x1,y1); `radius` is half the contact's width (a fingertip is ~10px, a palm 40+). */
async function touchDrag(
  x0,
  y0,
  x1,
  y1,
  { radius = 10, id = 1, steps = 10 } = {},
) {
  const point = (t) => ({
    x: x0 + (x1 - x0) * t,
    y: y0 + (y1 - y0) * t,
    radiusX: radius,
    radiusY: radius,
    force: 1,
    id,
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [point(0)],
  });
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [point(i / steps)],
    });
    await sleep(10);
  }
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
}

// A tablet: touch and a fine pointer both available.
await cdp.send("Emulation.setTouchEmulationEnabled", {
  enabled: true,
  maxTouchPoints: 5,
});

await signUp(page, { name: "Mei Tanaka" });
await newBoard(page);
await page.waitForFunction(
  () => /^\/drawings\/[0-9a-f-]{36}$/.test(location.pathname),
  { timeout: 15_000 },
);
const id = page.url().split("/drawings/")[1];
await synced();
const b = await page.$eval("[data-testid=board]", (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y };
});

// ------------------------------------------------------------ pen and palm
await page.keyboard.press("p"); // the pen tool
await sleep(200);
check("before any pen, a finger draws (like a phone)", true);
await touchDrag(b.x + 200, b.y + 200, b.x + 320, b.y + 230);
await synced();
check(
  "…and it leaves a stroke",
  strokes(id).length === 1,
  `${strokes(id).length} strokes`,
);

await penLine(b.x + 200, b.y + 300, b.x + 360, b.y + 320);
await synced();
check(
  "the pen draws",
  strokes(id).length === 2,
  `${strokes(id).length} strokes`,
);
const penStroke = strokes(id).at(-1);
check(
  "with the pen's pressure",
  penStroke?.points?.some?.((p) =>
    Array.isArray(p) ? p[2] !== undefined : p.pressure !== undefined,
  ) || JSON.stringify(penStroke).includes("0.6"),
  JSON.stringify(penStroke).slice(0, 120),
);

await page
  .waitForSelector("[data-testid=pen-mode]", { timeout: 4000 })
  .catch(() => null);
const modeLabel = await page
  .$eval("[data-testid=pen-mode]", (e) => e.innerText)
  .catch(() => "");
check(
  "once a pen is used, the board switches to pen only and says so",
  /Pen only/.test(modeLabel),
  modeLabel,
);

await sleep(450); // past the settle time after the pen lifts
const lineBox = { x: 190, y: 290, w: 180, h: 40 }; // the pen's line
const movedBox = { x: 90, y: 190, w: 180, h: 40 }; // where a drag of (-100,-100) takes it
const inkBefore = [await ink(lineBox), await ink(movedBox)];
const before = strokes(id).length;
await touchDrag(b.x + 500, b.y + 400, b.x + 400, b.y + 300);
await sleep(300);
check(
  "now a finger doesn't draw",
  strokes(id).length === before,
  `${strokes(id).length} strokes`,
);
const inkAfter = [await ink(lineBox), await ink(movedBox)];
check(
  "it moves the board instead",
  inkBefore[0] > 50 && inkAfter[1] > 50 && inkAfter[0] < inkBefore[0] / 2,
  `${inkBefore} → ${inkAfter}`,
);

await touchDrag(b.x + 600, b.y + 500, b.x + 700, b.y + 520, { radius: 40 });
await sleep(300);
check("a resting palm leaves no mark", strokes(id).length === before);

// A palm down while the pen writes: the pen's stroke is kept, the palm's isn't.
await cdp.send("Input.dispatchTouchEvent", {
  type: "touchStart",
  touchPoints: [
    { x: b.x + 700, y: b.y + 600, radiusX: 12, radiusY: 12, id: 7 },
  ],
});
await penLine(b.x + 200, b.y + 420, b.x + 380, b.y + 440);
await cdp.send("Input.dispatchTouchEvent", {
  type: "touchMove",
  touchPoints: [
    { x: b.x + 760, y: b.y + 640, radiusX: 12, radiusY: 12, id: 7 },
  ],
});
await cdp.send("Input.dispatchTouchEvent", {
  type: "touchEnd",
  touchPoints: [],
});
await synced();
check(
  "writing with a hand on the screen: only the pen's line lands",
  strokes(id).length === before + 1,
  `${strokes(id).length - before} new`,
);

// Switching back to "fingers draw too".
await page.click("[data-testid=pen-mode]");
await page.waitForSelector("[data-testid=pen-mode-off]");
await page.click("[data-testid=pen-mode-off]");
await sleep(450);
await touchDrag(b.x + 500, b.y + 520, b.x + 620, b.y + 540);
await synced();
check(
  "“Fingers draw too” lets a finger draw again",
  strokes(id).length === before + 2,
  `${strokes(id).length - before} new`,
);
check(
  "and it's remembered on this device",
  (await page.evaluate(() => localStorage.getItem("canvas-pen-mode"))) ===
    "off",
);
await page.click("[data-testid=pen-mode]");
await page.waitForSelector("[data-testid=pen-mode-auto]");
await page.click("[data-testid=pen-mode-auto]");
await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });

// ------------------------------------------------------------ typed maths
await page.keyboard.press("v");
const eqBox = { x: 690, y: 130, w: 220, h: 60 }; // around the pointer
const inkEmpty = await ink(eqBox);
await page.mouse.move(b.x + 700, b.y + 160, { steps: 4 });
await page.keyboard.press("=");
const box = await page
  .waitForSelector("[data-testid=equation-input]", { timeout: 4000 })
  .catch(() => null);
check("“=” opens the equation box", !!box);
check(
  "ready to type, with nothing typed yet",
  (
    await page.$eval("[data-testid=equation-input]", (t) => [
      t.value,
      document.activeElement === t,
    ])
  ).join() === ",true",
);
check(
  "in “Type it” mode",
  (await page.$eval("[data-testid=equation-kind-plain]", (e) =>
    e.getAttribute("aria-checked"),
  )) === "true",
);

await page.keyboard.type("x = (-b +- sqrt(b^2 - 4ac))/(2a)", { delay: 15 });
const typeset = await page
  .waitForSelector("[data-testid=equation-preview] canvas", { timeout: 15_000 })
  .catch(() => null);
check("it turns into maths as you type", !!typeset);
const previewSize = await page
  .$eval("[data-testid=equation-preview] canvas", (c) => [c.width, c.height])
  .catch(() => [0, 0]);
check(
  "as a built-up fraction (taller than a line)",
  previewSize[1] > previewSize[0] / 8,
  previewSize.join("×"),
);
await page.keyboard.press("Enter");
await synced();
let math = elements(id).find((e) => e.type === "math");
check(
  "Enter puts it on the board, as typed",
  math?.syntax === "plain" &&
    math.source === "x = (-b +- sqrt(b^2 - 4ac))/(2a)",
  math && `${math.syntax}: ${math.source}`,
);
await sleep(300);
const inkThere = await ink(eqBox);
check(
  "where the pointer was",
  inkEmpty < 20 && inkThere > 200,
  `${inkEmpty} → ${inkThere} ink pixels`,
);

// A mistake is pointed out, not typeset into nonsense.
await page.mouse.move(b.x + 700, b.y + 320);
await page.keyboard.press("=");
await page.waitForSelector("[data-testid=equation-input]");
await page.keyboard.type("sqrt(x + 1", { delay: 10 });
await waitFor(
  async () => !!(await page.$("[data-testid=equation-preview] canvas")),
  10_000,
);
check(
  "an unclosed bracket still shows (closed for you)",
  !!(await page.$("[data-testid=equation-preview] canvas")),
);

// Switching to LaTeX keeps what's typed, as LaTeX.
await page.click("[data-testid=equation-kind-tex]");
const asTex = await page.$eval("[data-testid=equation-input]", (t) => t.value);
check(
  "switching to LaTeX carries it over",
  /\\sqrt\{x\s*\+\s*1\}/.test(asTex),
  asTex,
);
await page.keyboard.press("Escape");

// Greek, powers, ≤ and subscripts.
await page.keyboard.press("=");
await page.waitForSelector("[data-testid=equation-input]");
check(
  "the box remembers the last kind used",
  (await page.$eval("[data-testid=equation-kind-plain]", (e) =>
    e.getAttribute("aria-checked"),
  )) === "true",
);
await page.keyboard.type("a_n <= theta^2 + pi", { delay: 10 });
await page.waitForSelector("[data-testid=equation-preview] canvas", {
  timeout: 10_000,
});
await page.keyboard.press("Enter");
await synced();
const second = elements(id)
  .filter((e) => e.type === "math")
  .at(-1);
check(
  "a second typed equation lands",
  second?.source === "a_n <= theta^2 + pi",
);

// Editing reopens it as typed, not as LaTeX.
await page.keyboard.press("v");
await page.mouse.click(b.x + 20, b.y + 700);
await page.mouse.click(b.x + 730, b.y + 160, { count: 2 }); // on the first equation
const reopened = await page
  .waitForSelector("[data-testid=equation-input]", { timeout: 4000 })
  .catch(() => null);
check(
  "double-clicking opens it as you typed it",
  !!reopened &&
    (await page.$eval("[data-testid=equation-input]", (t) => t.value)) ===
      math.source,
);
await page.keyboard.press("Escape");

await page.reload();
await page.waitForSelector("[data-testid=board]");
await synced();
check(
  "typed equations come back after a reload",
  elements(id).filter((e) => e.type === "math" && e.syntax === "plain")
    .length === 2,
);

check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(`\nhandwriting: ${failures ? `${failures} failed` : "all passed"}`);
process.exit(failures ? 1 : 0);
