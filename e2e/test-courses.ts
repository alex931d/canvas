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
import { SIMS } from "../src/lib/lab/physics";
import { TRACKS } from "../src/lib/study/tracks";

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
  for (const l of c.lessons) {
    const where = `${c.id}/${l.id}`;
    check(`${where}: id is url-safe`, /^[a-z0-9-]+$/.test(l.id));
    check(
      `${where}: 2 to 8 steps`,
      l.steps.length >= 2 && l.steps.length <= 8,
      l.steps.length,
    );
    check(
      `${where}: has practice`,
      l.steps.some((s) => s.kind === "practice"),
    );
    const texts: string[] = [];
    for (const [si, s] of l.steps.entries()) {
      if (s.kind === "read") texts.push(s.body);
      if (s.kind === "example") texts.push(s.problem, ...s.steps);
      if (s.kind === "graph" || s.kind === "lab")
        texts.push(s.body, s.ask ?? "");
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
        const def = SIMS[s.lab.sim];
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
      if (s.kind === "practice") {
        check(
          `${where} step ${si}: 2 to 6 questions`,
          s.questions.length >= 2 && s.questions.length <= 6,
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
          } else {
            check(`${at}: has a model answer`, a.model.length > 10);
            texts.push(a.model);
          }
        }
      }
    }
    for (const t of texts) {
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
console.log(`courses: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
