// Integrations, end to end: embedding a published board (iframe page,
// oEmbed, the embed dialog), backing a board up to Google Drive and OneDrive
// (connect, back up, automatic backups, a revoked connection, disconnect),
// and LTI 1.3 with a pretend learning platform (registering it, a teacher
// adding a board to a course, linking accounts, students getting their own
// copies, the class list, and launches that must be refused).
// Run against `npm start` with e2e/mock-cloud.mjs and e2e/mock-lti.mjs (see README).
import puppeteer from "puppeteer-core";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
const { BASE, signUp, sql, sleep, newBoard, pickTool } = await import("./helpers.mjs");
const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
const CLOUD = "http://localhost:4046";
const LMS = "http://localhost:4047";

let failures = 0;
function check(label, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`);
  if (!cond) failures++;
}
async function waitFor(fn, timeout = 10000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await fn()) return true;
    await sleep(200);
  }
  return false;
}
const text = (page, sel) => page.$eval(sel, (n) => n.innerText).catch(() => "");

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 900 });
// Leaving the editor while a change is still saving asks first.
page.on("dialog", (d) => void d.accept());
const teacher = await signUp(page, { name: "Tara Teacher" });
await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
await newBoard(page);
const drawingId = page.url().split("/").pop();
sql(`update drawings set title='Cells and organelles' where id='${drawingId}'`);

// ------------------------------------------------------------ embeds
const boardId = `e2e${Date.now().toString(36)}`;
sql(
  `insert into published_boards (id, drawing_id, user_id, kind, title, data) values ('${boardId}', '${drawingId}', '${teacher.id}', 'board', 'Cells and organelles', '{"version":2,"background":"#ffffff","elements":[{"id":"t","type":"text","x":0,"y":0,"text":"Mitochondria","color":"#201f24","size":28}]}')`,
);
const anon = await browser.createBrowserContext();
const visitor = await anon.newPage();
const embedRes = await visitor.goto(`${BASE}/embed/${boardId}`, { waitUntil: "networkidle0" });
check(
  "the embed page opens without an account",
  embedRes.status() === 200 && !!(await visitor.$("[data-testid=embed]")),
  String(embedRes.status()),
);
check(
  "it links back to the board on Studiables",
  (await visitor.$eval("[data-testid=embed-link]", (a) => a.getAttribute("href"))).includes(`/boards/${boardId}`),
);
await visitor.goto(`${BASE}/embed/nope${boardId}`, { waitUntil: "networkidle0" });
check(
  "an embed of a board that isn't published shows nothing of it",
  !(await visitor.$("[data-testid=embed]")) && /doesn.t exist/.test(await visitor.evaluate(() => document.body.innerText)),
);
await visitor.setContent(`<h1>My notes</h1><iframe id="f" src="${BASE}/embed/${boardId}" width="640" height="400"></iframe>`);
const framed = await waitFor(async () => {
  const f = visitor.frames().find((fr) => fr !== visitor.mainFrame() && fr.url().includes("/embed/"));
  return !!f && (await f.evaluate(() => !!document.querySelector("[data-testid=embed]")).catch(() => false));
});
check("it loads inside another site's iframe", framed);

const oembed = await fetch(`${BASE}/api/oembed?url=${encodeURIComponent(`${BASE}/boards/${boardId}`)}&maxwidth=500`);
const oe = await oembed.json();
check(
  "oEmbed describes the board as a rich embed",
  oembed.status === 200 && oe.type === "rich" && oe.title === "Cells and organelles" && oe.html.includes(`/embed/${boardId}`),
  JSON.stringify(oe).slice(0, 160),
);
check("oEmbed allows other sites to ask (CORS)", oembed.headers.get("access-control-allow-origin") === "*");
check(
  "oEmbed for an unknown board is a 404",
  (await fetch(`${BASE}/api/oembed?url=${encodeURIComponent(`${BASE}/boards/zzz`)}`)).status === 404,
);
check(
  "oEmbed only speaks JSON",
  (await fetch(`${BASE}/api/oembed?url=${encodeURIComponent(`${BASE}/boards/${boardId}`)}&format=xml`)).status === 501,
);
const boardHtml = await (await fetch(`${BASE}/boards/${boardId}`)).text();
check("the board page announces its oEmbed (for Notion and other sites)", /application\/json\+oembed/.test(boardHtml));
await visitor.goto(`${BASE}/boards/${boardId}`, { waitUntil: "networkidle0" });
await visitor.click("[data-testid=board-embed]");
await visitor.waitForSelector("[data-testid=embed-dialog]");
const code = await visitor.$eval("[data-testid=embed-code]", (t) => t.value);
check("Embed shows the iframe code to paste", code.includes("<iframe") && code.includes(`/embed/${boardId}`), code.slice(0, 120));
await anon.close();

// ------------------------------------------------------------ cloud backup
await fetch(`${CLOUD}/_reset`, { method: "POST" });
const openCloud = async () => {
  await page.goto(`${BASE}/drawings/${drawingId}`, { waitUntil: "load" });
  await page.waitForSelector("[data-testid=tool-dock]:not([aria-disabled=true])", { timeout: 15000 });
  await page.click("button[aria-label=Export]");
  await (await page.waitForSelector("[data-testid=menu-cloud]")).click();
  await page.waitForSelector("[data-testid=cloud-dialog]");
};
// Something on the board, for the PDF.
await page.goto(`${BASE}/drawings/${drawingId}`, { waitUntil: "load" });
await pickTool(page, "Pen");
await page.mouse.move(500, 400);
await page.mouse.down();
for (let i = 1; i <= 12; i++) await page.mouse.move(500 + i * 20, 400 + Math.sin(i) * 30);
await page.mouse.up();
await waitFor(() => Number(sql(`select jsonb_array_length(data->'elements') from drawings where id='${drawingId}'`)) > 0);
await openCloud();
for (const p of ["google-drive", "onedrive"]) {
  await Promise.all([page.waitForNavigation({ waitUntil: "load" }), page.click(`[data-testid=cloud-connect-${p}]`)]);
  await page.waitForSelector("[data-testid=cloud-dialog]", { timeout: 15000 }).catch(() => null);
  check(
    `connecting ${p} comes back to the board with the dialog open`,
    page.url().includes(`/drawings/${drawingId}`) && !!(await page.$(`[data-testid=cloud-backup-${p}]`)),
    page.url(),
  );
  const row = sql(
    `select account_name, length(refresh_token) > 20, refresh_token not like '%mock%' from cloud_connections where user_id='${teacher.id}' and provider='${p}'`,
  );
  check(`the ${p} connection is kept, its tokens encrypted`, /\|t\|t$/.test(row), row);
  await page.click(`[data-testid=cloud-backup-${p}]`);
  check(
    `backing up to ${p} says when`,
    await waitFor(async () => /^Last backed up/.test(await text(page, `[data-testid=cloud-status-${p}]`)), 20000),
    await text(page, `[data-testid=cloud-status-${p}]`),
  );
}
const files = (await (await fetch(`${CLOUD}/_files`)).json()).files.filter((f) => !f.folder);
check(
  "each service gets a PDF and the board's JSON backup",
  ["google", "ms"].every(
    (who) =>
      files.some((f) => f.who === who && f.type === "application/pdf" && f.size > 500) &&
      files.some((f) => f.who === who && f.type === "application/json"),
  ),
  files.map((f) => `${f.who}:${f.name}`).join(", "),
);
check(
  "files are named after the board (and its id, so two boards never clash)",
  files.every((f) => f.name.startsWith("Cells and organelles (")),
  files.map((f) => f.name).join(", "),
);
check(
  "Google Drive files go in a Studiables folder",
  files.filter((f) => f.who === "google").every((f) => f.parents.length === 1),
);
await page.click("[data-testid=cloud-backup-google-drive]");
await sleep(1500);
const again = (await (await fetch(`${CLOUD}/_files`)).json()).files.filter((f) => !f.folder && f.who === "google");
check("backing up again replaces the files instead of adding more", again.length === 2, String(again.length));
check("the open link goes to the file", (await page.$eval("[data-testid=cloud-open-google-drive]", (a) => a.href)).startsWith("https://"));
await page.click("[data-testid=cloud-auto-onedrive]");
check(
  "automatic backups can be turned on per service",
  await waitFor(
    () =>
      sql(
        `select auto from cloud_backups b join cloud_connections c on c.id=b.connection_id where b.drawing_id='${drawingId}' and c.provider='onedrive'`,
      ) === "t",
  ),
);
await fetch(`${CLOUD}/_revoke`, { method: "POST" });
sql(`update cloud_connections set access_expires_at = now() - interval '1 minute' where user_id='${teacher.id}'`);
await page.click("[data-testid=cloud-backup-google-drive]");
check(
  "a revoked connection says to connect again",
  await waitFor(async () => /connect/i.test(await text(page, "[data-testid=cloud-status-google-drive]")), 15000),
  await text(page, "[data-testid=cloud-status-google-drive]"),
);
await page.click("[data-testid=cloud-disconnect-onedrive]");
check(
  "disconnecting forgets the connection",
  await waitFor(() => sql(`select count(*) from cloud_connections where user_id='${teacher.id}' and provider='onedrive'`) === "0"),
);
const strangers = await fetch(`${BASE}/api/drawings/${drawingId}/cloud-backup`);
check(
  "nobody else can read a board's backups",
  strangers.status === 401 || strangers.status === 403 || strangers.status === 404,
  String(strangers.status),
);

// ------------------------------------------------------------ LTI 1.3
sql(`delete from lti_platforms where issuer='${LMS}'`); // from an earlier run
await page.goto(`${BASE}/settings#school-platforms`, { waitUntil: "networkidle0" });
check("Settings shows the addresses to give the platform", (await text(page, "[data-testid=lti-jwks-url]")).endsWith("/api/lti/jwks"));
sql("delete from lti_keys");
const jwks = (await Promise.all(Array.from({ length: 4 }, () => fetch(`${BASE}/api/lti/jwks`).then((r) => r.json()))))[3];
check(
  "the tool publishes its public key (one, however many ask at once)",
  jwks.keys?.length === 1 && jwks.keys[0].kty === "RSA" && !jwks.keys[0].d,
  JSON.stringify(jwks).slice(0, 80),
);
await page.click("[data-testid=lti-add-platform]");
const fill = async (name, value) => {
  await page.$eval(`#lti-${name}`, (i) => (i.value = ""));
  await page.type(`#lti-${name}`, value);
};
await fill("name", "Test Moodle");
await fill("issuer", LMS);
await fill("clientId", "mock-client");
await fill("authLoginUrl", "ftp://nope");
await fill("keysetUrl", `${LMS}/jwks`);
await fill("deploymentIds", "dep-1");
await page.click("[data-testid=lti-save]");
check(
  "a bad address is refused with a reason",
  await waitFor(async () => (await text(page, "[data-testid=lti-error]")).length > 0),
  await text(page, "[data-testid=lti-error]"),
);
await fill("authLoginUrl", `${LMS}/auth`);
await page.click("[data-testid=lti-save]");
check(
  "registering a platform lists it",
  await waitFor(async () => (await text(page, "[data-testid=lti-platforms]")).includes("Test Moodle")),
);

const launch = async (p, params) => {
  await p.goto(`${LMS}/start?${new URLSearchParams(params)}`, { waitUntil: "networkidle0" });
};
const follow = async (p, sel) => {
  const href = await p.$eval(sel, (a) => a.getAttribute("href"));
  await p.goto(new URL(href, BASE).toString(), { waitUntil: "load" });
};
// The teacher adds Studiables to the course.
const T = { sub: "t-1", name: "Tara Teacher", role: "instructor" };
await launch(page, { kind: "deep", ...T });
check(
  "the first launch asks to link a Studiables account",
  !!(await page.$("[data-testid=lti-link]")),
  await page.evaluate(() => document.body.innerText.slice(0, 120)),
);
await follow(page, "[data-testid=lti-link]");
await page.waitForSelector("[data-testid=lti-link-confirm]");
check("linking shows which account it'll link", (await text(page, "[data-testid=lti-link-page]")).includes(teacher.email));
await Promise.all([page.waitForNavigation(), page.click("[data-testid=lti-link-confirm]")]);
await page.waitForSelector("[data-testid=lti-linked]", { timeout: 8000 }).catch(() => null);
check(
  "linking is done",
  !!(await page.$("[data-testid=lti-linked]")) &&
    sql(`select count(*) from lti_identities where sub='t-1' and user_id='${teacher.id}'`) === "1",
);
await launch(page, { kind: "deep", ...T });
check("once linked, a teacher's deep link shows the board picker", !!(await page.$("[data-testid=lti-picker]")));
await page.click("input[value='template:periodic-table']");
await page.type("#title", "Element hunt");
await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click("[data-testid=lti-add]")]);
const back = await (await fetch(`${LMS}/_last`)).json();
const item = back.claims?.["https://purl.imsglobal.org/spec/lti-dl/claim/content_items"]?.[0];
check(
  "the choice goes back to the platform, signed by the tool",
  back.verified === true && back.claims.aud === LMS && back.claims.iss === "mock-client",
  JSON.stringify(back).slice(0, 200),
);
check(
  "as a link to launch, titled as asked",
  item?.type === "ltiResourceLink" && item.title === "Element hunt" && /^[0-9a-f-]{36}$/.test(item.custom?.link ?? ""),
  JSON.stringify(item),
);
check("the platform's data comes back with it", back.claims?.["https://purl.imsglobal.org/spec/lti-dl/claim/data"] === "dl-data");
const linkId = item?.custom?.link;
const original = sql(`select drawing_id from lti_links where id='${linkId}'`);
check(
  "a new board is made from the template, in the teacher's account",
  sql(`select user_id from drawings where id='${original}'`) === teacher.id &&
    Number(sql(`select jsonb_array_length(data->'elements') from drawings where id='${original}'`)) > 50,
);

