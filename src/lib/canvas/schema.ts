import { z } from "zod";
import { simModelSchema } from "@/lib/sim/model";
import { BOARD_PAPERS, FRAME_PAPERS } from "./paper";
import { SHAPE_KINDS } from "./shapes";
import { STENCIL_KINDS } from "./stencils";

/**
 * Shape of a drawing as stored in the `drawings.data` JSONB column.
 *
 * Version 2 is an infinite canvas: coordinates are "world units" with no
 * fixed board size, and the view (pan/zoom) is per device, not saved here.
 * Everything is vector data except images, which reference an uploaded asset
 * by id (bytes live in the `assets` table and in the browser's IndexedDB).
 *
 * Version 1 drawings (fixed 1600×1000 board) are upgraded on read by
 * `normalizeDrawing`; their coordinates carry over unchanged.
 *
 * Imported by both client (types) and server (validation): no server-only imports.
 */

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Expected a #rrggbb color");
const coord = z.number().finite().min(-1e7).max(1e7);
const size = z.number().min(0.5).max(400);
const id = z.string().min(1).max(64);
/**
 * Which layer an element is on: none is the sketch layer, everyone's;
 * "answers" can be hidden from viewers (worksheets); "notes" are a
 * teacher's, seen only by the owner and editors (src/lib/canvas/layers.ts).
 */
export const LAYERS = ["answers", "notes"] as const;
const layer = z.enum(LAYERS).optional();

/** rough.js options for the hand-drawn look. */
export const sketchSchema = z.object({
  seed: z.number().int().min(1).max(2 ** 31 - 1),
  roughness: z.number().min(0).max(4),
  fillStyle: z.enum(["solid", "hachure", "cross-hatch", "zigzag", "dots"]),
});

/**
 * Pen brushes:
 *  - ink:         perfect-freehand outline, width follows pen pressure
 *  - marker:      even-width smooth line (also how v1 strokes render)
 *  - highlighter: wide, translucent, multiplies over what's below
 */
export const brushSchema = z.enum(["ink", "marker", "highlighter"]);

export const strokeElementSchema = z.object({
  id,
  layer,
  type: z.literal("stroke"),
  color,
  size,
  brush: brushSchema.optional(),
  /** Flat list of points: [x0, y0, x1, y1, ...] */
  points: z.array(coord).min(2).max(40_000),
  /** Pen pressure per point (0–1), when the device reports it. */
  pressures: z.array(z.number().min(0).max(1)).max(20_000).optional(),
  /** When the stroke was started (ms since 1970) and how long it took (ms): for replaying how it was written. */
  ts: z.number().min(0).max(1e14).optional(),
  dur: z.number().min(0).max(3_600_000).optional(),
  /**
   * A paint fill (src/lib/canvas/fill.ts): the points are closed outlines,
   * filled in this colour, not a line drawn along them.
   */
  fill: color.optional(),
  /** For a fill: where each outline after the first starts (holes, or more pieces), as point indexes. */
  rings: z.array(z.number().int().min(1).max(20_000)).max(400).optional(),
});

/** Pixel eraser: punches holes in everything drawn before it. */
export const eraserElementSchema = z.object({
  id,
  layer,
  type: z.literal("eraser"),
  size,
  points: z.array(coord).min(2).max(40_000),
});

export const lineElementSchema = z.object({
  id,
  layer,
  type: z.literal("line"),
  color,
  size,
  x1: coord,
  y1: coord,
  x2: coord,
  y2: coord,
  arrow: z.boolean().optional(),
  sketch: sketchSchema.optional(),
  /** What each end is attached to, if anything (src/lib/canvas/connectors.ts): it follows that element. */
  start: z.object({ id }).optional(),
  end: z.object({ id }).optional(),
});

