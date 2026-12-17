import { elementBounds, unionRects, type Rect } from "./geometry";
import type { CanvasElement, VoiceElement } from "./schema";

/*
 * Replaying how a board (or part of it) was written: every pen stroke drawn
 * again in order, at the speed it was drawn (long pauses shortened), and
 * everything else appearing in turn. Strokes made before strokes kept their
 * timing still replay, in the order they were made, at an even pace.
 *
 * Also the handwritten lines of a selection, top to bottom, so Check math
 * can say which line the first mistake is on, and the replay can jump there.
 */

export type ReplayStep = {
  id: string;
  /** When it starts and is finished, in replay ms. */
  start: number;
  end: number;
  /** Drawn bit by bit (strokes, erasers), or appearing whole. */
  draws: boolean;
};

export type Timeline = {
  /** In the order they start. */
  steps: ReplayStep[];
  total: number;
  byId: Map<string, number>;
  /** Voice notes to play, and when (replay ms): the writing done while each was recorded plays at its real pace with it. */
  audio: ReplayAudio[];
};

export type ReplayAudio = { id: string; assetId: string; start: number; duration: number };

const MIN_DRAW = 120;
const MAX_DRAW = 5000;
const APPEAR = 260;
const MIN_GAP = 60;
const MAX_GAP = 900;
const UNTIMED_GAP = 180;

/** Frames aren't written: they're there from the start. */
const isStep = (e: CanvasElement) => e.type !== "frame";

type Timed = CanvasElement & { type: "stroke"; ts: number; dur?: number };
const timed = (x: CanvasElement | null): x is Timed => !!x && x.type === "stroke" && typeof x.ts === "number";

/** A voice note's recording, in real time (ms since 1970). */
type Window = { el: VoiceElement; from: number; to: number; at: number | null };

export function buildTimeline(elements: readonly CanvasElement[]): Timeline {
  const steps: ReplayStep[] = [];
  const audio: ReplayAudio[] = [];
  let t = 0;
  let prev: CanvasElement | null = null;

  // Voice notes that know when they were recorded, and which strokes were drawn meanwhile.
  const windows: Window[] = [];
  for (const e of elements) {
    if (e.type === "voice" && e.recordedAt && e.duration > 0) {
      windows.push({ el: e, from: e.recordedAt, to: e.recordedAt + e.duration * 1000, at: null });
    }
  }
  const windowOf = (e: CanvasElement): Window | null => {
    if (e.type === "voice") return windows.find((w) => w.el.id === e.id) ?? null;
    if (!timed(e)) return null;
    return windows.find((w) => e.ts >= w.from && e.ts < w.to) ?? null;
  };
  /** Starts a voice note's stretch at `t` (after the usual pause). */
  const open = (w: Window) => {
    if (steps.length) t += prev && timed(prev) ? Math.min(MAX_GAP, Math.max(MIN_GAP, w.from - (prev.ts + (prev.dur ?? 0)))) : UNTIMED_GAP;
    w.at = t;
    audio.push({ id: w.el.id, assetId: w.el.assetId, start: t, duration: w.el.duration * 1000 });
  };

  for (const e of elements) {
    if (!isStep(e)) continue;
    const w = windowOf(e);
    if (w) {
      if (w.at === null) open(w);
      const at = w.at!;
      // In a voice note's stretch, everything keeps its real time.
      const start = e.type === "voice" ? at : at + Math.max(0, (e as Timed).ts - w.from);
      const length = e.type === "voice" ? APPEAR : Math.min(MAX_DRAW * 4, Math.max(MIN_DRAW, (e as Timed).dur ?? 0));
      steps.push({ id: e.id, start, end: start + length, draws: e.type === "stroke" });
      t = Math.max(t, start + length);
      prev = e;
      continue;
    }
    // Anything after a voice note's stretch waits for the voice to finish.
    for (const v of windows) if (v.at !== null) t = Math.max(t, v.at + (v.to - v.from));
    // The pause before it: the real one, shortened, when both were timed.
    if (steps.length) {
      const gap = timed(e) && timed(prev) ? e.ts - (prev.ts + (prev.dur ?? 0)) : UNTIMED_GAP;
      t += Math.min(MAX_GAP, Math.max(MIN_GAP, gap));
    }
    const draws = e.type === "stroke" || e.type === "eraser";
    const length = draws ? Math.min(MAX_DRAW, Math.max(MIN_DRAW, timed(e) && e.dur ? e.dur : (e.points.length / 2) * 8)) : APPEAR;
    steps.push({ id: e.id, start: t, end: t + length, draws });
    t += length;
    prev = e;
  }
  for (const v of windows) if (v.at !== null) t = Math.max(t, v.at + (v.to - v.from));

  // In start order (a voice note starts before the writing done while it was recorded).
  steps.sort((a, b) => a.start - b.start);
  const byId = new Map(steps.map((s, i) => [s.id, i] as const));
  return { steps, total: t, byId, audio };
}

