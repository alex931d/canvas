// The landing page: who sees it, its links, layout at phone-to-desktop
// widths, the hero animation (and reduced motion), and basic accessibility.
// Run against `npm run build && npm start` (see README); uses DATABASE_URL.
import puppeteer, { KnownDevices } from "puppeteer-core";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
const { BASE, sleep, sql, signUp } = await import("./helpers.mjs");
const SHOTS = process.env.SHOTS;

const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
let failures = 0;
function check(label, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`);
  if (!cond) failures++;
}

// ------------------------------------------------------------ served as static HTML
const res = await fetch(`${BASE}/`, { redirect: "manual" });
const html = await res.text();
check(
  "signed-out / is the prerendered landing page",
  res.status === 200 && /^1\b/.test(res.headers.get("x-nextjs-prerender") ?? "") && html.includes("Sketch it,"),
  `${res.status} prerender=${res.headers.get("x-nextjs-prerender")}`,
);
check("/welcome serves the same page", (await fetch(`${BASE}/welcome`)).status === 200);

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--enable-unsafe-swiftshader"] });
const problems = [];
async function newPage(ctx, viewport) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("requestfailed", (r) => r.failure()?.errorText !== "net::ERR_ABORTED" && problems.push(`failed ${r.url()}`));
  page.on("response", (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  if (viewport) await page.setViewport(viewport);
  return page;
}

// ------------------------------------------------------------ content and links
const ctx = await browser.createBrowserContext();
const page = await newPage(ctx, { width: 1440, height: 900 });
await page.goto(BASE, { waitUntil: "networkidle0" });
const outline = await page.evaluate(() => ({
  h1: [...document.querySelectorAll("h1")].map((h) => h.textContent),
  h2: [...document.querySelectorAll("h2")].map((h) => h.textContent),
  landmarks: ["header", "main", "footer"].every((t) => document.querySelector(t)),
  imgsWithoutAlt: [...document.querySelectorAll("img")].filter((i) => !i.getAttribute("alt")).length,
  demo: document.querySelector("figure[role=img]")?.getAttribute("aria-label") ?? "",
  start: [...document.querySelectorAll("a[href='/local/new']:not([data-flicker])")].map((a) => a.textContent.trim()),
  canvas: [...document.querySelectorAll("header a[href='/local']")].map((a) => a.textContent.trim()),
  signup: [...document.querySelectorAll("a[href='/signup']")].length,
  pricing: [...document.querySelectorAll("a[href='/pricing']")].map((a) => a.textContent.trim()),
  login: [...document.querySelectorAll("a[href='/login']")].map((a) => a.textContent.trim()),
  text: document.body.innerText,
}));
check("one h1, then a heading per section", outline.h1.length === 1 && outline.h2.length === 9, outline.h2.join(" | "));
check("header, main and footer landmarks", outline.landmarks);
check(
  "drawing for free and the $5 membership are on the page, self-hosting isn't",
  /Free, with no account: drawings save in your browser\./.test(outline.text) &&
    /Start free\. Join when you want more\./.test(outline.text) &&
    /\$5\s*a month/.test(outline.text) &&
    !/Run your own copy|docker compose/.test(outline.text),
);
check("every image has alt text", outline.imgsWithoutAlt === 0);
check("the hero demo is described for screen readers", /mistake/.test(outline.demo) && /x should be 11/.test(outline.demo));
check(
  "Start drawing in the hero and the closing section, no account needed",
  outline.start.length === 2 && outline.start.every((t) => t === "Start drawing") && outline.signup === 0,
  `${outline.start.join(" | ")} / ${outline.signup}`,
);
check(
  "the header opens the canvas and has the one login link",
  outline.canvas.join() === "Open Studiables" && outline.login.length === 1,
  `${outline.canvas.join()} / ${outline.login.length}`,
);
check(
  "the pricing page is linked from the header, the hero and the closing section",
  ["Pricing", "See the membership", "Compare the plans"].every((t) => outline.pricing.includes(t)),
  outline.pricing.join(" | "),
);

// keyboard: wordmark, the theme picker, Free tools, Pricing, Log in, Open Studiables, with a visible focus ring
for (let i = 0; i < 10; i++) {
  await page.keyboard.press("Tab");
  if ((await page.evaluate(() => document.activeElement?.textContent?.trim())) === "Open Studiables") break;
}
await sleep(300); // the button's ring fades in (transition-all)
const focused = await page.evaluate(() => ({
  text: document.activeElement?.textContent?.trim(),
  ring: getComputedStyle(document.activeElement).boxShadow,
}));
check(
  "keyboard reaches Open Studiables with a visible focus ring",
  focused.text === "Open Studiables" && / 3px/.test(focused.ring),
  focused.ring.match(/[^,]* 3px/)?.[0] ?? focused.ring,
);

// three little cats, drawn in SVG on postcards with speech bubbles, in three sections
const cats = await page.evaluate(() =>
  [...document.querySelectorAll("[data-cat]")].map((f) => {
    const card = f.querySelector("button.cat-card").getBoundingClientRect();
    const bubble = f.querySelector("figcaption").getBoundingClientRect();
    return {
      cat: f.dataset.cat,
      section: f.closest("section").getAttribute("aria-labelledby"),
      says: f.querySelector("figcaption").textContent,
      drawn: !!f.querySelector("svg .cat-eyes") && !f.querySelector("img"),
      named: /Pet the cat$/.test(f.querySelector("button").getAttribute("aria-label")),
      small: card.width <= 150, // 140 px, tilted
      above: bubble.bottom <= card.top + card.height / 2 && bubble.left > card.left,
    };
  }),
);
check(
  "the same five SVG cats as the pricing page, on postcards with speech bubbles, through the landing page",
  cats.map((c) => `${c.cat}@${c.section}:${c.says}`).join() ===
    "teacher@tools-title:Ha~ more room!,judging@check-title:Step 3? Really?,nerd@together-title:Um, actually…,chemist@saving-title:Lab notes: saved!,smell@start-title:*sniff* smells free" &&
    cats.every((c) => c.drawn && c.named && c.small && c.above),
  JSON.stringify(cats),
);
// Pointing at a cat delights it: heart eyes (or stars), and a tap does the same.
await page.$eval("[data-cat=judging]", (f) => f.scrollIntoView({ block: "center" }));
await sleep(300);
const look = (cat) =>
  page.$eval(`[data-cat=${cat}]`, (f) => ({
    eyes: getComputedStyle(f.querySelector(".cat-eyes")).opacity,
    love: getComputedStyle(f.querySelector(".cat-love")).opacity,
    joy: [...f.querySelectorAll(".cat-float, .cat-spark")].map((n) => getComputedStyle(n).animationName).join(),
    pressed: f.querySelector("button").getAttribute("aria-pressed"),
  }));
const calmCat = await look("judging");
await page.hover("[data-cat=judging] button");
await sleep(500);
const hovered = await look("judging");
check(
  "pointing at a cat gives it heart eyes, with hearts floating up",
  calmCat.eyes === "1" && calmCat.love === "0" && hovered.eyes === "0" && hovered.love === "1" && /cat-float/.test(hovered.joy),
  JSON.stringify({ calmCat, hovered }),
);
await page.mouse.move(5, 5);
await page.$eval("[data-cat=nerd]", (f) => f.scrollIntoView({ block: "center" }));
await page.click("[data-cat=nerd] button");
await page.mouse.move(5, 5);
await sleep(400);
const tapped = await look("nerd");
check("a tap (or click) delights it too, and stays: the nerd cat gets stars", tapped.pressed === "true" && tapped.love === "1" && /cat-spark/.test(tapped.joy), JSON.stringify(tapped));
await page.click("[data-cat=nerd] button");
await page.mouse.move(5, 5);

// the editor screenshot loads (it's lazy, so scroll to it)
await page.$eval("img[alt^='The canvas editor']", (img) => img.scrollIntoView());
await page.waitForFunction(() => {
  const img = document.querySelector("img[alt^='The canvas editor']");
  return img?.complete && img.naturalWidth > 0;
}, { timeout: 10000 }).catch(() => {});
const shot = await page.$eval("img[alt^='The canvas editor']", (img) => ({ w: img.naturalWidth, src: img.currentSrc }));
check("the editor screenshot loads as an optimised image", shot.w > 0 && /\/_next\/image\?/.test(shot.src), `${shot.w}px`);

// …drawn with WebGL so its edge flutters a little near the cursor
const flicker = await page
  .waitForSelector("[data-flicker=live]", { timeout: 10000 })
  .then(() =>
    page.$eval("[data-flicker]", (a) => ({
      href: a.getAttribute("href"),
      name: a.textContent.trim(),
      canvas: !!a.querySelector("canvas:not(.hidden)"),
      imgHidden: getComputedStyle(a.querySelector("img")).opacity === "0",
    })),
  )
  .catch(() => null);
check(
  "the screenshot is drawn with WebGL and links to a new drawing",
  flicker?.href === "/local/new" && /^Start drawing/.test(flicker.name) && flicker.canvas && flicker.imgHidden,
  JSON.stringify(flicker),
);
const shotBox = await page.$eval("[data-flicker] img", (img) => {
  const r = img.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
});
await page.mouse.move(shotBox.x, shotBox.y);
await page.mouse.move(shotBox.x + 30, shotBox.y - 10, { steps: 4 });
await sleep(300);
const eq = await page.$eval("[data-flicker-cursor]", (c) => ({
  shown: getComputedStyle(c).opacity === "1",
  bars: c.children.length,
  moving: getComputedStyle(c.firstElementChild).animationName === "flicker-eq",
}));
check("a small equalizer follows the cursor over it", eq.shown && eq.bars === 5 && eq.moving, JSON.stringify(eq));
await Promise.all([
  page.waitForFunction(() => location.pathname.startsWith("/local"), { timeout: 10000 }),
  page.mouse.click(shotBox.x + 30, shotBox.y - 10),
]);
check("clicking it opens a new drawing", new URL(page.url()).pathname.startsWith("/local"), page.url());
await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });

// The mind map to play with: revealing an idea flies the camera in to it,
// as presenting on the canvas does, then it pulls out to the whole map.
{
  const pg = "[data-testid=mindmap-playground]";
  await page.$eval(pg, (n) => n.scrollIntoView({ block: "center" }));
  await sleep(400);
  const state = () =>
    page.$eval(pg, (n) => ({
      focus: n.getAttribute("data-focus"),
      zoom: Number(n.querySelector("canvas").dataset.zoom),
      count: n.querySelector("[data-testid=mindmap-playground-count]").textContent,
    }));
  const before = await state();
  check("the mind map starts showing all of itself", before.zoom === 1 && before.focus === "" && /0 of 14/.test(before.count), JSON.stringify(before));
  await page.click("[data-testid=mindmap-playground-next]");
  const zooms = [];
  for (let i = 0; i < 12; i++) {
    await sleep(80);
    zooms.push((await state()).zoom);
  }
  const during = await state();
  check("revealing an idea puts the camera on it", during.focus === "0/0" && /1 of 14/.test(during.count), JSON.stringify(during));
  check(
    "and flies in to it, frame by frame, rather than jumping",
    during.zoom > 1.2 && zooms.some((z) => z > 1.01 && z < during.zoom - 0.01),
    zooms.join(" "),
  );
  if (SHOTS) await (await page.$(pg)).screenshot({ path: `${SHOTS}/landing-mindmap-in.png` });
  await page.waitForFunction((sel) => document.querySelector(sel).getAttribute("data-focus") === "", { timeout: 5000 }, pg).catch(() => {});
  await sleep(1600);
  const after = await state();
  check("then pulls out to the whole map again", after.focus === "" && after.zoom === 1, JSON.stringify(after));
  if (SHOTS) await (await page.$(pg)).screenshot({ path: `${SHOTS}/landing-mindmap-out.png` });
  await page.click("[data-testid=mindmap-playground-next]");
  await sleep(250);
  await page.click("[data-testid=mindmap-playground-next]");
  await sleep(1300);
  const second = await state();
  check("showing the next idea while it's in flies on to the new one", second.focus === "0/0/1" && second.zoom > 1.2, JSON.stringify(second));
  await page.click("[data-testid=mindmap-playground-reset]");
  await sleep(1600);
  const reset = await state();
  check("starting again pulls out to the hidden map", reset.focus === "" && reset.zoom === 1 && /0 of 14/.test(reset.count), JSON.stringify(reset));
}

// With reduced motion it's the plain picture and a plain link.
const calm = await browser.newPage();
await calm.setViewport({ width: 1280, height: 900 });
await calm.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
await calm.goto(`${BASE}/`, { waitUntil: "networkidle0" });
await calm.$eval("[data-flicker]", (a) => a.scrollIntoView({ block: "center" }));
await sleep(800);
const calmShot = await calm.$eval("[data-flicker]", (a) => ({
  mode: a.dataset.flicker,
  imgShown: getComputedStyle(a.querySelector("img")).opacity === "1",
}));
check("with reduced motion the screenshot is the plain picture", calmShot.mode === "plain" && calmShot.imgShown, JSON.stringify(calmShot));
await calm.close();

// On a phone: it fits without sideways scrolling, a finger stirs it, and
// one tap opens a drawing (no hover state to make iPhones wait for a second).
const phone = await browser.newPage();
await phone.emulate(KnownDevices["iPhone 13"]);
await phone.goto(`${BASE}/`, { waitUntil: "networkidle0" });
await phone.$eval("[data-flicker]", (a) => a.scrollIntoView({ block: "center" }));
await phone.waitForSelector("[data-flicker=live]", { timeout: 10000 }).catch(() => {});
const fit = await phone.evaluate(() => ({
  mode: document.querySelector("[data-flicker]").dataset.flicker,
  sideways: document.documentElement.scrollWidth - innerWidth,
  cursor: getComputedStyle(document.querySelector("[data-flicker-cursor]") ?? document.body).display,
}));
check("on a phone the picture fits, with no sideways scrolling and no cursor", fit.mode === "live" && fit.sideways === 0 && fit.cursor === "none", JSON.stringify(fit));
const phoneBox = await phone.$eval("[data-flicker] img", (img) => {
  const r = img.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
});
await Promise.all([
  phone.waitForFunction(() => location.pathname.startsWith("/local"), { timeout: 10000 }).catch(() => {}),
  phone.touchscreen.tap(phoneBox.x, phoneBox.y),
]);
check("one tap on it opens a drawing", new URL(phone.url()).pathname.startsWith("/local"), phone.url());

// On a phone the cats and their speech bubbles stay on screen.
await phone.goto(`${BASE}/`, { waitUntil: "networkidle0" });
const onScreen = await phone.evaluate(() =>
  [...document.querySelectorAll("[data-cat]")].map((f) => {
    const r = f.querySelector("figcaption").getBoundingClientRect();
    return r.left >= 0 && r.right <= innerWidth;
  }),
);
check("on a phone the cats' speech bubbles fit on screen", onScreen.length === 5 && onScreen.every(Boolean), JSON.stringify(onScreen));
await phone.close();

await page.evaluate(() => scrollTo(0, 0));
await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click("header a[href='/local']")]);
check("Open Studiables opens this browser's drawings, no account needed", new URL(page.url()).pathname === "/local");
await page.goto(`${BASE}/signup`, { waitUntil: "networkidle0" });
await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click("aside a[href='/']")]);
check("the wordmark on the auth pages leads back to the landing page", /Sketch it/.test(await page.$eval("h1", (h) => h.textContent)));

// ------------------------------------------------------------ hero animation
const anim = await newPage(ctx, { width: 1440, height: 900 });
await anim.goto(BASE, { waitUntil: "domcontentloaded" });
await sleep(400);
const early = await anim.evaluate(() => ({
  card: Number(getComputedStyle(document.querySelector(".hero-card")).opacity),
  lastLine: getComputedStyle(document.querySelectorAll(".hero-write")[3]).clipPath,
}));
await sleep(4600);
const late = await anim.evaluate(() => ({
  card: Number(getComputedStyle(document.querySelector(".hero-card")).opacity),
  cursor: Number(getComputedStyle(document.querySelector(".hero-cursor")).opacity),
  draw: Number(getComputedStyle(document.querySelector(".hero-lasso-draw")).opacity),
  loop: Number(getComputedStyle(document.querySelector(".hero-appear")).opacity),
}));
check("the hero starts unwritten", early.card === 0 && /inset\(0(px)? 100%/.test(early.lastLine), JSON.stringify(early));
check("and ends on the finished check", late.card === 1 && late.loop === 1 && late.cursor === 0 && late.draw === 0, JSON.stringify(late));

const reducedPage = await newPage(ctx, { width: 1440, height: 900 });
await reducedPage.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
await reducedPage.goto(BASE, { waitUntil: "domcontentloaded" });
await sleep(100);
const reduced = await reducedPage.evaluate(() => ({
  card: Number(getComputedStyle(document.querySelector(".hero-card")).opacity),
  animations: document.getAnimations().length,
}));
check("with reduced motion the finished scene shows at once", reduced.card === 1 && reduced.animations === 0, JSON.stringify(reduced));

// ------------------------------------------------------------ layout from phones to desktop
const widths = [];
for (const [w, h, mobile] of [[360, 740, true], [390, 844, true], [820, 1180, true], [1024, 768, false], [1280, 800, false], [1920, 1080, false]]) {
  const p = await newPage(ctx, { width: w, height: h, isMobile: mobile, hasTouch: mobile });
  await p.goto(BASE, { waitUntil: "networkidle0" });
  await sleep(4500);
  const m = await p.evaluate(() => {
    const board = document.querySelector("section[aria-labelledby=hero-title] > div").getBoundingClientRect();
    const inBoard = [...document.querySelectorAll("#hero-title, section[aria-labelledby=hero-title] p, .hero-card")].every((el) => {
      const r = el.getBoundingClientRect();
      return r.left >= board.left - 0.5 && r.right <= board.right + 0.5;
    });
    return { overflow: document.documentElement.scrollWidth - innerWidth, inBoard };
  });
  widths.push(`${w}:${m.overflow}${m.inBoard ? "" : "!"}`);
  await p.close();
}
check("no sideways scrolling, and the hero fits its board, at 360–1920 px", widths.every((w) => /:0$/.test(w)), widths.join(" "));

// ------------------------------------------------------------ the pricing page's tour of the membership
{
  const pp = await newPage(ctx, { width: 1440, height: 900 });
  await pp.goto(`${BASE}/pricing`, { waitUntil: "load" });
  await sleep(800); // videos may keep the network busy, so not networkidle
  const tour = await pp.evaluate(() => ({
    features: [...document.querySelectorAll("[data-feature]")].map((a) => a.dataset.feature),
    titled: [...document.querySelectorAll("[data-feature]")].every((a) => a.querySelector("h3")?.id === a.getAttribute("aria-labelledby")),
    videos: [...document.querySelectorAll("video[data-feature-video]")].map((v) => ({
      name: v.dataset.featureVideo,
      label: v.getAttribute("aria-label"),
      poster: v.poster,
      src: v.querySelector("source").src,
      quiet: v.muted && v.loop && v.playsInline && v.preload === "none",
      playing: !v.paused,
    })),
    cats: [...document.querySelectorAll("[data-feature] [data-cat]")].map((c) => `${c.closest("[data-feature]").dataset.feature}:${c.dataset.cat}`),
  }));
  check(
    "the pricing page tours the membership: ten features, each titled, with a muted, looping video",
    tour.features.join() === "math-check,ai-chat,geometry,proof,physics,worksheet,chemistry,flashcards,together,assistant" &&
      tour.titled &&
      tour.videos.map((v) => v.name).join() === tour.features.join() &&
      tour.videos.every((v) => v.label && v.quiet),
    JSON.stringify(tour.videos.map((v) => [v.name, v.quiet, !!v.label])),
  );
  const served = await Promise.all(
    tour.videos.flatMap((v) => [v.src, `${BASE}/features/${v.name}.webp`]).map(async (u) => {
      const r = await fetch(u, { redirect: "manual" });
      return `${r.status} ${r.headers.get("content-type")}`;
    }),
  );
  const cachedFor = (await fetch(`${BASE}/features/${tour.videos[0].name}.webp`)).headers.get("cache-control") ?? "";
  check("and browsers may keep them for a day", /max-age=86400/.test(cachedFor), cachedFor);
  check("its videos and posters are served to anyone", served.every((x) => /^200 (video\/mp4|image\/webp)/.test(x)), served.join(" | "));
  check("nothing plays before it's on screen", tour.videos.every((v) => !v.playing));
  check(
    "and the posters far down the page wait until they're nearly on screen",
    !tour.videos.find((v) => v.name === "assistant").poster,
    tour.videos.map((v) => `${v.name}:${v.poster ? "poster" : "none"}`).join(" "),
  );
  await pp.$eval("[data-feature=chemistry] video", (v) => v.scrollIntoView({ block: "center" }));
  const plays = await pp
    .waitForFunction(() => {
      const v = document.querySelector("[data-feature=chemistry] video");
      return !v.paused && v.currentTime > 0.5;
    }, { timeout: 15_000 })
    .then(() => true)
    .catch(() => false);
  check(
    "the poster comes in as it nears the screen",
    !!(await pp.$eval("[data-feature=chemistry] video", (v) => v.poster)),
  );
  const nowPlaying = await pp.evaluate(() => [...document.querySelectorAll("video")].filter((v) => !v.paused).map((v) => v.dataset.featureVideo));
  check("a video plays once it's on screen, and only that one", plays && nowPlaying.join() === "chemistry", nowPlaying.join());
  check(
    "cats on postcards by seven of the features",
    tour.cats.join() === "math-check:judging,ai-chat:teacher,geometry:teacher,proof:nerd,chemistry:chemist,flashcards:smell,assistant:nerd",
    tour.cats.join(),
  );
  await pp.$eval("[data-feature=geometry] [data-cat]", (c) => c.scrollIntoView({ block: "center" }));
  await pp.hover("[data-feature=geometry] [data-cat] button");
  await sleep(500);
  const teacher = await pp.$eval("[data-feature=geometry] [data-cat]", (f) => ({
    love: getComputedStyle(f.querySelector(".cat-love")).opacity,
    stars: [...f.querySelectorAll(".cat-spark")].every((n) => getComputedStyle(n).animationName === "cat-spark"),
  }));
  check("and the teacher cat sees stars when pointed at", teacher.love === "1" && teacher.stars, JSON.stringify(teacher));
  await pp.close();

  // With reduced motion: no playing by itself, and the player's controls to play it.
  const rp = await newPage(ctx, { width: 1440, height: 900 });
  await rp.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await rp.goto(`${BASE}/pricing`, { waitUntil: "load" });
  await sleep(800); // videos may keep the network busy, so not networkidle
  await rp.$eval("[data-feature=chemistry] video", (v) => v.scrollIntoView({ block: "center" }));
  await sleep(1500);
  const still = await rp.$eval("[data-feature=chemistry] video", (v) => ({ paused: v.paused, controls: v.controls }));
  check("with reduced motion the videos wait to be played, with their controls", still.paused && still.controls, JSON.stringify(still));
  await rp.close();

  // Phones: the tour fits.
  const phone = await newPage(ctx, { width: 390, height: 844, isMobile: true, hasTouch: true });
  await phone.goto(`${BASE}/pricing`, { waitUntil: "load" });
  await sleep(800); // videos may keep the network busy, so not networkidle
  const fit = await phone.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    bubbles: [...document.querySelectorAll("[data-feature] [data-cat] figcaption")].every((b) => b.getBoundingClientRect().right <= innerWidth),
  }));
  check("on a phone the tour fits, cats and speech bubbles too", fit.overflow === 0 && fit.bubbles, JSON.stringify(fit));
  await phone.close();
}

// ------------------------------------------------------------ who sees it
const ctxB = await browser.createBrowserContext();
// ------------------------------------------------------------ the terms of service
{
  const tctx = await browser.createBrowserContext();
  const tp = await newPage(tctx, { width: 1280, height: 900 });
  const termsRes = await tp.goto(`${BASE}/terms`, { waitUntil: "networkidle0" });
  check("/terms is public", termsRes.status() === 200 && new URL(tp.url()).pathname === "/terms");
  const terms = await tp.evaluate(() => ({
    h1: document.querySelector("h1")?.textContent,
    sections: [...document.querySelectorAll("article section[id] h2")].map((h) => h.textContent.trim()),
    contents: [...document.querySelectorAll("nav[aria-labelledby=contents-title] a")].map((a) => a.getAttribute("href")),
    ids: [...document.querySelectorAll("article section[id]")].map((s) => `#${s.id}`),
    text: document.querySelector("article")?.innerText ?? "",
    updated: document.querySelector("time")?.getAttribute("datetime"),
  }));
  check(
    "it has its title, a date and thirteen numbered sections",
    terms.h1 === "Terms of service" && /^\d{4}-\d{2}-\d{2}$/.test(terms.updated ?? "") && terms.sections.length === 13 && /^1\./.test(terms.sections[0]),
    `${terms.h1} ${terms.updated} ${terms.sections.length}`,
  );
  check("the contents link to every section", terms.contents.join() === terms.ids.join(), terms.contents.join());
  check(
    "the membership terms quote the plan's price and how to cancel, and say where free drawings are kept",
    /The membership costs \$5 a month in US dollars/.test(terms.text) &&
      /cancel any time from the Membership page/.test(terms.text) &&
      /saved in your browser on your device/.test(terms.text),
  );
  await tp.click("nav[aria-labelledby=contents-title] a[href='#ai']");
  await sleep(300);
  check("a contents link jumps to its section", await tp.$eval("#ai", (el) => Math.abs(el.getBoundingClientRect().top) < 80));
  for (const [path, where] of [["/welcome", "landing page"], ["/pricing", "pricing page"]]) {
    await tp.goto(`${BASE}${path}`, { waitUntil: "networkidle0" });
    check(`the ${where}'s footer links to the terms`, !!(await tp.$("footer a[href='/terms']")));
  }
  await tp.goto(`${BASE}/signup`, { waitUntil: "networkidle0" });
  check(
    "signing up says you agree to the terms, with a link",
    /By creating an account you agree to the terms of service/.test(await tp.$eval("form", (f) => f.innerText)) &&
      !!(await tp.$("form a[href='/terms']")),
  );
  const phone = await newPage(tctx, { width: 360, height: 740, isMobile: true, hasTouch: true });
  await phone.goto(`${BASE}/terms`, { waitUntil: "networkidle0" });
  check(
    "it fits a 360px phone",
    await phone.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
  );
  await tctx.close();
}

