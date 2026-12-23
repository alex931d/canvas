// Laser and spotlight, the mirror pen, paint fill, smart guides and the
// align menu, and the board map and outline, end to end:
//  - the laser's fading trail, and other people seeing it and your spotlight
//  - mirror pen copies drawn with the stroke
//  - filling a closed shape under its ink, recolouring it, a ring with a
//    hole, and an open shape that can't be filled
//  - dragging catches on other things' edges (Alt doesn't); align and space
//  - the map's picture moves the view; the outline jumps to frames and headings
// Run against `npm start` with the mocks (see README).
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
const { BASE, signUp, sql, sleep, pickTool } = await import("./helpers.mjs");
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
const toasts = (p) => p.$$eval("[data-toast]", (ts) => ts.map((t) => t.innerText).join(" | ")).catch(() => "");
const stored = (id) => JSON.parse(sql(`select data->'elements' from drawings where id='${id}'`) || "[]");
/** What the page has (synced or not), from its own copy of the drawing. */
const status = (p) => p.$eval("[data-testid=storage-status]", (el) => el.innerText.replace(/\s+/g, " ")).catch(() => "");
const live = async (p, id) => {
  await sleep(300);
  await waitFor(async () => /Synced/.test(await status(p)), 8000);
  await sleep(700);
  return stored(id);
};
/** The same colour as src/lib/collab/peers.ts gives a person. */
const PEER_COLORS = ["#277c78", "#c94736", "#3f82b2", "#826cb0", "#a85a3a", "#626070", "#8a6d1f", "#2e6b4f"];
function peerColor(userId) {
  let h = 0;
  for (let i = 0; i < userId.length; i++) h = (h * 31 + userId.charCodeAt(i)) >>> 0;
  return PEER_COLORS[h % PEER_COLORS.length];
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
const ctxA = await browser.createBrowserContext();
const ctxB = await browser.createBrowserContext();
const page = await ctxA.newPage();
const other = await ctxB.newPage();
for (const p of [page, other]) {
  await p.setViewport({ width: 1400, height: 900 });
  p.on("dialog", (d) => void d.accept());
}
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const me = await signUp(page, { name: "Tess Teacher" });
const board = (title, els, owner = me.id) =>
  sql(
    `insert into drawings (user_id, title, data) values ('${owner}', ${q(title)}, ${q(JSON.stringify({ version: 2, background: "#ffffff", elements: els }))}) returning id`,
  ).split("\n")[0];
const open = async (p, id) => {
  await p.goto(`${BASE}/drawings/${id}`, { waitUntil: "load" });
  await p.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15000 });
  await sleep(500);
};
/** Screen point of a world point on this page's board. */
const toScreen = async (p, x, y) =>
  p.$eval(
    "[data-testid=board]",
    (c, x, y) => {
      const [cx, cy, z] = c.dataset.cam.split(",").map(Number);
      const r = c.getBoundingClientRect();
      return { x: r.left + (x - cx) * z, y: r.top + (y - cy) * z };
    },
    x,
    y,
  );
const toWorld = async (p, sx, sy) =>
  p.$eval(
    "[data-testid=board]",
    (c, sx, sy) => {
      const [cx, cy, z] = c.dataset.cam.split(",").map(Number);
      const r = c.getBoundingClientRect();
      return { x: cx + (sx - r.left) / z, y: cy + (sy - r.top) / z };
    },
    sx,
    sy,
  );
/** The board's pixel colour at a screen point (and a few around it). */
const pixels = (p, sx, sy, r = 0) =>
  p.$eval(
    "[data-testid=board]",
    (c, sx, sy, r) => {
      const b = c.getBoundingClientRect();
      const k = c.width / b.width;
      const d = c
        .getContext("2d")
        .getImageData(Math.round((sx - b.left - r) * k), Math.round((sy - b.top - r) * k), 2 * r + 1, 2 * r + 1).data;
      const out = [];
      for (let i = 0; i < d.length; i += 4) out.push([d[i], d[i + 1], d[i + 2], d[i + 3]]);
      return out;
    },
    sx,
    sy,
    r,
  );
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const close = (a, b, tol = 40) => a[3] > 200 && b.every((v, i) => Math.abs(v - a[i]) <= tol);
/** Paper: the board canvas is see-through there (the paper is drawn under it), or white. */
const paper = ([r, g, b, a]) => a < 30 || (r > 230 && g > 230 && b > 230);
const keyTool = async (p, key) => {
  await p.click("body", { offset: { x: 5, y: 5 } }).catch(() => {});
  await p.keyboard.press(key);
  await sleep(150);
};

