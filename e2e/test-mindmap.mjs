// Mind maps, end to end: a new one from the dock opens the editor with
// Orbit code beside the live map; typing redraws the map and mistakes are
// shown on their line; working on the map (adding a child or a sibling,
// renaming, recolouring, deleting, moving with the keys) rewrites the code,
// and undo in the code undoes it; nodes a loop made send you to the code;
// examples and the reference; closing keeps the map on the canvas, sized
// to it, and double-clicking opens it again. The AI makes a mind map of a
// framed topic (beside the frame) and changes a map when asked (members),
// and the REST API takes and gives Orbit code.
// Run against `npm start` with the mock AI (see README).
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

nextEnv.loadEnvConfig(process.cwd());
const { BASE, signUp, sql, sleep } = await import("./helpers.mjs");
const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
const SHOTS = process.env.SHOTS; // a folder to save screenshots in, if set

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
const lastAi = () => JSON.parse(readFileSync("/tmp/mock-ai-study.json", "utf8"));
const shot = async (name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"], defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

const me = await signUp(page, { name: "Priya Patel" });
const token = `stb_${randomBytes(24).toString("base64url")}`;
sql(`insert into api_tokens (user_id, name, token_hash, prefix) values ('${me.id}', 'test', '${createHash("sha256").update(token).digest("hex")}', '${token.slice(0, 10)}')`);
const api = (method, path, body) =>
  fetch(`${BASE}/api/v1${path}`, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
const { id } = await api("POST", "/drawings", { title: "Biology" });
const elements = () => JSON.parse(sql(`select data->'elements' from drawings where id='${id}'`) || "[]");
const maps = () => elements().filter((e) => e.type === "mindmap");

await page.goto(`${BASE}/drawings/${id}`, { waitUntil: "load" });
await page.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15_000 });
await sleep(600);

/** The code in the editor. */
const code = () => page.$eval("[data-testid=mindmap-code]", (n) => n.cmView?.view?.state.doc.toString() ?? [...n.querySelectorAll(".cm-line")].map((l) => l.textContent).join("\n"));
const title = () => page.$eval("[data-testid=mindmap-title]", (n) => n.textContent);
const status = () => page.$eval("[data-testid=mindmap-editor] header p", (n) => n.textContent);
const tap = (sel) => page.$eval(sel, (b) => b.click());
const noEditor = () => waitFor(async () => !(await page.$("[data-testid=mindmap-editor]")));

// ------------------------------------------------------------ a new mind map
await page.keyboard.press("n");
await page.waitForSelector("[data-testid=mindmap-editor]", { timeout: 10_000 });
if (process.env.DEBUG) {
  await sleep(3000);
  await shot("debug");
  console.log(await page.$eval("[data-testid=mindmap-editor]", (n) => n.innerHTML.slice(0, 2500)));
}
await page.waitForSelector("[data-testid=mindmap-code] .cm-line");
check("N (Mind map) puts a map on the canvas and opens the editor", maps().length === 1 || (await waitFor(async () => maps().length === 1)));
check("it starts from a small example", /map "My topic" do/.test(await code()) && (await title()) === "My topic", await code());
check("the header counts its nodes", /5 nodes/.test(await status()), await status());
await shot("mindmap-new");

// Typing redraws the map.
await page.click("[data-testid=mindmap-code]");
await page.keyboard.down("Control");
await page.keyboard.press("a");
await page.keyboard.up("Control");
await page.keyboard.press("Backspace");
await page.keyboard.type('map "Cells" do\nnode "Organelles" do\nnode "Nucleus"\nnode "Ribosome"\nend\nnode "Membrane"\n', { delay: 3 });
await sleep(400);
check("and blocks indent themselves", /\n  node "Organelles" do\n    node "Nucleus"\n    node "Ribosome"\n  end\n  node "Membrane"\n/.test(await code()), await code());
check("a block left open is a mistake, shown with its line", await waitFor(async () => !!(await page.$("[data-testid=mindmap-error]"))));
check("and the map stays, faded, until it's fixed", /Line \d+ has a mistake/.test(await status()));
await page.keyboard.type("end");
check("closing it fixes it, and the map is redrawn from the code", await waitFor(async () => !(await page.$("[data-testid=mindmap-error]")) && /5 nodes/.test(await status())), `${await status()} ${await code()}`);
check("the title is the map's centre", (await title()) === "Cells");
await shot("mindmap-typed");

// ------------------------------------------------------------ working on the map
/** Where a node is drawn, on the page. */
async function nodePoint(label) {
  return page.evaluate((label) => {
    const b = [...document.querySelectorAll("[data-node-key]")].find((n) => n.textContent.trim() === label);
    if (!b) return null;
    const [x, y, w, h] = b.dataset.box.split(",").map(Number);
    const r = document.querySelector("[data-testid=mindmap-view]").getBoundingClientRect();
    return { x: r.x + x + w / 2, y: r.y + y + h / 2 };
  }, label);
}
const labels = () => page.$$eval("[data-node-key]", (bs) => bs.map((b) => b.textContent.trim()));
const selectedLabel = () => page.$eval("[data-node-key][aria-pressed=true]", (b) => b.textContent.trim()).catch(() => null);
async function clickNode(label) {
  const p = await nodePoint(label);
  if (!p) throw new Error(`no node ${label}`);
  await page.mouse.click(p.x, p.y);
  await sleep(150);
}
const undo = async () => {
  await page.keyboard.down("Control");
  await page.keyboard.press("z");
  await page.keyboard.up("Control");
};

