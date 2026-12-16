// Unit checks for exporting: which pictures an export makes (board,
// selection, a frame, every frame), the page sizes, and the PDF writer,
// whose file is checked with qpdf and drawn with pdftoppm when they're
// installed.
//   npx tsx e2e/test-export.ts
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { exportPages, framesInOrder } from "../src/lib/canvas/export";
import { buildPdf, pageFor, placeImage, PAPER } from "../src/lib/canvas/pdf";
import type { CanvasElement } from "../src/lib/canvas/schema";

let passed = 0;
let failed = 0;
function check(label: string, cond: boolean, extra = "") {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL  ${label}${extra ? `  (${extra})` : ""}`);
  }
}

const els = [
  {
    id: "f2",
    type: "frame",
    x: 600,
    y: 0,
    w: 400,
    h: 300,
    title: "Second",
    order: 2,
  },
  {
    id: "f1",
    type: "frame",
    x: 0,
    y: 0,
    w: 400,
    h: 300,
    title: "First",
    order: 1,
  },
  {
    id: "t1",
    type: "text",
    x: 20,
    y: 20,
    text: "in the first",
    color: "#000",
    fontSize: 20,
  },
  {
    id: "m1",
    type: "mindmap",
    x: 1200,
    y: 500,
    w: 300,
    h: 200,
    source: 'map "A" do\nend',
  },
] as unknown as CanvasElement[];

// What an export pictures.
check(
  "frames come in slide order",
  framesInOrder(els)
    .map((f) => f.id)
    .join() === "f1,f2",
);
const board = exportPages(els, { kind: "board" }, []);
check(
  "the board is one picture of everything",
  board.length === 1 && board[0].scene.length === 4,
);
check(
  "with a margin round the content",
  board[0].region.x < 0 && board[0].region.x + board[0].region.w > 1500,
);
const frames = exportPages(els, { kind: "frames" }, []);
check(
  "every frame is a page, in order, showing exactly the frame",
  frames.length === 2 &&
    frames[0].title === "First" &&
    frames[1].region.x === 600 &&
    frames[1].region.w === 400,
);
const one = exportPages(els, { kind: "frame", id: "f2" }, []);
check("one frame is one page", one.length === 1 && one[0].title === "Second");
check(
  "a frame that's gone makes nothing",
  exportPages(els, { kind: "frame", id: "nope" }, []).length === 0,
);
const map = exportPages(els, { kind: "selection" }, ["m1"]);
check(
  "a selected mind map is pictured alone, with a little room",
  map.length === 1 &&
    map[0].scene.length === 1 &&
    map[0].scene[0].id === "m1" &&
    map[0].region.x === 1176 &&
    map[0].region.w === 348,
);
const selFrame = exportPages(els, { kind: "selection" }, ["f1"]);
check(
  "a selected frame exports as that frame",
  selFrame.length === 1 &&
    selFrame[0].title === "First" &&
    selFrame[0].scene.length === 4,
);
const mixed = exportPages(els, { kind: "selection" }, ["f1", "m1"]);
check(
  "a frame selected with other things brings what's in it",
  mixed[0].scene.some((e) => e.id === "t1") &&
    !mixed[0].scene.some((e) => e.type === "frame"),
);
check(
  "nothing selected makes nothing",
  exportPages(els, { kind: "selection" }, []).length === 0,
);
check(
  "an empty board makes nothing",
  exportPages([], { kind: "board" }, []).length === 0,
);

// Pages.
const wide = pageFor("a4", 1600, 900);
check(
  "a wide drawing turns the paper sideways",
  wide.width === PAPER.a4.height && wide.height === PAPER.a4.width,
);
check(
  "a tall one keeps it upright",
  pageFor("letter", 500, 900).height === 792,
);
const fit = pageFor("fit", 2000, 1000);
check(
  "a fitted page takes the drawing's shape",
  Math.abs((fit.width - 48) / (fit.height - 48) - 2) < 0.01,
);
const at = placeImage({
  width: 600,
  height: 400,
  margin: 50,
  image: { kind: "jpeg", width: 1000, height: 1000, bytes: new Uint8Array() },
});
check(
  "the picture is as big as fits inside the margin, centred",
  at.w === 300 && at.h === 300 && at.x === 150 && at.y === 50,
);

// The PDF writer: two pages, a red square and a blue square.
const square = (r: number, g: number, b: number, size = 40) => {
  const rgb = new Uint8Array(size * size * 3);
  for (let i = 0; i < rgb.length; i += 3)
    [rgb[i], rgb[i + 1], rgb[i + 2]] = [r, g, b];
  return {
    kind: "flate" as const,
    width: size,
    height: size,
    bytes: new Uint8Array(deflateSync(rgb)),
  };
};
const pdf = buildPdf(
  [
    { ...pageFor("a4", 40, 40), image: square(220, 30, 30) },
    { ...pageFor("fit", 40, 40), image: square(30, 30, 220) },
  ],
  { title: "Física notes" },
);
const text = new TextDecoder("latin1").decode(pdf);
check(
  "it starts and ends like a PDF",
  text.startsWith("%PDF-1.4") && text.trimEnd().endsWith("%%EOF"),
);
check("with two pages", /\/Count 2/.test(text));
const xref = Number(/startxref\n(\d+)/.exec(text)?.[1]);
check(
  "its cross-reference table is where it says",
  text.slice(xref, xref + 4) === "xref",
);
// Every object's offset in the table points at that object.
const table = text
  .slice(xref)
  .split("\n")
  .slice(3)
  .filter((l) => / n $/.test(l));
check(
  "every object is where the table says",
  table.every((l, i) =>
    text
      .slice(Number(l.slice(0, 10)), Number(l.slice(0, 10)) + 8)
      .startsWith(`${i + 1} 0 obj`),
  ),
);
check(
  "a title with accents is written as UTF-16",
  text.includes("<FEFF004600ED0073"),
);

const dir = mkdtempSync(join(tmpdir(), "pdf-"));
const file = join(dir, "out.pdf");
writeFileSync(file, pdf);
const has = (cmd: string) => {
  try {
    execFileSync("which", [cmd], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};
if (has("qpdf")) {
  let ok = true;
  try {
    execFileSync("qpdf", ["--check", file], { stdio: "pipe" });
  } catch (e) {
    ok = false;
    console.log(String((e as { stdout?: Buffer }).stdout ?? e));
  }
  check("qpdf finds nothing wrong with it", ok);
}
if (has("pdftoppm")) {
  execFileSync("pdftoppm", ["-r", "20", "-png", file, join(dir, "page")]);
  // The middle pixel of each page: red, then blue. (PNG decoding by hand is
  // too much here, so ask pdftoppm for PPM instead, which is plain bytes.)
  execFileSync("pdftoppm", ["-r", "20", file, join(dir, "raw")]);
  const pixel = (n: number) => {
    const ppm = readFileSync(join(dir, `raw-${n}.ppm`));
    const head = ppm.toString("latin1", 0, 40).split(/\s+/);
    const [w, h] = [Number(head[1]), Number(head[2])];
    const start = ppm.length - w * h * 3;
    const i = start + (Math.floor(h / 2) * w + Math.floor(w / 2)) * 3;
    return [ppm[i], ppm[i + 1], ppm[i + 2]];
  };
  const [r1, , b1] = pixel(1);
  const [r2, , b2] = pixel(2);
  check("page 1 shows the red square", r1 > 180 && b1 < 80, `${pixel(1)}`);
  check("page 2 shows the blue square", b2 > 180 && r2 < 80, `${pixel(2)}`);
}

console.log(`export: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