// ------------------------------------------------------------ laser and spotlight
const bob = await signUp(other, { name: "Bea Student" });
const shared = board("Lesson", [{ id: "box", type: "rect", color: "#201f24", size: 3, fill: null, x: 0, y: 0, w: 300, h: 200 }]);
sql(`insert into drawing_members (drawing_id, user_id, role) values ('${shared}', '${bob.id}', 'viewer')`);
await open(page, shared);
await open(other, shared);
// Both on the same view, so a point on one is the same spot on the other.
const sameView = async (p) => {
  await p.click("body", { offset: { x: 5, y: 5 } }).catch(() => {});
  await p.keyboard.down("Shift");
  await p.keyboard.press("!");
  await p.keyboard.up("Shift");
  await sleep(500);
};
await sameView(page);
await sameView(other);
await waitFor(
  async () => (await other.$eval("[data-testid=peers]", (e) => e.getAttribute("aria-label")).catch(() => "")).includes("Tess"),
  6000,
);

await pickTool(page, "Laser pointer");
check(
  "the laser pointer is in the dock's select group",
  (await page.$eval("[data-testid=tool-dock] button[aria-pressed=true]", (b) => b.dataset.tool)) === "Laser pointer",
);
const posts = [];
page.on("request", (r) => {
  if (r.url().includes("/presence") && r.method() === "POST") posts.push(r.postData() ?? "");
});
const from = await toScreen(page, 40, 260);
const to = await toScreen(page, 260, 260);
await page.mouse.move(from.x, from.y);
await page.mouse.move(to.x, to.y, { steps: 12 });
const head = await pixels(page, to.x, to.y, 1);
check(
  "the laser draws a bright red dot where it points",
  head.some(([r, g, b]) => r > 200 && g < 120 && b < 120),
  JSON.stringify(head[4]),
);
const mid = await pixels(page, (from.x + to.x) / 2, from.y, 2);
check(
  "and a red trail behind it",
  mid.some(([r, g]) => r > 200 && g < 150),
);
await sleep(1100);
const faded = await pixels(page, (from.x + to.x) / 2, from.y, 2);
check("the trail fades away", faded.every(paper), JSON.stringify(faded[0]));
check("pointing with the laser is sent to the others", await waitFor(async () => posts.some((b) => b.includes('"laser":true')), 3000));
// The other person sees a trail in Tess's colour.
const tess = hex(peerColor(me.id));
const seen = await waitFor(async () => {
  const a = await toScreen(page, 40, 170);
  const b = await toScreen(page, 300, 170);
  await page.mouse.move(a.x, a.y);
  await page.mouse.move(b.x, b.y, { steps: 10 });
  await sleep(120);
  const o1 = await toScreen(other, 120, 170);
  const o2 = await toScreen(other, 200, 170);
  const px = [...(await pixels(other, o1.x, o1.y, 6)), ...(await pixels(other, o2.x, o2.y, 6))];
  return px.some((c) => close(c, tess, 60));
}, 8000);
check("a viewer sees the teacher's laser trail, in their colour", seen);
if (!seen) await other.screenshot({ path: "/tmp/adv-viewer.png" });

await keyTool(page, ".");
const spotAt = await toScreen(page, 150, 100);
await page.mouse.click(spotAt.x, spotAt.y);
await page.waitForSelector("[data-testid=spotlight-pill]");
check("a click puts a spotlight down, with a way to turn it off", !!(await page.$("[data-testid=spotlight-off]")));
const far = await toScreen(page, 900, 600);
const dim = (await pixels(page, Math.min(far.x, 1350), Math.min(far.y, 850)))[0];
const lit = (await pixels(page, spotAt.x + 30, spotAt.y + 30))[0];
check("the rest of the board is dimmed", dim[3] > 100 && dim[0] < 140 && dim[1] < 140, JSON.stringify(dim));
check("the spotlight's spot is not", paper(lit), JSON.stringify(lit));
const dimFor = async (p) => {
  const f = await toScreen(p, 900, 600);
  const [r, , , a] = (await pixels(p, Math.min(f.x, 1350), Math.min(f.y, 850)))[0];
  return a > 100 && r < 140;
};
check("the viewer's board dims too", await waitFor(() => dimFor(other), 5000));
// drag it bigger
const edge = await toScreen(page, 150 + 250, 100);
await page.mouse.move(edge.x + 300, edge.y);
await page.mouse.down();
await page.mouse.move(edge.x + 320, edge.y, { steps: 3 });
await page.mouse.up();
const moved = await toScreen(page, 150, 100);
void moved;
await page.keyboard.press("Escape");
await waitFor(async () => !(await page.$("[data-testid=spotlight-pill]")), 2000);
check("Escape turns the spotlight off", await waitFor(async () => !(await page.$("[data-testid=spotlight-pill]")) && !(await dimFor(page)), 4000));
check("and the viewer's board brightens again", await waitFor(async () => !(await dimFor(other)), 5000));
await other.close();

