// Unit checks for the higher-maths tools: the graphs' calculus (slopes,
// areas, Riemann sums, ODE solutions, contours), the graph kinds and
// sliders, and drawing every kind without throwing.
//   npm run test:unit
import { contourSegments, derivativeAt, fmtNum, integrate, niceLevels, riemann, solveODE } from "../src/lib/math/calculus";
import { compileVars, ExprError, stripLhs } from "../src/lib/math/expr";
import { compileFn, drawGraph, fitYRange, fnError, fnLabel, fnOfX, graphPointAt } from "../src/lib/canvas/graph-render";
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
  check("draws every kind", drew && calls.filter((c) => c === "stroke").length > 10);
  const p = graphPointAt(base, 240, 180);
  check("graphPointAt centre", !!p && near(p.x, 0, 1e-9) && near(p.y, 0, 1e-9), p);
  check("graphPointAt outside", graphPointAt(base, -10, 10) === null);
}

console.log(`highermath: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