export const rectElementSchema = z.object({
  id,
  layer,
  type: z.literal("rect"),
  color,
  size,
  fill: color.nullable(),
  x: coord,
  y: coord,
  w: coord,
  h: coord,
  sketch: sketchSchema.optional(),
  /** Another shape in the same box (a rectangle without one), or a science stencil (src/lib/canvas/stencils.ts). */
  shape: z.enum([...SHAPE_KINDS, ...STENCIL_KINDS]).optional(),
});

export const ellipseElementSchema = rectElementSchema.omit({ shape: true }).extend({
  type: z.literal("ellipse"),
});

export const fontSchema = z.enum(["sans", "hand", "mono"]);

export const textElementSchema = z.object({
  id,
  layer,
  type: z.literal("text"),
  color,
  x: coord,
  y: coord,
  text: z.string().min(1).max(10_000),
  fontSize: z.number().min(4).max(800),
  font: fontSchema,
  /**
   * A moment in a recording on the board (Lecture to board): a play chip
   * beside the text plays that recording from `t` seconds.
   */
  cue: z.object({ media: id, t: z.number().min(0).max(4 * 3600) }).optional(),
});

export const imageElementSchema = z.object({
  id,
  layer,
  type: z.literal("image"),
  assetId: z.uuid(),
  x: coord,
  y: coord,
  w: z.number().positive().max(1e6),
  h: z.number().positive().max(1e6),
  /**
   * Locked in place (a PDF's page): clicks, selecting and erasing pass
   * through it to what's drawn on it. It still moves with its frame.
   */
  locked: z.boolean().optional(),
});

/**
 * A typeset equation. `syntax` "tex" is LaTeX; "chem" is mhchem notation
 * (rendered as \ce{source}: "2H2 + O2 -> 2H2O"). `size` is the font size in
 * world units; w and h are the typeset size at that font size, so bounds
 * never depend on whether the typesetter has loaded yet.
 */
export const mathElementSchema = z.object({
  id,
  layer,
  type: z.literal("math"),
  /** LaTeX, a chemical equation (mhchem), or maths typed plainly (x^2/3, sqrt(x): src/lib/math/plain.ts). */
  syntax: z.enum(["tex", "chem", "plain"]),
  source: z.string().trim().min(1).max(2000),
  color,
  x: coord,
  y: coord,
  size: z.number().min(4).max(800),
  w: z.number().positive().max(1e6),
  h: z.number().positive().max(1e6),
});

const range = z.number().finite().min(-1e6).max(1e6);

/** What a graph line plots. Older graphs have no kind: they're all "y". */
export const GRAPH_KINDS = ["y", "param", "polar", "xy", "slope", "vector", "surface"] as const;
export type GraphKind = (typeof GRAPH_KINDS)[number];

export const graphFunctionSchema = z.object({
  /**
   * As typed (see src/lib/math/expr.ts), by kind:
   *   y       y = f(x)                      "x^2 - 1", "sin(2x)"
   *   param   x = expr(t), y = expr2(t)     "cos t", "sin t"
   *   polar   r = f(θ)                      "1 + cos θ"
   *   xy      an equation in x and y ("x^2 + y^2 = 25"), or f(x, y) drawn as contour lines
   *   slope   dy/dx = f(x, y): a slope field, with solutions through `seeds`
   *   vector  F(x, y) = (expr, expr2): a vector field
   * Slider constants (`params`) can be used in any of them.
   */
  expr: z.string().trim().min(1).max(200),
  expr2: z.string().trim().max(200).optional(),
  kind: z.enum(GRAPH_KINDS).optional(),
  color,
  /** param and polar: the range of t or θ. */
  tMin: range.optional(),
  tMax: range.optional(),
  /** y: a tangent line (and its slope) at this x. */
  tangent: range.nullable().optional(),
  /** y: draw f′(x) too, dashed. */
  derivative: z.boolean().optional(),
  /** y: the area under the curve from a to b, exactly or as a Riemann sum of n pieces. */
  area: z
    .object({
      a: range,
      b: range,
      rule: z.enum(["exact", "left", "right", "mid", "trap"]),
      n: z.number().int().min(1).max(200),
    })
    .nullable()
    .optional(),
  /** slope: starting points of solution curves. */
  seeds: z.array(z.object({ x: range, y: range })).max(8).optional(),
});