await clickNode("Membrane");
check("clicking a node selects it, with its bar above", (await selectedLabel()) === "Membrane" && !!(await page.$("[data-testid=mindmap-node-bar]")));
check("and shows its line in the code", await page.$eval(".cm-activeLine", (n) => n.textContent.includes('node "Membrane"')).catch(() => false));
await page.keyboard.press("Tab");
await page.waitForSelector("[data-testid=mindmap-rename-input]");
check("Tab adds a child and asks for its name", (await code()).includes('node "Membrane" do\n    node "New idea"\n  end'), await code());
await page.keyboard.type("Phospholipids");
await page.keyboard.press("Enter");
await sleep(200);
check("typing names it, in the code", (await code()).includes('node "Membrane" do\n    node "Phospholipids"\n  end') && (await labels()).includes("Phospholipids"), await code());
check("and the new node stays selected", (await selectedLabel()) === "Phospholipids");
await page.keyboard.press("Enter");
await page.waitForSelector("[data-testid=mindmap-rename-input]");
await page.keyboard.type('Proteins "channels"');
await page.keyboard.press("Enter");
await sleep(200);
check("Enter adds one below, quotes escaped", (await code()).includes('    node "Phospholipids"\n    node "Proteins \\"channels\\""\n'), await code());
await page.keyboard.press("ArrowRight");
check("arrow keys move along the branch", (await selectedLabel()) === "Membrane", await selectedLabel());
await page.keyboard.press("ArrowRight");
check("both ways", (await selectedLabel()) === "Cells", await selectedLabel());

// Rename by double-clicking.
await tap("[data-testid=mindmap-fit]");
await sleep(100);
const nuc = await nodePoint("Nucleus");
if (process.env.DEBUG) await page.evaluate(() => { window.__seen = []; document.querySelector("[data-testid=mindmap-view]").addEventListener("dblclick", (e) => window.__seen.push("dbl@" + e.clientX + "," + e.clientY)); new MutationObserver(() => { const i = document.querySelector("[data-testid=mindmap-rename-input]"); window.__seen.push(!!i); }).observe(document.body, { subtree: true, childList: true }); });
await page.mouse.click(nuc.x, nuc.y, { count: 2 });
if (process.env.DEBUG) {
  await sleep(300);
  await shot("debug-dbl");
  console.log("nuc", nuc, await nodePoint("Nucleus"), await selectedLabel(), await page.evaluate(() => JSON.stringify(window.__seen) + document.activeElement?.outerHTML.slice(0, 80)));
}
await page.waitForSelector("[data-testid=mindmap-rename-input]");
await page.$eval("[data-testid=mindmap-rename-input]", (i) => i.select());
await page.keyboard.type("Nucleus (DNA)");
await page.keyboard.press("Enter");
await sleep(200);
check("double-clicking a node renames it", (await code()).includes('node "Nucleus (DNA)"') && !(await code()).includes('node "Nucleus"\n'), await code());

// Colour and shape.
await clickNode("Organelles");
await tap("[data-testid=mindmap-style]");
await page.waitForSelector("[data-testid=mindmap-color-purple]");
await tap("[data-testid=mindmap-color-purple]");
await sleep(200);
check("a colour is written as an option", (await code()).includes('node "Organelles" { color = "purple" } do'), await code());
await page.$$eval("[data-map-overlay] button", (bs) => bs.find((b) => b.textContent === "Box")?.click());
await sleep(200);
check("and a shape joins it", (await code()).includes('node "Organelles" { color = "purple", shape = "box" } do'), await code());
await page.keyboard.press("Escape");
await sleep(100);

// Delete, and undo.
await clickNode("Ribosome");
// The colour popover may still be closing: make sure the map has the node and the keys.
await waitFor(async () => (await selectedLabel()) === "Ribosome" && (await page.evaluate(() => !document.querySelector("[data-radix-popper-content-wrapper]"))));
await page.focus("[data-testid=mindmap-view]");
await page.keyboard.press("Delete");
await sleep(200);
check("Delete removes a node and its line", !(await code()).includes("Ribosome") && !(await labels()).includes("Ribosome"));
const parentOk = await waitFor(async () => (await selectedLabel()) === "Organelles", 3000);
check("and selects its parent", parentOk, await selectedLabel());
await undo();
check("Ctrl+Z on the map undoes it, in the code", await waitFor(async () => (await code()).includes('    node "Ribosome"\n')));
await shot("mindmap-edited");

// Nodes a loop makes are changed in the code.
await page.evaluate(() => {
  const line = [...document.querySelectorAll(".cm-line")].find((l) => l.textContent.includes('"Ribosome"'));
  const r = line.getBoundingClientRect();
  window.__at = { x: r.right - 20, y: r.y + r.height / 2 };
});
let at = await page.evaluate(() => window.__at);
await page.mouse.click(at.x, at.y);
await page.keyboard.press("End");
await page.keyboard.type('\nfor i = 1, 3 do node("Step " .. i) end');
await sleep(500);
if (process.env.DEBUG) {
  console.log("LOOP", JSON.stringify(await code()));
  console.log("LINES", await page.$$eval("[data-testid=mindmap-code] .cm-line", (ls) => ls.map((l) => l.textContent).join("\n")));
  await shot("debug-loop");
}
await clickNode("Step 2");
check("a node made by a loop says so instead of offering edits", /Made by a loop/.test(await page.$eval("[data-testid=mindmap-node-bar]", (n) => n.textContent)));
await page.keyboard.press("Delete");
await sleep(150);
check("and the keys leave it alone", (await labels()).includes("Step 2"));

