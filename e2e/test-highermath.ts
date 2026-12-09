// Unit checks for the higher-maths tools: the graphs' calculus (slopes,
// areas, Riemann sums, ODE solutions, contours), the graph kinds and
// sliders, and drawing every kind without throwing.
//   npm run test:unit
import { contourSegments, derivativeAt, fmtNum, integrate, niceLevels, riemann, solveODE } from "../src/lib/math/calculus";
import { compileVars, ExprError, stripLhs } from "../src/lib/math/expr";
import { compileFn, drawGraph, fitYRange, fnError, fnLabel, fnOfX, graphPointAt, is3d } from "../src/lib/canvas/graph-render";
import { charPoly, det, eigenvalues, eigenvectors, Frac, inverse, matrixTex, multiply, nullSpace, parseFrac, parseMatrix, polyTex, rank, rref, type Matrix } from "../src/lib/math/linalg";
import { compose, cycleText, cycleType, invert, order, parsePerm, power, sign, transpositions, twoLineTex, type Perm } from "../src/lib/math/perm";
import {
  center,
  conjugacyClasses,
  cosets,
  dihedral,
  elementOrder,
  isAbelian,
  isCyclic,
  latticeEdges,
  makeGroup,
  product,
  quaternion,
  subgroups,
  subgroupText,
  symmetric,
  units,
  type Group,
} from "../src/lib/math/groups";
import { layoutTheorem, theoremHeading, theoremNumbers } from "../src/lib/canvas/theorem-render";
import { parseNetlist, show, solveCircuit } from "../src/lib/math/circuit";
import { circuitFigure } from "../src/lib/math/circuit-figure";
import { forceFigure, forceLines, sumForces } from "../src/lib/math/forces";
import { inequalityText, intervalNotation, measurePoints, parseInequality } from "../src/lib/canvas/plot-render";
import { codeHeight, tokenize } from "../src/lib/canvas/code-render";
import { latticeOrbit } from "../src/lib/math/algebra-figures";
import { run as runOrbit } from "../src/lib/mindmap/orbit";
import { layoutMap } from "../src/lib/mindmap/layout";
import { graphElementSchema, type GraphElement, type GraphFunction } from "../src/lib/canvas/schema";

let failed = 0;
let passed = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) passed++;
  else {
    failed++;
    console.log(`FAIL ${name}`, detail ?? "");
  }
}
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// ---- expressions in several variables
{
  const f = compileVars("a sin(k x)", ["x", "a", "k"]);
  check("vars: a sin(k x)", near(f([Math.PI / 4, 3, 2]), 3));
  const g = compileVars("x^2 + y^2", ["x", "y"]);
  check("vars: x^2 + y^2", g([3, 4]) === 25);
  const polar = compileVars("1 + cos θ", ["theta", "t"]);
  check("vars: θ", near(polar([0, 0]), 2));
  let threw = false;
  try {
    compileVars("x + z", ["x", "y"]);
  } catch (e) {
    threw = e instanceof ExprError;
  }
  check("vars: unknown name is an error", threw);
  check("stripLhs r =", stripLhs("r = 2 cos θ") === "2 cos θ");
  check("stripLhs dy/dx =", stripLhs("dy/dx = x - y") === "x - y");
}