/** A slider constant usable in a graph's expressions ("a", "k"…). */
export const graphParamSchema = z.object({
  name: z.enum(["a", "b", "c", "d", "h", "k", "m", "n", "p", "q", "s", "u", "v", "w"]),
  value: range,
  min: range,
  max: range,
});

/** A plot of up to six functions of x on a grid. */
export const graphPointSchema = z.object({
  x: z.number().min(-1e6).max(1e6),
  y: z.number().min(-1e6).max(1e6),
  label: z.string().max(12).optional(),
  color,
  open: z.boolean().optional(),
});
export const graphIntervalSchema = z.object({
  a: z.number().min(-1e6).max(1e6).nullable(),
  b: z.number().min(-1e6).max(1e6).nullable(),
  aOpen: z.boolean(),
  bOpen: z.boolean(),
  color,
});

export const graphElementSchema = z.object({
  id,
  layer,
  type: z.literal("graph"),
  x: coord,
  y: coord,
  w: z.number().min(40).max(1e5),
  h: z.number().min(40).max(1e5),
  fns: z.array(graphFunctionSchema).max(6),
  /** Slider constants for the expressions. */
  params: z.array(graphParamSchema).max(5).optional(),
  xMin: range,
  xMax: range,
  yMin: range,
  yMax: range,
  grid: z.boolean(),
  /** For surfaces: how the 3D view is turned (degrees round the z axis) and tilted (degrees above the floor). */
  view: z.object({ yaw: z.number().min(-720).max(720), pitch: z.number().min(0).max(90) }).optional(),
  /** A coordinate plane (the default), or a number line (x only). */
  mode: z.enum(["plane", "numberline"]).optional(),
  /** Plotted points: labelled dots (hollow when `open`, for a number line's excluded ends). */
  points: z.array(graphPointSchema).max(40).optional(),
  /** Join the points in order: a path, or a closed polygon. */
  join: z.enum(["path", "polygon"]).optional(),
  /** Number lines: shaded intervals; a null end runs off that way. */
  intervals: z.array(graphIntervalSchema).max(6).optional(),
});

/** An animated GIF, kept byte-for-byte as uploaded so it keeps animating. */
export const gifElementSchema = imageElementSchema.extend({
  type: z.literal("gif"),
});

/** A video file (MP4, WebM or QuickTime). Playback is per viewer, not shared. */
/** What was said in a recording, with times (Lecture to board's transcript panel). */
export const transcriptSchema = z
  .array(z.object({ start: z.number().min(0).max(4 * 3600), end: z.number().min(0).max(4 * 3600), text: z.string().max(2000) }))
  .max(8000);

export const videoElementSchema = imageElementSchema.extend({
  type: z.literal("video"),
  transcript: transcriptSchema.optional(),
});

/** The longest voice note, in seconds. */
export const MAX_VOICE_SECONDS = 10 * 60;
/** The longest lecture recording (Lecture to board). */
export const MAX_LECTURE_SECONDS = 3 * 3600;

/**
 * A voice note pinned to the board: a recording (its asset), drawn as a
 * small player. `recordedAt` is when recording started (ms since 1970):
 * strokes drawn while it was recording carry times in the same window, so
 * the replay plays them in step with the voice (src/lib/canvas/replay.ts).
 */
export const voiceElementSchema = imageElementSchema.extend({
  type: z.literal("voice"),
  /** Seconds. */
  /** Voice notes are recorded up to MAX_VOICE_SECONDS; a lecture recording can be longer. */
  duration: z.number().min(0).max(MAX_LECTURE_SECONDS + 5),
  recordedAt: z.number().int().positive().optional(),
  color,
  transcript: transcriptSchema.optional(),
});