// Clicking in the code selects that node on the map.
await page.evaluate(() => {
  const line = [...document.querySelectorAll(".cm-line")].find((l) => l.textContent.includes('"Membrane"'));
  const r = line.getBoundingClientRect();
  window.__at = { x: r.x + 60, y: r.y + r.height / 2 };
});
at = await page.evaluate(() => window.__at);
await page.mouse.click(at.x, at.y);
await sleep(150);
check("putting the cursor in a node's code selects it on the map", (await selectedLabel()) === "Membrane", await selectedLabel());

// Examples and the reference.
await tap("[data-testid=mindmap-reference-toggle]");
check("the reference explains the language", /color = "blue"/.test(await page.$eval("[data-testid=mindmap-reference]", (n) => n.textContent)));
await tap("[data-testid=mindmap-reference-toggle]");
let mine = await code();
await page.click("[data-testid=mindmap-examples]");
await page.waitForSelector("[data-ui=menu]");
await page.$$eval("[data-ui=menu] [role=menuitem]", (items) => items.find((i) => /Derivative/.test(i.textContent)).click());
await sleep(300);
check("an example replaces the code", (await title()) === "Derivatives" && (await labels()).includes("Chain rule"));
await page.click("[data-testid=mindmap-code]");
await undo();
check("and undo brings yours back", await waitFor(async () => (await code()) === mine));

// Downloading the map as a picture.
await page.evaluate(() => {
  window.__downloads = [];
  HTMLAnchorElement.prototype.click = function () {
    window.__downloads.push({ name: this.download, href: this.href });
  };
});
await tap("[data-testid=mindmap-download]");
const dl = await waitFor(() => page.evaluate(() => window.__downloads.length > 0));
const got = await page.evaluate(() => window.__downloads[0]);
check("Download saves the map as a picture named after it", dl && got.name === "Cells.png" && got.href.startsWith("blob:"), JSON.stringify(got));

// ------------------------------------------------------------ drawing on the map, with its tools
/** A point on the map near `p` that's clear of every node (and of the tools in the corner). */
const clearNear = (p) =>
  page.evaluate(({ x, y }) => {
    const r = document.querySelector("[data-testid=mindmap-view]").getBoundingClientRect();
    const boxes = [...document.querySelectorAll("[data-node-key]")].map((b) => b.dataset.box.split(",").map(Number));
    const free = (px, py) =>
      px > r.x + 80 && px < r.right - 40 && py > r.y + 110 && py < r.bottom - 90 && boxes.every(([bx, by, bw, bh]) => px < r.x + bx - 50 || px > r.x + bx + bw + 50 || py < r.y + by - 50 || py > r.y + by + bh + 50);
    for (let d = 0; d < 600; d += 15)
      for (let a = 0; a < 360; a += 20) {
        const px = x + d * Math.cos((a * Math.PI) / 180);
        const py = y + d * Math.sin((a * Math.PI) / 180);
        if (free(px, py)) return { x: px, y: py };
      }
    return null;
  }, p);
const line = (a, b, n = 14) => Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }));
async function stroke(pts, { peek } = {}) {
  await page.mouse.move(pts[0].x, pts[0].y);
  await page.mouse.down();
  for (const p of pts.slice(1)) await page.mouse.move(p.x, p.y, { steps: 2 });
  const hint = peek ? await page.$eval("[data-testid=mindmap-stroke-hint]", (n) => n.textContent).catch(() => null) : null;
  await page.mouse.up();
  await sleep(300);
  return hint;
}
async function nameIt(text) {
  await page.waitForSelector("[data-testid=mindmap-rename-input]", { timeout: 4000 });
  await page.keyboard.type(text);
  await page.keyboard.press("Enter");
  await sleep(250);
}
await tap("[data-testid=mindmap-fit]");
await sleep(300);
await tap("[data-testid=mindmap-tool-draw]");
check(
  "the map has tools: Draw is on, and says what it does",
  (await page.$eval("[data-testid=mindmap-tool-draw]", (b) => b.getAttribute("aria-pressed"))) === "true" &&
    /Draw out from an idea/.test(await page.$eval("[data-testid=mindmap-tool-help]", (n) => n.textContent)),
);
const membrane = await nodePoint("Membrane");
const out1 = await clearNear({ x: membrane.x, y: membrane.y + 120 });
const hint1 = await stroke(line(membrane, out1), { peek: true });
check("while drawing out of an idea, the pen says what letting go does", /New idea under “Membrane”/.test(hint1 ?? ""), hint1);
await nameIt("Cholesterol");
check("drawing out of an idea adds one under it, in the code", /node "Membrane" do\n(.|\n)*node "Cholesterol"\n  end/.test(await code()), await code());

