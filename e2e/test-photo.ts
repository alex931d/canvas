// Photo to board, typed up: wrapping text and laying a page out in a column.
// Run: npx tsx e2e/test-photo.ts
import { layoutPage, wrapText, type PagePart } from "../src/lib/canvas/page";
import { drawingDataSchema } from "../src/lib/canvas/schema";

let failures = 0;
function check(label: string, cond: boolean, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`);
  if (!cond) failures++;
}

const long = "Solve the equation below, showing each step of your working so that the method can be followed.";
const wrapped = wrapText(long, 30);
check("long text wraps", wrapped.split("\n").length > 2 && wrapped.split("\n").every((l) => l.length <= 30), wrapped.replace(/\n/g, " | "));
check("no words are lost or changed", wrapped.replace(/\n/g, " ") === long);
check("its own line breaks stay", wrapText("(a) first\n(b) second", 40) === "(a) first\n(b) second");
check("a word longer than a line gets a line of its own", wrapText("a supercalifragilistic b", 8) === "a\nsupercalifragilistic\nb");

let n = 0;
const newId = () => `p${++n}`;
const parts: PagePart[] = [
  { kind: "heading", text: "Quadratics" },
  { kind: "text", text: long },
  { kind: "math", syntax: "plain", source: "x^2 - 5x + 6 = 0", width: 7.2, height: 1.2 },
  { kind: "math", syntax: "tex", source: "\\\\frac{a}{b}", width: 60, height: 2.4 },
];
const { elements, height } = layoutPage(parts, { x: 100, y: 50, width: 640, unit: 1, color: "#201f24", newId });
check("every part is on the board, in order", elements.map((e) => e.type).join(",") === "text,text,math,math");
check(
  "they go down the page",
  elements.every((e, i) => i === 0 || (e as { y: number }).y > (elements[i - 1] as { y: number }).y),
);
check(
  "in one column",
  elements.every((e) => (e as { x: number }).x === 100),
);
check(
  "the heading is bigger than the text",
  (elements[0] as { fontSize: number }).fontSize > (elements[1] as { fontSize: number }).fontSize,
);
check("a wide equation is shrunk to fit", (elements[3] as { w: number }).w <= 640.1, `${(elements[3] as { w: number }).w}`);
check(
  "the column's height covers it all",
  height > 0 && (elements[3] as { y: number; h: number }).y + (elements[3] as { h: number }).h <= 50 + height + 0.1,
);
check("the result is a valid drawing", drawingDataSchema.safeParse({ version: 2, background: "#ffffff", elements }).success);
{
  // Zoomed in 10×: sizes stay within what a drawing allows.
  const zoomed = layoutPage(parts, { x: 0, y: 0, width: 64, unit: 0.1, color: "#201f24", newId });
  check(
    "deep zoom still makes a valid drawing",
    drawingDataSchema.safeParse({ version: 2, background: "#ffffff", elements: zoomed.elements }).success,
  );
}
check(
  "nothing to type up makes nothing",
  layoutPage([{ kind: "text", text: "   " }], { x: 0, y: 0, width: 600, unit: 1, color: "#000000", newId }).elements.length === 0,
);

console.log(`\nphoto: ${failures ? `${failures} failed` : "all passed"}`);
process.exit(failures ? 1 : 0);
