// Checks every Learn course's content: ids unique, every question answerable
// (choices in range, numbers finite, expressions that parse and that the
// checker accepts against themselves), graphs whose functions parse, labs
// with real experiments and settings, tracks that exist, and no stray
// currency dollars that would be read as math.
//   npm run test:unit
import { checkAnswer } from "../src/lib/learn/check";
import { isBuiltInCover } from "../src/lib/space/shared";
import { COURSES } from "../src/lib/learn/catalog";
import { compileVars } from "../src/lib/math/expr";
import { BuiltInExperiments } from "../src/lib/lab/physics";
import { TRACKS } from "../src/lib/study/tracks";
import vm from "node:vm";
import { completeRun, testScript, type TestRun } from "../src/lib/code/tests";
import type { ProgramTest } from "../src/lib/learn/types";

/** Code as the body of an async function, in a fresh context: what lessons' code modules do in a worker. */
async function runInNode(script: string): Promise<unknown> {
  const quiet = () => {};
  const ctx = { console: { log: quiet, info: quiet, warn: quiet, error: quiet, table: quiet }, setTimeout, clearTimeout, setInterval, clearInterval };
  const done = vm.runInNewContext(`(async () => {\n${script}\n})()`, ctx, { timeout: 3000 }) as Promise<unknown>;
  return Promise.race([done, new Promise((_, no) => setTimeout(() => no(new Error("took more than 5 seconds")), 5000))]);
}
async function runTests(code: string, tests: ProgramTest[]): Promise<TestRun> {
  try {
    const got = (await runInNode(testScript(code, tests))) as Parameters<typeof completeRun>[1];
    return completeRun(tests, got, "");
  } catch (e) {
    return completeRun(tests, { results: [], error: String(e) }, "");
  }
}
/** Checks that run code: done together at the end. */
const running: Promise<void>[] = [];

let failed = 0;
let passed = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) passed++;
  else {
    failed++;
    console.log(
      `FAIL  ${name}${detail === undefined ? "" : `  (${typeof detail === "string" ? detail : JSON.stringify(detail)})`}`,
    );
  }
}

