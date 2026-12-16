/*
 * Writing with a pen on a tablet (an Apple Pencil on an iPad, a stylus on
 * Android or a Surface): the pen draws, fingers move the board, and a palm
 * resting on the screen does nothing.
 *
 *  - "auto" (the default) turns pen-only on the first time a pen is used on
 *    this device, and remembers that it has one;
 *  - "on" always; "off" never (fingers draw, as on a phone).
 *
 * With pen-only on, a finger pans with the drawing tools (taps still select
 * with the select tool, and two fingers still pinch). Whatever the mode:
 * touches are ignored while the pen is down and just after it lifts, a big
 * contact (a palm) is ignored, and a pen coming down ends anything a resting
 * palm had started. A pointer that's ignored stays ignored until it lifts.
 */

export type PenMode = "auto" | "on" | "off";

const MODE_KEY = "canvas-pen-mode";
const SEEN_KEY = "canvas-pen-seen";
/** After the pen lifts, a touch this soon is the hand settling, not a finger meaning something (ms). */
const SETTLE_MS = 350;
/** A contact wider than this is a palm or the side of a hand, not a fingertip (CSS px). */
const PALM_PX = 44;

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not remembered: still works for this visit.
  }
};

export function readPenMode(): PenMode {
  const m = read(MODE_KEY);
  return m === "on" || m === "off" ? m : "auto";
}
export function savePenMode(mode: PenMode) {
  write(MODE_KEY, mode);
}
/** Whether a pen has been used on this device. */
export const penSeenHere = () => read(SEEN_KEY) === "1";

type PointerLike = {
  pointerId: number;
  pointerType: string;
  width?: number;
  height?: number;
  timeStamp?: number;
};

/** What the board should do with a pointer going down. */
export type PenVerdict = "ignore" | "pan" | "normal";

export class PenInput {
  mode: PenMode;
  penSeen: boolean;
  private readonly pens = new Set<number>();
  private readonly touches = new Set<number>();
  private readonly ignored = new Set<number>();
  private lastPenUp = -Infinity;
  /** Told when a pen is first seen (to show the pen-only switch). */
  onPenSeen: (() => void) | null = null;

  constructor(mode: PenMode = "auto", penSeen = false) {
    this.mode = mode;
    this.penSeen = penSeen;
  }

  /** Pen-only right now: fingers don't draw. */
  get penOnly() {
    return this.mode === "on" || (this.mode === "auto" && this.penSeen);
  }

  /**
   * A pointer went down. `drawingTool`: the tool would draw or make
   * something (not select). Returns what to do with it, and, for a pen,
   * the touch pointers to drop (a resting palm's).
   */
  down(
    e: PointerLike,
    drawingTool: boolean,
    now = performance.now(),
  ): { verdict: PenVerdict; drop: number[] } {
    if (e.pointerType === "pen") {
      this.pens.add(e.pointerId);
      if (!this.penSeen) {
        this.penSeen = true;
        write(SEEN_KEY, "1");
        this.onPenSeen?.();
      }
      // The pen wins: anything the palm started is dropped.
      const drop = this.mode === "off" ? [] : [...this.touches];
      for (const id of drop) {
        this.ignored.add(id);
        this.touches.delete(id);
      }
      return { verdict: "normal", drop };
    }
    if (e.pointerType !== "touch") return { verdict: "normal", drop: [] };
    const palm = (e.width ?? 0) > PALM_PX || (e.height ?? 0) > PALM_PX;
    const writing = this.pens.size > 0 || now - this.lastPenUp < SETTLE_MS;
    if (this.mode !== "off" && (writing || (this.penOnly && palm))) {
      this.ignored.add(e.pointerId);
      return { verdict: "ignore", drop: [] };
    }
    this.touches.add(e.pointerId);
    return {
      verdict: this.penOnly && drawingTool ? "pan" : "normal",
      drop: [],
    };
  }

  /** Moves and lifts of an ignored pointer are ignored too. */
  isIgnored(pointerId: number) {
    return this.ignored.has(pointerId);
  }

  /** A pointer lifted (or was cancelled). */
  up(e: PointerLike, now = performance.now()) {
    if (this.pens.delete(e.pointerId)) this.lastPenUp = now;
    this.touches.delete(e.pointerId);
    this.ignored.delete(e.pointerId);
  }
}