export const kanbanCardSchema = z.object({
  id,
  text: z.string().trim().min(1).max(500),
});

export const kanbanColumnSchema = z.object({
  id,
  title: z.string().trim().min(1).max(60),
  color,
  cards: z.array(kanbanCardSchema).max(100),
});

/**
 * A to-do board: columns of cards that are dragged between columns (and
 * between boards). The last column counts as done. `w` is the width in world
 * units and `scale` sizes the text and spacing; the height follows from the
 * cards (see src/lib/canvas/kanban.ts), so it is never stored.
 */
export const kanbanElementSchema = z.object({
  id,
  layer,
  type: z.literal("kanban"),
  x: coord,
  y: coord,
  w: z.number().min(10).max(1e6),
  scale: z.number().min(0.05).max(50),
  title: z.string().trim().min(1).max(120),
  columns: z.array(kanbanColumnSchema).min(1).max(6),
});

/**
 * A part of the canvas marked as a slide: presenting shows each frame in
 * turn, filling the screen (src/components/editor/presenter.tsx). Frames are
 * drawn behind everything else, and moving one moves what's inside it.
 */
export const frameElementSchema = z.object({
  id,
  layer,
  type: z.literal("frame"),
  x: coord,
  y: coord,
  w: z.number().min(1).max(1e6),
  h: z.number().min(1).max(1e6),
  title: z.string().trim().min(1).max(80),
  /** Slide order, lowest first. Reordering gives one frame a number between two others. */
  order: z.number().finite(),
  /** Its own paper, over the board's (src/lib/canvas/paper.ts); none: the board's shows through. */
  paper: z.enum(FRAME_PAPERS).optional(),
});

/**
 * A flashcard lying on the canvas: a question on the front and the answer on
 * the back. Double-clicking flips it (for everyone looking, like a card on a
 * table). Text may hold Markdown and LaTeX between $…$, shown as plain text.
 */
export const flashcardElementSchema = z.object({
  id,
  layer,
  type: z.literal("flashcard"),
  x: coord,
  y: coord,
  w: z.number().min(40).max(1e5),
  h: z.number().min(30).max(1e5),
  front: z.string().max(1000),
  back: z.string().max(1000),
  /** Which side is facing up. */
  side: z.enum(["front", "back"]),
  /** The card's colour. */
  color,
});

/** Most Orbit code a mind map can hold. */
export const MINDMAP_SOURCE_MAX = 20_000;

/**
 * A mind map, written in Orbit (src/lib/mindmap/orbit.ts) and drawn fitted
 * into its box. Double-clicking opens the code and map side by side.
 */
export const CODE_LANG_NAMES = ["python", "javascript", "typescript", "java", "c", "cpp", "csharp", "sql", "html", "css", "text"] as const;
/** A block of code: coloured on the board, edited and run (Python, JavaScript) in its editor; the last run's output underneath. */
export const codeElementSchema = z.object({
  id,
  layer,
  type: z.literal("code"),
  x: coord,
  y: coord,
  w: z.number().min(80).max(1e5),
  h: z.number().min(30).max(1e5),
  lang: z.enum(CODE_LANG_NAMES),
  title: z.string().max(80).optional(),
  source: z.string().max(20_000),
  output: z.string().max(8_000).optional(),
  outputError: z.boolean().optional(),
});

export const THEOREM_KIND_NAMES = ["definition", "theorem", "lemma", "proposition", "corollary", "example", "remark", "proof"] as const;
/** A definition, theorem or proof card: numbered by the drawing, with $math$ in its body. */
export const theoremElementSchema = z.object({
  id,
  layer,
  type: z.literal("theorem"),
  x: coord,
  y: coord,
  w: z.number().min(80).max(1e5),
  h: z.number().min(30).max(1e5),
  kind: z.enum(THEOREM_KIND_NAMES),
  title: z.string().max(120),
  body: z.string().max(4000),
});

