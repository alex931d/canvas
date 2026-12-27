// Math, chemistry and study tools, end to end: typeset equations (LaTeX and
// mhchem), function graphs, the chemistry panel (molar mass, balancing, the
// periodic table), flashcards made from a selection, and spaced-repetition
// review on /study. Run against `npm start`.
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
const { signUp, sql, sleep, BASE } = await import("./helpers.mjs");
const { newBoard } = await import("./helpers.mjs");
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
    await sleep(120);
  }
  return false;
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--no-sandbox"],
  defaultViewport: { width: 1440, height: 900 },
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text()}`));

const status = () => page.$eval("[data-testid=storage-status]", (el) => el.innerText.replace(/\s+/g, " ")).catch(() => "");
const synced = () => waitFor(async () => /Saved here.*Synced/.test(await status()), 10_000);
const elements = (id) => JSON.parse(sql(`select data->'elements' from drawings where id='${id}'`) || "[]");
const board = () =>
  page.$eval("[data-testid=board]", (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y };
  });
/** A button by its text, optionally inside the element matched by `root` (XPath). */
const button = async (text, root = "") => {
  const [el] = await page.$$(`xpath/${root ? `${root}//` : ".//"}button[contains(normalize-space(), '${text}')]`);
  return el;
};
const selectAll = async () => {
  await page.keyboard.down("Control");
  await page.keyboard.press("a");
  await page.keyboard.up("Control");
};
/** How many board pixels in a box (board coordinates) are close to a colour. */
const pixels = (box, rgb, tol = 60) =>
  page.$eval(
    "[data-testid=board]",
    (canvas, box, rgb, tol) => {
      const dpr = canvas.width / canvas.getBoundingClientRect().width;
      const data = canvas
        .getContext("2d")
        .getImageData(box.x * dpr, box.y * dpr, box.w * dpr, box.h * dpr).data;
      let n = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] > 128 && Math.abs(data[i] - rgb[0]) + Math.abs(data[i + 1] - rgb[1]) + Math.abs(data[i + 2] - rgb[2]) < tol) n++;
      }
      return n;
    },
    box,
    rgb,
    tol,
  );

const me = await signUp(page, { name: "Priya Patel" });
await newBoard(page);
await page.waitForFunction(() => /^\/drawings\/[0-9a-f-]{36}$/.test(location.pathname), { timeout: 15_000 }); // the redirect is client-side
const id = page.url().split("/drawings/")[1];
await synced();
await page.click("[aria-label='Drawing title']");
await selectAll();
await page.keyboard.type("Quadratics and rust");
await page.keyboard.press("Enter");

// ------------------------------------------------------------ equations
await page.keyboard.press("m");
let b = await board();
await page.mouse.click(b.x + 160, b.y + 220);
await page.waitForSelector("[data-testid=equation-input]");
await page.click("[data-testid=equation-kind-tex]"); // a new box starts in "Type it" (test-type-math.mjs)
await page.type("[aria-label='Equation in LaTeX']", "\\frac{1}{");
const texError = await waitFor(async () => /never closed/.test(await page.$eval("[data-testid=equation-preview]", (e) => e.innerText)), 15_000);
check("a LaTeX mistake is explained", texError, await page.$eval("[data-testid=equation-preview]", (e) => e.innerText).catch(() => ""));
await page.click("[aria-label='Equation in LaTeX']");
await selectAll();
await page.keyboard.type("x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}");
check("the preview typesets it", !!(await page.waitForSelector("[data-testid=equation-preview] canvas", { timeout: 15_000 }).catch(() => null)));
await page.keyboard.press("Enter");
await synced();
let math = elements(id).find((e) => e.type === "math");
check("Enter puts it on the canvas", math?.syntax === "tex" && /sqrt\{b\^2/.test(math.source) && math.w > 100 && math.h > 30, JSON.stringify(math && { w: math.w, h: math.h }));
await sleep(300);
check("and it's drawn there", (await pixels({ x: 160, y: 180, w: 340, h: 90 }, [32, 31, 36])) > 300);

// chemistry syntax
await page.mouse.click(b.x + 160, b.y + 360);
await page.waitForSelector("[aria-label='Equation in LaTeX']");
const [chemRadio] = await page.$$("xpath/.//button[@role='radio'][normalize-space()='Chemistry']");
await chemRadio.click();
await page.type("[aria-label='Chemical equation']", "N2 + 3H2 <=> 2NH3");
await page.waitForSelector("[data-testid=equation-preview] canvas", { timeout: 15_000 });
await page.keyboard.press("Enter");
await synced();
const chem = elements(id).find((e) => e.type === "math" && e.syntax === "chem");
check("chemistry is typeset with mhchem", chem?.source === "N2 + 3H2 <=> 2NH3", chem?.source);

// edit by double-clicking
// (Board coordinates: the equation starts where it was clicked into place.)
await page.keyboard.press("v");
await page.mouse.click(b.x + 10, b.y + 600);
await page.mouse.click(b.x + 220, b.y + 220, { count: 2 });
const reopened = await page.waitForSelector("[aria-label='Equation in LaTeX']", { timeout: 4000 }).catch(() => null);
check("double-clicking an equation opens it for editing", !!reopened && /sqrt/.test(await page.$eval("[aria-label='Equation in LaTeX']", (t) => t.value)));
if (reopened) {
  await page.click("[aria-label='Equation in LaTeX']");
  await selectAll();
  await page.keyboard.type("E = mc^2");
  await page.waitForFunction(() => !!document.querySelector("[data-testid=equation-preview] canvas"));
  await sleep(250);
  await page.keyboard.press("Enter");
  await synced();
}
const edited = elements(id).find((e) => e.id === math.id);
check("saving changes it in place", edited?.source === "E = mc^2" && edited.w < math.w, `${edited?.source}, w ${Math.round(math.w)}→${Math.round(edited?.w)}`);

// ------------------------------------------------------------ graphs
await page.keyboard.press("Escape"); // let go of the equation: its toolbar is where the graph goes
await page.keyboard.press("g");
b = await board();
await page.mouse.move(b.x + 620, b.y + 160);
await page.mouse.down();
await page.mouse.move(b.x + 800, b.y + 300, { steps: 5 });
await page.mouse.move(b.x + 1000, b.y + 440, { steps: 5 });
await page.mouse.up();
await page.waitForSelector("[aria-label='Function 1']");
await page.click("[aria-label='Function 1']");
await selectAll();
await page.keyboard.type("x^2 - 3");
await (await button("Add line")).click();
await page.type("[aria-label='Function 2']", "sinn(x)");
check("a function that can't be read says why", await waitFor(async () => /isn't a function I know/.test(await page.$eval("[role=dialog][aria-label=Graph]", (d) => d.innerText))));
await page.click("[aria-label='Function 2']");
await selectAll();
await page.keyboard.type("2sin(x)");
await page.click("[aria-label='x from']");
await selectAll();
await page.keyboard.type("-5");
await page.click("[aria-label='x to']");
await selectAll();
await page.keyboard.type("5");
await (await button("Fit y to the curves")).click();
const yTo = await page.$eval("[aria-label='y to']", (i) => i.value);
check("Fit sets the y window from the curves", Number(yTo) >= 20 && Number(yTo) <= 30, `y to ${yTo}`);
await (await button("Done")).click();
await synced();
const graph = elements(id).find((e) => e.type === "graph");
check(
  "the graph is saved with its functions and window",
  graph && graph.fns.map((f) => f.expr).join("|") === "x^2 - 3|2sin(x)" && graph.xMin === -5 && graph.xMax === 5 && graph.w > 300,
  JSON.stringify(graph && { fns: graph.fns.map((f) => f.expr), x: [graph.xMin, graph.xMax], y: [graph.yMin, graph.yMax] }),
);
await sleep(300);
check("and its curves are drawn", (await pixels({ x: 620, y: 160, w: 380, h: 280 }, [39, 124, 120], 50)) > 150);

// calculus on the graph: tangent, Riemann sum, a slope field with a solution, a slider
await page.keyboard.press("v");
await page.mouse.click(b.x + 810, b.y + 300, { count: 2 });
check("double-clicking a graph opens it", !!(await page.waitForSelector("[aria-label='Function 1']", { timeout: 4000 }).catch(() => null)));
await page.click("[aria-label='Tangent line for line 1']");
await page.click("[aria-label='Tangent x']");
await selectAll();
await page.keyboard.type("2");
await page.click("[aria-label='Area under line 1']");
await page.select("[aria-label='Area rule']", "left");
await page.click("[aria-label='Pieces']");
await selectAll();
await page.keyboard.type("4");
await (await button("Add slider a")).click();
await page.click("[aria-label='Function 2']");
await selectAll();
await page.keyboard.type("a sin(x)");
await page.focus("[aria-label='Slider a']");
for (let i = 0; i < 20; i++) await page.keyboard.press("ArrowRight");
await (await button("Add line")).click();
await page.select("[aria-label='Kind of line 3']", "slope");
await page.type("[aria-label='Function 3']", "x - y");
check("a slope field asks for a click", await waitFor(async () => /Click the graph to draw/.test(await page.$eval("[role=dialog][aria-label=Graph]", (d) => d.innerText))));
const dialogBox = await (await page.$("[role=dialog][aria-label=Graph]")).boundingBox();
// A point on the graph outside the popover.
const gx = dialogBox.x > b.x + 820 ? b.x + 700 : b.x + 940;
await page.mouse.click(gx, b.y + 260);
check("clicking the graph adds a solution", await waitFor(async () => /1 solution\./.test(await page.$eval("[role=dialog][aria-label=Graph]", (d) => d.innerText))));
await (await button("Done")).click();
await synced();
const calc = elements(id).find((e) => e.type === "graph");
check(
  "the calculus extras are saved",
  calc?.fns[0].tangent === 2 && calc.fns[0].area?.rule === "left" && calc.fns[0].area?.n === 4 && calc.fns[1].expr === "a sin(x)" && calc.fns[2].kind === "slope" && calc.fns[2].seeds?.length === 1,
  JSON.stringify(calc?.fns),
);
check("with the slider moved", calc?.params?.[0]?.name === "a" && calc.params[0].value > 1.2, JSON.stringify(calc?.params));

// a 3D surface, turned by dragging
await page.mouse.click(b.x + 810, b.y + 300, { count: 2 });
await page.waitForSelector("[aria-label='Function 1']", { timeout: 4000 });
await page.select("[aria-label='Kind of line 1']", "surface");
await page.click("[aria-label='Function 1']");
await selectAll();
await page.keyboard.type("sin(x) cos(y)");
check("a surface shows the 3D view controls", !!(await page.waitForSelector("[data-testid=graph-view]", { timeout: 3000 }).catch(() => null)));
const box3d = await (await page.$("[role=dialog][aria-label=Graph]")).boundingBox();
const dragX = box3d.x > b.x + 820 ? b.x + 700 : b.x + 940;
await page.mouse.move(dragX, b.y + 260);
await page.mouse.down();
for (let i = 1; i <= 8; i++) await page.mouse.move(dragX + i * 10, b.y + 260 + i * 3);
await page.mouse.up();
check("dragging the graph turns it, and the editor stays open", !!(await page.$("[role=dialog][aria-label=Graph]")));
await (await button("Done")).click();
await synced();
const surf = elements(id).find((e) => e.type === "graph");
check("the surface and its view are saved", surf?.fns[0].kind === "surface" && surf.view && Math.abs(surf.view.yaw - -35) > 20, JSON.stringify({ fns: surf?.fns[0], view: surf?.view }));

// a number line: click to plot, type an interval
const graphCount = () => elements(id).filter((e) => e.type === "graph").length;
const g0 = graphCount();
await page.keyboard.press("Escape");
await page.keyboard.press("b");
await page.mouse.click(b.x + 400, b.y + 560);
check("the number line tool makes one and opens it", await waitFor(async () => !!(await page.$("[data-testid=graph-points]")) && graphCount() === g0 + 1));
const nl = elements(id).find((e) => e.type === "graph" && e.mode === "numberline");
const dlg = await (await page.$("[role=dialog][aria-label=Graph]")).boundingBox();
// Two clicks on the line, away from the popover.
const clickXs = [b.x + 200, b.x + 330].filter((x) => x < dlg.x - 10 || x > dlg.x + dlg.width + 10);
for (const x of clickXs) await page.mouse.click(x, b.y + 560);
check("clicks plot points on it", (await page.$$("[data-testid=graph-points] input[aria-label$=' label']")).length === clickXs.length, clickXs.length);
await (await button("Add an interval")).click();
await page.type("[aria-label='Interval 1']", "-2 < x <= 3");
check("an inequality shows in interval notation", await waitFor(async () => /\(−2, 3\]/.test(await page.$eval("[data-testid=graph-intervals]", (d) => d.innerText))));
await (await button("Done")).click();
await synced();
const savedNl = elements(id).find((e) => e.id === nl?.id);
check(
  "the number line keeps its points and interval",
  savedNl?.mode === "numberline" && savedNl.points?.length === clickXs.length && savedNl.points[0].label === "A" && savedNl.intervals?.[0].a === -2 && savedNl.intervals[0].bOpen === false,
  JSON.stringify(savedNl),
);

// a coordinate grid: three points joined into a triangle
await page.keyboard.press("j");
await page.mouse.click(b.x + 1150, b.y + 420);
await waitFor(async () => graphCount() === g0 + 2);
const grid = elements(id).filter((e) => e.type === "graph").find((e) => e.id !== nl?.id && e.fns.length === 0 && e.mode !== "numberline");
await page.waitForSelector("[data-testid=graph-points]");
for (const [x, y] of [["0", "0"], ["4", "0"], ["0", "3"]]) {
  await (await button("Add a point")).click();
  const n = (await page.$$("[data-testid=graph-points] input[aria-label$=' x']")).length;
  await page.click(`[aria-label='Point ${n} x']`, { count: 3 });
  await page.keyboard.type(x);
  await page.click(`[aria-label='Point ${n} y']`, { count: 3 });
  await page.keyboard.type(y);
}
const [polygonBtn] = await page.$$("xpath/.//*[@aria-label='Join the points']//button[normalize-space()='Polygon']");
await polygonBtn.click();
check("a polygon shows its perimeter and area", await waitFor(async () => /Perimeter 12, area 6/.test(await page.$eval("[data-testid=graph-measure]", (d) => d.innerText).catch(() => ""))));
await (await button("Done")).click();
await synced();
const savedGrid = elements(id).find((e) => e.id === grid?.id);
check("and it's saved joined up", savedGrid?.join === "polygon" && savedGrid.points?.length === 3, JSON.stringify(savedGrid));


// Deleting a graph (here by undoing it) while its editor is open closes the editor.
// (Somewhere empty: scroll the board down first.)
await page.mouse.move(b.x + 600, b.y + 400);
for (let i = 0; i < 4; i++) await page.mouse.wheel({ deltaY: 600 });
await sleep(300);
await page.keyboard.press("j");
await page.mouse.click(b.x + 300, b.y + 300);
await waitFor(async () => graphCount() === g0 + 3);
await page.waitForSelector("[role=dialog][aria-label=Graph]");
await page.evaluate(() => document.activeElement?.blur());
await page.keyboard.down("Control");
await page.keyboard.press("z");
await page.keyboard.up("Control");
await synced();
check(
  "a graph that's deleted takes its editor with it",
  (await waitFor(async () => graphCount() === g0 + 2 && !(await page.$("[role=dialog][aria-label=Graph]")), 4000)) === true,
  `graphs ${graphCount() - g0}, editor ${!!(await page.$("[role=dialog][aria-label=Graph]"))}`,
);
await page.mouse.move(b.x + 600, b.y + 400);
for (let i = 0; i < 4; i++) await page.mouse.wheel({ deltaY: -600 });
await sleep(300);

// ------------------------------------------------------------ chemistry panel
await pickMenu(page, "tools", "chemistry-button");
const panel = "[data-ui=side-panel]";
await page.waitForSelector(panel);
await sleep(500); // let it slide in
const formula = `${panel} input[placeholder^='e.g.']`;
await page.click(formula, { clickCount: 1 });
await selectAll();
await page.keyboard.type("Ca(OH)2");
check("molar mass of Ca(OH)2", await waitFor(async () => /74\.092/.test(await page.$eval("[data-testid=molar-mass]", (e) => e.innerText).catch(() => ""))));
const breakdown = await page.$eval(`${panel} table`, (t) => t.innerText);
check("with each element's share", /Ca[\s\S]*Calcium[\s\S]*54\.09%/.test(breakdown) && /H[\s\S]*Hydrogen[\s\S]*2/.test(breakdown), breakdown.replace(/\s+/g, " ").slice(0, 120));
await page.click("[aria-label='Mass in grams']");
await selectAll();
await page.keyboard.type("37.046");
check("grams convert to moles", await waitFor(async () => (await page.$eval("[aria-label='Amount in moles']", (i) => i.value)) === "0.5"));
await page.click(formula);
await selectAll();
await page.keyboard.type("h2o");
check("lowercase symbols get a hint", await waitFor(async () => /capital letter: try "H"/.test(await page.$eval(panel, (p) => p.innerText))));

await (await button("Balance", "//*[@data-ui='side-panel']")).click();
const equationInput = `${panel} input[placeholder='Fe + O2 -> Fe2O3']`;
await page.waitForSelector(equationInput);
await page.click(equationInput);
await selectAll();
await page.keyboard.type("Al + HCl -> AlCl3 + H2");
check("balances an equation", await waitFor(async () => (await page.$eval("[data-testid=balanced]", (e) => e.innerText).catch(() => "")) === "2Al + 6HCl → 2AlCl₃ + 3H₂"));
await page.click(equationInput);
await selectAll();
await page.keyboard.type("MnO4- + Fe2+ + H+ -> Mn2+ + Fe3+ + H2O");
check("including ionic equations, by charge", await waitFor(async () => (await page.$eval("[data-testid=balanced]", (e) => e.innerText).catch(() => "")) === "MnO₄⁻ + 5Fe²⁺ + 8H⁺ → Mn²⁺ + 5Fe³⁺ + 4H₂O"));
await page.click(equationInput);
await selectAll();
await page.keyboard.type("Al + HCl -> AlCl3 + H2");
await waitFor(async () => /2AlCl/.test(await page.$eval("[data-testid=balanced]", (e) => e.innerText).catch(() => "")));
const before = elements(id).length;
await (await button("Add to canvas", "//*[@data-ui='side-panel']")).click();
await synced();
const added = elements(id).at(-1);
check("a balanced equation goes onto the canvas", elements(id).length === before + 1 && added.syntax === "chem" && added.source === "2Al + 6HCl -> 2AlCl3 + 3H2", added?.source);

await (await button("Periodic table", "//*[@data-ui='side-panel']")).click();
await page.click("button[aria-label='Iron, Fe, atomic number 26']");
const detail = await page.$eval(`${panel} dl`, (d) => d.innerText);
check("the periodic table shows an element's details", /Iron/.test(detail) && /55\.845/.test(detail) && /Transition metal/.test(detail));
check("all 118 elements are there", (await page.$$(`${panel} button[aria-label*='atomic number']`)).length === 118);
await (await button("Use in formula", "//*[@data-ui='side-panel']")).click();
check("and can go into the molar mass formula", await waitFor(async () => /Fe/.test(await page.$eval(formula, (i) => i.value).catch(() => ""))));
await page.click(`${panel} > button.absolute`);
await page.waitForSelector(panel, { hidden: true });

// ------------------------------------------------------------ flashcards from the canvas
await page.keyboard.press("v");
b = await board();
await page.mouse.click(b.x + 10, b.y + 620);
await page.mouse.click(b.x + 810, b.y + 300);
await (await button("Flashcard")).click();
await page.waitForSelector("[aria-label='Front text']");
check("the selection becomes the card's picture", !!(await page.$("[role=dialog] img[alt='The selected part of the drawing']")));
await page.type("[aria-label='Front text']", "Sketch y = x² − 3 and y = 2 sin x");
await (await button("Save card")).click();
check("saving the card", await waitFor(() => sql(`select count(*) from flashcards where user_id='${me.id}'`) === "1"));
await page.waitForSelector("[role=dialog]", { hidden: true });
const card1 = sql(`select id || '|' || deck || '|' || image_side || '|' || image_mime_type || '|' || octet_length(image) from flashcards where user_id='${me.id}'`).split("|");
check("files it under the drawing's deck, with the picture on the back", card1[1] === "Quadratics and rust" && card1[2] === "back" && card1[3] === "image/webp" && Number(card1[4]) > 1000, card1.slice(1).join(", "));
check("the picture is served to its owner", (await page.evaluate(async (id) => {
  const res = await fetch(`/api/flashcards/${id}/image`);
  return `${res.status} ${res.headers.get("content-type")}`;
}, card1[0])) === "200 image/webp");

// A text-only card from the chemistry equation
await page.mouse.click(b.x + 10, b.y + 620);
await page.mouse.click(b.x + 200, b.y + 360);
await (await button("Flashcard")).click();
await page.waitForSelector("[aria-label='Front text']");
const [neither] = await page.$$("xpath/.//button[@role='radio'][normalize-space()='Neither']");
await neither.click();
await page.type("[aria-label='Front text']", "Ammonia synthesis?");
check("text from the selection fills in the answer", (await page.$eval("[aria-label='Back text']", (t) => t.value)) === "N2 + 3H2 <=> 2NH3");
await (await button("Save card")).click();
await waitFor(() => sql(`select count(*) from flashcards where user_id='${me.id}'`) === "2");
check("a card can be text only", sql(`select count(*) from flashcards where user_id='${me.id}' and image is null and back = 'N2 + 3H2 <=> 2NH3'`) === "1");

const bad = await page.evaluate(async () => {
  const form = new FormData();
  form.set("front", "A question with no answer");
  return (await fetch("/api/flashcards", { method: "POST", body: form })).status;
});
check("a card needs something on both sides", bad === 422, String(bad));

// ------------------------------------------------------------ code blocks
await page.mouse.click(b.x + 10, b.y + 700);
// a code block: write JavaScript, run it, keep the output
await page.keyboard.press("Escape");
await page.keyboard.press("q");
check("Q makes a code block and opens its editor", !!(await page.waitForSelector("[data-testid=code-editor] .cm-content", { timeout: 8000 }).catch(() => null)));
check("it starts with some Python", /def greet/.test(await page.$eval("[data-testid=code-editor] .cm-content", (d) => d.innerText)));
await page.select("[data-testid=code-lang]", "javascript");
check("changing the language swaps the starter", await waitFor(async () => /squares/.test(await page.$eval("[data-testid=code-editor] .cm-content", (d) => d.innerText))));
await page.click("[data-testid=code-run]");
check("Run runs it and shows what it logs", await waitFor(async () => /\[1, 4, 9, 16\]/.test(await page.$eval("[data-testid=code-output]", (d) => d.innerText)), 8000));
// An endless loop is stopped.
await page.click("[data-testid=code-editor] .cm-content");
await page.keyboard.down("Control");
await page.keyboard.press("a");
await page.keyboard.up("Control");
await page.keyboard.type("while (true) {}");
await page.click("[data-testid=code-run]");
check("a run that never ends is stopped", await waitFor(async () => /Stopped after 5 seconds/.test(await page.$eval("[data-testid=code-output]", (d) => d.innerText)), 9000));
await page.click("[data-testid=code-editor] .cm-content");
await page.keyboard.down("Control");
await page.keyboard.press("a");
await page.keyboard.up("Control");
await page.keyboard.type("console.log(6 * 7)");
await page.keyboard.down("Control");
await page.keyboard.press("Enter");
await page.keyboard.up("Control");
check("Ctrl+Enter runs it too", await waitFor(async () => /^\s*OUTPUT[\s\S]*42/.test(await page.$eval("[data-testid=code-output]", (d) => d.innerText)), 8000));
await page.click("[data-testid=code-done]");
await synced();
const codeBlock = elements(id).find((e) => e.type === "code");
check("the block keeps its code and output", codeBlock?.lang === "javascript" && /6 \* 7/.test(codeBlock.source) && codeBlock.output?.trim() === "42" && !codeBlock.outputError, JSON.stringify(codeBlock));
// Out of the way of what comes next.
await page.keyboard.press("Delete");
await synced();
check("and is deleted like anything else", !elements(id).some((e) => e.type === "code"));

// ------------------------------------------------------------ studying
await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
check("the gallery shows cards due", (await page.$eval("[data-testid=due-count]", (e) => e.innerText)) === "2");
await page.goto(`${BASE}/study`, { waitUntil: "networkidle0" });
check("the study page lists the deck", /Quadratics and rust/.test(await page.$eval("nav[aria-label=Decks]", (n) => n.innerText)));
// The card on top: dealt, not yet turned over (or flying off).
const ready = () => page.waitForSelector("[data-testid=study-card][data-revealed=false]:not([data-leaving])");
const turned = () => page.waitForSelector("[data-testid=study-card][data-revealed=true]:not([data-leaving])");
await ready();
const front1 = await page.$eval("[data-testid=face-question]", (c) => c.innerText);
check("cards start with only the front showing", /Sketch y = x² − 3|Ammonia synthesis/.test(front1) && (await page.$eval("[data-testid=face-answer]", (f) => f.getAttribute("aria-hidden"))) === "true");
await page.keyboard.press(" ");
await turned();
check("Space turns the card over to the answer", (await page.$eval("[data-testid=face-question]", (f) => f.getAttribute("aria-hidden"))) === "true");
const firstId = sql(`select id from flashcards where user_id='${me.id}' order by due_at asc, created_at asc limit 1`);
const firstIsPicture = /Sketch/.test(front1);
await page.keyboard.press("3"); // Easy
const easy = await waitFor(() => sql(`select box from flashcards where user_id='${me.id}' and front like '${firstIsPicture ? "Sketch%" : "Ammonia%"}'`) === "2");
const easyDays = Number(sql(`select extract(epoch from due_at - now()) / 86400 from flashcards where user_id='${me.id}' and front like '${firstIsPicture ? "Sketch%" : "Ammonia%"}'`));
check("Easy moves a new card two boxes up, due in 3 days", easy && easyDays > 2.9 && easyDays < 3.1, `${easyDays.toFixed(2)} days`);
await ready();
await page.keyboard.press(" ");
await turned();
await page.keyboard.press("1"); // Again
const other = firstIsPicture ? "Ammonia%" : "Sketch%";
await waitFor(() => sql(`select box from flashcards where user_id='${me.id}' and front like '${other}'`) === "1");
const againMin = Number(sql(`select extract(epoch from due_at - now()) / 60 from flashcards where user_id='${me.id}' and front like '${other}'`));
check("Again brings it back in 10 minutes", againMin > 9 && againMin <= 10, `${againMin.toFixed(1)} min`);
await ready();
check("and again in this session", /1 left/.test(await page.$eval("[data-testid=study-progress]", (e) => e.innerText)));
await page.keyboard.press(" ");
await turned();
await page.keyboard.press("2"); // Good
await waitFor(() => sql(`select reviews from flashcards where user_id='${me.id}' and front like '${other}'`) === "2");
check("Good after Again moves it up one box", sql(`select box from flashcards where user_id='${me.id}' and front like '${other}'`) === "2");
check(
  "the session ends with a summary",
  await waitFor(async () => /Done for now[\s\S]*Cards\s*3[\s\S]*Knew\s*67%/.test(await page.$eval("[data-testid=study-done]", (m) => m.innerText).catch(() => ""))),
  await page.$eval("main", (m) => m.innerText.slice(0, 300)).catch(() => ""),
);
void firstId;

// managing cards
await page.goto(`${BASE}/study`, { waitUntil: "networkidle0" });
check("nothing is due afterwards", /Nothing due/.test(await page.$eval("main", (m) => m.innerText)));
await page.click("button[aria-label^='Actions for “Ammonia']");
const [editItem] = await page.$$("xpath/.//div[@role='menuitem'][contains(., 'Edit')]");
await editItem.click();
await page.waitForSelector("[role=dialog] textarea");
const fronts = await page.$$("[role=dialog] textarea");
await fronts[0].click();
await selectAll();
await page.keyboard.type("How is ammonia made?");
await (await button("Save", "//*[@role='dialog']")).click();
check("cards can be edited", await waitFor(() => sql(`select count(*) from flashcards where user_id='${me.id}' and front = 'How is ammonia made?'`) === "1"));
await sleep(500);
await page.click("button[aria-label^='Actions for “How is ammonia']");
const [startOver] = await page.$$("xpath/.//div[@role='menuitem'][contains(., 'Start over')]");
await startOver.click();
check("start over makes a card new and due", await waitFor(() => sql(`select box || ',' || (due_at <= now()) from flashcards where user_id='${me.id}' and front = 'How is ammonia made?'`) === "0,true"));
await page.reload({ waitUntil: "networkidle0" });
await page.click("button[aria-label^='Actions for “How is ammonia']");
const [del] = await page.$$("xpath/.//div[@role='menuitem'][contains(., 'Delete')]");
await del.click();
check("and deleted", await waitFor(() => sql(`select count(*) from flashcards where user_id='${me.id}'`) === "1"));

// someone else can't see these cards
const other2 = await browser.createBrowserContext();
const p2 = await other2.newPage();
await signUp(p2, { name: "Kai Moreno" });
const theirs = await p2.evaluate(async (id) => (await fetch(`/api/flashcards/${id}/image`)).status, card1[0]);
check("cards and pictures are private", theirs === 404);
await p2.goto(`${BASE}/study`, { waitUntil: "networkidle0" });
check("and don't show up for anyone else", /No flashcards yet/.test(await p2.$eval("main", (m) => m.innerText)));

const real = errors.filter((e) => !/40[0-4]|422|status of 4/.test(e));
console.log("\nerrors:", real.length ? real : "none");
await browser.close();
process.exit(failures ? 1 : 0);

/** Choose an entry from one of the board's top bar menus (File, Tools or Study). */
async function pickMenu(p, menu, item) {
  await p.click(`[data-testid=menu-${menu}]`);
  await p.waitForSelector(`[data-testid=${item}]`, { visible: true });
  await p.click(`[data-testid=${item}]`);
}