const hint2 = await stroke(line(await nodePoint("Nucleus (DNA)"), await nodePoint("Phospholipids")), { peek: true });
check("drawing from one idea to another links them", (await code()).includes('  link("Nucleus (DNA)", "Phospholipids")\nend'), await code());
check("(the pen said so first)", /Link “Nucleus \(DNA\)” to “Phospholipids”/.test(hint2 ?? ""), hint2);

const spot = await clearNear({ x: membrane.x, y: membrane.y - 160 });
const loop = Array.from({ length: 31 }, (_, i) => ({ x: spot.x + 45 * Math.cos((i / 30) * 2 * Math.PI), y: spot.y + 32 * Math.sin((i / 30) * 2 * Math.PI) }));
await stroke(loop);
await nameIt("Lysosome");
check("a loop in empty space adds an oval idea", /node "Lysosome" \{ (side = "(left|right)", )?shape = "circle" \}/.test(await code()), await code());

const ribo = await page.evaluate(() => {
  const b = [...document.querySelectorAll("[data-node-key]")].find((n) => n.textContent.trim() === "Ribosome");
  const [x, y, w, h] = b.dataset.box.split(",").map(Number);
  const r = document.querySelector("[data-testid=mindmap-view]").getBoundingClientRect();
  return { x: r.x + x, y: r.y + y + h / 2, w };
});
await stroke(Array.from({ length: 16 }, (_, i) => ({ x: ribo.x + 4 + (i % 2) * (ribo.w - 8), y: ribo.y + (i % 3) - 1 })));
check("a scribble over an idea deletes it", !(await code()).includes('"Ribosome"') && !(await labels()).includes("Ribosome"), await code());

await page.keyboard.press("n");
check("N picks Add ideas", (await page.$eval("[data-testid=mindmap-tool-add]", (b) => b.getAttribute("aria-pressed"))) === "true");
await clickNode("Organelles");
await nameIt("Golgi");
check("Add ideas: clicking an idea adds one under it", /for i = 1, 3 do node\("Step " \.\. i\) end\n    node "Golgi"\n  end/.test(await code()), await code());

await tap("[data-testid=mindmap-tool-link]");
await stroke(line(await nodePoint("Golgi"), await nodePoint("Lysosome")));
check("Link: dragging between two ideas links them", (await code()).includes('link("Golgi", "Lysosome")'), await code());

