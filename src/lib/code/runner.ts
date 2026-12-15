/*
 * Running code from a code block, in the browser and off the page: each
 * run is in a Web Worker, so it can't touch the page or the drawing, and a
 * run that goes on too long is stopped. JavaScript runs in a fresh worker
 * each time; Python uses Pyodide (CPython built for the browser, fetched
 * from its CDN the first time, about 10 MB) in a worker that's kept for
 * the next run.
 */

import type { ProgramTest } from "@/lib/learn/types";
import { completeRun, failedRun, testScript, type TestResult, type TestRun } from "./tests";

export type RunResult = { ok: boolean; output: string };

export const PYODIDE_URL = "https://cdn.jsdelivr.net/pyodide/v0.28.0/full/";
const JS_LIMIT_MS = 5_000;
const PY_LIMIT_MS = 15_000;
const PY_LOAD_MS = 90_000;
const MAX_OUTPUT = 8_000;

const trim = (s: string) => (s.length > MAX_OUTPUT ? `${s.slice(0, MAX_OUTPUT - 40)}\n… (output cut short)` : s);

/**
 * How the JavaScript workers print a logged value: close to a browser console
 * (NaN stays NaN in arrays, Maps and Sets show their entries, class instances
 * show their class), on one line. Plain JavaScript inside a string, without
 * backticks, since it's spliced into the workers' source.
 */
const JS_FORMAT = String.raw`
const fmt = (v) => show(v, 0, new Set());
const show = (v, depth, seen) => {
  const inner = (x) => show(x, depth + 1, seen);
  if (typeof v === "string") return depth === 0 ? v : JSON.stringify(v);
  if (v === null || v === undefined || typeof v === "number" || typeof v === "boolean") return Object.is(v, -0) ? "-0" : String(v);
  if (typeof v === "bigint") return v + "n";
  if (typeof v === "symbol") return v.toString();
  if (typeof v === "function") {
    const src = Function.prototype.toString.call(v);
    return (src.startsWith("class") ? "[class " : "[Function: ") + (v.name || "anonymous") + "]";
  }
  if (v instanceof Error) return v.name + ": " + v.message;
  if (seen.has(v)) return "[Circular]";
  if (depth > 4) return Array.isArray(v) ? "[Array]" : "[Object]";
  seen.add(v);
  try {
    if (Array.isArray(v)) return "[" + Array.from(v, inner).join(", ") + "]";
    if (v instanceof Map) return "Map(" + v.size + ") {" + [...v].map(([k, x]) => inner(k) + " => " + inner(x)).join(", ") + "}";
    if (v instanceof Set) return "Set(" + v.size + ") {" + [...v].map(inner).join(", ") + "}";
    if (v instanceof Date) return isNaN(v) ? "Invalid Date" : v.toISOString();
    if (v instanceof RegExp) return String(v);
    if (v instanceof Promise) return "Promise {…}";
    const proto = Object.getPrototypeOf(v);
    const name = proto && proto.constructor && proto.constructor !== Object ? proto.constructor.name + " " : "";
    const keys = Object.keys(v);
    if (!keys.length) return name + "{}";
    const key = (k) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k));
    return name + "{ " + keys.map((k) => key(k) + ": " + inner(v[k])).join(", ") + " }";
  } finally {
    seen.delete(v);
  }
};`;

const JS_WORKER = `
${JS_FORMAT}
self.onmessage = async (e) => {
  const out = [];
  const log = (...a) => out.push(a.map(fmt).join(" "));
  self.console = { log, info: log, warn: log, error: log, debug: log, table: log };
  try {
    const value = await (0, eval)("(async () => {\\n" + e.data.code + "\\n})()");
    if (value !== undefined) out.push(fmt(value));
    self.postMessage({ ok: true, output: out.join("\\n") });
  } catch (err) {
    out.push(err && err.name ? err.name + ": " + err.message : String(err));
    self.postMessage({ ok: false, output: out.join("\\n") });
  }
};`;

const PY_WORKER = `
importScripts("${PYODIDE_URL}pyodide.js");
let ready = null;
self.onmessage = async (e) => {
  if (!ready) ready = loadPyodide({ indexURL: "${PYODIDE_URL}" });
  let py;
  try { py = await ready; } catch (err) { self.postMessage({ ok: false, output: "Couldn't load Python: " + err.message, loaded: false }); return; }
  self.postMessage({ loaded: true });
  let out = "";
  py.setStdout({ batched: (s) => { out += s + "\\n"; } });
  py.setStderr({ batched: (s) => { out += s + "\\n"; } });
  try {
    await py.loadPackagesFromImports(e.data.code);
    const value = await py.runPythonAsync(e.data.code);
    if (value !== undefined && value !== null) out += String(value) + "\\n";
    self.postMessage({ ok: true, output: out });
  } catch (err) {
    // The traceback's last lines say what went wrong; the first are Pyodide's own.
    const lines = String(err.message || err).trim().split("\\n");
    const at = lines.findIndex((l) => l.includes('File "<exec>"'));
    self.postMessage({ ok: false, output: out + (at >= 0 ? lines.slice(at) : lines.slice(-4)).join("\\n") });
  }
};`;

