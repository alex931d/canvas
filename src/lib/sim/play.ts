/*
 * Which simulations are playing their motion on the board (a projectile
 * flying, a pendulum swinging), and which are being read again after the
 * sketch changed. Local to this tab: the board keeps painting while any
 * plays, and the drawing (draw.ts) asks how long each has been going.
 */

const plays = new Map<string, number>();
const listeners = new Set<() => void>();
/** Simulations being read again by the AI (their badge says so). */
const rereading = new Set<string>();
/** Motion stops by itself after this long. */
const LONGEST = 30_000;

const notify = () => listeners.forEach((fn) => fn());

export function playSim(id: string) {
  plays.set(id, performance.now());
  notify();
}

export function stopSim(id: string) {
  if (plays.delete(id)) notify();
}

export function isPlaying(id: string): boolean {
  const start = plays.get(id);
  if (start === undefined) return false;
  if (performance.now() - start > LONGEST) {
    plays.delete(id);
    return false;
  }
  return true;
}

/** Seconds since it started playing, or null. */
export function simClock(id: string): number | null {
  return isPlaying(id) ? (performance.now() - plays.get(id)!) / 1000 : null;
}

export function anyPlaying(): boolean {
  for (const id of [...plays.keys()]) if (isPlaying(id)) return true;
  return false;
}

export function setRereading(id: string, on: boolean) {
  if (on) rereading.add(id);
  else rereading.delete(id);
  notify();
}

export function isRereading(id: string) {
  return rereading.has(id);
}

/** Called when anything here changes. */
export function onSimPlay(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