// ---- calculus
{
  check("d/dx x^2 at 3", near(derivativeAt((x) => x * x, 3), 6, 1e-6));
  check("d/dx sin at 0", near(derivativeAt(Math.sin, 0), 1, 1e-6));
  check("d/dx |x| at 0 is undefined", Number.isNaN(derivativeAt(Math.abs, 0)));
  check("d/dx e^x at 1", near(derivativeAt(Math.exp, 1), Math.E, 1e-6));
  check("∫0..1 x^2 = 1/3", near(integrate((x) => x * x, 0, 1), 1 / 3, 1e-9));
  check("∫0..π sin = 2", near(integrate(Math.sin, 0, Math.PI), 2, 1e-9));
  check("∫ backwards is negative", near(integrate((x) => x, 2, 0), -2, 1e-9));
  const sq = (x: number) => x * x;
  check("left sum x^2 n=4", near(riemann(sq, 0, 1, 4, "left").sum, (0 + 1 / 16 + 4 / 16 + 9 / 16) / 4));
  check("right sum x^2 n=4", near(riemann(sq, 0, 1, 4, "right").sum, (1 / 16 + 4 / 16 + 9 / 16 + 1) / 4));
  check("midpoint sum x^2 n=2", near(riemann(sq, 0, 1, 2, "mid").sum, (1 / 16 + 9 / 16) / 2));
  check("trapezoid x n=3 is exact", near(riemann((x) => x, 0, 3, 3, "trap").sum, 4.5));
  check("riemann pieces", riemann(sq, 0, 1, 10, "left").pieces.length === 10);
  const box = { xMin: -5, xMax: 5, yMin: -5, yMax: 5 };
  // dy/dx = y through (0, 1) is e^x.
  const sol = solveODE((_x, y) => y, 0, 1, box);
  const at1 = sol.reduce((best, p) => (Math.abs(p.x - 1) < Math.abs(best.x - 1) ? p : best));
  check("ODE y' = y through (0,1) is e^x", near(at1.y, Math.exp(at1.x), 1e-6), at1);
  check("ODE runs both ways", sol[0].x < 0 && sol.at(-1)!.x > 0);
  // dy/dx = -x/y: circles.
  const circle = solveODE((x, y) => -x / y, 0, 3, box);
  check("ODE y' = -x/y stays on the circle", circle.filter((p) => Math.abs(p.x) < 2.5).every((p) => near(p.x * p.x + p.y * p.y, 9, 1e-4)));
  check("niceLevels 0..10", JSON.stringify(niceLevels(0, 10, 5)) === JSON.stringify([0, 2, 4, 6, 8, 10]));
  check("niceLevels empty", niceLevels(3, 3).length === 0);
  // The circle x^2 + y^2 = 4 by marching squares: every point within a cell of radius 2.
  const n = 40;
  const vals = new Float64Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) vals[j * (n + 1) + i] = (-5 + (10 * i) / n) ** 2 + (-5 + (10 * j) / n) ** 2;
  const segs = contourSegments(vals, n, n, box, 4);
  check("contour finds the circle", segs.length > 20);
  check("contour points lie on it", segs.flat().every((p) => Math.abs(Math.hypot(p.x, p.y) - 2) < 0.1));
  check("fmtNum", fmtNum(1 / 3) === "0.3333" && fmtNum(-2) === "−2" && fmtNum(NaN) === "undefined" && fmtNum(0) === "0");
}

