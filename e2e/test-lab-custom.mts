// Custom physics experiments: the Lua runs, the physics is right, and the
// toolbox's edits to the code change only what they should.
import { LuaFactory } from "wasmoon";
import { ExperimentCode } from "../src/lib/lab/custom/code";
import { Simulation } from "../src/lib/lab/custom/simulate";
import { ExperimentTemplates } from "../src/lib/lab/custom/templates";
const TEMPLATES = ExperimentTemplates.shared.all;
import { sampleAt } from "../src/lib/lab/physics";

let pass = 0;
let fail = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (ok) pass++;
  else fail++;
  console.log(
    `${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `  (${detail})`}`,
  );
};
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;

const factory = new LuaFactory();
const run = async (src: string) => {
  const lua = await factory.createEngine({
    injectObjects: false,
    enableProxy: false,
  });
  try {
    return await Simulation.run(lua, src);
  } finally {
    lua.global.close();
  }
};

// ------------------------------------------------------------ the templates run, and the physics is right
for (const t of TEMPLATES) {
  const r = await run(t.source);
  check(
    `the ${t.title} template runs without an error`,
    r.error === null,
    r.error?.message,
  );
  check(
    `the ${t.title} template's graph is one it can draw`,
    r.quantities!.some((q) => q.key === t.graph),
    t.graph,
  );
}
{
  const r = await run(TEMPLATES.find((t) => t.id === "projectile")!.source);
  const range = Number(r.readouts.find((x) => x.label === "Range")?.value);
  check(
    "a 18 m/s, 45° launch lands about 33 m away (v²/g)",
    near(range, (18 * 18) / 9.81, 0.5),
    String(range),
  );
  const top = Number(
    r.readouts.find((x) => x.label === "Highest point")?.value,
  );
  check(
    "…and rises about 8.26 m",
    near(top, (12.73 * 12.73) / (2 * 9.81), 0.15),
    String(top),
  );
}
{
  const r = await run(TEMPLATES.find((t) => t.id === "pendulum")!.source);
  const period = Number(r.readouts.find((x) => x.label === "Period")?.value);
  check(
    "a 1.5 m pendulum at 30° swings in about 2.5 s",
    near(period, 2.5, 0.06),
    String(period),
  );
  const e = r.ch["total.energy"];
  check(
    "…keeping its energy",
    near(e[0], e[e.length - 1], e[0] * 0.01),
    `${e[0]} → ${e[e.length - 1]}`,
  );
}
{
  const r = await run(TEMPLATES.find((t) => t.id === "collision")!.source);
  const p = (i: number) => r.ch["teal.vx"][i] * 1 + r.ch["orange.vx"][i] * 2;
  check(
    "momentum is the same before and after the crash",
    near(p(0), p(r.t.length - 1), 0.02),
    `${p(0)} → ${p(r.t.length - 1)}`,
  );
  check("…and they did crash", r.ch["teal.vx"][r.t.length - 1] < 0);
}
{
  const r = await run(
    `world { duration = 2 }\nbox { name = "b", x = 0, vx = 5 }`,
  );
  const stopAt = r.t[r.ch["b.vx"].findIndex((v) => Math.abs(v) < 0.05)];
  check(
    "a box sliding at 5 m/s with friction 0.3 stops after v/(μg) ≈ 1.7 s",
    near(stopAt, 5 / (0.3 * 9.81), 0.1),
    String(stopAt),
  );
}
{
  const r = await run(TEMPLATES.find((t) => t.id === "orbit")!.source);
  const rs = r.t.map((_, i) =>
    Math.hypot(r.ch["planet.x"][i], r.ch["planet.y"][i]),
  );
  check(
    "the planet stays in orbit (between 0.4 and 1.05 AU)",
    Math.min(...rs) > 0.4 && Math.max(...rs) < 1.05,
    `${Math.min(...rs)}–${Math.max(...rs)}`,
  );
  check("the clock is in years", r.timeUnit === "yr");
}

// ------------------------------------------------------------ the code's powers
{
  const r = await run(`world { duration = 1, ground = false, gravity = 0 }
ball { name = "a", x = 0, y = 0 }
local made = false
function update(t, dt)
  if t >= 0.5 and not made then
    made = true
    ball { name = "late", x = 1, y = 5, vx = 1 }
  end
  push("a", 2, 0)
  plot("double t", 2 * t)
end
function start() print("go") end`);
  check(
    "update(t, dt) can push: F = 2 N on 1 kg for 1 s gives 2 m/s",
    near(sampleAt(r, 1)["a.vx"], 2, 0.03),
    String(sampleAt(r, 1)["a.vx"]),
  );
  check(
    "a body made while it runs appears then",
    Number.isNaN(r.ch["late.x"][0]) &&
      near(sampleAt(r, 1)["late.x"], 1.5, 0.05),
  );
  check(
    "plot() makes a graphable quantity",
    r.quantities!.some((q) => q.key === "plot:double t") &&
      near(sampleAt(r, 0.8)["plot:double t"], 1.6, 0.05),
  );
  check("start() runs and print() is kept", r.output[0] === "go");
}
{
  const r = await run(
    `world { duration = 2 }\nball { name = "a", x = 0, y = 1 }\nfunction update(t)\n  if t > 1 then\n    local x = nil + 1\n  end\nend`,
  );
  check(
    "an error while it runs gives its line and time",
    r.error?.line === 5 && near(r.error.t ?? 0, 1, 0.02),
    JSON.stringify(r.error),
  );
  check("…and keeps the run up to then", near(r.duration, 1, 0.05));
}
{
  const r = await run(`ball { name = "a" }\nball { name = "a" }`);
  check(
    "two bodies with one name is an error on the second line",
    r.error?.line === 2 && /already/.test(r.error.message),
    JSON.stringify(r.error),
  );
  const r2 = await run(`ball { radius = "big" }`);
  check(
    "a wrong field says which",
    /radius needs to be a number/.test(r2.error?.message ?? ""),
    r2.error?.message,
  );
  const r3 = await run(`os.execute("ls")`);
  check("no os, io or require", r3.error !== null);
  const r4 = await run(`local x = math.random()\nshow("x", x)`);
  const r5 = await run(`local x = math.random()\nshow("x", x)`);
  check(
    "random numbers are the same each run",
    r4.readouts[0].value === r5.readouts[0].value,
  );
}

