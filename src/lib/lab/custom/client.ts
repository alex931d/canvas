import { type CustomRun, emptyRun } from "./types";

/*
 * Custom experiments, run in a Web Worker (./worker.ts) one at a time and
 * kept: the same code gives the same run, so the board and the editor
 * share them. A run that takes too long is stopped, and the worker
 * started again.
 */

const LIMIT_MS = 8_000;
const KEEP = 24;

const done = new Map<string, CustomRun>();
const waiting = new Map<string, Promise<CustomRun>>();
const listeners = new Set<() => void>();

let worker: Worker | null = null;
let nextId = 1;
let chain: Promise<unknown> = Promise.resolve();

function getWorker() {
  worker ??= new Worker(new URL("./worker.ts", import.meta.url), {
    type: "module",
  });
  return worker;
}

function runInWorker(source: string): Promise<CustomRun> {
  return new Promise((resolve) => {
    const w = getWorker();
    const id = nextId++;
    const timer = setTimeout(() => {
      w.terminate();
      if (worker === w) worker = null;
      resolve(
        emptyRun({
          message: `This experiment took more than ${LIMIT_MS / 1000} seconds to work out. Is there a loop that never ends?`,
          line: null,
          t: null,
        }),
      );
    }, LIMIT_MS);
    const onMessage = (e: MessageEvent<{ id: number; run: CustomRun }>) => {
      if (e.data.id !== id) return;
      clearTimeout(timer);
      w.removeEventListener("message", onMessage);
      resolve(e.data.run);
    };
    w.addEventListener("message", onMessage);
    w.addEventListener(
      "error",
      (e) => {
        clearTimeout(timer);
        w.terminate();
        if (worker === w) worker = null;
        resolve(
          emptyRun({
            message: e.message || "The experiment couldn't run here.",
            line: null,
            t: null,
          }),
        );
      },
      { once: true },
    );
    w.postMessage({ id, source });
  });
}

/** An experiment's run: from the ones kept, or worked out in the worker. */
export function runCustom(source: string): Promise<CustomRun> {
  const hit = done.get(source);
  if (hit) return Promise.resolve(hit);
  const inFlight = waiting.get(source);
  if (inFlight) return inFlight;
  // One at a time: the worker is single-threaded anyway, and a stopped one takes the rest with it.
  const p = chain.then(() => runInWorker(source));
  chain = p.catch(() => {});
  waiting.set(source, p);
  void p.then((run) => {
    waiting.delete(source);
    done.set(source, run);
    if (done.size > KEEP) done.delete(done.keys().next().value!);
    for (const l of listeners) l();
  });
  return p;
}

/** The run if it's ready; if not, starts it and returns null (listen with onCustomRun to hear when). */
export function peekCustom(source: string): CustomRun | null {
  const hit = done.get(source);
  if (hit) return hit;
  void runCustom(source);
  return null;
}

/** Called whenever a run finishes (the board redraws). */
export function onCustomRun(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
