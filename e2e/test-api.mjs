// The REST API (/api/v1) and the MCP server (mcp/server.mjs), end to end:
// making and revoking tokens in Settings (shown once, stored hashed), the
// API refusing missing, wrong, revoked and cookie-only credentials and
// non-members, the CSRF exemption only for bearer tokens, items becoming
// elements (equations typeset, stacked below what's there) and appearing
// live in an open editor, reading, changing and deleting, roles, the rate
// limit, and the assistant's side: an MCP client talking to the server over stdio.
// Run against `npm start` (see README).
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";
import { createHash } from "node:crypto";

nextEnv.loadEnvConfig(process.cwd());
const { BASE, signUp, sql, sleep, grantMembership } = await import("./helpers.mjs");
const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
const { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js");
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
async function api(method, path, { token, body, headers = {} } = {}) {
  const res = await fetch(`${BASE}/api/v1${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...headers,
    },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, json, headers: res.headers };
}
const items = (p) =>
  p.$eval("[data-testid=board]", (el) => Number(el.getAttribute("aria-label").match(/with (\d+) items/)[1])).catch(() => -1);
const elements = (id) => JSON.parse(sql(`select data->'elements' from drawings where id='${id}'`) || "[]");

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
const ctx = await browser.createBrowserContext();
const page = await ctx.newPage();
await page.setViewport({ width: 1280, height: 900 });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

// ------------------------------------------------------------ tokens in Settings
const maya = await signUp(page, { name: "Maya Chen" });
await page.goto(`${BASE}/settings#api`, { waitUntil: "networkidle0" });
const section = await page.$eval("section[aria-labelledby=api-title]", (s) => s.innerText).catch(() => "");
check("Settings has an API and assistants section for members", /API and assistants/.test(section) && /Make token/.test(section) && /No tokens yet/.test(section));

async function makeToken(p, name) {
  await p.click("#api-token-name", { clickCount: 3 });
  await p.type("#api-token-name", name);
  await p.click("xpath/.//button[normalize-space()='Make token']");
  await p.waitForSelector("[data-testid=new-api-token]", { timeout: 10_000 });
  return p.$eval("[data-testid=api-token-value]", (e) => e.textContent.trim());
}
const token = await makeToken(page, "My assistant");
check("making a token shows it once", /^stb_[A-Za-z0-9_-]{32}$/.test(token), token.slice(0, 10));
let config = null;
try {
  config = JSON.parse(await page.$eval("[data-testid=api-token-mcp-config]", (n) => n.textContent));
} catch {}
check(
  "with the MCP setup already filled in",
  config?.mcpServers?.studiables?.env?.STUDIABLES_TOKEN === token &&
    config?.mcpServers?.studiables?.env?.STUDIABLES_URL === new URL(BASE).origin &&
    config?.mcpServers?.studiables?.args?.join(" ") === "-y github:alex931d/canvas#mcp",
  JSON.stringify(config).slice(0, 120),
);
const stored = sql(`select token_hash || '|' || prefix from api_tokens where user_id='${maya.id}'`).split("|");
check(
  "only its hash is stored, with a short prefix to tell tokens apart",
  stored[0] === createHash("sha256").update(token).digest("hex") && stored[1] === token.slice(0, 10) && !sql(`select count(*) from api_tokens where token_hash = '${token}'`).endsWith("1"),
);
await page.reload({ waitUntil: "networkidle0" });
const afterReload = await page.evaluate(() => ({
  shown: !!document.querySelector("[data-testid=new-api-token]"),
  listed: [...document.querySelectorAll("[data-api-token]")].map((li) => li.innerText.replace(/\s+/g, " ")),
}));
check("after a reload it's listed by name and prefix, never shown again", !afterReload.shown && afterReload.listed.length === 1 && afterReload.listed[0].includes("My assistant") && afterReload.listed[0].includes(token.slice(0, 10)) && /not used yet/.test(afterReload.listed[0]), afterReload.listed.join());

// ------------------------------------------------------------ who the API lets in
const none = await api("GET", "/me");
check("no token: 401, saying how to send one", none.status === 401 && /Authorization: Bearer/.test(none.json?.error ?? ""), none.json?.error);
const wrong = await api("GET", "/me", { token: "stb_" + "x".repeat(32) });
check("a wrong token: 401", wrong.status === 401 && /isn't valid/.test(wrong.json?.error ?? ""));
const cookies = (await page.cookies()).map((c) => `${c.name}=${c.value}`).join("; ");
const cookieOnly = await api("GET", "/me", { headers: { Cookie: cookies } });
check("a session cookie alone isn't enough: the API only takes tokens", cookieOnly.status === 401);
const crossSite = await api("POST", "/drawings", { body: { title: "x" }, headers: { Cookie: cookies, Origin: "https://evil.example", "Sec-Fetch-Site": "cross-site" } });
check("and a cross-site request without a token is stopped before it gets there", crossSite.status === 403, String(crossSite.status));
const me = await api("GET", "/me", { token });
check("the token says whose it is", me.status === 200 && me.json?.user?.name === "Maya Chen" && me.json.user.id === maya.id);
check("and marks itself used", await waitFor(async () => sql(`select last_used_at is not null from api_tokens where user_id='${maya.id}'`) === "t", 3000));

// ------------------------------------------------------------ drawings and items
const made = await api("POST", "/drawings", { token, body: { title: "Physics with an assistant" } });
check("a program (no Origin header) can make a drawing with its token", made.status === 201 && /^[0-9a-f-]{36}$/.test(made.json?.id) && made.json.url === `${new URL(BASE).origin}/drawings/${made.json.id}`, made.json?.url);
const id = made.json.id;
const list = await api("GET", "/drawings", { token });
check("and finds it in the list", list.status === 200 && list.json.drawings[0]?.id === id && list.json.drawings[0].role === "owner");

// Maya has it open while the API draws on it.
await page.goto(`${BASE}/drawings/${id}`, { waitUntil: "load" });
await page.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15_000 });
check("it starts empty in the editor", (await items(page)) === 0);

const first = await api("POST", `/drawings/${id}/items`, {
  token,
  body: {
    items: [
      { type: "text", text: "Kinematics", size: 56 },
      { type: "math", latex: "v = u + at" },
      { type: "chem", formula: "2H2 + O2 -> 2H2O" },
      { type: "graph", functions: ["x^2 - 4", "2x"] },
      { type: "note", text: "Remember: acceleration is the slope of the velocity graph, so check the units first." },
      { type: "todo", title: "Revision", columns: [{ title: "To do", cards: ["Projectiles", "SUVAT"] }, { title: "Done" }] },
      { type: "arrow", from: [0, 0], to: [200, 0] },
      { type: "rect", w: 200, h: 120, x: 600, y: 0, fill: "#e8f1fb" },
    ],
  },
});
const added = first.json?.added ?? [];
const stacked = added.slice(0, 6);
check(
  "items become elements: text, an equation, chemistry, a graph, a note, a to-do board, an arrow and a box",
  first.status === 201 && added.map((a) => a.type).join() === "text,math,chem,graph,note,todo,arrow,rect" && added[4].ids.length === 2,
  `${first.status} ${first.json?.error ?? added.map((a) => a.type).join()}`,
);
check(
  "the ones without x and y stack top to bottom",
  stacked.every((a, i) => i === 0 || a.y >= stacked[i - 1].y + stacked[i - 1].h - 0.5),
  stacked.map((a) => `${a.type}@${a.y}`).join(" "),
);
// Bounds include a little padding (a box's outline, text's margin), so allow a few units.
check(
  "one with x and y goes where it says, relative to the group",
  Math.abs(added[7].x - added[0].x - 600) <= 3 && Math.abs(added[7].y - added[0].y) <= 3,
  `${added[7].x},${added[7].y} vs ${added[0].x},${added[0].y}`,
);
const saved = elements(id);
const eq = saved.find((e) => e.type === "math" && e.syntax === "tex");
const chem = saved.find((e) => e.type === "math" && e.syntax === "chem");
check(
  "equations are typeset on the server to get their size",
  eq?.source === "v = u + at" && eq.w > 60 && eq.h > 20 && chem?.source === "2H2 + O2 -> 2H2O" && chem.w > eq.w,
  `${eq?.w}×${eq?.h}, chem ${chem?.w}`,
);
const graph = saved.find((e) => e.type === "graph");
// On [-10, 10], x^2 - 4 runs from -4 to 96 and 2x from -20 to 20.
check("graphs get a y range that fits their functions", graph?.fns.length === 2 && graph.yMin <= -20 && graph.yMin > -40 && graph.yMax >= 96 && graph.yMax < 130, `${graph?.yMin}..${graph?.yMax}`);
check("they appear in the open editor, live, without a reload", await waitFor(async () => (await items(page)) === 9, 6000), String(await items(page)));

const second = await api("POST", `/drawings/${id}/items`, { token, body: { items: [{ type: "math", latex: "s = ut + \\tfrac{1}{2}at^2" }] } });
check("the next items go below what's there", second.status === 201 && second.json.group.y >= first.json.group.y + first.json.group.h + 50, `${second.json?.group?.y} vs ${first.json.group.y + first.json.group.h}`);
const right = await api("POST", `/drawings/${id}/items`, { token, body: { items: [{ type: "text", text: "Worked example" }], place: "right" } });
const elsewhere = await api("POST", `/drawings/${id}/items`, { token, body: { items: [{ type: "text", text: "Over here" }], place: { x: 5000, y: -300 } } });
check("or to the right, or at a point", right.json?.group?.x > first.json.group.x + 500 && elsewhere.json?.group?.x === 5000 && elsewhere.json.group.y === -300);

const count = elements(id).length;
const badTex = await api("POST", `/drawings/${id}/items`, { token, body: { items: [{ type: "text", text: "fine" }, { type: "math", latex: "\\frac{1}{" }] } });
check("LaTeX that can't be typeset is refused, saying which item and why", badTex.status === 422 && /^items\[1\]: That LaTeX can't be typeset: Missing close brace/.test(badTex.json?.error ?? ""), badTex.json?.error);
const badGraph = await api("POST", `/drawings/${id}/items`, { token, body: { items: [{ type: "graph", functions: ["sin("] }] } });
check("and so is a function that can't be graphed", badGraph.status === 422 && /items\[0\]: “sin\(” can't be graphed/.test(badGraph.json?.error ?? ""), badGraph.json?.error);
const badShape = await api("POST", `/drawings/${id}/items`, { token, body: { items: [{ type: "hexagon" }] } });
check("an item the API doesn't know gets a 422 listing the problem", badShape.status === 422 && badShape.json?.issues?.length > 0);
check("and nothing half-made is added", elements(id).length === count);
const calcGraph = await api("POST", `/drawings/${id}/items`, {
  token,
  body: {
    items: [
      {
        type: "graph",
        params: [{ name: "k", value: 1, min: 0, max: 3 }],
        functions: [
          { expr: "k x^2", tangent: 1, area: { a: 0, b: 2, rule: "mid", n: 4 } },
          { kind: "slope", expr: "x - y", seeds: [{ x: 0, y: 1 }] },
          { kind: "param", expr: "cos t", expr2: "sin t" },
        ],
        x: 3000,
        y: 3000,
      },
    ],
  },
});
check("graphs take calculus extras, other kinds and sliders", calcGraph.status === 201, JSON.stringify(calcGraph.json).slice(0, 200));
const thmItem = await api("POST", `/drawings/${id}/items`, {
  token,
  body: { items: [{ type: "theorem", kind: "theorem", title: "Lagrange", body: "If $H \\le G$ then $|H|$ divides $|G|$." }], place: { x: 5000, y: 5000 } },
});
check("theorem cards can be added", thmItem.status === 201, JSON.stringify(thmItem.json).slice(0, 200));
check("and are listed with their words", elements(id).some((e) => e.type === "theorem" && e.title === "Lagrange" && e.h > 50));
const nlItem = await api("POST", `/drawings/${id}/items`, {
  token,
  body: { items: [{ type: "graph", mode: "numberline", points: [{ x: 1, label: "A" }], intervals: ["x < 0 or x >= 3"] }, { type: "graph", points: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 0, y: 3 }], join: "polygon" }], place: { x: 6000, y: 6000 } },
});
check("number lines and plotted points can be added", nlItem.status === 201, JSON.stringify(nlItem.json).slice(0, 200));
const badIneq = await api("POST", `/drawings/${id}/items`, { token, body: { items: [{ type: "graph", mode: "numberline", intervals: ["y > 2"] }] } });
check("and a bad inequality is explained", badIneq.status === 422 && /Can't read/.test(badIneq.json?.error), badIneq.json?.error);
const codeItem = await api("POST", `/drawings/${id}/items`, {
  token,
  body: { items: [{ type: "code", lang: "javascript", title: "Squares", source: "console.log([1,2,3].map((n) => n * n));" }], place: { x: 7000, y: 7000 } },
});
check("code blocks can be added", codeItem.status === 201 && elements(id).some((e) => e.type === "code" && e.title === "Squares" && e.h > 40), JSON.stringify(codeItem.json).slice(0, 200));
const noSlider = await api("POST", `/drawings/${id}/items`, { token, body: { items: [{ type: "graph", functions: ["k x"] }] } });
check("and a letter with no slider is an error", noSlider.status === 422, noSlider.json?.error);
const notJson = await api("POST", `/drawings/${id}/items`, { token, body: "{nope" });
check("a body that isn't JSON: 400", notJson.status === 400);

// ------------------------------------------------------------ reading, changing, deleting
const read = await api("GET", `/drawings/${id}`, { token });
const described = read.json?.elements ?? [];
check(
  "reading a drawing describes what's on it plainly",
  read.status === 200 &&
    read.json.title === "Physics with an assistant" &&
    read.json.count === elements(id).length &&
    described.some((e) => e.type === "math" && e.latex === "v = u + at") &&
    described.some((e) => e.type === "chem" && e.formula === "2H2 + O2 -> 2H2O") &&
    described.some((e) => e.type === "graph" && e.functions.join() === "x^2 - 4,2x") &&
    described.some((e) => e.type === "todo" && e.columns[0].cards.join() === "Projectiles,SUVAT") &&
    described.some((e) => e.type === "arrow") &&
    !read.json.raw,
  `${read.status} ${read.json?.count}`,
);
const raw = await api("GET", `/drawings/${id}?raw=1`, { token });
check("?raw=1 adds the canvas's own elements", raw.json?.raw?.length === read.json.count && raw.json.raw[0].id === described[0].id);

const heading = added[0].ids[0];
const equation = added[1].ids[0];
const before = saved.find((e) => e.id === equation);
const patch = await api("PATCH", `/drawings/${id}/elements`, {
  token,
  body: { changes: [{ id: heading, set: { text: "Kinematics, revised", color: "#2a62c9" }, dx: 100 }, { id: equation, set: { latex: "v^2 = u^2 + 2as" } }, { id: "nope" }] },
});
const after = elements(id);
const h2 = after.find((e) => e.id === heading);
const eq2 = after.find((e) => e.id === equation);
check(
  "elements can be changed and moved; a changed equation is typeset again",
  patch.status === 200 && h2.text === "Kinematics, revised" && h2.color === "#2a62c9" && h2.x === saved.find((e) => e.id === heading).x + 100 && eq2.source === "v^2 = u^2 + 2as" && eq2.w !== before.w && patch.json.missing.join() === "nope",
  `${patch.status} ${patch.json?.error ?? ""}`,
);
const badPatch = await api("PATCH", `/drawings/${id}/elements`, { token, body: { changes: [{ id: heading, set: { color: "blue" } }] } });
check("a change that doesn't fit the element is refused", badPatch.status === 422 && /changes\[0\]: color/.test(badPatch.json?.error ?? ""), badPatch.json?.error);
const n = await items(page);
const del = await api("DELETE", `/drawings/${id}/elements`, { token, body: { ids: added[4].ids } });
check("elements can be deleted by id", del.status === 200 && del.json.deleted.length === 2 && !elements(id).some((e) => added[4].ids.includes(e.id)));
check("and they vanish from the open editor too", await waitFor(async () => (await items(page)) === n - 2, 6000));
check("nothing went wrong in the editor meanwhile", errors.length === 0, errors.join(" | "));

// ------------------------------------------------------------ other people's drawings, and memberships
const ctxB = await browser.createBrowserContext();
const pageB = await ctxB.newPage();
const alex = await signUp(pageB, { name: "Alex Rivera" });
await pageB.goto(`${BASE}/settings#api`, { waitUntil: "networkidle0" });
const alexToken = await makeToken(pageB, "Scripts");
const hidden = await api("GET", `/drawings/${id}`, { token: alexToken });
const hiddenAdd = await api("POST", `/drawings/${id}/items`, { token: alexToken, body: { items: [{ type: "text", text: "hi" }] } });
check("someone else's drawing is “not found” for your token", hidden.status === 404 && hiddenAdd.status === 404);
sql(`insert into drawing_members (drawing_id, user_id, role) values ('${id}', '${alex.id}', 'viewer')`);
const asViewer = await api("GET", `/drawings/${id}`, { token: alexToken });
const viewerAdd = await api("POST", `/drawings/${id}/items`, { token: alexToken, body: { items: [{ type: "text", text: "hi" }] } });
const sharedList = await api("GET", "/drawings", { token: alexToken });
check(
  "shared as view only: it can be read and listed, not changed",
  asViewer.status === 200 && asViewer.json.role === "viewer" && viewerAdd.status === 403 && sharedList.json.drawings.some((d) => d.id === id && d.role === "viewer" && d.sharedBy === "Maya Chen"),
);
sql(`delete from subscriptions where user_id='${alex.id}'`);
const lapsed = await api("GET", "/me", { token: alexToken });
check("without a membership the token stops working, saying why", lapsed.status === 402 && /membership/.test(lapsed.json?.error ?? ""));
grantMembership(alex.id);

// Non-members see what it is, and where to get it.
const ctxC = await browser.createBrowserContext();
const pageC = await ctxC.newPage();
await signUp(pageC, { name: "Sam Free", member: false });
await pageC.goto(`${BASE}/settings#api`, { waitUntil: "networkidle0" });
const free = await pageC.$eval("section[aria-labelledby=api-title]", (s) => s.innerText).catch(() => "");
check("without a membership the section explains and links to it", /come with the membership/.test(free) && !/Make token/.test(free) && !!(await pageC.$("section[aria-labelledby=api-title] a[href='/pricing']")));
await ctxC.close();

// ------------------------------------------------------------ the assistant's side: the MCP server over stdio
async function mcpClient(tok) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["mcp/server.mjs"],
    env: { ...process.env, STUDIABLES_TOKEN: tok, STUDIABLES_URL: BASE },
    stderr: "pipe",
  });
  const client = new Client({ name: "e2e", version: "1.0.0" });
  await client.connect(transport);
  return client;
}
const text = (r) => r.content?.map((c) => c.text).join("\n") ?? "";
const assistant = await mcpClient(alexToken);
const tools = (await assistant.listTools()).tools.map((t) => t.name);
check(
  "the MCP server offers list, create, read, add, change and delete",
  tools.join() === "list_drawings,create_drawing,read_drawing,add_to_drawing,update_elements,delete_elements",
  tools.join(),
);
const addTool = (await assistant.listTools()).tools.find((t) => t.name === "add_to_drawing");
const itemTypes = addTool.inputSchema.properties.items.items.anyOf?.map((s) => s.properties.type.const) ?? addTool.inputSchema.properties.items.items.oneOf?.map((s) => s.properties.type.const);
check("its add tool describes every kind of item", itemTypes?.join() === "text,math,chem,graph,note,rect,ellipse,arrow,line,pen,todo,slide,mindmap,theorem,code", itemTypes?.join());
check("and it tells the assistant how to use it", /add_to_drawing/.test(assistant.getInstructions() ?? "") && /LaTeX/.test(assistant.getInstructions() ?? ""));
const createdByAssistant = await assistant.callTool({ name: "create_drawing", arguments: { title: "Made by an assistant" } });
const madeDrawing = JSON.parse(text(createdByAssistant).split("\n\n").slice(1).join("\n\n"));
check("the assistant can make a drawing", !createdByAssistant.isError && /^Made “Made by an assistant”: http/.test(text(createdByAssistant)) && sql(`select user_id from drawings where id='${madeDrawing.id}'`) === alex.id);
const drew = await assistant.callTool({
  name: "add_to_drawing",
  arguments: {
    drawing_id: madeDrawing.id,
    items: [
      { type: "text", text: "Energy", size: 48 },
      { type: "math", latex: "E = mc^2" },
      { type: "graph", functions: ["sin(x)"], xRange: [-6.3, 6.3] },
      { type: "slide", title: "Energy" },
    ],
  },
});
check("and draw on it", !drew.isError && /^Added 4 items/.test(text(drew)) && elements(madeDrawing.id).length === 4, text(drew).split("\n")[0]);
const readBack = await assistant.callTool({ name: "read_drawing", arguments: { drawing_id: madeDrawing.id } });
check("and read it back", !readBack.isError && /“Made by an assistant” \(4 elements, you can edit it\)/.test(text(readBack)) && text(readBack).includes('"latex": "E = mc^2"'));
const mathId = elements(madeDrawing.id).find((e) => e.type === "math").id;
const changed = await assistant.callTool({ name: "update_elements", arguments: { drawing_id: madeDrawing.id, changes: [{ id: mathId, set: { latex: "E^2 = (mc^2)^2 + (pc)^2" } }] } });
check("and change it", !changed.isError && elements(madeDrawing.id).find((e) => e.id === mathId).source === "E^2 = (mc^2)^2 + (pc)^2");
const removed = await assistant.callTool({ name: "delete_elements", arguments: { drawing_id: madeDrawing.id, ids: [mathId] } });
check("and delete from it", !removed.isError && elements(madeDrawing.id).length === 3);
const listed = await assistant.callTool({ name: "list_drawings", arguments: {} });
check("and list the drawings it can reach", !listed.isError && text(listed).includes(madeDrawing.id) && text(listed).includes(id));
const oops = await assistant.callTool({ name: "add_to_drawing", arguments: { drawing_id: madeDrawing.id, items: [{ type: "math", latex: "\\sqrt{" }] } });
check("mistakes come back as tool errors it can fix", oops.isError && /items\[0\]: That LaTeX can't be typeset: Missing close brace/.test(text(oops)), text(oops));
const viewOnly = await assistant.callTool({ name: "add_to_drawing", arguments: { drawing_id: id, items: [{ type: "text", text: "hi" }] } });
check("and so does drawing where it may only look", viewOnly.isError && /view this drawing but not change it/.test(text(viewOnly)));
await assistant.close();
const badAssistant = await mcpClient("stb_" + "y".repeat(32));
const refused = await badAssistant.callTool({ name: "list_drawings", arguments: {} });
check("with a wrong token, the tools say so", refused.isError && /isn't valid/.test(text(refused)));
await badAssistant.close();

// Templates: listed, and a new drawing can start from one.
const tpl = await api("GET", "/templates", { token: alexToken });
const tplBody = tpl.json;
check("GET /templates lists the ready-made boards", tpl.status === 200 && tplBody.templates.some((t) => t.id === "periodic-table" && t.title && t.blurb), `${tplBody.templates?.length}`);
const fromTpl = await api("POST", "/drawings", { token: alexToken, body: { template: "unit-circle" } });
const fromTplBody = fromTpl.json;
const tplCount = Number(sql(`select jsonb_array_length(data->'elements') from drawings where id='${fromTplBody.id}'`));
check("POST /drawings with a template starts from it, titled after it", fromTpl.status === 201 && fromTplBody.title === "Unit circle" && tplCount > 5, `${fromTplBody.title} ${tplCount}`);
const badTpl = await api("POST", "/drawings", { token: alexToken, body: { template: "nope" } });
check("an unknown template is a 400 that says where to look", badTpl.status === 400 && /templates/.test(badTpl.json.error));

// The rate limit: bursts of 120, then two a second.
const burst = await Promise.all(Array.from({ length: 200 }, () => api("GET", "/me", { token: alexToken })));
const limited = burst.filter((r) => r.status === 429);
check("too many requests at once get 429 with Retry-After", limited.length > 0 && Number(limited[0].headers.get("retry-after")) > 0, `${limited.length} limited`);

// ------------------------------------------------------------ revoking
await page.goto(`${BASE}/settings#api`, { waitUntil: "networkidle0" });
const usedNow = await page.$eval("[data-api-token]", (li) => li.innerText);
check("the list shows when a token was last used", /last used/.test(usedNow), usedNow.replace(/\s+/g, " "));
await page.click("[data-api-token] button");
await page.waitForSelector("[data-ui=confirm]");
await page.click("xpath/.//*[@data-ui='confirm']//button[normalize-space()='Revoke token']");
await page.waitForSelector("[data-ui=confirm]", { hidden: true });
check("revoking a token removes it", await waitFor(async () => (await page.$$("[data-api-token]")).length === 0, 5000) && sql(`select count(*) from api_tokens where user_id='${maya.id}'`) === "0");
const revoked = await api("GET", "/me", { token });
check("and it stops working at once", revoked.status === 401);

await browser.close();
console.log(failures ? `\n${failures} problem(s)` : "\nproblems: none");
process.exit(failures ? 1 : 0);