export const mindmapElementSchema = z.object({
  id,
  layer,
  type: z.literal("mindmap"),
  x: coord,
  y: coord,
  w: z.number().min(40).max(1e5),
  h: z.number().min(30).max(1e5),
  source: z.string().max(MINDMAP_SOURCE_MAX),
});

/** The physics lab's experiments (src/lib/lab/physics.ts runs them). */
export const LAB_SIMS = ["projectile", "pendulum", "spring", "collision", "orbit"] as const;

/** Most Lua a custom physics experiment can hold. */
export const LAB_SOURCE_MAX = 20_000;

/**
 * A physics lab: a live 3D experiment with its settings, and a graph of one
 * quantity beside it. With `source` it's a custom experiment written in Lua
 * (src/lib/lab/custom), built with the toolbox or the code, and `sim` and
 * `params` are unused; without it, one of the five built-in experiments.
 */
/**
 * A hand-drawn circuit or force diagram, simulated (Sketch to simulation):
 * a box over the sketch with the model the AI read from it; the results
 * are drawn on top of the sketch (src/lib/sim/draw.ts).
 */
export const simElementSchema = z.object({
  id,
  layer,
  type: z.literal("sim"),
  x: coord,
  y: coord,
  w: z.number().min(20).max(1e6),
  h: z.number().min(20).max(1e6),
  model: simModelSchema,
  /** Predict first: the results stay hidden (as ?) until it's turned off. */
  predict: z.boolean().optional(),
  /** Read the sketch again when it changes (on unless false). */
  auto: z.boolean().optional(),
});

/**
 * Code run a step at a time (Code you write by hand that runs): the box is where the
 * variables, lists and objects are drawn (src/lib/trace/draw.ts); `sketch` is the
 * handwriting it was read from, highlighted line by line as it runs. The steps are
 * worked out again from `source` whenever they're needed (the same every time).
 */
export const traceElementSchema = z.object({
  id,
  layer,
  type: z.literal("trace"),
  x: coord,
  y: coord,
  w: z.number().min(80).max(1e6),
  h: z.number().min(60).max(1e6),
  source: z.string().max(20_000),
  sketch: z.object({ x: coord, y: coord, w: z.number().min(1).max(1e6), h: z.number().min(1).max(1e6) }).optional(),
  /** The handwritten lines, top to bottom, as fractions of the sketch's height. */
  written: z
    .array(z.object({ text: z.string().max(400), top: z.number().min(0).max(1), bottom: z.number().min(0).max(1) }))
    .max(300)
    .optional(),
  /** For each line of `source`, the written line (0-based) it came from, or -1. */
  map: z.array(z.number().int().min(-1).max(1000)).max(400).optional(),
  /** It was written as pseudocode (and `source` is its Python). */
  pseudo: z.boolean().optional(),
  /** What input() reads, one per line. */
  inputs: z.string().max(4000).optional(),
});

export const labElementSchema = z.object({
  id,
  layer,
  type: z.literal("lab"),
  x: coord,
  y: coord,
  w: z.number().min(80).max(1e5),
  h: z.number().min(60).max(1e5),
  sim: z.enum(LAB_SIMS),
  /** The experiment's settings by name (the lab holds each to its range). */
  params: z.record(z.string().max(24), z.number().finite()).refine((p) => Object.keys(p).length <= 12, "Too many settings"),
  /** A custom experiment's Lua. */
  source: z.string().max(LAB_SOURCE_MAX).optional(),
  /** The quantity graphed beside the experiment, or "none". */
  graph: z.string().max(48),
  trail: z.boolean(),
  vectors: z.boolean(),
  /** Playback speed: 0.25 to 2. */
  speed: z.number().min(0.25).max(2),
  /** How far the camera is turned from the experiment's own view (radians). */
  view: z.object({ yaw: z.number().min(-7).max(7), pitch: z.number().min(-2).max(2) }),
});