/** The voice notes sounding at replay time `t`, and how far into each (ms). */
export function audioAt(timeline: Timeline, t: number): { id: string; assetId: string; offset: number }[] {
  return timeline.audio.filter((a) => t >= a.start && t < a.start + a.duration).map((a) => ({ id: a.id, assetId: a.assetId, offset: t - a.start }));
}

/** A stroke or eraser drawn up to `f` (0–1) of its points. */
function partial(e: CanvasElement, f: number): CanvasElement | null {
  if (e.type !== "stroke" && e.type !== "eraser") return f >= 1 ? e : null;
  const n = e.points.length / 2;
  const keep = Math.max(1, Math.ceil(n * f));
  if (keep >= n) return e;
  const points = e.points.slice(0, keep * 2);
  if (points.length < 2) return null;
  if (e.type === "stroke")
    return {
      ...e,
      points,
      ...(e.pressures ? { pressures: e.pressures.slice(0, keep) } : {}),
    };
  return { ...e, points };
}

/** What's on the board at replay time `t`: in the board's own order, the one being written cut where it's got to. */
export function sceneAt(
  elements: readonly CanvasElement[],
  timeline: Timeline,
  t: number,
): CanvasElement[] {
  const out: CanvasElement[] = [];
  for (const e of elements) {
    const i = timeline.byId.get(e.id);
    if (i === undefined) {
      out.push(e);
      continue;
    }
    const s = timeline.steps[i];
    if (t >= s.end) out.push(e);
    else if (t > s.start && s.draws) {
      const p = partial(e, (t - s.start) / (s.end - s.start));
      if (p) out.push(p);
    }
  }
  return out;
}

/** The step being written at `t` (or the last one finished), -1 before the first. */
export function stepAt(timeline: Timeline, t: number): number {
  let lo = 0;
  let hi = timeline.steps.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (timeline.steps[mid].start <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

export type WritingLine = { ids: string[]; box: Rect };

/** What counts as writing: strokes, typed text and equations. */
const writes = (e: CanvasElement) =>
  e.type === "stroke" || e.type === "text" || e.type === "math";

/**
 * The lines of writing, top to bottom: things whose heights overlap enough
 * belong to one line (an x under a fraction bar stays with its line, the
 * next line down doesn't).
 */
export function writingLines(
  elements: readonly CanvasElement[],
): WritingLine[] {
  const items = elements
    .filter(writes)
    .map((e) => ({ id: e.id, box: elementBounds(e) }))
    .sort((a, b) => a.box.y + a.box.h / 2 - (b.box.y + b.box.h / 2));
  const lines: { ids: string[]; top: number; bottom: number }[] = [];
  for (const it of items) {
    const top = it.box.y;
    const bottom = it.box.y + it.box.h;
    const line = lines.find((l) => {
      const overlap = Math.min(bottom, l.bottom) - Math.max(top, l.top);
      return overlap > 0.4 * Math.min(bottom - top || 1, l.bottom - l.top || 1);
    });
    if (line) {
      line.ids.push(it.id);
      line.top = Math.min(line.top, top);
      line.bottom = Math.max(line.bottom, bottom);
    } else lines.push({ ids: [it.id], top, bottom });
  }
  const byId = new Map(items.map((i) => [i.id, i.box]));
  return lines
    .sort((a, b) => a.top - b.top)
    .map((l) => ({
      ids: l.ids,
      box: unionRects(l.ids.map((id) => byId.get(id)!))!,
    }));
}

/** The first moment of a line in the replay: where its first stroke starts. */
export function lineStart(
  timeline: Timeline,
  line: WritingLine,
): number | null {
  const starts = line.ids
    .map((id) => timeline.byId.get(id))
    .filter((i): i is number => i !== undefined)
    .map((i) => timeline.steps[i].start);
  return starts.length ? Math.min(...starts) : null;
}