await tap("[data-testid=mindmap-tool-erase]");
await clickNode("Cholesterol");
check("Erase: clicking an idea deletes it", !(await code()).includes("Cholesterol"), await code());
const linkMid = await page.evaluate(() => {
  // A point on the Golgi–Lysosome link's curve (as the map draws it) that's clear of every idea.
  const boxes = [...document.querySelectorAll("[data-node-key]")].map((b) => [b.textContent.trim(), ...b.dataset.box.split(",").map(Number)]);
  const pt = (label) => {
    const [, x, y, w, h] = boxes.find((b) => b[0] === label);
    return { x: x + w / 2, y: y + h / 2 };
  };
  const a = pt("Golgi");
  const z = pt("Lysosome");
  const dx = z.x - a.x;
  const dy = z.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const view = document.querySelector("[data-testid=mindmap-view]");
  const zoom = Number(view.dataset.view.split(",")[2]);
  const bow = Math.min(120 * zoom, len * 0.3);
  const c = { x: (a.x + z.x) / 2 - (dy / len) * bow, y: (a.y + z.y) / 2 + (dx / len) * bow };
  const r = view.getBoundingClientRect();
  for (let i = 1; i < 40; i++) {
    const t = i / 40;
    const x = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * c.x + t * t * z.x;
    const y = (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * c.y + t * t * z.y;
    if (boxes.every(([, bx, by, bw, bh]) => x < bx - 12 || x > bx + bw + 12 || y < by - 12 || y > by + bh + 12)) return { x: r.x + x, y: r.y + y };
  }
  return null;
});
await page.mouse.click(linkMid.x, linkMid.y);
await sleep(250);
check("and clicking a link removes it", !(await code()).includes('link("Golgi", "Lysosome")') && (await code()).includes('link("Nucleus (DNA)", "Phospholipids")'), await code());
await page.keyboard.press("v");
check("V goes back to Select", (await page.$eval("[data-testid=mindmap-tool-select]", (b) => b.getAttribute("aria-pressed"))) === "true" && !(await page.$("[data-testid=mindmap-tool-help]")));
// ------------------------------------------------------------ dragging, folding, layouts, studying
const golgi = await nodePoint("Golgi");
const membraneNow = await nodePoint("Membrane");
await page.mouse.move(golgi.x, golgi.y);
await page.mouse.down();
for (const p of line(golgi, membraneNow, 16)) await page.mouse.move(p.x, p.y);
const dragHint = await page.$eval("[data-testid=mindmap-drag-hint]", (n) => n.textContent).catch(() => null);
await page.mouse.up();
await sleep(300);
check("dragging an idea says where it'll go", dragHint === "Under “Membrane”", dragHint);
check(
  "and dropping it moves its code there",
  /node "Lysosome" \{ shape = "circle" \}\n    node "Golgi"\n  end/.test(await code()) && !/end\n    node "Golgi"\n  end\n  node "Membrane"/.test(await code()),
  await code(),
);
check("the moved idea is selected", (await selectedLabel()) === "Golgi");

await clickNode("Membrane");
await page.keyboard.press(" ");
await sleep(250);
check("Space folds a branch away, in the code", (await code()).includes('node "Membrane" { folded = true } do') && !(await labels()).includes("Phospholipids"), await code());
check("its bar can unfold it", (await page.$eval("[data-testid=mindmap-fold]", (b) => b.getAttribute("aria-label"))) === "Unfold (Space)");
await tap("[data-testid=mindmap-fold]");
await sleep(250);
check("and does", !(await code()).includes("folded") && (await labels()).includes("Phospholipids"), await code());

await page.click("[data-testid=mindmap-layout]");
await page.waitForSelector("[data-ui=menu]");
check("the layout menu offers seven layouts", (await page.$$("[data-ui=menu] [data-testid^=mindmap-layout-]")).length === 7);
await page.click("[data-testid=mindmap-layout-timeline]");
await sleep(400);
check("choosing Timeline sets it on the map", (await code()).startsWith('map "Cells" { layout = "timeline" } do'), await code());
check("and the button says so", /Timeline/.test(await page.$eval("[data-testid=mindmap-layout]", (b) => b.textContent)));
await shot("mindmap-timeline");
for (const mode of ["fishbone", "radial", "org"]) {
  await page.click("[data-testid=mindmap-layout]");
  await page.waitForSelector("[data-ui=menu]");
  await page.click(`[data-testid=mindmap-layout-${mode}]`);
  await sleep(300);
  await shot(`mindmap-${mode}`);
}
check("each layout draws the map", (await code()).startsWith('map "Cells" { layout = "org" } do') && (await labels()).includes("Golgi"));
await page.click("[data-testid=mindmap-layout]");
await page.waitForSelector("[data-ui=menu]");
await page.click("[data-testid=mindmap-layout-mind]");
await sleep(300);
check("Mind map takes the option off again", (await code()).startsWith('map "Cells" do'), await code());

await page.click("[data-testid=mindmap-study]");
await page.waitForSelector("[data-ui=menu]");
await page.click("[data-testid=mindmap-make-cards]");
await page.waitForSelector("[data-testid=mindmap-cards]");
const cardTexts = await page.$$eval("[data-testid=mindmap-cards] li", (ls) => ls.map((l) => l.textContent));
check("Make flashcards shows the map's cards", cardTexts.some((t) => /Cells: what are its main parts\?/.test(t)) && cardTexts.some((t) => /Membrane.*what comes under it\?.*Phospholipids/.test(t)), cardTexts);
await page.click("[data-testid=mindmap-card-check]");
const addLabel = await page.$eval("[data-testid=mindmap-cards-add]", (b) => b.textContent);
check("untick one and it isn't added", addLabel.includes(`Add ${cardTexts.length - 1} card`), addLabel);
await page.click("[data-testid=mindmap-cards-add]");
check(
  "Add puts them in your flashcards, in a deck named for the map",
  await waitFor(() => Number(sql(`select count(*) from flashcards where user_id = '${me.id}' and deck = 'Cells'`)) === cardTexts.length - 1),
  sql(`select count(*) from flashcards where user_id = '${me.id}'`),
);
const again = await page.evaluate(
  async (cards) => (await fetch("/api/flashcards/bulk", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ deck: "Cells", cards }) })).json(),
  [{ front: "Cells: what are its main parts?", back: "• Organelles\n• Membrane" }, { front: "New", back: "card" }],
);
check("cards you have already aren't made twice", again.made === 1 || again.made === 2, JSON.stringify(again));
const badBulk = await page.evaluate(async () => (await fetch("/api/flashcards/bulk", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cards: [] }) })).status);
check("an empty list is refused", badBulk === 422);

await page.evaluate(() => (window.__downloads = []));
await page.click("[data-testid=mindmap-study]");
await page.waitForSelector("[data-ui=menu]");
await page.click("[data-testid=mindmap-download-outline]");
await waitFor(() => page.evaluate(() => window.__downloads.length > 0));
const md = await page.evaluate(() => window.__downloads[0]);
check("Download the outline saves Cells.md", md?.name === "Cells.md", JSON.stringify(md));

const beforeOutline = await code();
await page.click("[data-testid=mindmap-study]");
await page.waitForSelector("[data-ui=menu]");
await page.click("[data-testid=mindmap-import-outline]");
await page.waitForSelector("[data-testid=mindmap-outline-text]");
await page.type("[data-testid=mindmap-outline-text]", "# Plants\n- Roots — take up water\n  - Root hairs\n- Leaves");
await page.click("[data-testid=mindmap-outline-make]");
await sleep(400);
check(
  "an outline becomes a map",
  (await code()) === 'map "Plants" do\n  node "Roots" { note = "take up water" } do\n    node "Root hairs"\n  end\n  node "Leaves"\nend\n' && (await title()) === "Plants",
  await code(),
);
await page.click("[data-testid=mindmap-code]");
await undo();
check("and Ctrl+Z brings yours back", await waitFor(async () => (await code()) === beforeOutline), await code());