await launch(page, { kind: "resource", link: linkId, ...T });
check(
  "the teacher's launch offers the board and the class list",
  !!(await page.$("[data-testid=lti-open]")) && !!(await page.$("[data-testid=lti-class]")),
);
await follow(page, "[data-testid=lti-open]");
check("the teacher opens the original", page.url().endsWith(`/drawings/${original}`), page.url());

// A student with a Studiables account of their own.
const sCtx = await browser.createBrowserContext();
const sp = await sCtx.newPage();
await sp.setViewport({ width: 1200, height: 800 });
const student = await signUp(sp, { name: "Sam Student", member: false });
const S = { sub: "s-1", name: "Sam Student", role: "learner", link: linkId };
await launch(sp, { kind: "resource", ...S });
await follow(sp, "[data-testid=lti-link]");
await sp.waitForSelector("[data-testid=lti-link-confirm]");
await Promise.all([sp.waitForNavigation({ waitUntil: "load" }), sp.click("[data-testid=lti-link-confirm]")]);
const copy = sql(`select drawing_id from lti_copies where link_id='${linkId}' and user_id='${student.id}'`);
check(
  "after linking, the student lands on their own copy",
  !!copy && copy !== original && sp.url().endsWith(`/drawings/${copy}`),
  sp.url(),
);
check(
  "the copy is theirs, with the board's content",
  sql(`select user_id from drawings where id='${copy}'`) === student.id &&
    Number(sql(`select jsonb_array_length(data->'elements') from drawings where id='${copy}'`)) > 50,
);
check(
  "the teacher can see the copy",
  sql(`select role from drawing_members where drawing_id='${copy}' and user_id='${teacher.id}'`) === "viewer",
);
await launch(sp, { kind: "resource", ...S });
await follow(sp, "[data-testid=lti-open]");
check(
  "launching again opens the same copy",
  sp.url().endsWith(`/drawings/${copy}`) && sql(`select count(*) from lti_copies where link_id='${linkId}'`) === "1",
);
await sCtx.close();
// Signed out (another device): the launch signs them in.
const s2 = await browser.createBrowserContext();
const sp2 = await s2.newPage();
await launch(sp2, { kind: "resource", ...S });
await follow(sp2, "[data-testid=lti-open]");
check("from the course, a linked student is signed in and lands on their copy", sp2.url().endsWith(`/drawings/${copy}`), sp2.url());
await launch(sp2, { kind: "resource", ...S });
const once = new URL(await sp2.$eval("[data-testid=lti-open]", (a) => a.getAttribute("href")), BASE).toString();
await sp2.goto(once, { waitUntil: "load" });
await sp2.goto(once, { waitUntil: "load" });
check("an open link works only once", /expired|already used/.test(await text(sp2, "[data-testid=lti-error]")));
await s2.close();

