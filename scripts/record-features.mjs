// Records the short looping videos on the pricing page: the real app, driven
// by puppeteer, with a visible pointer, against `npm start` with the mock AI
// (e2e/mock-ai.mjs) and the e2e database, the same setup as the e2e suites.
//
//   node scripts/record-features.mjs              # every video
//   node scripts/record-features.mjs math-check   # just one
//
// Each video lands in public/features/<name>.mp4 with a poster image beside
// it (<name>.webp). Needs ffmpeg on the PATH.
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync, readdirSync } from "node:fs";
import path from "node:path";

nextEnv.loadEnvConfig(process.cwd());
const { BASE, signUp, sleep, sql } = await import("../e2e/helpers.mjs");
const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
const OUT = path.join(process.cwd(), "public/features");
const AI = (process.env.AI_BASE_URL ?? "http://localhost:4010/v1").replace(/\/v1\/?$/, "");
// Recorded at 1440 × 900 so the canvas shows beside the side panels, and
// scaled to 1280 × 800.
const VW = 1440;
const VH = 900;
const W = 1280;
const H = 800;
mkdirSync(OUT, { recursive: true });

// ------------------------------------------------------------ the pointer
// A drawn arrow that follows the (synthetic) mouse, with a ripple on each press,
// so a viewer can see what's being clicked.
const POINTER = () => {
  // No seasonal decorations: the videos stay up all year.
  try {
    localStorage.setItem("canvas-seasonal", "off");
  } catch {}
  const install = () => {
    if (document.getElementById("rec-pointer")) return;
    const p = document.createElement("div");
    p.id = "rec-pointer";
    p.style.cssText =
      "position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);transition:transform 40ms linear";
    p.innerHTML =
      '<svg width="26" height="28" viewBox="0 0 22 24"><path d="M2 2 L18 12 L10 13.5 L6.5 21 Z" fill="#201f24" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.documentElement.appendChild(p);
    const move = (e) => (p.style.transform = `translate(${e.clientX - 3}px, ${e.clientY - 3}px)`);
    addEventListener("pointermove", move, true);
    addEventListener(
      "pointerdown",
      (e) => {
        move(e);
        const r = document.createElement("div");
        r.style.cssText = `position:fixed;left:${e.clientX - 16}px;top:${e.clientY - 16}px;width:32px;height:32px;border-radius:50%;border:3px solid #277c78;z-index:2147483646;pointer-events:none;transition:transform .45s ease-out,opacity .45s ease-out`;
        document.documentElement.appendChild(r);
        requestAnimationFrame(() => {
          r.style.transform = "scale(1.8)";
          r.style.opacity = "0";
        });
        setTimeout(() => r.remove(), 500);
      },
      true,
    );
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", install);
  else install();
};

// ------------------------------------------------------------ capture
async function record(page, name, act, { posterAt = "end" } = {}) {
  const dir = `/tmp/rec-${name}`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const cdp = await page.createCDPSession();
  const frames = [];
  cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
    const file = path.join(dir, `${String(frames.length).padStart(5, "0")}.jpg`);
    writeFileSync(file, Buffer.from(data, "base64"));
    frames.push({ file, t: metadata.timestamp });
    await cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: VW, maxHeight: VH, everyNthFrame: 1 });
  const t0 = Date.now() / 1000;
  await act();
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast");
  await sleep(200);
  if (!frames.length) throw new Error(`${name}: no frames`);

  // Hold each frame until the next one came, and the last until the end.
  const lines = [];
  frames.forEach((f, i) => {
    const next = frames[i + 1]?.t ?? t1 - t0 + frames[0].t;
    lines.push(`file '${f.file}'`, `duration ${Math.max(0.001, next - f.t).toFixed(3)}`);
  });
  lines.push(`file '${frames.at(-1).file}'`);
  writeFileSync(path.join(dir, "list.txt"), lines.join("\n"));
  const mp4 = path.join(OUT, `${name}.mp4`);
  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", path.join(dir, "list.txt"),
    "-vf", `scale=${W}:${H}:flags=lanczos,format=yuv420p`, "-r", "30",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "30", "-profile:v", "high", "-movflags", "+faststart", "-an", mp4,
  ]);
  const poster = posterAt === "end" ? frames.at(-1).file : frames[Math.floor(frames.length * posterAt)].file;
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", poster, "-vf", `scale=${W}:${H}`, "-quality", "80", path.join(OUT, `${name}.webp`)]);
  const secs = (t1 - t0).toFixed(1);
  console.log(`${name}: ${frames.length} frames, ${secs}s → public/features/${name}.mp4`);
}