// ---- graph kinds and sliders
{
  const fn = (f: Partial<GraphFunction> & { expr: string }): GraphFunction => ({ color: "#2f6fdb", ...f });
  const params = [{ name: "a" as const, value: 2, min: -5, max: 5 }];
  check("y with slider", near((fnOfX({ params }, fn({ expr: "a x" })) as (x: number) => number)(3), 6));
  check("y without slider is an error", !!fnError({}, fn({ expr: "a x" })));
  check("param needs y(t)", !!fnError({}, fn({ expr: "cos t", kind: "param" })));
  check("param ok", fnError({}, fn({ expr: "cos t", expr2: "sin t", kind: "param" })) === null);
  check("polar ok", fnError({}, fn({ expr: "1 + cos θ", kind: "polar" })) === null);
  check("xy equation ok", fnError({}, fn({ expr: "x^2 + y^2 = 25", kind: "xy" })) === null);
  check("xy two = is an error", !!fnError({}, fn({ expr: "x = y = 1", kind: "xy" })));
  const eq = compileFn({}, fn({ expr: "x^2 + y^2 = 25", kind: "xy" }));
  check("xy equation is lhs − rhs", !(eq instanceof ExprError) && eq([3, 4]) === 0);
  check("slope ok", fnError({}, fn({ expr: "x - y", kind: "slope" })) === null);
  check("vector needs Q", !!fnError({}, fn({ expr: "-y", kind: "vector" })));
  check("labels", fnLabel(fn({ expr: "x - y", kind: "slope" })) === "dy/dx = x - y" && fnLabel(fn({ expr: "2", kind: "polar" })) === "r = 2");

  const base: GraphElement = {
    id: "g",
    type: "graph",
    x: 0,
    y: 0,
    w: 480,
    h: 360,
    xMin: -5,
    xMax: 5,
    yMin: -5,
    yMax: 5,
    grid: true,
    params,
    fns: [
      fn({ expr: "a sin(x)", tangent: 1, derivative: true, area: { a: 0, b: 3, rule: "mid", n: 6 } }),
      fn({ expr: "x^2", area: { a: -1, b: 1, rule: "exact", n: 8 } }),
      fn({ expr: "cos(3t)", expr2: "sin(2t)", kind: "param" }),
      fn({ expr: "1 + cos θ", kind: "polar" }),
      fn({ expr: "x - y", kind: "slope", seeds: [{ x: 0, y: 1 }] }),
      fn({ expr: "-y", expr2: "x", kind: "vector" }),
    ],
  };
  check("schema accepts every kind", graphElementSchema.safeParse(base).success, graphElementSchema.safeParse(base).error?.issues);
  check("schema rejects a bad kind", !graphElementSchema.safeParse({ ...base, fns: [{ expr: "x", color: "#000000", kind: "z" }] }).success);
  check("fit only looks at y lines", !!fitYRange(base));
  const contour: GraphElement = { ...base, params: undefined, fns: [fn({ expr: "x^2 - y^2", kind: "xy" })] };

  // A canvas that records calls, to draw every kind without a browser.
  const calls: string[] = [];
  const ctx = new Proxy(
    {
      getTransform: () => ({ a: 1, b: 0 }),
      measureText: (t: string) => ({ width: t.length * 7 }),
    } as Record<string, unknown>,
    {
      get(target, key: string) {
        if (key in target) return target[key];
        return (...args: unknown[]) => {
          calls.push(key);
          void args;
        };
      },
      set() {
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;
  let drew = true;
  try {
    drawGraph(ctx, base);
    drawGraph(ctx, contour);
  } catch (e) {
    drew = false;
    console.log(e);
  }
  try {
    drawGraph(ctx, { ...base, params: undefined, fns: [fn({ expr: "sin(x) cos(y)", kind: "surface" }), fn({ expr: "1/(x^2+y^2)", kind: "surface" })], view: { yaw: 30, pitch: 40 } });
  } catch (e) {
    drew = false;
    console.log(e);
  }
  check("surfaces are 3D", is3d({ fns: [fn({ expr: "x", kind: "surface" })] }) && !is3d(base) && fnLabel(fn({ expr: "x y", kind: "surface" })) === "z = x y");
  check("schema takes a 3D view", graphElementSchema.safeParse({ ...base, view: { yaw: 10, pitch: 30 } }).success && !graphElementSchema.safeParse({ ...base, view: { yaw: 10, pitch: 120 } }).success);
  check("draws every kind", drew && calls.filter((c) => c === "stroke").length > 10);
  const p = graphPointAt(base, 240, 180);
  check("graphPointAt centre", !!p && near(p.x, 0, 1e-9) && near(p.y, 0, 1e-9), p);
  check("graphPointAt outside", graphPointAt(base, -10, 10) === null);
}


// ---- linear algebra
{
  const M = (t: string): Matrix => {
    const r = parseMatrix(t);
    if ("error" in r) throw new Error(r.error);
    return r.m;
  };
  const str = (m: Matrix) => m.map((r) => r.map(String).join(" ")).join("; ");
  check("fractions reduce", new Frac(6n, -4n).toString() === "-3/2" && parseFrac("0.25")!.toString() === "1/4" && parseFrac("1/0") === null);
  check("frac tex", new Frac(-1n, 2n).tex() === "-\\frac{1}{2}");
  check("parse brackets and commas", str(M("[1, 2; 3, 4]")) === "1 2; 3 4");
  const bad = parseMatrix("1 2\n3");
  check("ragged rows are an error", "error" in bad && /Row 2 has 1/.test(bad.error));
  check("letters are an error", "error" in parseMatrix("1 x"));
  const A = M("2 1 -1\n-3 -1 2\n-2 1 2");
  check("det 3×3", det(A)!.toString() === "-1");
  check("det singular", det(M("1 2\n2 4"))!.isZero());
  check("det with a swap", det(M("0 1\n1 0"))!.toString() === "-1");
  check("det fractions", det(M("1/2 1/3\n1/4 1/5"))!.toString() === "1/60");
  const inv = inverse(A)!;
  check("inverse", !!inv && str(multiply(A, inv.inv)!) === "1 0 0; 0 1 0; 0 0 1");
  check("inverse has steps", inv.steps.length > 3 && inv.steps.every((s) => s.op.includes("R_")));
  check("no inverse when singular", inverse(M("1 2\n2 4")) === null);
  // The classic system: 2x + y − z = 8, −3x − y + 2z = −11, −2x + y + 2z = −3 → (2, 3, −1).
  const sys = rref(M("2 1 -1 8\n-3 -1 2 -11\n-2 1 2 -3"), 3);
  check("solves a system", sys.m.map((r) => r[3].toString()).join() === "2,3,-1");
  check("row ops read well", sys.steps.some((s) => s.op === "R_{2} \\to R_{2} + 3R_{1}") && sys.steps.some((s) => s.op === "R_{3} \\to -R_{3}"), sys.steps.map((s) => s.op));
  check("rank", rank(M("1 2 3\n2 4 6\n1 0 1")) === 2);
  const ns = nullSpace(M("1 2 3\n2 4 6"));
  check("null space", ns.length === 2 && ns.every((v) => multiply(M("1 2 3\n2 4 6"), v)!.every((r) => r[0].isZero())));
  check("char poly", polyTex(charPoly(M("2 1\n1 2"))) === "\\lambda^{2} - 4\\lambda + 3");
  const e1 = eigenvalues(M("2 1\n1 2"))!;
  check("rational eigenvalues", e1.values.map((v) => v.tex).sort().join() === "1,3");
  const vec = eigenvectors(M("2 1\n1 2"), new Frac(3n));
  check("eigenvector", vec.length === 1 && str(vec[0]) === "1; 1");
  const e2 = eigenvalues(M("1 1\n1 0"))!;
  check("golden-ratio eigenvalues are exact", e2.values.some((v) => v.tex === "\\frac{1}{2} + \\frac{1}{2}\\sqrt{5}"), e2.values.map((v) => v.tex));
  const e3 = eigenvalues(M("0 -1\n1 0"))!;
  check("rotation has i and −i", e3.values.map((v) => v.tex).join() === "1\\,i,-1\\,i" || e3.values.every((v) => Math.abs(v.im ?? 0) === 1), e3.values.map((v) => v.tex));
  const e4 = eigenvalues(M("2 0 0\n0 2 0\n0 0 5"))!;
  check("repeated eigenvalue counts", e4.values.find((v) => v.tex === "2")?.mult === 2);
  const e5 = eigenvalues(M("1 2 0 1\n0 1 3 1\n1 0 1 2\n2 1 0 1"))!;
  const sum = e5.values.reduce((s, v) => s + v.value * v.mult, 0);
  check("numeric eigenvalues add up to the trace", Math.abs(sum - 4) < 1e-6, e5.values);
  check("augmented tex", matrixTex(M("1 2 3"), 2).includes("{cc|c}"));
}

// ---- permutations
{
  const P = (t: string): Perm => {
    const r = parsePerm(t);
    if ("error" in r) throw new Error(r.error);
    return r.p;
  };
  check("cycle notation", cycleText(P("(1 2 3)(4 5)")) === "(1 2 3)(4 5)");
  check("one-line", cycleText(P("[2 3 1]")) === "(1 2 3)");
  // Right to left: (1 2)(2 3) sends 2 → 3 → 3? τ=(2 3) first: 1→1→2, 2→3→3, 3→2→1.
  check("products compose right to left", cycleText(P("(1 2)(2 3)")) === "(1 2 3)", cycleText(P("(1 2)(2 3)")));
  check("order is the lcm", order(P("(1 2 3)(4 5)")) === 6);
  check("sign", sign(P("(1 2 3)")) === 1 && sign(P("(1 2)")) === -1 && sign(P("(1 2 3 4)")) === -1);
  check("inverse", cycleText(invert(P("(1 2 3)"))) === "(1 3 2)");
  check("power", cycleText(power(P("(1 2 3 4)"), 2)) === "(1 3)(2 4)" && cycleText(power(P("(1 2 3)"), 3)) === "e");
  check("cycle type", cycleType(P("(1 2 3)(4 5)")).join() === "3,2" && cycleType(P("(1 2)(4)")).join() === "2,1,1");
  const tr = transpositions(P("(1 2 3 4)"));
  check("transpositions multiply back", cycleText(tr.reduce((acc, [a, b]) => compose(acc, P(`(${a} ${b})`)), P("e"))) === "(1 2 3 4)", tr);
  check("two-line", twoLineTex(P("[2 1]")).includes("1 & 2 \\\\ 2 & 1"));
  check("bad cycle", "error" in parsePerm("(1 1 2)") && "error" in parsePerm("[1 1]") && "error" in parsePerm("hello"));
}

// ---- groups
{
  const subsText = (g: Group) => subgroups(g).map((s) => s.els.length);
  check("Z12× is V4", units(12).names.join() === "1,5,7,11" && !isCyclic(units(12)) && isAbelian(units(12)));
  const d4 = dihedral(4);
  check("D4 has 8 elements, not abelian", d4.names.length === 8 && !isAbelian(d4));
  check("D4 centre is {e, r²}", center(d4).map((i) => d4.names[i]).join() === "e,r2");
  check("D4 has 10 subgroups", subgroups(d4).length === 10, subsText(d4));
  check("D4 conjugacy classes", conjugacyClasses(d4).length === 5);
  check("s has order 2, r order 4", elementOrder(d4, d4.names.indexOf("s")) === 2 && elementOrder(d4, d4.names.indexOf("r")) === 4);
  const s3 = symmetric(3);
  check("S3 has 6 subgroups, one normal of order 3", subgroups(s3).length === 6 && subgroups(s3).filter((s) => s.normal).map((s) => s.els.length).join() === "1,3,6");
  const s4 = symmetric(4);
  check("S4 has 30 subgroups", subgroups(s4).length === 30, subgroups(s4).length);
  const a4 = makeGroup("alternating", 4) as Group;
  check("A4 has no subgroup of order 6", !subgroups(a4).some((s) => s.els.length === 6));
  const q8 = quaternion();
  check("Q8: every subgroup normal, one element of order 2", subgroups(q8).every((s) => s.normal) && q8.names.filter((_, i) => elementOrder(q8, i) === 2).join() === "-1");
  check("i·j = k", q8.names[q8.table[q8.names.indexOf("i")][q8.names.indexOf("j")]] === "k");
  const z2z4 = product(2, 4);
  check("Z2×Z4 has 8 subgroups", subgroups(z2z4).length === 8, subsText(z2z4));
  const subs = subgroups(d4);
  const edges = latticeEdges(subs);
  check("D4 lattice: trivial group is covered by the five of order 2", edges.filter(([a]) => a === 0).length === 5);
  const h = subs.find((s) => s.els.length === 2 && !s.normal)!;
  const cs = cosets(d4, h.els);
  check("cosets partition", cs.length === 4 && new Set(cs.flatMap((c) => c.els)).size === 8);
  check("subgroup names", subgroupText(d4, subs[0]) === "{e}" && subgroupText(d4, subs.at(-1)!) === "D4");
  for (const grp of [d4, s3, s4, q8, z2z4]) {
    const code = latticeOrbit(grp, subgroups(grp));
    const r = runOrbit(code);
    check(`lattice as Orbit runs: ${grp.name}`, r.ok && r.map.layout === "hasse" && r.map.nodes.length === subgroups(grp).length, r.ok ? r.map.nodes.length : r.error.message);
    if (r.ok) {
      const lay = layoutMap(r.map, (t) => t.length * 8);
      const yOf = (i: number) => lay.nodes.find((n) => n.node.id === `h${i}`)!.y;
      const subsG = subgroups(grp);
      check(`lattice rows go down by size: ${grp.name}`, latticeEdges(subsG).every(([a, b]) => yOf(b) < yOf(a)));
      check(`labels are math: ${grp.name}`, r.map.nodes.every((n) => /^\$.*\$$/.test(n.label)) && r.map.nodes.some((n) => n.label.includes("\\langle")), r.map.nodes.map((n) => n.label));
    }
  }
  check("product too big is an error", "error" in makeGroup("product", 5, 5));
}


// ---- theorem cards
{
  const card = (id: string, kind: "definition" | "theorem" | "proof", body = "x") =>
    ({ id, type: "theorem", x: 0, y: 0, w: 400, h: 100, kind, title: "", body }) as const;
  const els = [card("a", "theorem"), card("b", "definition"), card("c", "proof"), card("d", "theorem"), card("e", "definition")];
  const nums = theoremNumbers(els as never);
  check("each kind numbered on its own", nums.get("a") === 1 && nums.get("d") === 2 && nums.get("b") === 1 && nums.get("e") === 2);
  check("proofs aren't numbered", !nums.has("c"));
  check("headings", theoremHeading({ kind: "theorem", title: "MVT" }, 2) === "Theorem 2 (MVT)." && theoremHeading({ kind: "proof", title: "" }, null) === "Proof.");
  const measure = (t: string) => t.length * 9;
  const long = layoutTheorem({ kind: "theorem", title: "", body: "word ".repeat(80), w: 400 }, 1, measure, () => null);
  check("long statements wrap", long.lines.length > 5 && long.lines.every((l) => l.pieces.reduce((t, p) => t + p.w, 0) <= 400));
  const disp = layoutTheorem({ kind: "definition", title: "", body: "Let $$x^2$$ be it.", w: 400 }, 1, measure, () => ({ w: 2, h: 1 }));
  check("display math gets its own line", disp.lines.some((l) => l.display) && disp.lines.length === 3, disp.lines.map((l) => l.pieces.map((p) => p.text)));
  const proof = layoutTheorem({ kind: "proof", title: "", body: "Easy.", w: 400 }, null, measure, () => null);
  check("a proof ends with ∎", proof.lines.at(-1)!.pieces.at(-1)!.text === "∎");
}


// ---- circuits
{
  const solve = (t: string) => {
    const c = parseNetlist(t);
    if ("error" in c) throw new Error(c.error);
    const s = solveCircuit(c);
    if ("error" in s) throw new Error(s.error);
    return { c, s, v: (n: string) => s.voltages.get(n)!.toString(), part: (name: string) => s.parts.find((p) => p.part.name === name)! };
  };
  const div = solve("V1 a 0 12\nR1 a b 4\nR2 b 0 8");
  check("divider: b is 8 V", div.v("b") === "8" && div.v("a") === "12");
  check("divider: 1 A through R1", div.part("R1").i.toString() === "1");
  check("the battery gives 12 W", div.part("V1").p.toString() === "-12");
  const sp = solve("V1 a 0 9\nR1 a b 2\nR2 b 0 6\nR3 b 0 3");
  check("series-parallel: b = 9/2 V", sp.v("b") === "9/2" && sp.part("R1").i.toString() === "9/4");
  const cs = solve("I1 0 a 2\nR1 a 0 10\nR2 a b 5\nR3 b 0 5");
  check("current source: a = 10 V", cs.v("a") === "10" && cs.part("R3").i.toString() === "1");
  const wb = solve("V1 top 0 10\nR1 top a 100\nR2 top b 200\nR3 a 0 200\nR4 b 0 400\nR5 a b 1k");
  check("balanced bridge: no current in the middle", wb.part("R5").i.isZero());
  const pw = solve("V1 a 0 10\nR1 a b 5\nR2 b 0 10\nR3 b c 5\nV2 c 0 5");
  const total = pw.s.parts.reduce((t, p) => t.add(p.p), pw.s.parts[0].p.sub(pw.s.parts[0].p));
  check("power adds up to zero", total.isZero());
  check("values with k", (parseNetlist("V1 a 0 5\nR1 a 0 2.2k") as { parts: { value: { toString(): string } }[] }).parts[1].value.toString() === "2200");
  const err = (t: string) => {
    const c = parseNetlist(t);
    return "error" in c ? c.error : (solveCircuit(c) as { error?: string }).error ?? "";
  };
  check("needs a ground", /ground/.test(err("V1 a b 5\nR1 a b 3")));
  check("loose node", /isn't connected/.test(err("V1 a 0 5\nR1 a 0 3\nR2 x y 3")));
  check("two sources in a loop", /no single answer/.test(err("V1 a 0 5\nV2 a 0 6")));
  check("bad value", /isn't a value/.test(err("R1 a 0 lots")));
  check("zero ohms", /more than 0/.test(err("V1 a 0 5\nR1 a 0 0")));
  check("show", show(div.s.voltages.get("b")!, "V") === "8 V" && /4\/3 V ≈ 1.3333 V/.test(show(sp.s.voltages.get("b")!.div(sp.s.voltages.get("b")!).mul(new Frac(4n, 3n)), "V")));
  const fig = circuitFigure(sp.c, sp.s, "#201f24");
  check("diagram has parts and labels", fig.filter((p) => p.type === "line").length > 20 && fig.some((p) => p.type === "text" && /b: 9\/2 V|b: 4.5 V/.test(p.text)), fig.filter((p) => p.type === "text").map((p) => (p as { text: string }).text));
}

// ---- forces
{
  const slope = sumForces([
    { name: "W", mag: 49, angle: 270, x: 0, y: 0 },
    { name: "N", mag: 49 * Math.cos(Math.PI / 6), angle: 120, x: 0, y: 0 },
    { name: "f", mag: 24.5, angle: 30, x: 0, y: 0 },
  ]);
  check("block on a slope is balanced", slope.balanced && slope.dir === null, slope);
  const push = sumForces([{ name: "F", mag: 10, angle: 0, x: 0, y: 0 }, { name: "G", mag: 10, angle: 90, x: 0, y: 0 }]);
  check("net force and direction", Math.abs(push.net - Math.SQRT2 * 10) < 1e-9 && Math.abs(push.dir! - 45) < 1e-9);
  const beam = sumForces([
    { name: "R1", mag: 400, angle: 90, x: -3, y: 0 },
    { name: "R2", mag: 200, angle: 90, x: 3, y: 0 },
    { name: "W", mag: 600, angle: 270, x: -1, y: 0 },
  ]);
  check("beam: forces and moments balance", beam.balanced && beam.moment === 0);
  const turning = sumForces([{ name: "F", mag: 10, angle: 90, x: 2, y: 0 }, { name: "G", mag: 10, angle: 270, x: -2, y: 0 }]);
  check("a couple turns without moving", turning.net === 0 && turning.moment === 40 && !turning.balanced);
  const lines = forceLines([{ name: "F", mag: 10, angle: 0, x: 0, y: 0 }], 2);
  check("working includes a = F/m", lines.some((l) => /a = \\frac/.test(l) && /= 5\\,/.test(l)), lines);
  check("diagram arrows", forceFigure([{ name: "F", mag: 10, angle: 30, x: 0, y: 0 }, { name: "G", mag: 5, angle: 90, x: 0, y: 0 }], "box", 4, "#000000", true).filter((p) => p.type === "line" && p.arrow).length === 2 + 2 + 1);
}


// ---- number lines and points
{
  const iv = (t: string) => {
    const r = parseInequality(t, "#000000");
    if ("error" in r) throw new Error(r.error);
    return r.map(intervalNotation).join(" ∪ ");
  };
  check("a < x ≤ b", iv("-2 < x <= 3") === "(−2, 3]", iv("-2 < x <= 3"));
  check("x > a", iv("x > 2") === "(2, ∞)");
  check("a ≥ x", iv("3 >= x") === "(−∞, 3]", iv("3 >= x"));
  check("unicode signs", iv("−1 ≤ x < 4") === "[−1, 4)", iv("−1 ≤ x < 4"));
  check("reversed chain", iv("5 > x >= 1") === "[1, 5)", iv("5 > x >= 1"));
  check("or", iv("x < 0 or x >= 3") === "(−∞, 0) ∪ [3, ∞)", iv("x < 0 or x >= 3"));
  check("x = a", iv("x = 2") === "[2, 2]");
  check("fractions and pi", iv("1/2 < x < pi") === "(0.5, 3.142)" || /\(0\.5, 3\.14/.test(iv("1/2 < x < pi")), iv("1/2 < x < pi"));
  check("mixed directions is an error", "error" in (parseInequality("1 < x > 3", "#000000") as object));
  check("empty is an error", "error" in (parseInequality("4 < x < 1", "#000000") as object));
  check("nonsense is an error", "error" in (parseInequality("y > 2", "#000000") as object));
  check("words back", inequalityText({ a: -2, b: 3, aOpen: true, bOpen: false, color: "#000000" }) === "−2 < x ≤ 3");
  const tri = measurePoints(
    [
      { x: 0, y: 0, color: "#000000" },
      { x: 4, y: 0, color: "#000000" },
      { x: 0, y: 3, color: "#000000" },
    ],
    "polygon",
  );
  check("polygon perimeter and area", tri.length === 12 && tri.area === 6, tri);
  check("path length", measurePoints([{ x: 0, y: 0, color: "#000000" }, { x: 3, y: 4, color: "#000000" }], "path").length === 5);
  check(
    "schema takes number lines",
    graphElementSchema.safeParse({ id: "n", type: "graph", x: 0, y: 0, w: 600, h: 150, fns: [], xMin: -5, xMax: 5, yMin: -1, yMax: 1, grid: false, mode: "numberline", points: [{ x: 1, y: 0, color: "#000000", open: true }], intervals: [{ a: null, b: 2, aOpen: true, bOpen: false, color: "#000000" }] }).success,
  );
}


// ---- code blocks
{
  const kinds = (lang: Parameters<typeof tokenize>[0], src: string) => tokenize(lang, src).map((l) => l.map((t) => `${t.kind}:${t.text}`).join("|"));
  const py = kinds("python", 'def f(x):  # square\n    return x ** 2 + 1.5\nprint(f"hi")');
  check("python keywords, functions, comments", py[0].startsWith("keyword:def|plain: |function:f") && py[0].endsWith("comment:# square"), py[0]);
  check("python numbers and builtins", py[1].includes("number:2") && py[1].includes("number:1.5") && py[2].startsWith("builtin:print"), py);
  const doc = kinds("python", 'x = """one\ntwo"""\ny = 1');
  check("triple-quoted strings span lines", doc[1] === 'string:two"""' && doc[2].includes("number:1"), doc);
  const js = kinds("javascript", "const s = `a ${b}`; /* block\nstill */ let n = 0x1F; // end");
  check("js template strings and block comments", js[0].includes("string:`a ${b}`") && js[0].includes("comment:/* block") && js[1].startsWith("comment:still */"), js);
  check("sql keywords any case", kinds("sql", "select * FROM t")[0].includes("keyword:FROM"));
  check("html tags", kinds("html", "<h1>Hi</h1>")[0].startsWith("tag:<h1"));
  check("code height grows with lines and output", codeHeight({ source: "a\nb\nc", w: 560 }) < codeHeight({ source: "a\nb\nc", output: "x\ny", w: 560 }) && codeHeight({ source: "a", w: 560 }) < codeHeight({ source: "a\nb", w: 560 }));
}

console.log(`highermath: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
