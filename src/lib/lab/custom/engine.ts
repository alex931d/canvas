import { type CustomRun, emptyRun } from "./types";

/*
 * The lab engine: runs custom experiments in a Web Worker (./worker.ts),
 * one at a time, and keeps their runs. One for the app (a singleton): the
 * editor, the board and anything else asking for a run share the worker
 * and the runs, since the same code always gives the same run. A run that
 * takes too long is stopped, and the worker started again.
 */
export class LabEngine {
  static readonly shared = new LabEngine();

  /** How long a run may take before it's stopped (an endless loop in the code). */
  static readonly LIMIT_MS = 8_000;
  /** How many runs are kept. */
  static readonly KEEP = 24;

  private readonly done = new Map<string, CustomRun>();
  private readonly waiting = new Map<string, Promise<CustomRun>>();
  private readonly listeners = new Set<() => void>();
  private worker: Worker | null = null;
  private nextId = 1;
  private chain: Promise<unknown> = Promise.resolve();

  private constructor() {}

  /** Whether runs can be worked out here (not on the server). */
  get available() {
    return typeof Worker !== "undefined";
  }

  /** An experiment's run: from the ones kept, or worked out in the worker. */
  run(source: string): Promise<CustomRun> {
    const hit = this.done.get(source);
    if (hit) return Promise.resolve(hit);
    const inFlight = this.waiting.get(source);
    if (inFlight) return inFlight;
    // One at a time: the worker is single-threaded anyway, and a stopped one takes the rest with it.
    const p = this.chain.then(() => this.runInWorker(source));
    this.chain = p.catch(() => {});
    this.waiting.set(source, p);
    void p.then((run) => {
      this.waiting.delete(source);
      this.done.set(source, run);
      if (this.done.size > LabEngine.KEEP)
        this.done.delete(this.done.keys().next().value!);
      for (const l of this.listeners) l();
    });
    return p;
  }

  /** The run if it's ready; if not, starts it and returns null (listen with onRun to hear when). */
  peek(source: string): CustomRun | null {
    const hit = this.done.get(source);
    if (hit) return hit;
    if (this.available) void this.run(source);
    return null;
  }

  /** Called whenever a run finishes (the board redraws). Returns a function that stops it. */
  onRun(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  private getWorker() {
    this.worker ??= new Worker(new URL("./worker.ts", import.meta.url), {
      type: "module",
    });
    return this.worker;
  }

  private stopWorker(w: Worker) {
    w.terminate();
    if (this.worker === w) this.worker = null;
  }

  private runInWorker(source: string): Promise<CustomRun> {
    return new Promise((resolve) => {
      const w = this.getWorker();
      const id = this.nextId++;
      const timer = setTimeout(() => {
        this.stopWorker(w);
        resolve(
          emptyRun({
            message: `This experiment took more than ${LabEngine.LIMIT_MS / 1000} seconds to work out. Is there a loop that never ends?`,
            line: null,
            t: null,
          }),
        );
      }, LabEngine.LIMIT_MS);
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
          this.stopWorker(w);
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
}
