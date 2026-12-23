import type { WritingLine } from "@/lib/canvas/replay";
import type { GraphElement } from "@/lib/canvas/schema";
import type { StencilKind } from "@/lib/canvas/stencils";
import type { ReadBlock } from "@/lib/canvas/page";
import type { AnyGuide, GuideKind, GuidePart } from "./guides";
import type { Point, Rect } from "@/lib/canvas/geometry";
import type { CanvasElement, CodeLang, LabSim, MathElement, TextElement, LineElement } from "@/lib/canvas/schema";
import type { FigurePart } from "@/lib/math/figures";
import type { Camera } from "./camera";
import type { DraftSession } from "./drafts";
import type { Spot } from "@/lib/collab/peers";
import type { LecturePlan, Segment } from "@/lib/lecture/layout";

/** Part of the canvas captured for a flashcard. */
export type FlashcardCapture = {
  blob: Blob;
  width: number;
  height: number;
  /** Text and equation sources in the selection, to prefill the card. */
  text: string;
};

/** Part of the canvas to ask the AI chat about. */
export type ChatCapture = {
  /** A WebP (or PNG) data URL. */
  dataUrl: string;
  width: number;
  height: number;
  /** Text and equation sources in the selection. */
  text: string;
};

/** Strokes traced from part of a picture (src/lib/canvas/trace.ts), in the traced pixels. */
export type TracedPicture = {
  strokes: { points: number[]; size: number }[];
  /** The traced pixels' size. */
  width: number;
  height: number;
  /** How big that part of the picture is, in the picture's own pixels (sets the size on the board). */
  naturalWidth: number;
  naturalHeight: number;
};

/** A lecture's recording, to keep with its board (Lecture to board). */
export type LectureRecording = { blob: Blob; duration: number; kind: "voice" | "video" };

export type BoardHandle = {
  /** Read a simulation's sketch again now. */
  rereadSim: (id: string) => void;
  /** Lay out a lecture's plan (with its recording, if it can be kept) in the view; how many frames went on. */
  insertLecture: (
    plan: LecturePlan,
    recording: LectureRecording | null,
    transcript?: readonly Segment[],
  ) => Promise<{ frames: number; kept: boolean; mediaId: string | null } | null>;
  /**
   * Flashcards onto the board as one change: at `at` (world units), or in
   * the middle of the view left of `coveredRight` pixels. `edit` opens the
   * first card's editor. Returns the new ids.
   */
  insertFlashcards: (
    cards: readonly { front: string; back: string }[],
    opts?: { at?: Point; coveredRight?: number; edit?: boolean },
  ) => string[];
  /** A picture of a frame and the words in it (summaries and tests), or null if there's no such frame. */
  captureFrame: (id: string) => ChatCapture | null;
  /** Put images, GIFs and videos on the board. */
  insertFiles: (files: File[]) => void;
  /** Put traced strokes in the middle of the view, in the pen colour, selected. Returns how many. */
  insertTraced: (picture: TracedPicture) => number;
  startMathCheck: () => void;
  /**
   * Place a figure from the math or chemistry tools in the middle of the view
   * (left of `coveredRight` pixels taken by a side panel), selected. Returns the new ids.
   */
  insertFigure: (parts: FigurePart[], coveredRight?: number) => string[];
  /** Typeset and place an equation in the middle of the view. */
  insertMath: (value: Pick<MathElement, "syntax" | "source">) => Promise<void>;
  /** Bring a frame into view and select it, in the part of the board not covered on the right. */
  goToFrame: (id: string, coveredRight?: number) => void;
  /** The world point in the middle of the view, and the zoom. */
  viewPoint: () => { x: number; y: number; z: number };
  /** Centre the view on a world point at zoom `z`. */
  lookAt: (at: { x: number; y: number; z: number }) => void;
  /** Bring a spot (a search result) into view and make it pulse for a moment. */
  showSpot: (rect: Rect) => void;
  /**
   * A mind map of this Orbit code: beside a frame (made from it by the AI),
   * or in the middle of the view. Selected. Returns its id.
   */
  insertMindmap: (source: string, opts?: { beside?: string }) => string | null;
  /** A new code block in view, selected; its id. */
  insertCode: (lang: CodeLang, source: string) => string | null;
  /** A new physics lab in view, selected; its id. */
  /** A new lab: custom (Lua) unless a built-in experiment is named. */
  insertLab: (sim?: LabSim) => string | null;
  /** A PDF as locked pages to write on, each in its own frame; resolves with how many pages went on. */
  insertPdf: (file: File, at?: Point) => Promise<number>;
  /** Choose a PDF to write on (opens the file picker). */
  pickPdf: () => void;
  /** A typed-up page (Photo to board) in a column in the view; diagrams are counted, not typed. */
  insertTypedPage: (blocks: readonly ReadBlock[]) => Promise<{ added: number; diagrams: number }>;
  /** A voice note's recording, with its player at `at` (the play button's middle). */
  insertVoice: (recording: Blob, info: { at: Point; duration: number; recordedAt: number }) => Promise<string | null>;
  /** A science stencil, in the middle of the view (or at a point). */
  insertStencil: (kind: StencilKind, at?: Point) => string | null;
  /** A new frame around what's selected (or the view), in the frame tool's shape. Returns its id. */
  frameSelection: () => string | null;
};

