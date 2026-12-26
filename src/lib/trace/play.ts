import { runTrace, type Trace } from "./interp";

/*
 * Where each code run on the board is up to: its step, and whether it's
 * playing by itself. Kept here (not on the element) so stepping through
 * doesn't fill the undo history or the other people's boards; the board
 * and the panel both follow it. Runs are worked out once per program and
 * inputs, and kept for the next paint.
 */

type Source = { source: string; inputs?: string };
type State = { step: number; playing: boolean };

const SPEEDS = { slow: 1200, normal: 650, fast: 250 } as const;
export type Speed = keyof typeof SPEEDS;

const cache = new Map<string, Trace>();
const states = new Map<string, State>();
const timers = new Map<string, ReturnType<typeof setInterval>>();
const listeners = new Set<() => void>();
let version = 0;
let speed: Speed = "normal";

const keyOf = (el: Source) => `${el.inputs ?? ""}\u0000${el.source}`;
const inputLines = (s?: string) => (s ? s.replace(/\r/g, "").split("\n") : []);

/** The run of a program with its inputs (worked out once, then kept). */
export function traceOf(el: Source): Trace {
  const key = keyOf(el);
  let t = cache.get(key);
  if (!t) {
    t = runTrace(el.source, { inputs: inputLines(el.inputs) });
    cache.set(key, t);
    if (cache.size > 24) cache.delete(cache.keys().next().value!);
  }
  return t;
}

function notify() {
  version++;
  for (const l of listeners) l();
}

/** Calls `fn` whenever a step or play state changes; returns the unsubscribe. */
export function onTraceChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
/** For useSyncExternalStore: changes whenever anything here does. */
export const traceVersion = () => version;

/** The step a run is showing, kept within its steps. */
export function stepOf(id: string, trace: Trace): number {
  const s = states.get(id)?.step ?? 0;
  return Math.max(0, Math.min(s, trace.steps.length - 1));
}

export function setStep(id: string, step: number) {
  const st = states.get(id) ?? { step: 0, playing: false };
  if (st.step === step) return;
  states.set(id, { ...st, step: Math.max(0, step) });
  notify();
}

export const isPlayingTrace = (id: string) => !!states.get(id)?.playing;
export const anyTracePlaying = () => [...states.values()].some((s) => s.playing);
export const traceSpeed = () => speed;

/** Step forward by itself, from where it is (or from the start, when it's at the end). */
export function playTrace(id: string, el: Source) {
  const trace = traceOf(el);
  const last = trace.steps.length - 1;
  let step = stepOf(id, trace);
  if (step >= last) step = 0;
  states.set(id, { step, playing: true });
  clearInterval(timers.get(id));
  timers.set(
    id,
    setInterval(() => {
      const st = states.get(id);
      if (!st?.playing) return stopTrace(id);
      const next = Math.min(st.step + 1, traceOf(el).steps.length - 1);
      states.set(id, { step: next, playing: next < traceOf(el).steps.length - 1 });
      if (next >= traceOf(el).steps.length - 1) clearInterval(timers.get(id));
      notify();
    }, SPEEDS[speed]),
  );
  notify();
}

export function stopTrace(id: string) {
  clearInterval(timers.get(id));
  timers.delete(id);
  const st = states.get(id);
  if (st?.playing) {
    states.set(id, { ...st, playing: false });
    notify();
  }
}

export function setTraceSpeed(s: Speed) {
  speed = s;
  notify();
}

/** Forget a run's place (its program changed: back to the start). */
export function resetTrace(id: string) {
  stopTrace(id);
  states.delete(id);
  notify();
}
