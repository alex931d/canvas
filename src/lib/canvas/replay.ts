import { elementBounds, unionRects, type Rect } from "./geometry";
import type { CanvasElement } from "./schema";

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
  steps: ReplayStep[];
  total: number;
  byId: Map<string, number>;
};

const MIN_DRAW = 120;
const MAX_DRAW = 5000;
const APPEAR = 260;
const MIN_GAP = 60;
const MAX_GAP = 900;
const UNTIMED_GAP = 180;

/** Frames aren't written: they're there from the start. */
const isStep = (e: CanvasElement) => e.type !== "frame";

export function buildTimeline(elements: readonly CanvasElement[]): Timeline {
  const steps: ReplayStep[] = [];
  const byId = new Map<string, number>();
  let t = 0;
  let prev: CanvasElement | null = null;
  for (const e of elements) {
    if (!isStep(e)) continue;
    const timed = (
      x: CanvasElement | null,
    ): x is CanvasElement & { ts: number; dur?: number } =>
      !!x && x.type === "stroke" && typeof x.ts === "number";
    // The pause before it: the real one, shortened, when both were timed.
    if (steps.length) {
      const gap =
        timed(e) && timed(prev)
          ? e.ts - (prev.ts + (prev.dur ?? 0))
          : UNTIMED_GAP;
      t += Math.min(MAX_GAP, Math.max(MIN_GAP, gap));
    }
    const draws = e.type === "stroke" || e.type === "eraser";
    const length = draws
      ? Math.min(
          MAX_DRAW,
          Math.max(
            MIN_DRAW,
            timed(e) && e.dur ? e.dur : (e.points.length / 2) * 8,
          ),
        )
      : APPEAR;
    byId.set(e.id, steps.length);
    steps.push({ id: e.id, start: t, end: t + length, draws });
    t += length;
    prev = e;
  }
  return { steps, total: t, byId };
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
