import type { ProgramTest } from "@/lib/learn/types";

/*
 * Checking a program against its tests: the program runs, then each test's
 * expression is evaluated in the same scope (so it can call the functions
 * the program defined), each caught on its own so one failure doesn't hide
 * the rest. `same(a, b)` compares arrays and objects by their contents.
 *
 * The script is the body of an async function, so tests can await promises.
 * It runs in a Web Worker in the browser (runJavaScriptTests in ./runner.ts)
 * and in Node for the course checks (e2e/test-courses.ts).
 */

export type TestResult = { name: string; ok: boolean; error?: string };
export type TestRun = {
  results: TestResult[];
  /** What the program logged. */
  output: string;
  /** Why the program itself didn't run (a syntax error, a crash, a timeout), if it didn't. */
  error: string | null;
};

/** The script for a program and its tests, as the body of an async function. */
export function testScript(code: string, tests: ProgramTest[]): string {
  const checks = tests
    .map(
      (t) =>
        `  try { __results.push({ name: ${JSON.stringify(t.name)}, ok: !!(await (${t.check})) }); } catch (e) { __results.push({ name: ${JSON.stringify(t.name)}, ok: false, error: String((e && e.message) || e) }); }`,
    )
    .join("\n");
  return `const __results = [];
const __same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
try {
${code}
;{
  const same = __same;
${checks}
}
} catch (e) {
  return { results: __results, error: (e && e.name ? e.name + ": " : "") + String((e && e.message) || e) };
}
return { results: __results, error: null };`;
}

/** Results for a run that stopped before the tests: every test failed, with the reason. */
export function failedRun(tests: ProgramTest[], error: string, output = ""): TestRun {
  return { results: tests.map((t) => ({ name: t.name, ok: false, error })), output, error };
}

/** Fill in tests that never ran (the program crashed part way) as failed. */
export function completeRun(tests: ProgramTest[], got: { results: TestResult[]; error: string | null }, output: string): TestRun {
  const results = tests.map((t, i) => got.results[i] ?? { name: t.name, ok: false, error: got.error ?? "It didn't get this far." });
  return { results, output, error: got.error };
}