await page.goto(`${BASE}/lti/class/${linkId}`, { waitUntil: "networkidle0" });
check("the class page lists the students' boards", (await text(page, "[data-testid=lti-class-list]")).includes("Sam Student"));

// Launches that must be refused.
const r = await browser.createBrowserContext();
const rp = await r.newPage();
await launch(rp, { kind: "deep", sub: "s-1", name: "Sam Student", role: "learner" });
check("a student can't add boards to the course", (await text(rp, "[data-testid=lti-error]")).includes("Only teachers"));
await launch(rp, { kind: "resource", ...S, badSignature: "1" });
check(
  "a launch with a bad signature is refused",
  /signature/.test(await text(rp, "[data-testid=lti-error]")),
  await text(rp, "[data-testid=lti-error]"),
);
await launch(rp, { kind: "resource", ...S, badNonce: "1" });
check(
  "a launch that doesn't match its login is refused",
  /match/.test(await text(rp, "[data-testid=lti-error]")),
  await text(rp, "[data-testid=lti-error]"),
);
await launch(rp, { kind: "resource", ...S, deployment: "dep-9" });
check(
  "an unregistered deployment is refused",
  /deployment/.test(await text(rp, "[data-testid=lti-error]")),
  await text(rp, "[data-testid=lti-error]"),
);
await launch(rp, { kind: "resource", ...S, client: "someone-else" });
check(
  "an unregistered platform client is refused at login",
  /isn't registered/.test(await text(rp, "[data-testid=lti-error]")),
  await text(rp, "[data-testid=lti-error]"),
);
await rp.goto(`${BASE}/lti/open?t=made-up`, { waitUntil: "load" });
check("a made-up ticket opens nothing", /expired/.test(await text(rp, "[data-testid=lti-error]")));
await rp.goto(`${BASE}/lti/class/${linkId}`, { waitUntil: "networkidle0" });
check("the class page is only for the course's teachers", rp.url().includes("/login") && !(await rp.$("[data-testid=lti-class-list]")), rp.url());
await r.close();

await browser.close();
console.log(failures ? `\n${failures} problem(s)` : "\nproblems: none");
process.exit(failures ? 1 : 0);