// ------------------------------------------------------------ the toolbox edits the code
const code = `-- An experiment
world { gravity = 9.81, duration = 4 }

ball { name = "ball", x = 0, y = 2, radius = 0.25 }
local crate = box { name = "crate", x = 2 * 1.5, y = 0.25 }
spring { a = "ball", b = "crate", k = 20 }

function update(t)
  ball { name = "inner", x = 1 }
  -- box { name = "commented" }
end
`;
{
  const doc = new ExperimentCode(code);
  const parts = doc.parts;
  check(
    "finds the top-level parts, not ones in functions or comments",
    parts.map((p) => `${p.kind}:${p.name ?? ""}`).join(",") ===
      "world:,ball:ball,box:crate,spring:",
    parts.map((p) => `${p.kind}:${p.name}`).join(","),
  );
  const ball = doc.body("ball")!;
  const moved = doc.setFields(ball, { x: 1.23456, y: -0.5, vx: 3 });
  check(
    "moving a ball rewrites just its numbers",
    moved.ok &&
      moved.code.includes(
        'ball { name = "ball", x = 1.235, y = -0.5, radius = 0.25, vx = 3 }',
      ),
    moved.ok ? moved.code.split("\n")[3] : moved.error,
  );
  check(
    "…and nothing else",
    moved.ok &&
      moved.code.replace(/ball \{[^\n]*\}/, "") ===
        code.replace(/ball \{ name = "ball"[^\n]*\}/, ""),
  );
  const crate = doc.body("crate")!;
  const refused = doc.setFields(crate, { x: 1 });
  check(
    "a field the code works out is left to the code",
    !refused.ok && /line 5/.test(refused.error),
  );
  const ok = doc.setFields(crate, { y: 1, color: "red" });
  check(
    "…but the others can change",
    ok.ok &&
      ok.code.includes(
        'box { name = "crate", x = 2 * 1.5, y = 1, color = "red" }',
      ),
  );
  const removedField = doc.setFields(ball, { radius: null });
  check(
    "a field can be taken out",
    removedField.ok &&
      removedField.code.includes('ball { name = "ball", x = 0, y = 2 }'),
  );
  const gone = doc.removeBody("ball");
  check(
    "deleting a body takes its line and its spring",
    gone.ok &&
      !gone.code.includes('"ball"') &&
      !gone.code.includes("spring") &&
      gone.code.includes("crate"),
    gone.ok ? gone.code : gone.error,
  );
  check(
    "a body made in a function can't be deleted with the toolbox",
    !doc.removeBody("inner").ok,
  );
  const added = doc.add(
    ExperimentCode.partText("ball", {
      name: doc.freshName("ball"),
      x: 1,
      y: 1,
    }),
  );
  check(
    "a new part goes after the others, before the functions",
    added.includes(
      'spring { a = "ball", b = "crate", k = 20 }\nball { name = "ball2", x = 1, y = 1 }\n',
    ),
    added,
  );
  const w = doc.setWorld({ gravity: 1.62 });
  check(
    "the world's settings change in place",
    w.ok && w.code.includes("world { gravity = 1.62, duration = 4 }"),
  );
  const w2 = new ExperimentCode("ball { }\n").setWorld({ gravity: 0 });
  check(
    "…or a world { } is added",
    w2.ok && w2.code.startsWith("world { gravity = 0 }\nball"),
  );
  const empty = new ExperimentCode(
    "-- nothing yet\n\nfunction update() end\n",
  ).add("ball { }");
  check(
    "into code with no parts, after the comments",
    empty.startsWith("-- nothing yet\nball { }\n"),
    empty,
  );
  const r = await run(
    moved.ok ? moved.code.replace(/function update[\s\S]*$/, "") : "",
  );
  check("the edited code still runs", r.error === null, r.error?.message);
}
{
  // Edge cases in the scanner: strings with braces, long strings, ball({ … }).
  const tricky = `local s = "ball { name = 'fake' }"\nlocal l = [[\nbox { name = "fake2" }\n]]\nball({ name = "real", note = "}" })\nif true then box { name = "inside" } end`;
  const parts = new ExperimentCode(tricky).parts;
  check(
    "strings, long strings and ball({ … }) don't confuse it",
    parts.length === 1 && parts[0].name === "real",
    parts.map((p) => p.name).join(","),
  );
}

// The browser loads Lua from public/lua/glue.wasm: it has to be wasmoon's own (copy it again after updating wasmoon).
{
  const { readFileSync } = await import("node:fs");
  const served = readFileSync("public/lua/glue.wasm");
  const installed = readFileSync("node_modules/wasmoon/dist/glue.wasm");
  check(
    "public/lua/glue.wasm is the installed wasmoon's (cp node_modules/wasmoon/dist/glue.wasm public/lua/)",
    served.equals(installed),
  );
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