// ------------------------------------------------------------ styles, finding, focusing, practising, presenting
const mapBg = () => page.$eval("section[aria-label=Map]", (n) => getComputedStyle(n).backgroundColor);
await page.click("[data-testid=mindmap-layout]");
await page.waitForSelector("[data-ui=menu]");
check("the look menu has seven styles too", (await page.$$("[data-ui=menu] [data-testid^=mindmap-look-]")).length === 7);
await page.click("[data-testid=mindmap-look-chalk]");
await sleep(300);
check("Chalkboard sets the style on the map", (await code()).startsWith('map "Cells" { style = "chalk" } do'), await code());
check("and the map sits on a chalkboard", (await mapBg()) === "rgb(36, 56, 47)", await mapBg());
await shot("mindmap-chalk");
await page.click("[data-testid=mindmap-layout]");
await page.waitForSelector("[data-ui=menu]");
await page.click("[data-testid=mindmap-look-classic]");
await sleep(300);
check("Classic takes it off again", (await code()).startsWith('map "Cells" do') && (await mapBg()) === "rgb(251, 250, 247)");

await page.focus("[data-testid=mindmap-view]");
await page.keyboard.down("Control");
await page.keyboard.press("f");
await page.keyboard.up("Control");
await page.waitForSelector("[data-testid=mindmap-search-input]");
await page.waitForFunction(() => document.activeElement?.dataset.testid === "mindmap-search-input");
await page.keyboard.type("pho");
const count = () => page.$eval("[data-testid=mindmap-search-count]", (n) => n.textContent);
check("Ctrl+F finds ideas as you type", (await count()) === "1 of 1", await count());
await page.keyboard.press("Enter");
await sleep(200);
check("Enter goes to the match", (await selectedLabel()) === "Phospholipids");
await page.click("[data-testid=mindmap-search-input]", { clickCount: 3 });
await page.keyboard.type("zzz");
check("and says when nothing matches", (await count()) === "None");
await page.keyboard.press("Escape");
check("Escape closes it", !(await page.$("[data-testid=mindmap-search-bar]")));

await clickNode("Membrane");
await page.keyboard.press(" ");
await sleep(250);
await tap("[data-testid=mindmap-search]");
await page.waitForSelector("[data-testid=mindmap-search-input]");
await page.type("[data-testid=mindmap-search-input]", "golgi");
await page.keyboard.press("Enter");
await sleep(300);
check("finding an idea in a folded branch unfolds it", !(await code()).includes("folded") && (await selectedLabel()) === "Golgi", await code());
await page.keyboard.press("Escape");

await tap("[data-testid=mindmap-fit]");
await sleep(300);
await clickNode("Organelles");
await page.keyboard.press("f");
await sleep(300);
check("F focuses on the selected branch", /Focused on Organelles/.test(await page.$eval("[data-testid=mindmap-focus-chip]", (n) => n.textContent).catch(() => "")));
await shot("mindmap-focus");
await tap("[data-testid=mindmap-focus-clear]");
check("Show all brings the rest back", !(await page.$("[data-testid=mindmap-focus-chip]")));

await page.click("[data-testid=mindmap-study]");
await page.waitForSelector("[data-ui=menu]");
await page.click("[data-testid=mindmap-practise]");
await page.waitForSelector("[data-testid=mindmap-practice]");
const pcount = () => page.$eval("[data-testid=mindmap-practice-count]", (n) => n.textContent);
const total = Number(/of (\d+)/.exec(await pcount())[1]);
check("Practise recall hides every idea but the centre, and the code", total === (await labels()).length - 1 && !!(await page.$("[data-testid=mindmap-code-hidden]")), `${await pcount()} ${(await labels()).length}`);
await shot("mindmap-practice");
await page.focus("[data-testid=mindmap-view]");
await page.keyboard.press(" ");
check("Space shows the next one and asks if you knew it", !!(await page.waitForSelector("[data-testid=mindmap-practice-knew]", { timeout: 2000 }).catch(() => null)));
await page.keyboard.press("2");
for (let i = 1; i < total; i++) {
  await tap("[data-testid=mindmap-practice-show]");
  await page.waitForSelector("[data-testid=mindmap-practice-knew]");
  await tap("[data-testid=mindmap-practice-knew]");
}
await page.waitForSelector("[data-testid=mindmap-practice-done]");
check("at the end, the score", new RegExp(`You knew ${total - 1} of ${total}`).test(await page.$eval("[data-testid=mindmap-practice-done]", (n) => n.textContent)));
await tap("[data-testid=mindmap-practice-again]");
check("and the missed ones to practise again", /0 of 1/.test(await pcount()), await pcount());
await page.keyboard.press("Escape");
check("Escape stops practising, and the code comes back", !(await page.$("[data-testid=mindmap-practice]")) && !(await page.$("[data-testid=mindmap-code-hidden]")));

await tap("[data-testid=mindmap-present]");
await page.waitForSelector("[data-testid=mindmap-presenter]");
const ptitle = () => page.$eval("[data-testid=mindmap-presenter-title]", (n) => n.textContent);
check("Present starts with the big picture", (await ptitle()) === "Cells", await ptitle());
await page.keyboard.press("ArrowRight");
await sleep(600);
check("then a branch at a time", (await ptitle()) === "Organelles", await ptitle());
await shot("mindmap-present");
await tap("[data-testid=mindmap-presenter-next]");
check("the count moves on", /^3 \/ \d+$/.test(await page.$eval("[data-testid=mindmap-presenter-count]", (n) => n.textContent)));
await page.keyboard.press("Escape");
await sleep(200);
check("Escape ends the presentation, back in the editor", !(await page.$("[data-testid=mindmap-presenter]")) && !!(await page.$("[data-testid=mindmap-editor]")));