// ------------------------------------------------------------ helpers for driving the editor
async function waitFor(fn, timeout = 10_000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const v = await fn();
    if (v) return v;
    await sleep(120);
  }
  return false;
}

/** Glides the pointer there, the way a hand would, then clicks. */
async function moveTo(page, x, y, steps = 18) {
  await page.mouse.move(x, y, { steps });
}
async function clickAt(page, x, y) {
  await moveTo(page, x, y);
  await sleep(120);
  await page.mouse.click(x, y);
}
async function clickEl(page, handleOrSelector) {
  const el = typeof handleOrSelector === "string" ? await page.waitForSelector(handleOrSelector, { visible: true }) : handleOrSelector;
  // Panels scroll: bring it into view first, as a person would.
  if (await el.evaluate((n) => { const r = n.getBoundingClientRect(); return r.top < 0 || r.bottom > innerHeight; })) {
    await el.evaluate((n) => n.scrollIntoView({ block: "center" }));
    await sleep(350);
  }
  const box = await el.boundingBox();
  await clickAt(page, box.x + box.width / 2, box.y + box.height / 2);
}
const panelButton = async (page, text) => {
  const [el] = await page.$$(
    `xpath/.//*[@data-ui='side-panel']//button[not(@hidden)][contains(normalize-space(), '${text}')][not(ancestor::*[@hidden])]`,
  );
  if (!el) throw new Error(`no panel button "${text}"`);
  return el;
};
const panelTab = async (page, name) => {
  const [el] = await page.$$(`xpath/.//*[@data-ui='side-panel']//button[@role='tab'][normalize-space()='${name}']`);
  if (!el) throw new Error(`no tab "${name}"`);
  return el;
};
async function selectAll(page) {
  await page.keyboard.down("Control");
  await page.keyboard.press("a");
  await page.keyboard.up("Control");
}
async function retype(page, selector, value) {
  await clickEl(page, selector);
  await selectAll(page);
  await page.keyboard.press("Backspace");
  await page.keyboard.type(value, { delay: 70 });
}
async function board(page) {
  return page.$eval("[data-testid=board]", (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });
}
async function equation(page, x, y, tex) {
  await page.keyboard.press("m");
  await clickAt(page, x, y);
  await page.waitForSelector("[aria-label='Equation in LaTeX']");
  await page.type("[aria-label='Equation in LaTeX']", tex, { delay: 55 });
  await page.waitForSelector("[data-testid=equation-preview] canvas", { timeout: 15_000 });
  await sleep(250);
  await page.keyboard.press("Enter");
  await sleep(300);
}

async function newMember(browser, name) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width: VW, height: VH, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument(POINTER);
  const user = await signUp(page, { name });
  return { page, user, context };
}
async function newDrawing(page, title) {
  await Promise.all([page.waitForNavigation({ waitUntil: "load" }), page.click("main form button[type=submit]")]);
  await page.waitForFunction(() => /^\/drawings\/[0-9a-f-]{36}$/.test(location.pathname), { timeout: 15_000 });
  const id = page.url().split("/drawings/")[1];
  if (title) {
    sql(`update drawings set title = '${title}' where id = '${id}'`);
    await page.reload({ waitUntil: "load" });
  }
  await page.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15_000 });
  await sleep(800);
  return id;
}
/** The selection toolbar's (or any visible) button with this text. */
const anyButton = async (page, text) => {
  const [el] = await page.$$(`xpath/.//button[not(@hidden)][contains(normalize-space(), '${text}')][not(ancestor::*[@hidden])]`);
  if (!el) throw new Error(`no button "${text}"`);
  return el;
};
async function openMathTools(page) {
  await clickEl(page, "[data-testid=math-tools-button]");
  await page.waitForSelector("[data-testid=math-panel]");
  await sleep(600);
}