const pb = await newPage(ctxB, { width: 1280, height: 800 });
const user = await signUp(pb, { name: "Landing Test" });
await pb.goto(BASE, { waitUntil: "networkidle0" });
check("signed-in people get their drawings at /", !!(await pb.$("[data-testid=dashboard]")));
await pb.goto(`${BASE}/welcome`, { waitUntil: "networkidle0" });
check("and can still open the landing page at /welcome", /Sketch it/.test(await pb.$eval("h1", (h) => h.textContent)));
sql(`delete from sessions where user_id = '${user.id}'`);
await pb.goto(BASE, { waitUntil: "networkidle0" });
check("an expired session at / goes to the login page", new URL(pb.url()).pathname === "/login");
await ctxB.close();

console.log("\nproblems:", problems.length ? problems : "none");
check("no console errors or failed requests", problems.length === 0);
// "Start drawing" again in the same visit (Next keeps the page it left
// alive): each click makes and opens a new drawing, never stuck on /local/new.
{
  const again = await newPage(await browser.createBrowserContext(), { width: 1280, height: 900 });
  await again.goto(`${BASE}/welcome`, { waitUntil: "load" });
  const opened = [];
  for (let round = 0; round < 3; round++) {
    const link = await again.waitForSelector("xpath/.//a[normalize-space()='Start drawing']");
    await link.click();
    await again
      .waitForFunction(() => /^\/local\/(?!new$)[\w-]+$/.test(location.pathname), { timeout: 10_000 })
      .catch(() => {});
    opened.push(new URL(again.url()).pathname);
    await again.goBack({ waitUntil: "load" }).catch(() => {});
  }
  check(
    "Start drawing works again and again in one visit",
    opened.every((path) => /^\/local\/(?!new$)[\w-]+$/.test(path)) && new Set(opened).size === 3,
    opened.join(" "),
  );
}

await browser.close();
process.exit(failures ? 1 : 0);