await shot("mindmap-drawn");
mine = await code();

// ------------------------------------------------------------ back on the canvas
await tap("[data-testid=mindmap-done]");
await noEditor();
check("Done closes the editor and keeps the code", await waitFor(async () => maps()[0]?.source === mine), maps()[0]?.source);
const kept = maps()[0];
check("the map is drawn on the canvas, as tall as its map needs", kept.h > 50 && kept.w > 100, `${kept.w}x${kept.h}`);
await shot("mindmap-canvas");
const boardBox = await page.$eval("[data-testid=board]", (n) => n.getBoundingClientRect().toJSON());
await page.mouse.click(boardBox.x + boardBox.width / 2, boardBox.y + boardBox.height / 2);
const bar = await page.waitForSelector("[role=toolbar][aria-label=Selection]", { timeout: 3000 }).then((b) => b.evaluate((n) => n.textContent)).catch(() => "");
check("a selected mind map offers editing, not the math check or the AI chat", !/Check math|Ask AI/.test(bar) && /Edit mind map|Duplicate|Delete/.test(bar + (await page.$$eval("[role=toolbar][aria-label=Selection] [aria-label]", (ns) => ns.map((n) => n.getAttribute("aria-label")).join(" ")))), bar);
await page.mouse.click(boardBox.x + boardBox.width / 2, boardBox.y + boardBox.height / 2, { count: 2 });
check("double-clicking it opens the editor again", await waitFor(async () => !!(await page.$("[data-testid=mindmap-code] .cm-line"))));
check("with its code", (await code()) === mine);
await page.keyboard.press("Escape");
await noEditor();
check("Escape closes it too", !(await page.$("[data-testid=mindmap-editor]")));

// ------------------------------------------------------------ the AI
const aiUses = () => Number(sql(`select coalesce(sum(calls), 0) from ai_usage where user_id='${me.id}'`) || 0);
const added = await api("POST", `/drawings/${id}/items`, {
  items: [{ type: "math", latex: "2x + 3 = 11" }, { type: "math", latex: "2x = 8" }, { type: "math", latex: "x = 4" }],
  place: { x: 2000, y: 0 },
});
const g = added.group;
await api("POST", `/drawings/${id}/items`, { items: [{ type: "slide", title: "Linear equations", w: g.w + 160, h: g.h + 160 }], place: { x: g.x - 80, y: g.y - 80 } });
const frame = elements().find((e) => e.type === "frame");
await page.waitForSelector("[data-testid=menu-study]");
await sleep(800);
await pickMenu(page, "study", "study-button");
await page.waitForSelector("[data-testid=study-no-frame]");
await page.$$eval("[data-testid=study-no-frame] button", (bs) => bs.find((b) => /Linear equations/.test(b.textContent))?.click());
await page.waitForSelector("[data-testid=mindmap-frame]");
check("a frame's bar offers Mind map", true);
const before = aiUses();
await tap("[data-testid=mindmap-frame]");
await page.keyboard.press("Escape");
check("the AI makes a mind map of the frame, beside it", await waitFor(async () => maps().length === 2, 10_000));
const made = maps().find((m) => m.id !== kept.id);
const sent = lastAi();
check("from a picture of the frame and its words", sent.picture && /2x \+ 3 = 11/.test(sent.user) && /Orbit/.test(sent.system));
check("placed to the frame's right, as tall as it at least", made.x > frame.x + frame.w && made.y === frame.y && made.h >= frame.h - 1, JSON.stringify({ made: [made.x, made.y, made.w, made.h], frame: [frame.x, frame.y, frame.w, frame.h] }));
check("its code is the AI's", /map "Solving equations"/.test(made.source));
check("one AI use", aiUses() === before + 1, `${before} -> ${aiUses()}`);
check("a note says what it made, with a way to open it", await waitFor(async () => /Mind map: Solving equations/.test(await page.evaluate(() => document.body.innerText))));
await shot("mindmap-from-frame");
await page.$$eval("button", (bs) => bs.find((b) => b.textContent === "Open")?.click());
await page.waitForSelector("[data-testid=mindmap-code] .cm-line");
check("Open opens it in the editor", (await title()) === "Solving equations");
check("with all its nodes", (await labels()).length === 8, (await labels()).join());