/** How a drawing's frames are presented (drawings.presentation; set in the Slides panel). */
export const presentationSchema = z.object({
  /** fade: one slide fades into the next; swipe: slides slide in from the side; journey: the camera flies across the canvas. */
  style: z.enum(["fade", "swipe", "journey"]),
  /** What's around a slide that doesn't fill the screen: dark, or the drawing's own background. */
  stage: z.enum(["dark", "paper"]),
  /** Show "3 / 12" in the corner. */
  numbers: z.boolean(),
  /** The board's paper (src/lib/canvas/paper.ts): kept here with the drawing's other settings. Dots when unset. */
  paper: z.enum(BOARD_PAPERS).optional(),
});
export type Presentation = z.infer<typeof presentationSchema>;
export const DEFAULT_PRESENTATION: Presentation = { style: "fade", stage: "dark", numbers: true };

/** A stored presentation setting, or the defaults (unknown styles from newer versions fall back too). */
export function normalizePresentation(raw: unknown): Presentation {
  const parsed = presentationSchema.safeParse(raw);
  return parsed.success ? parsed.data : DEFAULT_PRESENTATION;
}

export const elementSchema = z.discriminatedUnion("type", [
  strokeElementSchema,
  eraserElementSchema,
  lineElementSchema,
  rectElementSchema,
  ellipseElementSchema,
  textElementSchema,
  imageElementSchema,
  gifElementSchema,
  videoElementSchema,
  voiceElementSchema,
  mathElementSchema,
  graphElementSchema,
  kanbanElementSchema,
  frameElementSchema,
  flashcardElementSchema,
  mindmapElementSchema,
  theoremElementSchema,
  codeElementSchema,
  labElementSchema,
  simElementSchema,
  traceElementSchema,
]);

export const drawingDataSchema = z.object({
  version: z.literal(2),
  background: color,
  elements: z.array(elementSchema).max(20_000),
});

/** What older rows may contain. */
const drawingDataV1Schema = z.object({
  version: z.literal(1),
  width: z.number(),
  height: z.number(),
  background: color,
  elements: z.array(elementSchema),
});

export type Sketch = z.infer<typeof sketchSchema>;
export type Brush = z.infer<typeof brushSchema>;
export type FontKind = z.infer<typeof fontSchema>;
export type CanvasElement = z.infer<typeof elementSchema>;
export type StrokeElement = z.infer<typeof strokeElementSchema>;
export type EraserElement = z.infer<typeof eraserElementSchema>;
export type LineElement = z.infer<typeof lineElementSchema>;
export type RectElement = z.infer<typeof rectElementSchema>;
export type EllipseElement = z.infer<typeof ellipseElementSchema>;
export type TextElement = z.infer<typeof textElementSchema>;
export type ImageElement = z.infer<typeof imageElementSchema>;
export type MathElement = z.infer<typeof mathElementSchema>;
export type GraphElement = z.infer<typeof graphElementSchema>;
export type LabElement = z.infer<typeof labElementSchema>;
export type SimElement = z.infer<typeof simElementSchema>;
export type TraceElement = z.infer<typeof traceElementSchema>;
export type LabSim = (typeof LAB_SIMS)[number];
export type GraphFunction = z.infer<typeof graphFunctionSchema>;
export type GraphPoint = z.infer<typeof graphPointSchema>;
export type GraphInterval = z.infer<typeof graphIntervalSchema>;
export type GraphParam = z.infer<typeof graphParamSchema>;
export type GifElement = z.infer<typeof gifElementSchema>;
export type VideoElement = z.infer<typeof videoElementSchema>;
export type VoiceElement = z.infer<typeof voiceElementSchema>;
/** Things that play: GIFs, videos and voice notes. */
export type MediaElement = GifElement | VideoElement | VoiceElement;
export type AssetElement = ImageElement | GifElement | VideoElement | VoiceElement;
export type KanbanCard = z.infer<typeof kanbanCardSchema>;
export type KanbanColumn = z.infer<typeof kanbanColumnSchema>;
export type KanbanElement = z.infer<typeof kanbanElementSchema>;
export type FrameElement = z.infer<typeof frameElementSchema>;
export type FlashcardElement = z.infer<typeof flashcardElementSchema>;
export type MindmapElement = z.infer<typeof mindmapElementSchema>;
export type CodeElement = z.infer<typeof codeElementSchema>;
export type CodeLang = CodeElement["lang"];
export type TheoremElement = z.infer<typeof theoremElementSchema>;
export type TheoremKind = TheoremElement["kind"];
export type ShapeElement = RectElement | EllipseElement;
export type DrawingData = z.infer<typeof drawingDataSchema>;