const workerFrom = (src: string) => new Worker(URL.createObjectURL(new Blob([src], { type: "text/javascript" })));

export function runJavaScript(code: string): Promise<RunResult> {
  return new Promise((resolve) => {
    const w = workerFrom(JS_WORKER);
    const timer = setTimeout(() => {
      w.terminate();
      resolve({ ok: false, output: `Stopped after ${JS_LIMIT_MS / 1000} seconds (an endless loop?).` });
    }, JS_LIMIT_MS);
    w.onmessage = (e: MessageEvent<RunResult>) => {
      clearTimeout(timer);
      w.terminate();
      resolve({ ok: e.data.ok, output: trim(e.data.output) });
    };
    w.onerror = (e) => {
      clearTimeout(timer);
      w.terminate();
      resolve({ ok: false, output: e.message || "The code couldn't run." });
    };
    w.postMessage({ code });
  });
}

let pyWorker: Worker | null = null;
let pyLoaded = false;

/** Whether Python has been loaded in this tab (the first run takes longer). */
export const pythonLoaded = () => pyLoaded;

export function runPython(code: string, onLoading?: () => void): Promise<RunResult> {
  return new Promise((resolve) => {
    if (!pyWorker) {
      pyWorker = workerFrom(PY_WORKER);
      pyLoaded = false;
    }
    const w = pyWorker;
    if (!pyLoaded) onLoading?.();
    let timer = setTimeout(stop, pyLoaded ? PY_LIMIT_MS : PY_LOAD_MS);
    function stop() {
      w.terminate();
      if (pyWorker === w) pyWorker = null;
      resolve({ ok: false, output: pyLoaded ? `Stopped after ${PY_LIMIT_MS / 1000} seconds (an endless loop?).` : "Python took too long to load. Check your connection and try again." });
    }
    w.onmessage = (e: MessageEvent<RunResult & { loaded?: boolean }>) => {
      if (e.data.loaded === true && e.data.ok === undefined) {
        // Loaded: the run itself gets the usual time.
        if (!pyLoaded) {
          pyLoaded = true;
          clearTimeout(timer);
          timer = setTimeout(stop, PY_LIMIT_MS);
        }
        return;
      }
      clearTimeout(timer);
      if (e.data.loaded === false) {
        w.terminate();
        if (pyWorker === w) pyWorker = null;
      }
      resolve({ ok: e.data.ok, output: trim(e.data.output) });
    };
    w.onerror = (e) => {
      clearTimeout(timer);
      w.terminate();
      if (pyWorker === w) pyWorker = null;
      resolve({ ok: false, output: e.message || "Python couldn't start." });
    };
    w.postMessage({ code });
  });
}

const TEST_LIMIT_MS = 5_000;

const JS_TEST_WORKER = `
${JS_FORMAT}
self.onmessage = async (e) => {
  const out = [];
  const log = (...a) => out.push(a.map(fmt).join(" "));
  self.console = { log, info: log, warn: log, error: log, debug: log, table: log };
  try {
    const got = await (0, eval)("(async () => {\\n" + e.data.script + "\\n})()");
    self.postMessage({ got, output: out.join("\\n") });
  } catch (err) {
    self.postMessage({ got: null, error: (err && err.name ? err.name + ": " : "") + String(err && err.message || err), output: out.join("\\n") });
  }
};`;

/**
 * Run a JavaScript program and then its tests (see ./tests.ts) in a fresh
 * worker, stopped after a few seconds (an endless loop).
 */
export function runJavaScriptTests(code: string, tests: ProgramTest[]): Promise<TestRun> {
  return new Promise((resolve) => {
    const w = workerFrom(JS_TEST_WORKER);
    const timer = setTimeout(() => {
      w.terminate();
      resolve(failedRun(tests, `Stopped after ${TEST_LIMIT_MS / 1000} seconds (an endless loop?).`));
    }, TEST_LIMIT_MS);
    w.onmessage = (e: MessageEvent<{ got: { results: TestResult[]; error: string | null } | null; error?: string; output: string }>) => {
      clearTimeout(timer);
      w.terminate();
      const { got, error, output } = e.data;
      // A syntax error stops the whole script before any test runs.
      resolve(got ? completeRun(tests, got, trim(output)) : failedRun(tests, error ?? "The code couldn't run.", trim(output)));
    };
    w.onerror = (e) => {
      clearTimeout(timer);
      w.terminate();
      resolve(failedRun(tests, e.message || "The code couldn't run."));
    };
    w.postMessage({ script: testScript(code, tests) });
  });
}