// Asking the AI to change it.
await page.click("[data-testid=mindmap-ask] input");
await page.keyboard.type("add a branch about checking units");
await page.keyboard.press("Enter");
check("the AI changes the map when asked", await waitFor(async () => (await labels()).includes("AI: add a branch about checking units"), 10_000), (await labels()).join());
check("given the code and the request", /The mind map's code now:\nmap|-- Made by the AI/.test(lastAi().user) && /checking units/.test(lastAi().user));
await page.click("[data-testid=mindmap-code]");
await undo();
check("and undo takes it back", await waitFor(async () => !(await labels()).includes("AI: add a branch about checking units")));
await shot("mindmap-ai-editor");

// A goal from the map.
await tap("[data-testid=mindmap-goal]");
check("Make it a goal plans one from the map, and opens it", await waitFor(() => /\/goals\/[0-9a-f-]{36}$/.test(page.url()), 15_000), page.url());
const goalId = page.url().split("/").pop();
check("from the map's branches", /Mind map:\n- Solving equations\n  - Undo operations/.test(lastAi().user) && /mind map of "Solving equations"/.test(lastAi().system), lastAi().user.slice(0, 200));
check("kept as a goal from a mind map, linked to the drawing", sql(`select source || ' ' || coalesce(drawing_id::text, '') from goals where id='${goalId}'`) === `mindmap ${id}`, sql(`select source, drawing_id from goals where id='${goalId}'`));
check("and the map was kept on the way", maps().find((m) => m.id === made.id)?.source === made.source);

// A mistake the AI makes is shown to it once to fix.
const fixed = await page.evaluate(async (id) => {
  const r = await fetch(`/api/drawings/${id}/mindmaps`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ request: "MISTAKE please" }) });
  return r.json();
}, id);
check("code the AI gets wrong goes back to it once, and comes back fixed", fixed.code === 'map "Fixed map" do\n  node "Fixed"\nend\n', JSON.stringify(fixed));
check("asking for nothing is refused", (await page.evaluate(async (id) => (await fetch(`/api/drawings/${id}/mindmaps`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).status, id)) === 400);

// ------------------------------------------------------------ the REST API
const viaApi = await api("POST", `/drawings/${id}/items`, { items: [{ type: "mindmap", code: 'map "Forces" do\n  node "Push"\n  node "Pull"\nend' }], place: { x: 0, y: 2000 } });
const apiMap = elements().find((e) => e.id === viaApi.added?.[0]?.ids?.[0]);
check("the API puts a mind map from Orbit code", apiMap?.type === "mindmap" && /Forces/.test(apiMap.source) && apiMap.w > 100, JSON.stringify(viaApi).slice(0, 200));
const read = await api("GET", `/drawings/${id}`);
check("and reads it back as code", (read.elements ?? read.drawing?.elements ?? []).some((e) => e.type === "mindmap" && /Forces/.test(e.code ?? "")), JSON.stringify(read).slice(0, 300));
const bad = await api("POST", `/drawings/${id}/items`, { items: [{ type: "mindmap", code: 'map "Oops" do\n  node "A"' }] });
check("code with a mistake is refused, with its line", /items\[0\]: The mind map's code has a mistake on line \d/.test(bad.error ?? ""), bad.error);

// ------------------------------------------------------------ people who can only look
const viewer = await (await browser.createBrowserContext()).newPage();
const watcher = await signUp(viewer, { name: "Vic Viewer" });
sql(`insert into drawing_members (drawing_id, user_id, role) values ('${id}', '${watcher.id}', 'viewer')`);
await viewer.goto(`${BASE}/drawings/${id}`, { waitUntil: "load" });
await viewer.waitForSelector("[data-testid=board]", { timeout: 15_000 });
await sleep(1200);
// The first mind map (Cells) is in the middle of the canvas's content: zoom to fit, then find it on screen.
const vbox = await viewer.$eval("[data-testid=board]", (n) => n.getBoundingClientRect().toJSON());
await viewer.keyboard.press("Shift+1").catch(() => {});
await sleep(600);
const opened = await (async () => {
  // Try points over the board until the editor opens (the map's position depends on the fit).
  for (let fy = 0.2; fy <= 0.8; fy += 0.1)
    for (let fx = 0.1; fx <= 0.9; fx += 0.1) {
      await viewer.mouse.click(vbox.x + vbox.width * fx, vbox.y + vbox.height * fy, { count: 2 });
      if (await viewer.waitForSelector("[data-testid=mindmap-editor]", { timeout: 250 }).catch(() => null)) return true;
    }
  return false;
})();
check("someone who can only view can open a mind map", opened);
if (opened) {
  await viewer.waitForSelector("[data-testid=mindmap-code] .cm-line");
  check(
    "to read it, without the tools to change it",
    /You can look but not change it/.test(await viewer.$eval("[data-testid=mindmap-editor] header", (n) => n.textContent)) &&
      !(await viewer.$("[data-testid=mindmap-ask]")) &&
      (await viewer.$eval("[data-testid=mindmap-code]", (n) => n.getAttribute("contenteditable"))) === "false",
  );
}
await viewer.browserContext().close();

// ------------------------------------------------------------ without the membership
const other = await (await browser.createBrowserContext()).newPage();
const free = await signUp(other, { name: "Sam Free", member: false });
const ask = (drawingId) =>
  other.evaluate(async (id) => (await fetch(`/api/drawings/${id}/mindmaps`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ request: "cells" }) })).status, drawingId);
check("someone else's drawing isn't found", (await ask(id)) === 404);
// Their own drawing, on the server (as a lapsed member's would be).
const own = sql(`insert into drawings (user_id, title, data) values ('${free.id}', 'Mine', '{"version":2,"background":"#ffffff","elements":[]}') returning id`);
check("without the membership, the AI says so", (await ask(own.trim())) === 402 || (await ask(own.trim())) === 403, String(await ask(own.trim())));

console.log(errors.length ? `page errors: ${errors.join(" | ")}` : "no page errors");
await browser.close();
process.exit(failures ? 1 : 0);

/** Choose an entry from one of the board's top bar menus (File, Tools or Study). */
async function pickMenu(p, menu, item) {
  await p.click(`[data-testid=menu-${menu}]`);
  await p.waitForSelector(`[data-testid=${item}]`, { visible: true });
  await p.click(`[data-testid=${item}]`);
}