// ------------------------------------------------------------ the videos
const VIDEOS = {
  /** Lasso the working; the AI marks the step that slipped. */
  "math-check": async (browser) => {
    const { page } = await newMember(browser, "Maya Lopez");
    await newDrawing(page, "Algebra homework");
    const b = await board(page);
    await page.mouse.move(b.x + b.w / 2, b.y + b.h / 2);
    await record(page, "math-check", async () => {
      await sleep(400);
      await equation(page, b.x + 340, b.y + 170, "2x + 3 = 11");
      await equation(page, b.x + 340, b.y + 260, "2x = 14");
      await equation(page, b.x + 340, b.y + 350, "x = 7");
      await page.keyboard.press("Escape");
      await sleep(300);
      await clickEl(page, "header button:has(> svg.lucide-sparkles)");
      await sleep(500);
      // Loop around the three lines.
      const loop = [
        [b.x + 250, b.y + 110],
        [b.x + 640, b.y + 105],
        [b.x + 700, b.y + 250],
        [b.x + 640, b.y + 420],
        [b.x + 250, b.y + 425],
        [b.x + 200, b.y + 260],
        [b.x + 252, b.y + 114],
      ];
      await moveTo(page, ...loop[0]);
      await page.mouse.down();
      for (const p of loop.slice(1)) await page.mouse.move(p[0], p[1], { steps: 14 });
      await page.mouse.up();
      await page.waitForSelector("section[aria-label='Math check'] [data-ui=badge]", { timeout: 15_000 });
      await sleep(3200);
    });
    await page.browserContext().close();
  },
  /** Solve a triangle and draw it; then an exact trig value and the unit circle. */
  geometry: async (browser) => {
    const { page } = await newMember(browser, "Leo Park");
    await newDrawing(page, "Trig review");
    const b = await board(page);
    await page.mouse.move(b.x + 300, b.y + 300);
    await record(page, "geometry", async () => {
      await sleep(400);
      await openMathTools(page);
      await sleep(700);
      await clickEl(page, await panelButton(page, "3, 4, 5"));
      await waitFor(async () => (await page.$eval("[data-testid=tri-out-C]", (e) => e.innerText).catch(() => "")) === "90°");
      await sleep(1100);
      await clickEl(page, await panelButton(page, "Draw it on the canvas"));
      await sleep(1600);
      await clickEl(page, await panelTab(page, "Trig"));
      await sleep(500);
      const [cos] = await page.$$("xpath/.//*[@data-ui='side-panel']//button[@role='radio'][normalize-space()='cos']");
      await clickEl(page, cos);
      const [rad] = await page.$$("xpath/.//*[@data-ui='side-panel']//button[@role='radio'][normalize-space()='Radians']");
      await clickEl(page, rad);
      await retype(page, "[data-testid=trig-angle]", "5pi/4");
      await waitFor(async () => /quadrant\sIII/.test(await page.$eval("[data-ui=side-panel]", (p) => p.innerText)));
      await sleep(1300);
      await clickEl(page, await panelButton(page, "Draw the unit circle"));
      await sleep(3000);
    });
    await page.browserContext().close();
  },

  /** A two-column proof checked by the AI, a bad reason caught, then onto the canvas. */
  proof: async (browser) => {
    const { page } = await newMember(browser, "Ava Brooks");
    await newDrawing(page, "Geometry proofs");
    const b = await board(page);
    await page.mouse.move(b.x + 300, b.y + 300);
    await record(page, "proof", async () => {
      await sleep(400);
      await openMathTools(page);
      await clickEl(page, await panelTab(page, "Proofs"));
      await sleep(900);
      await clickEl(page, await panelButton(page, "Check with AI"));
      await waitFor(async () => /The proof holds/.test(await page.$eval("[data-testid=proof-verdict]", (e) => e.innerText).catch(() => "")), 15_000);
      await sleep(1400);
      await retype(page, "[aria-label='Reason 3']", "Because I said so");
      await sleep(400);
      await clickEl(page, await panelButton(page, "Check with AI"));
      await waitFor(async () => /Not there yet/.test(await page.$eval("[data-testid=proof-verdict]", (e) => e.innerText).catch(() => "")), 15_000);
      await sleep(1800);
      await clickEl(page, await panelButton(page, "Add to canvas"));
      await sleep(3000);
    });
    await page.browserContext().close();
  },

  /** The drawing's equations become a worksheet with an answer key, then pages on the canvas. */
  worksheet: async (browser) => {
    const { page } = await newMember(browser, "Noah Kim");
    await newDrawing(page, "Equations practice");
    const b = await board(page);
    await equation(page, b.x + 200, b.y + 180, "2x + 3 = 11");
    await equation(page, b.x + 200, b.y + 270, "x^2 - 9 = 0");
    await page.keyboard.press("Escape");
    await page.mouse.move(b.x + 500, b.y + 400);
    await fetch(`${AI}/__test/worksheet`, {
      method: "POST",
      body: JSON.stringify({
        answers: { "2x + 3 = 11": "x = 4", "x^2 - 9 = 0": "x = \\pm 3" },
        extra: [
          { prompt: "3x - 5 = 16", answer: "x = 7" },
          { prompt: "x^2 - 25 = 0", answer: "x = \\pm 5" },
        ],
      }),
    });
    await record(page, "worksheet", async () => {
      await sleep(500);
      await page.keyboard.press("/");
      await page.waitForSelector("[data-testid=tool-search] input", { timeout: 5000 });
      await page.type("[data-testid=tool-search] input", "worksheet", { delay: 70 });
      await sleep(400);
      await page.keyboard.press("Enter");
      await page.waitForSelector("[data-testid=math-panel]");
      await sleep(1100);
      await page.select("[data-testid=ws-more]", "2").catch(() => {});
      await clickEl(page, await panelButton(page, "Make worksheet"));
      await waitFor(async () => (await page.$$("[data-testid=ws-answer]")).length > 0, 15_000);
      await sleep(1800);
      await clickEl(page, await panelButton(page, "Put on the canvas"));
      await sleep(900);
      // Close the panel and zoom out to see the pages.
      await clickEl(page, "[data-ui=side-panel] > button.absolute");
      await sleep(300);
      await page.keyboard.down("Shift");
      await page.keyboard.press("Digit1");
      await page.keyboard.up("Shift");
      await sleep(3000);
    });
    await fetch(`${AI}/__test/worksheet`, { method: "POST", body: "{}" });
    await page.browserContext().close();
  },

  /** Molar mass, balancing an equation onto the canvas, and the periodic table. */
  chemistry: async (browser) => {
    const { page } = await newMember(browser, "Priya Shah");
    await newDrawing(page, "Chem lab notes");
    const b = await board(page);
    await page.mouse.move(b.x + 300, b.y + 300);
    const panel = "[data-ui=side-panel]";
    await record(page, "chemistry", async () => {
      await sleep(400);
      await clickEl(page, "button[aria-label=Chemistry]");
      await page.waitForSelector(panel);
      await sleep(700);
      await retype(page, `${panel} input[placeholder^='e.g.']`, "Ca(OH)2");
      await waitFor(async () => /74\.09/.test(await page.$eval("[data-testid=molar-mass]", (e) => e.innerText).catch(() => "")));
      await sleep(600);
      await retype(page, "[aria-label='Mass in grams']", "37.046");
      await sleep(1300);
      await clickEl(page, await panelButton(page, "Balance"));
      await sleep(400);
      await retype(page, `${panel} input[placeholder='Fe + O2 -> Fe2O3']`, "Al + HCl -> AlCl3 + H2");
      await waitFor(async () => /2AlCl/.test(await page.$eval("[data-testid=balanced]", (e) => e.innerText).catch(() => "")));
      await sleep(1300);
      await clickEl(page, await panelButton(page, "Add to canvas"));
      await sleep(1200);
      await clickEl(page, await panelButton(page, "Periodic table"));
      await sleep(600);
      await clickEl(page, "button[aria-label='Iron, Fe, atomic number 26']");
      await sleep(2600);
    });
    await page.browserContext().close();
  },

  /** A card from a selection, then reviewing it on the study page. */
  flashcards: async (browser) => {
    const { page } = await newMember(browser, "Sam Rivera");
    await newDrawing(page, "Bio and chem");
    const b = await board(page);
    await equation(page, b.x + 260, b.y + 220, "6CO_2 + 6H_2O \\rightarrow C_6H_{12}O_6 + 6O_2");
    await page.keyboard.press("Escape");
    await page.keyboard.press("v");
    await page.mouse.move(b.x + 700, b.y + 500);
    await record(page, "flashcards", async () => {
      await sleep(400);
      await clickAt(page, b.x + 330, b.y + 232);
      await sleep(600);
      await clickEl(page, await anyButton(page, "Flashcard"));
      await page.waitForSelector("[aria-label='Front text']");
      await sleep(500);
      await page.type("[aria-label='Front text']", "Photosynthesis, balanced?", { delay: 60 });
      await sleep(500);
      await clickEl(page, await anyButton(page, "Save card"));
      await page.waitForSelector("[role=dialog]", { hidden: true });
      await sleep(600);
      await page.goto(`${BASE}/study`, { waitUntil: "networkidle0" });
      await page.mouse.move(640, 420);
      await sleep(1300);
      const show = await anyButton(page, "Show").catch(() => null);
      if (show) await clickEl(page, show);
      else await page.keyboard.press(" ");
      await page.waitForSelector("[data-testid=study-card] hr");
      await sleep(1600);
      const good = await anyButton(page, "Good").catch(() => null);
      if (good) await clickEl(page, good);
      else await page.keyboard.press("2");
      await sleep(2400);
    });
    await page.browserContext().close();
  },

  /** Two people on one drawing: her pointer, her strokes and her equation, live. */
  together: async (browser) => {
    const { page: a } = await newMember(browser, "Maya Chen");
    const id = await newDrawing(a, "Study group: kinematics");
    const { page: b, user: sam } = await newMember(browser, "Sam Rivera");
    sql(`insert into drawing_members (drawing_id, user_id, role) values ('${id}', '${sam.id}', 'editor')`);
    await b.goto(`${BASE}/drawings/${id}`, { waitUntil: "load" });
    await b.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15_000 });
    await a.bringToFront();
    await waitFor(() => a.$("[data-testid=peers][aria-label*='Sam Rivera']"), 10_000);
    const ra = await board(a);
    const rb = await board(b);
    await a.mouse.move(ra.x + 900, ra.y + 480);
    await record(a, "together", async () => {
      await sleep(500);
      // Maya writes the question.
      await equation(a, ra.x + 160, ra.y + 140, "v = u + at");
      await a.mouse.move(ra.x + 600, ra.y + 420, { steps: 20 });
      // Sam's pointer comes over and he works it out, live on her screen.
      for (let i = 0; i <= 10; i++) await b.mouse.move(rb.x + 700 - i * 30, rb.y + 420 - i * 14, { steps: 2 }).then(() => sleep(30));
      // An arrow from the question down to where his answer goes.
      await b.keyboard.press("p");
      const stroke = async (points) => {
        await b.mouse.move(...points[0]);
        await b.mouse.down();
        for (const [x, y] of points.slice(1)) {
          await b.mouse.move(x, y, { steps: 3 });
          await sleep(30);
        }
        await b.mouse.up();
        await sleep(120);
      };
      const ax = rb.x + 230;
      await stroke(Array.from({ length: 12 }, (_, i) => [ax + Math.sin(i / 3.5) * 10, rb.y + 196 + i * 9]));
      await stroke([[ax - 14, rb.y + 284], [ax + 2, rb.y + 298], [ax + 16, rb.y + 282]]);
      await sleep(400);
      await b.bringToFront();
      await equation(b, rb.x + 170, rb.y + 320, "v = 3 + 2(4) = 11\\ \\text{m/s}");
      await a.bringToFront();
      await sleep(700);
      // Maya circles his answer.
      await a.keyboard.press("p");
      const c = [ra.x + 352, ra.y + 342];
      await a.mouse.move(c[0] + 205, c[1], { steps: 12 });
      await a.mouse.down();
      for (let i = 1; i <= 28; i++) {
        const t = (i / 28) * Math.PI * 2.1;
        await a.mouse.move(c[0] + Math.cos(t) * 205, c[1] + Math.sin(t) * 44, { steps: 2 });
        await sleep(25);
      }
      await a.mouse.up();
      await sleep(900);
      // Sam asks in the chat, pointing at what he means; Maya answers.
      await b.click("[data-testid=drawing-chat-button]");
      await b.waitForSelector("[data-testid=drawing-chat-input]");
      await sleep(500);
      await b.click("[data-testid=drawing-chat-point-here]");
      await b.type("[data-testid=drawing-chat-input]", "Is it 11 m/s up or down the slope?");
      await b.keyboard.press("Enter");
      await waitFor(() => a.$("[data-testid=drawing-chat-unread]"));
      await sleep(1600);
      await clickEl(a, "[data-testid=drawing-chat-button]");
      await a.waitForSelector("[data-testid=drawing-chat-input]");
      await sleep(900);
      await a.type("[data-testid=drawing-chat-input]", "Down it: a is +2 m/s² that way", { delay: 45 });
      await sleep(300);
      await a.keyboard.press("Enter");
      await sleep(1200);
      await b.type("[data-testid=drawing-chat-input]", "Got it, thanks!");
      await b.keyboard.press("Enter");
      await sleep(2600);
    });
    await a.browserContext().close();
    await b.browserContext().close();
  },

  /** A 3D surface turned by dragging, then a number line with an inequality. */
  graphs: async (browser) => {
    const { page } = await newMember(browser, "Leo Park");
    await newDrawing(page, "Functions");
    const b = await board(page);
    await page.mouse.move(b.x + 700, b.y + 500);
    const done = async () => clickEl(page, await anyButton(page, "Done"));
    await record(page, "graphs", async () => {
      await sleep(500);
      await page.keyboard.press("g");
      const g = [b.x + 300, b.y + 230];
      await clickAt(page, ...g);
      await page.waitForSelector("[aria-label='Function 1']");
      await sleep(600);
      await clickEl(page, "[aria-label='Kind of line 1']");
      await page.select("[aria-label='Kind of line 1']", "surface");
      await sleep(400);
      await retype(page, "[aria-label='Function 1']", "sin(x) cos(y)");
      await page.waitForSelector("[data-testid=graph-view]");
      for (const f of ["x from", "y from"]) await retype(page, `[aria-label='${f}']`, "-3");
      for (const f of ["x to", "y to"]) await retype(page, `[aria-label='${f}']`, "3");
      await sleep(900);
      // Drag the surface round.
      await moveTo(page, g[0] - 60, g[1]);
      await page.mouse.down();
      for (let i = 1; i <= 26; i++) {
        await page.mouse.move(g[0] - 60 + i * 6, g[1] + Math.sin(i / 5) * 14);
        await sleep(30);
      }
      await page.mouse.up();
      await sleep(900);
      await done();
      await sleep(800);
      await page.keyboard.press("b");
      const n = [b.x + 360, b.y + 600];
      await clickAt(page, ...n);
      await page.waitForSelector("[data-testid=graph-points]");
      await sleep(700);
      const nl = await (await page.$("[role=dialog][aria-label=Graph]")).boundingBox();
      for (const x of [n[0] - 220, n[0] - 90]) if (x < nl.x - 10 || x > nl.x + nl.width + 10) await clickAt(page, x, n[1]);
      await sleep(500);
      await clickEl(page, await anyButton(page, "Add an interval"));
      await page.type("[aria-label='Interval 1']", "-2 < x <= 3", { delay: 70 });
      await sleep(1400);
      await done();
      await clickAt(page, b.x + b.w - 160, b.y + b.h - 160);
      await sleep(2600);
    });
    await page.browserContext().close();
  },

  /** A code block: a few lines of JavaScript, run on the page, then on the canvas. */
  code: async (browser) => {
    const { page } = await newMember(browser, "Noah Kim");
    await newDrawing(page, "Physics lab");
    const b = await board(page);
    await page.mouse.move(b.x + 500, b.y + 400);
    await record(page, "code", async () => {
      await sleep(500);
      await page.keyboard.press("q");
      await page.waitForSelector("[data-testid=code-editor] .cm-content", { timeout: 10_000 });
      await sleep(700);
      await clickEl(page, "[data-testid=code-lang]");
      await page.select("[data-testid=code-lang]", "javascript");
      await sleep(500);
      await clickEl(page, "[data-testid=code-editor] .cm-content");
      await selectAll(page);
      await page.keyboard.press("Backspace");
      const lines = ["const g = 9.81;", "for (const t of [1, 2, 3, 4]) {", "const d = g * t * t / 2;", "console.log(`${t} s: fell ${d.toFixed(1)} m`);"];
      for (const [i, line] of lines.entries()) {
        await page.keyboard.type(line, { delay: 28 });
        if (i < lines.length - 1) await page.keyboard.press("Enter");
      }
      await sleep(400);
      await clickEl(page, "[data-testid=code-run]");
      await waitFor(async () => /78\.5/.test(await page.$eval("[data-testid=code-output]", (d) => d.innerText).catch(() => "")));
      await sleep(1800);
      await clickEl(page, "[data-testid=code-done]");
      await sleep(600);
      await clickAt(page, b.x + 60, b.y + b.h - 120);
      await sleep(2600);
    });
    await page.browserContext().close();
  },

  /** A circuit solved and drawn, then a free-body diagram. */
  physics: async (browser) => {
    const { page } = await newMember(browser, "Priya Shah");
    await newDrawing(page, "Physics homework");
    const b = await board(page);
    await page.mouse.move(b.x + 300, b.y + 300);
    await record(page, "physics", async () => {
      await sleep(400);
      await openMathTools(page);
      await clickEl(page, await panelTab(page, "Circuits"));
      await page.waitForSelector("[data-testid=circuit-voltages]");
      await sleep(1600);
      await clickEl(page, "[data-testid=circuit-add]");
      await sleep(1800);
      await clickEl(page, await panelTab(page, "Forces"));
      await sleep(600);
      await clickEl(page, await panelButton(page, "Block on a 30° slope"));
      await page.waitForSelector("[data-testid=force-summary]");
      await sleep(1400);
      // Somewhere empty for it: down the page.
      await page.mouse.move(b.x + 300, b.y + 400);
      for (let i = 0; i < 6; i++) {
        await page.mouse.wheel({ deltaY: 110 });
        await sleep(40);
      }
      await sleep(300);
      await clickEl(page, "[data-testid=force-add]");
      await sleep(1600);
      await clickEl(page, "[data-ui=side-panel] > button.absolute");
      await sleep(300);
      await page.keyboard.down("Shift");
      await page.keyboard.press("Digit1");
      await page.keyboard.up("Shift");
      await sleep(2800);
    });
    await page.browserContext().close();
  },

  /**
   * AI assistant drawing on an open drawing through the API, the way the plugin and
   * MCP server do: each add_to_drawing call appears live as it lands.
   */
  /** Loop around some working, Ask AI, Check my work, and put the answer on the canvas. */
  "ai-chat": async (browser) => {
    const { page } = await newMember(browser, "Maya Lopez");
    await newDrawing(page, "Algebra homework");
    await fetch(`${AI}/__test/chat`, {
      method: "POST",
      body: JSON.stringify({
        delay: 2600,
        reply:
          "Nearly there! **Line 2** is where it slips: taking 3 from both sides of $2x + 3 = 11$ leaves 8, not 14.\n\n$$2x = 11 - 3 = 8$$\n\nSo $x = 4$. Check it: $2(4) + 3 = 11$ ✓",
      }),
    });
    const b = await board(page);
    await equation(page, b.x + 300, b.y + 190, "2x + 3 = 11");
    await equation(page, b.x + 300, b.y + 280, "2x = 14");
    await equation(page, b.x + 300, b.y + 370, "x = 7");
    await page.keyboard.press("Escape");
    await page.mouse.move(b.x + 560, b.y + 560);
    await sleep(500);
    await record(page, "ai-chat", async () => {
      await sleep(500);
      await page.keyboard.press("s"); // the lasso
      await sleep(300);
      const loop = [
        [b.x + 210, b.y + 130],
        [b.x + 600, b.y + 125],
        [b.x + 660, b.y + 270],
        [b.x + 600, b.y + 440],
        [b.x + 210, b.y + 445],
        [b.x + 160, b.y + 280],
        [b.x + 212, b.y + 134],
      ];
      await moveTo(page, ...loop[0]);
      await page.mouse.down();
      for (const p of loop.slice(1)) await page.mouse.move(p[0], p[1], { steps: 12 });
      await page.mouse.up();
      await sleep(600);
      await clickEl(page, "[data-testid=ask-ai]");
      await page.waitForSelector("[data-testid=ai-chat-attachment]", { timeout: 10_000 });
      await sleep(1000);
      await clickEl(page, await page.$("xpath/.//*[@data-testid='ai-chat-attachment']//button[normalize-space()='Check my work']"));
      await page.waitForSelector("[data-testid=ai-chat-answer]", { timeout: 20_000 });
      await sleep(2600);
      await clickEl(page, "[data-testid=ai-chat-add]");
      await sleep(1400);
      // Click off it, so its menu doesn't hide the working.
      await clickAt(page, b.x + 60, b.y + 80);
      await sleep(2200);
    });
    await fetch(`${AI}/__test/chat`, { method: "POST", body: "{}" });
    await page.browserContext().close();
  },
  assistant: async (browser) => {
    const { createHash, randomBytes } = await import("node:crypto");
    const { page, user } = await newMember(browser, "Maya Chen");
    const id = await newDrawing(page, "Quadratics");
    const token = `stb_${randomBytes(24).toString("base64url")}`;
    sql(
      `insert into api_tokens (user_id, name, token_hash, prefix) values ('${user.id}', 'coding assistants', '${createHash("sha256").update(token).digest("hex")}', '${token.slice(0, 10)}')`,
    );
    const add = async (items, place) => {
      const res = await fetch(`${BASE}/api/v1/drawings/${id}/items`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ items, place }),
      });
      if (res.status !== 201) throw new Error(`assistant: ${res.status} ${await res.text()}`);
    };
    const r = await board(page);
    await page.mouse.move(r.x + r.w - 120, r.y + r.h - 90);
    await record(page, "assistant", async () => {
      await sleep(900);
      await add([{ type: "text", text: "Solving x² − 5x + 6 = 0", size: 52 }], { x: -380, y: 0 });
      await sleep(1100);
      await add([{ type: "math", latex: "x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}" }], { x: -380, y: 110 });
      await sleep(1000);
      await add([{ type: "math", latex: "x = \\frac{5 \\pm \\sqrt{25 - 24}}{2} = \\frac{5 \\pm 1}{2}" }], { x: -380, y: 230 });
      await sleep(1000);
      await add([{ type: "math", latex: "x = 2 \\quad \\text{or} \\quad x = 3" }], { x: -380, y: 350 });
      await sleep(1000);
      await add([{ type: "graph", functions: ["x^2 - 5x + 6"], xRange: [-1, 6], yRange: [-1, 6], w: 420, h: 320 }], { x: 300, y: 100 });
      await sleep(1000);
      await add([{ type: "note", text: "The roots are where the curve crosses the x-axis: 2 and 3.", w: 300 }], { x: -380, y: 440 });
      await sleep(3000);
    });
    await page.browserContext().close();
  },
};

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--hide-scrollbars"] });
const only = process.argv.slice(2);
try {
  for (const [name, run] of Object.entries(VIDEOS)) {
    if (only.length && !only.includes(name)) continue;
    await run(browser);
  }
} finally {
  await browser.close();
}
console.log(readdirSync(OUT).join(", "));