check(
  "course ids are unique",
  new Set(COURSES.map((c) => c.id)).size === COURSES.length,
);
for (const c of COURSES) {
  check(`${c.id}: has lessons`, c.lessons.length >= 8, c.lessons.length);
  check(`${c.id}: no Markdown tables (the lesson renderer has none)`, !/\n\|/.test(JSON.stringify(c).replace(/\\n/g, "\n")));
  check(`${c.id}: no Markdown blockquotes (the lesson renderer has none)`, !/\n>/.test(JSON.stringify(c).replace(/\\n/g, "\n")));
  check(`${c.id}: cover is a built-in cover`, isBuiltInCover(c.cover), c.cover);
  check(
    `${c.id}: lesson ids unique`,
    new Set(c.lessons.map((l) => l.id)).size === c.lessons.length,
  );
  if (c.track)
    check(
      `${c.id}: its track exists`,
      TRACKS.some((t) => t.id === c.track),
      c.track,
    );
  if (c.units?.length) {
    check(
      `${c.id}: unit ids unique`,
      new Set(c.units.map((u) => u.id)).size === c.units.length,
    );
    for (const u of c.units) {
      const ls = c.lessons.filter((l) => l.unit === u.id);
      check(`${c.id}/${u.id}: unit has lessons`, ls.length >= 2, ls.length);
      check(
        `${c.id}/${u.id}: unit ends with its chapter test`,
        ls.at(-1)?.test === true && ls.filter((l) => l.test).length === 1,
      );
    }
    check(
      `${c.id}: the free first lesson isn't a test`,
      !c.lessons[0].test,
    );
  }
  for (const l of c.lessons) {
    const where = `${c.id}/${l.id}`;
    check(`${where}: id is url-safe`, /^[a-z0-9-]+$/.test(l.id));
    check(
      `${where}: 2 to 12 steps`,
      l.steps.length >= 2 && l.steps.length <= 12,
      l.steps.length,
    );
    if (l.test) {
      const q = l.steps.find((s) => s.kind === "quiz");
      check(
        `${where}: a test is one scored quiz with a pass mark`,
        l.steps.filter((s) => s.kind === "quiz").length === 1 &&
          q?.kind === "quiz" &&
          !!q.passMark &&
          q.passMark > 0 &&
          q.passMark <= 1 &&
          q.questions.length >= 8,
      );
      check(
        `${where}: a test has no practice, graphs or labs (no hints in a test)`,
        l.steps.every((s) => s.kind === "read" || s.kind === "quiz"),
      );
    } else
      check(
        `${where}: has practice`,
        l.steps.some((s) => s.kind === "practice"),
      );
    if (c.units?.length) {
      check(
        `${where}: belongs to one of the course's units`,
        c.units.some((u) => u.id === l.unit),
        l.unit,
      );
      if (!l.test) {
        check(
          `${where}: reads at length first (3+ reading pages)`,
          l.steps.filter((s) => s.kind === "read").length >= 3,
        );
        check(
          `${where}: ends with a quiz`,
          l.steps.at(-1)?.kind === "quiz",
        );
      }
    }
    const texts: string[] = [];
    for (const [si, s] of l.steps.entries()) {
      if (s.kind === "read") texts.push(s.body);
      if (s.kind === "example") texts.push(s.problem, ...s.steps);
      if (s.kind === "graph" || s.kind === "lab" || s.kind === "code")
        texts.push(s.body, s.ask ?? "");
      if (s.kind === "code") {
        const name = `${where} step ${si}: the code example runs without an error`;
        running.push(
          runInNode(s.code.source).then(
            () => check(name, true),
            (e) => check(name, false, String(e)),
          ),
        );
      }
      if (s.kind === "graph") {
        const names = (s.graph.params ?? []).map((p) => p.name);
        for (const f of s.graph.fns) {
          const kind = f.kind ?? "y";
          const vars = [...(kind === "y" ? ["x"] : kind === "param" ? ["t"] : kind === "polar" ? ["theta", "t"] : ["x", "y"]), ...names];
          let ok = true;
          try {
            if (kind === "xy" && f.expr.includes("=")) for (const side of f.expr.split("=")) compileVars(side, vars);
            else compileVars(f.expr, vars);
            if (f.expr2) compileVars(f.expr2, vars);
          } catch {
            ok = false;
          }
          check(`${where} step ${si}: graph "${f.expr}" parses`, ok);
        }
        check(
          `${where} step ${si}: graph ranges`,
          s.graph.x[0] < s.graph.x[1] && s.graph.y[0] < s.graph.y[1],
        );
        for (const p of s.graph.params ?? [])
          check(
            `${where} step ${si}: slider ${p.name} in range`,
            p.min <= p.value && p.value <= p.max,
          );
      }
      if (s.kind === "lab") {
        const def = BuiltInExperiments.shared.def(s.lab.sim);
        check(`${where} step ${si}: lab experiment exists`, !!def);
        for (const [k, v] of Object.entries(s.lab.params ?? {})) {
          const p = def?.params.find((x) => x.key === k);
          check(
            `${where} step ${si}: lab setting ${k} exists and is in range`,
            !!p && v >= p.min && v <= p.max,
            v,
          );
        }
        if (s.lab.graph)
          check(
            `${where} step ${si}: lab graph exists`,
            !!def?.quantities.some((q) => q.key === s.lab.graph),
            s.lab.graph,
          );
      }
      if (s.kind === "practice" || s.kind === "quiz") {
        check(
          `${where} step ${si}: 2 to 15 questions`,
          s.questions.length >= 2 &&
            s.questions.length <= (s.kind === "quiz" ? 15 : 6),
        );
        for (const [qi, q] of s.questions.entries()) {
          const at = `${where} q${si}.${qi}`;
          texts.push(q.prompt, q.solution);
          const a = q.answer;
          if (a.type === "choice") {
            check(
              `${at}: choice in range`,
              a.correct >= 0 &&
                a.correct < a.choices.length &&
                a.choices.length >= 2,
            );
            check(
              `${at}: its own answer is right`,
              checkAnswer(a, a.correct).ok,
            );
            texts.push(...a.choices);
          } else if (a.type === "number") {
            check(`${at}: number is finite`, Number.isFinite(a.value), a.value);
            check(
              `${at}: its own answer is right`,
              checkAnswer(a, String(a.value)).ok,
              a.value,
            );
          } else if (a.type === "expr") {
            check(
              `${at}: expression "${a.value}" is right against itself`,
              checkAnswer(a, a.value).ok,
              a.value,
            );
          } else if (a.type === "program") {
            check(`${at}: a program has tests`, a.tests.length >= 2, a.tests.length);
            running.push(
              runTests(a.model, a.tests).then((r) =>
                check(
                  `${at}: the model program passes its own tests`,
                  r.results.every((x) => x.ok),
                  r.results.filter((x) => !x.ok).map((x) => `${x.name}: ${x.error ?? "false"}`).join("; ") + (r.error ? ` [${r.error}]` : ""),
                ),
              ),
              runTests(a.starter, a.tests).then((r) =>
                check(`${at}: the starting code doesn't already pass`, !r.results.every((x) => x.ok)),
              ),
            );
          } else {
            check(`${at}: has a model answer`, a.model.length > 10);
            texts.push(a.model);
          }
        }
      }
    }
    for (const raw of texts) {
      // Code (fenced or inline) can hold "$" (template strings): it isn't read as math.
      const t = raw.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
      // Math is $…$: an odd count of unescaped dollars means a broken formula.
      const dollars = (t.replace(/\\\$/g, "").match(/\$/g) ?? []).length;
      if (dollars % 2)
        check(`${where}: balanced $ in "${t.slice(0, 60)}…"`, false);
      // A dollar amount ("\$2000") would be read as math by the renderer: write "2,000 dollars".
      if (/\\\$\d/.test(t))
        check(`${where}: no "\\$" money in "${t.slice(0, 60)}…"`, false);
    }
  }
}
void Promise.all(running).then(() => {
  console.log(`courses: ${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
});