export function emptyDrawing(): DrawingData {
  return { version: 2, background: "#ffffff", elements: [] };
}

/** Upgrade whatever is stored to the current version. */
export function normalizeDrawing(raw: unknown): DrawingData {
  const v2 = drawingDataSchema.safeParse(raw);
  if (v2.success) return v2.data;
  const v1 = drawingDataV1Schema.safeParse(raw);
  if (v1.success) {
    return { version: 2, background: v1.data.background, elements: v1.data.elements };
  }
  // Unreadable data shouldn't brick the editor; start empty rather than crash.
  console.warn("[canvas] stored drawing failed validation; opening it empty");
  return emptyDrawing();
}

export const FONT_FAMILIES: Record<FontKind, string> = {
  sans: '"Bricolage Grotesque Variable", ui-sans-serif, system-ui, sans-serif',
  hand: 'Caveat, "Comic Sans MS", cursive',
  mono: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
};

export const TEXT_LINE_HEIGHT = 1.25;

/** Small image data URL used as the gallery preview. */
export const thumbnailSchema = z
  .string()
  .max(300_000, "Thumbnail too large")
  .regex(/^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/, "Invalid thumbnail");

export const titleSchema = z.string().trim().min(1).max(120);

export const IMAGE_MIME_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;
export const VIDEO_MIME_TYPES = ["video/mp4", "video/webm", "video/quicktime"] as const;
/** Voice notes: what MediaRecorder makes (WebM/Opus in Chrome and Firefox, MP4/AAC in Safari), and Ogg. */
export const AUDIO_MIME_TYPES = ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg"] as const;
export const ASSET_MIME_TYPES = [...IMAGE_MIME_TYPES, ...VIDEO_MIME_TYPES, ...AUDIO_MIME_TYPES] as const;
/** Largest image or GIF file. */
export const MAX_ASSET_BYTES = 10 * 1024 * 1024;
/** Largest video file. */
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
/** Largest voice note (ten minutes of speech is about 5 MB). */
/** Largest recording: a voice note, or a lecture kept with its board. */
export const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
/** Uploaded files across all the drawings one person owns. */
export const MAX_ACCOUNT_ASSET_BYTES = 2 * 1024 * 1024 * 1024;

export const isVideoType = (mime: string) => (VIDEO_MIME_TYPES as readonly string[]).includes(mime);
/** A recording's MIME type without its codecs ("audio/webm;codecs=opus" is audio/webm). */
export const baseMime = (mime: string) => mime.split(";")[0].trim().toLowerCase();
export const isAudioType = (mime: string) => (AUDIO_MIME_TYPES as readonly string[]).includes(baseMime(mime));

/** Locked in place: selecting and erasing pass through it (see imageElementSchema). */
export const isLocked = (el: CanvasElement) => "locked" in el && el.locked === true;

export function isAssetElement(el: CanvasElement): el is AssetElement {
  return el.type === "image" || el.type === "gif" || el.type === "video" || el.type === "voice";
}

/** Asset ids referenced by these elements (images, GIFs, videos and voice notes). */
export function assetIdsOf(els: readonly CanvasElement[]): Set<string> {
  const ids = new Set<string>();
  for (const el of els) if (isAssetElement(el)) ids.add(el.assetId);
  return ids;
}