export type Handle = "nw" | "ne" | "sw" | "se";

/** What a click (press and release without dragging) does. */
export type ClickAction =
  | { kind: "add-card"; boardId: string; columnId: string }
  | { kind: "media"; id: string }
  /** A cued heading's play chip: play its recording from that moment. */
  | { kind: "cue"; id: string };

/** Where a dragged to-do card would land. */
export type CardTarget = { boardId: string; columnId: string; index: number };

/** What the pointer is doing on the board right now. */
export type Interaction =
  | { kind: "none" }
  | { kind: "pan"; sx: number; sy: number; cam0: Camera }
  | { kind: "pinch"; dist0: number; mid0: Point; cam0: Camera }
  /** Moving or turning a guide, or setting the compass's radius (src/components/editor/board/guides.ts). */
  | { kind: "guide"; which: GuideKind; part: GuidePart; start: Point; g0: AnyGuide }
  /** Two fingers on a guide: it moves and turns with them. */
  | { kind: "guide2"; which: GuideKind; a0: Point; b0: Point; g0: AnyGuide }
  | { kind: "draw"; session: DraftSession }
  | { kind: "erase" }
  | { kind: "move"; start: Point; originals: CanvasElement[]; moved: boolean; click: ClickAction | null }
  | {
      kind: "card";
      boardId: string;
      cardId: string;
      start: Point;
      /** Pointer position relative to the card's top-left corner. */
      grab: Point;
      at: Point;
      active: boolean;
      target: CardTarget | null;
    }
  | { kind: "resize"; handle: Handle; box0: Rect; originals: CanvasElement[]; keepAspect: boolean }
  /** Dragging one end of a line: dropped on a shape, it attaches (src/lib/canvas/connectors.ts). */
  | { kind: "lineEnd"; line: LineElement; end: "start" | "end"; target: string | null }
  | { kind: "marquee"; start: Point; current: Point; base: string[] }
  | { kind: "lasso"; points: Point[]; checkAfter: boolean }
  /** Placing a spotlight (dragging out its size) or moving one. */
  | { kind: "spot"; mode: "new" | "move"; start: Point; s0: Spot }
  /** Exploring a graph: dragging moves its window. */
  | { kind: "graphPan"; id: string; start: Point; g0: GraphElement };

export type TextEdit = {
  id: string;
  existing: TextElement | null;
  x: number;
  y: number;
  text: string;
};

export type MathRequest = {
  region: Rect;
  polygon: Point[] | null;
  token: number;
  /** The lines of writing checked, numbered in the picture (1 is the first). */
  lines: WritingLine[];
  /** What was checked: the elements inside the region. */
  ids: string[];
};

/** Replay how something was written: some elements (or all of them), and the line with a mistake to jump to. */
export type ReplayRequest = { ids: string[] | null; mistake?: WritingLine | null };

export type EquationEdit = { at: Point; existing: MathElement | null };
