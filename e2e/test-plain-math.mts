// Unit checks for typing maths plainly (src/lib/math/plain.ts): what each
// way of writing turns into, and that every result typesets.
//   npx tsx e2e/test-plain-math.mts
import { typeset } from "../src/lib/math/mathjax-engine";
import { plainToTex } from "../src/lib/math/plain";

let passed = 0;
let failed = 0;
function check(label: string, cond: boolean, extra = "") {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL  ${label}${extra ? `  (${extra})` : ""}`);
  }
}
const squash = (s: string) => s.replace(/\s+/g, "");
const cases: [string, string][] = [
  ["x^2 + 1/2 x = sqrt(x+1)", "x^{2}+\\frac{1}{2}x=\\sqrt{x+1}"],
  ["1/2x", "\\frac{1}{2x}"],
  ["(a+b)/(c-d)", "\\frac{a+b}{c-d}"],
  ["n(n+1)/2", "\\frac{n\\left(n+1\\right)}{2}"],
  ["dy/dx = 3x^2", "\\frac{dy}{dx}=3x^{2}"],
  ["e^-x", "e^{-x}"],
  ["x_1^2", "x_{1}^{2}"],
  ["a^(n+1)", "a^{n+1}"],
  ["x**3", "x^{3}"],
  ["x^2y", "x^{2}y"],
  ["sum_(i=1)^n i", "\\sum_{i=1}^{n}i"],
  ["lim_(x->0) sin(x)/x", "\\lim_{x\\to0}\\frac{\\sin\\left(x\\right)}{x}"],
  ["int_0^pi sin x dx", "\\int_{0}^{\\pi}\\sinxdx"],
  ["theta = pi/4", "\\theta=\\frac{\\pi}{4}"],
  ["2 xx 3 <= 7 != 8 +- 1", "2\\times3\\le7\\ne8\\pm1"],
  ["|x| + abs(y)", "\\left|x\\right|+\\left|y\\right|"],
  ["cbrt(8) = root(4, 16)", "\\sqrt[3]{8}=\\sqrt[4]{16}"],
  ["x -> oo", "x\\to\\infty"],
  ["a ~~ 3.14", "a\\approx3.14"],
  ["log_2(8) = 3", "\\log_{2}\\left(8\\right)=3"],
  ["Delta x", "\\Deltax"],
  ["f'(x)", "f'\\left(x\\right)"],
  ["x in RR", "x\\in\\mathbb{R}"],
  ["1/2/3", "\\frac{\\frac{1}{2}}{3}"],
];
for (const [plain, tex] of cases) {
  const got = plainToTex(plain);
  check(`${plain}  →  ${tex}`, squash(got) === squash(tex), got);
}
// Half-typed things still show something.
for (const partial of ["(x", "x)", "1/", "x^", "sqrt(", "|x", "a,b", ""])
  check(
    `half-typed “${partial}” doesn't throw`,
    typeof plainToTex(partial) === "string",
  );

// Every result is TeX the typesetter accepts. (Blackboard bold's font is a
// file the browser fetches when it's first needed: the browser test checks it.)
for (const [plain] of cases.filter(([, tex]) => !tex.includes("mathbb"))) {
  try {
    await typeset(plainToTex(plain));
    passed++;
  } catch (e) {
    failed++;
    console.log(
      `FAIL  typesets: ${plain}  (${e instanceof Error ? e.message : e})`,
    );
  }
}
for (const partial of ["(x", "x)", "1/", "x^", "sqrt("]) {
  try {
    await typeset(plainToTex(partial));
    passed++;
  } catch (e) {
    failed++;
    console.log(
      `FAIL  half-typed typesets: ${partial}  (${e instanceof Error ? e.message : e})`,
    );
  }
}
console.log(`plain math: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