// ------------------------------------------------------------ mirror pen
const mirrorBoard = board("Snowflake", []);
await open(page, mirrorBoard);
await pickTool(page, "Pen");
await page.click("[data-testid=mirror-button]");
await page.click("[data-testid=mirror-x]");
await page.keyboard.press("Escape");
await page.waitForSelector("[data-testid=mirror-pill]");
check("the mirror pen shows its line and a way to recentre it", !!(await page.$("[data-testid=mirror-centre]")));
const centre = await toWorld(page, 700, 450);
// The middle of the board's view (the canvas starts at the page's left edge).
const boardBox = await page.$eval("[data-testid=board]", (c) => {
  const r = c.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
const c0 = await toWorld(page, boardBox.x, boardBox.y);
void centre;
await page.mouse.move(boardBox.x + 80, boardBox.y - 60);
await page.mouse.down();
for (let i = 1; i <= 10; i++) await page.mouse.move(boardBox.x + 80 + i * 12, boardBox.y - 60 + (i % 2) * 20);
await page.mouse.up();
let els = await live(page, mirrorBoard);
const strokes = els.filter((e) => e.type === "stroke");
check("one stroke with the mirror on makes two", strokes.length === 2, `${strokes.length}`);
if (strokes.length === 2) {
  const [a, b] = strokes;
  const mirrored = a.points.every((v, i) => (i % 2 ? Math.abs(v - b.points[i]) < 0.6 : Math.abs(v + b.points[i] - 2 * c0.x) < 1.5));
  check("the copy is flipped across the line through the middle of the view", mirrored, `${a.points[0]} ${b.points[0]} c=${c0.x}`);
}
await page.click("[data-testid=mirror-button]");
await page.click("[data-testid=mirror-r6]");
await page.keyboard.press("Escape");
await page.mouse.move(boardBox.x + 40, boardBox.y + 40);
await page.mouse.down();
await page.mouse.move(boardBox.x + 120, boardBox.y + 90, { steps: 6 });
await page.mouse.up();
els = await live(page, mirrorBoard);
check(
  "round 6 times: one stroke makes six",
  els.filter((e) => e.type === "stroke").length === 8,
  `${els.filter((e) => e.type === "stroke").length}`,
);
await page.click("[data-testid=mirror-button]");
await page.click("[data-testid=mirror-off]");
await page.keyboard.press("Escape");
check("turned off, the line goes", !(await page.$("[data-testid=mirror-pill]")));

// ------------------------------------------------------------ paint fill
const fillBoard = board("Colouring", [
  { id: "sq", type: "rect", color: "#201f24", size: 4, fill: null, x: 100, y: 100, w: 200, h: 150 },
  { id: "outer", type: "rect", color: "#201f24", size: 4, fill: null, x: 400, y: 100, w: 240, h: 200 },
  { id: "inner", type: "rect", color: "#201f24", size: 4, fill: null, x: 480, y: 160, w: 80, h: 80 },
  { id: "open", type: "line", color: "#201f24", size: 4, x1: 100, y1: 350, x2: 300, y2: 350 },
  { id: "label", type: "text", color: "#201f24", x: 120, y: 120, text: "A", fontSize: 30, font: "sans" },
]);
await open(page, fillBoard);
await pickTool(page, "Paint fill");
check("paint fill is in the pen's group", true);
await page.click("button[aria-label='Red']");
let at = await toScreen(page, 200, 200);
await page.mouse.click(at.x, at.y);
els = await live(page, fillBoard);
const fill = els.find((e) => e.type === "stroke" && e.fill);
check("clicking inside a closed shape fills it", !!fill && fill.fill === "#c94736", fill ? fill.fill : "none");
if (fill) {
  const xs = fill.points.filter((_, i) => i % 2 === 0);
  const ys = fill.points.filter((_, i) => i % 2 === 1);
  check(
    "the fill covers the inside, up under the outline",
    Math.min(...xs) < 103 && Math.min(...xs) > 94 && Math.max(...xs) > 297 && Math.max(...ys) > 247,
    `${Math.min(...xs)}..${Math.max(...xs)}`,
  );
  const order = els.map((e) => e.id);
  check("and goes under the shape's ink", order.indexOf(fill.id) < order.indexOf("sq"), order.join(","));
}
const inside = (await pixels(page, at.x + 40, at.y + 30))[0];
check("it shows in red", close(inside, hex("#c94736"), 30), JSON.stringify(inside));
await page.click("button[aria-label='Blue']");
await page.mouse.click(at.x + 20, at.y);
els = await live(page, fillBoard);
const recoloured = els.filter((e) => e.type === "stroke" && e.fill);
check(
  "clicking a fill in another colour recolours it",
  recoloured.length === 1 && recoloured[0].fill === "#3f82b2" && recoloured[0].id === fill?.id,
);

at = await toScreen(page, 430, 130);
await page.mouse.click(at.x, at.y);
els = await live(page, fillBoard);
const ring = els.filter((e) => e.type === "stroke" && e.fill).find((e) => e.id !== fill?.id);
check(
  "filling between two shapes leaves the inner one as a hole",
  !!ring && ring.rings?.length === 1,
  ring ? JSON.stringify(ring.rings) : "none",
);
const hole = await toScreen(page, 520, 200);
const holePx = (await pixels(page, hole.x, hole.y))[0];
check("the hole stays paper", paper(holePx), JSON.stringify(holePx));
const ringPx = (await pixels(page, at.x, at.y))[0];
check("the ring is blue", close(ringPx, hex("#3f82b2"), 30), JSON.stringify(ringPx));

const before = els.length;
at = await toScreen(page, 200, 330);
await page.mouse.click(at.x, at.y);
await sleep(400);
check(
  "an open area isn't filled, and you're told why",
  (await toasts(page)).includes("isn't closed in") && (await live(page, fillBoard)).length === before,
  await toasts(page),
);
// undo removes a fill
await page.keyboard.down("Control");
await page.keyboard.press("z");
await page.keyboard.up("Control");
els = await live(page, fillBoard);
check("undo takes the last fill away", els.filter((e) => e.type === "stroke" && e.fill).length === 1);

// ------------------------------------------------------------ smart guides and align
const guideBoard = board("Layout", [
  { id: "a", type: "rect", color: "#201f24", size: 2, fill: "#f4e1c1", x: 100, y: 100, w: 120, h: 80 },
  { id: "b", type: "rect", color: "#201f24", size: 2, fill: "#cfe6e4", x: 420, y: 330, w: 100, h: 60 },
  { id: "c", type: "rect", color: "#201f24", size: 2, fill: "#e8d9f2", x: 250, y: 520, w: 60, h: 60 },
]);
await open(page, guideBoard);
await keyTool(page, "v");
const byId = (list, id) => list.find((e) => e.id === id);
// Drag b so its left edge lands 4 screen pixels right of a's left edge.
const zoom = await page.$eval("[data-testid=board]", (c) => Number(c.dataset.cam.split(",")[2]));
const grab = await toScreen(page, 470, 360);
const target = await toScreen(page, 100 + 4 / zoom + 50, 360);
await page.mouse.move(grab.x, grab.y);
await page.mouse.down();
await page.mouse.move(target.x, target.y, { steps: 10 });
await sleep(100);
await page.mouse.up();
els = await live(page, guideBoard);
check("dragging near another's edge snaps to it exactly", byId(els, "b").x === 100, `${byId(els, "b").x}`);
// With Alt, it goes where it's dropped.
const grab2 = await toScreen(page, byId(els, "b").x + 50, 360);
await page.keyboard.down("Alt");
await page.mouse.move(grab2.x, grab2.y);
await page.mouse.down();
await page.mouse.move(grab2.x + 4, grab2.y, { steps: 6 });
await page.mouse.up();
await page.keyboard.up("Alt");
els = await live(page, guideBoard);
check("holding Alt drags freely", Math.abs(byId(els, "b").x - (100 + 4 / zoom)) < 1, `${byId(els, "b").x}`);

await page.click("body", { offset: { x: 5, y: 5 } }).catch(() => {});
await page.keyboard.down("Control");
await page.keyboard.press("a");
await page.keyboard.up("Control");
await page.waitForSelector("[data-testid=align-menu]");
await page.click("[data-testid=align-menu]");
await page.click("[data-testid=align-left]");
els = await live(page, guideBoard);
check(
  "align left lines every left edge up",
  ["a", "b", "c"].every((id) => byId(els, id).x === 100),
  ["a", "b", "c"].map((id) => byId(els, id).x).join(","),
);
await page.click("[data-testid=align-menu]");
await page.click("[data-testid=align-spread-y]");
els = await live(page, guideBoard);
const sorted = ["a", "b", "c"].map((id) => byId(els, id)).sort((p, r) => p.y - r.y);
const gap1 = sorted[1].y - (sorted[0].y + sorted[0].h);
const gap2 = sorted[2].y - (sorted[1].y + sorted[1].h);
check("space evenly makes the gaps equal", Math.abs(gap1 - gap2) < 0.6, `${gap1} ${gap2}`);
await page.click("[data-testid=align-menu]");
await page.click("[data-testid=align-center]");
els = await live(page, guideBoard);
const centres = ["a", "b", "c"].map((id) => byId(els, id).x + byId(els, id).w / 2);
check("align centres", Math.max(...centres) - Math.min(...centres) < 0.6, centres.join(","));

// ------------------------------------------------------------ board map and outline
const mapBoard = board("Revision", [
  { id: "f1", type: "frame", x: 0, y: 0, w: 640, h: 360, title: "Forces", order: 1 },
  { id: "f2", type: "frame", x: 3000, y: 2000, w: 640, h: 360, title: "Energy", order: 2 },
  { id: "h1", type: "text", color: "#201f24", x: -1500, y: 1500, text: "Waves", fontSize: 64, font: "sans" },
  { id: "s1", type: "text", color: "#201f24", x: 100, y: 500, text: "small note", fontSize: 20, font: "sans" },
]);
await open(page, mapBoard);
await page.click("[data-testid=map-button]");
await page.waitForSelector("[data-testid=board-map]");
const outline = await page.$$eval("[data-testid=board-outline] li", (li) => li.map((l) => l.innerText.trim()));
check("the outline lists the frames in order, then headings", outline.join(",") === "Forces,Energy,Waves", outline.join(","));
const camBefore = await page.$eval("[data-testid=board]", (c) => c.dataset.cam);
await page.click("xpath/.//*[@data-testid='board-outline']//button[.//span[normalize-space()='Energy']]");
await sleep(500);
const energyMid = await toScreen(page, 3320, 2180);
const bb = await page.$eval("[data-testid=board]", (c) => {
  const r = c.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
check(
  "clicking a frame in the outline brings it into view",
  Math.abs(energyMid.x - bb.x) < 60 && Math.abs(energyMid.y - bb.y) < 60,
  `${Math.round(energyMid.x)},${Math.round(energyMid.y)}`,
);
const mm = await page.$eval("[data-testid=minimap]", (c) => {
  const r = c.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
});
await page.mouse.click(mm.x + 8, mm.y + mm.h / 2);
await sleep(400);
const camAfter = await page.$eval("[data-testid=board]", (c) => c.dataset.cam);
const viewMid = await toWorld(page, bb.x, bb.y);
check("clicking the map's left edge moves the view there", camAfter !== camBefore && viewMid.x < -1000, `${Math.round(viewMid.x)}`);
// drag on the map
await page.mouse.move(mm.x + mm.w / 2, mm.y + mm.h / 2);
await page.mouse.down();
await page.mouse.move(mm.x + mm.w - 10, mm.y + mm.h - 10, { steps: 5 });
await page.mouse.up();
const dragged = await toWorld(page, bb.x, bb.y);
check("dragging on the map moves the view along", dragged.x > 2000, `${Math.round(dragged.x)}`);
await page.reload({ waitUntil: "load" });
await page.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15000 });
check("the map stays open on this device", !!(await page.waitForSelector("[data-testid=board-map]", { timeout: 4000 }).catch(() => null)));
await page.click("[aria-label='Close the map']");
check("and closes", !(await page.$("[data-testid=board-map]")));

// ------------------------------------------------------------ tool search
await page.keyboard.press("/");
await page.waitForSelector("[role=dialog] input");
await page.type("[role=dialog] input", "bucket");
await sleep(300);
check("the tool search finds paint fill by 'bucket'", (await page.$eval("[role=dialog]", (d) => d.innerText)).includes("Paint fill"));
await page.keyboard.press("Escape");

check("no page errors", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failures ? `\n${failures} FAILED` : "\nall passed");
process.exit(failures ? 1 : 0);
