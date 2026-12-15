// Makes the still pictures of the front page's pixel-art scenes
// (public/pixel/<name>.png): the same frame PixelScene shows first, so a
// scene is there the moment the page arrives, before any script has run.
// Run it after changing src/components/landing/pixel/scenes.ts:
//
//   node scripts/pixel-posters.mjs
//
// It bundles the scenes with esbuild and draws them in headless Chrome.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "esbuild";
import puppeteer from "puppeteer-core";

const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "public/pixel");
// Scene names as PixelScene knows them, and the frame it starts on.
const SCENES = {
  autumn: "AUTUMN",
  hill: "HILL",
  fireflies: "FIREFLIES",
  lamp: "LAMP",
  lanterns: "LANTERNS",
  window: "WINDOW",
};
const STILL = 40;

const dir = mkdtempSync(path.join(tmpdir(), "pixel-posters-"));
try {
  writeFileSync(
    path.join(dir, "entry.ts"),
    `import { paint } from ${JSON.stringify(path.join(root, "src/components/landing/pixel/engine"))};
import * as S from ${JSON.stringify(path.join(root, "src/components/landing/pixel/scenes"))};
(window as any).poster = (name: string, f: number) => {
  const sc = (S as any)[name];
  const c = document.createElement("canvas");
  c.width = sc.w;
  c.height = sc.h;
  paint(c.getContext("2d")!, sc, f);
  return c.toDataURL("image/png");
};`,
  );
  await build({
    entryPoints: [path.join(dir, "entry.ts")],
    bundle: true,
    outfile: path.join(dir, "entry.js"),
    logLevel: "error",
  });
  writeFileSync(
    path.join(dir, "index.html"),
    '<body><script src="entry.js"></script></body>',
  );

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox", "--allow-file-access-from-files"],
  });
  const page = await browser.newPage();
  await page.goto(`file://${path.join(dir, "index.html")}`);
  mkdirSync(out, { recursive: true });
  for (const [file, name] of Object.entries(SCENES)) {
    const url = await page.evaluate((n, f) => window.poster(n, f), name, STILL);
    writeFileSync(
      path.join(out, `${file}.png`),
      Buffer.from(url.split(",")[1], "base64"),
    );
    console.log(`public/pixel/${file}.png`);
  }
  await browser.close();
} finally {
  rmSync(dir, { recursive: true, force: true });
}
