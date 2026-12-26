import {
  ArrowUpRight,
  Atom,
  ChartSpline,
  CodeXml,
  Circle,
  Eraser,
  Frame,
  Hand,
  ImagePlus,
  Lasso,
  Minus,
  MousePointer2,
  Network,
  Pen,
  ScanLine,
  Sigma,
  Square,
  Shapes,
  SquareKanban,
  Grid3x3,
  MoveHorizontal,
  Type,
  type LucideIcon,
  FileText,
  FlaskConical,
  Mic,
  AudioLines,
  PaintBucket,
  Pointer,
  Spotlight,
} from "lucide-react";
import type { Brush, FontKind, Sketch } from "@/lib/canvas/schema";
import type { ShapeKind } from "@/lib/canvas/shapes";
import type { SymmetryMode } from "@/lib/canvas/symmetry";

export type Tool =
  | "select"
  | "lasso"
  | "hand"
  | "pen"
  | "eraser"
  | "line"
  | "arrow"
  | "rect"
  | "ellipse"
  | "shape"
  | "text"
  | "equation"
  | "graph"
  | "numberline"
  | "coordgrid"
  | "kanban"
  | "frame"
  | "laser"
  | "spotlight"
  | "fill";

/** A tool: its name, the key that picks it, its icon, and a few words for the tool search. */
export type ToolDef = { id: Tool; label: string; key: string; Icon: LucideIcon; hint: string; words?: string };

export const TOOLS: ToolDef[] = [
  { id: "select", label: "Select", key: "v", Icon: MousePointer2, hint: "Pick things to move, resize or check", words: "move pointer" },
  { id: "lasso", label: "Lasso", key: "s", Icon: Lasso, hint: "Draw a loop around things to select them", words: "loop" },
  { id: "hand", label: "Pan", key: "h", Icon: Hand, hint: "Move around the board (or hold Space)", words: "hand scroll move" },
  { id: "laser", label: "Laser pointer", key: "z", Icon: Pointer, hint: "Point things out with a fading trail everyone sees", words: "laser pointer present teach show trail" },
  {
    id: "spotlight",
    label: "Spotlight",
    key: ".",
    Icon: Spotlight,
    hint: "Dim the board around one spot, for everyone; Esc turns it off",
    words: "spotlight focus dim highlight present teach",
  },
  { id: "pen", label: "Pen", key: "p", Icon: Pen, hint: "Draw freehand: ink, marker or highlighter", words: "draw brush pencil highlighter mirror symmetry kaleidoscope" },
  { id: "fill", label: "Paint fill", key: ",", Icon: PaintBucket, hint: "Fill an area closed in by ink with colour", words: "bucket paint colour color flood fill" },
  { id: "eraser", label: "Eraser", key: "e", Icon: Eraser, hint: "Rub out whole strokes, or just pixels", words: "rubber delete" },
  { id: "line", label: "Line", key: "l", Icon: Minus, hint: "Straight lines; Shift for 45° steps", words: "shape" },
  { id: "arrow", label: "Arrow", key: "a", Icon: ArrowUpRight, hint: "Lines with a head", words: "shape pointer" },
  { id: "rect", label: "Rectangle", key: "r", Icon: Square, hint: "Boxes; Shift keeps them square", words: "square box shape" },
  { id: "ellipse", label: "Ellipse", key: "o", Icon: Circle, hint: "Ovals; Shift keeps them round", words: "circle oval shape" },
  {
    id: "shape",
    label: "Other shapes",
    key: "y",
    Icon: Shapes,
    hint: "Triangles, stars, arrows, clouds, speech bubbles…",
    words: "triangle diamond star hexagon polygon cloud heart arrow speech bubble cylinder cube parallelogram trapezoid flowchart",
  },
  { id: "text", label: "Text", key: "t", Icon: Type, hint: "Type on the board", words: "write words note" },
  { id: "equation", label: "Equation", key: "m", Icon: Sigma, hint: "Type maths or chemistry (or press =)", words: "math latex formula chemistry type equals" },
  { id: "graph", label: "Graph", key: "g", Icon: ChartSpline, hint: "Plot functions of x", words: "plot chart function" },
  { id: "numberline", label: "Number line", key: "b", Icon: MoveHorizontal, hint: "Plot points and shade intervals like −2 < x ≤ 3", words: "inequality interval integer number line" },
  { id: "coordgrid", label: "Coordinate grid", key: "j", Icon: Grid3x3, hint: "Plot points, join them into shapes, find area", words: "plane cartesian points plot polygon coordinates graph paper" },
  { id: "kanban", label: "To-do board", key: "k", Icon: SquareKanban, hint: "Columns of cards to plan with", words: "kanban tasks cards todo" },
  { id: "frame", label: "Frame", key: "f", Icon: Frame, hint: "Mark part of the board as a slide", words: "slide presentation present" },
];
/** What view-only collaborators can use. */
export const VIEW_TOOLS: Tool[] = ["select", "lasso", "hand", "laser", "spotlight"];

/** Things to put on the board that open something (a file picker, an editor) rather than being a tool you draw with. */
export type ActionId = "media" | "pdf" | "trace" | "voice" | "lecture" | "mindmap" | "code" | "lab" | "stencils";
export type ActionDef = { id: ActionId; label: string; key: string; Icon: LucideIcon; hint: string; words?: string };

export const IMAGE_ACTION: ActionDef = {
  id: "media",
  label: "Image or video",
  key: "i",
  Icon: ImagePlus,
  hint: "From your device (or paste or drop one)",
  words: "picture photo gif video upload",
};

/**
 * A photo of paper notes, a textbook problem or a screenshot, put on the
 * board as pen strokes or typed up as text and maths (trace-picture-dialog.tsx).
 */
export const TRACE_ACTION: ActionDef = {
  id: "trace",
  label: "Photo to board",
  key: "u",
  Icon: ScanLine,
  hint: "Notes or a problem from a photo: as ink, or typed up",
  words: "photo camera snap scan trace picture equation handwriting notes textbook page ocr type",
};

/** A PDF (slides, a textbook chapter, a worksheet) as pages to write on (board.tsx insertPdf). */
export const PDF_ACTION: ActionDef = {
  id: "pdf",
  label: "PDF to write on",
  key: "c",
  Icon: FileText,
  hint: "Slides, a chapter or a worksheet: write on its pages",
  words: "pdf annotate document slides lecture textbook worksheet past paper pages import mark up",
};

/** A voice note pinned to the board, played in step with the writing in the replay (voice-recorder.tsx). */
export const VOICE_ACTION: ActionDef = {
  id: "voice",
  label: "Voice note",
  key: "d",
  Icon: Mic,
  hint: "Record an explanation at a spot; keep writing while you talk",
  words: "voice audio record microphone sound speak explain narrate lesson",
};

/** A lecture, recorded or picked, made into notes on the board (lecture-dialog.tsx). */
export const LECTURE_ACTION: ActionDef = {
  id: "lecture",
  label: "Lecture to board",
  key: ";",
  Icon: AudioLines,
  hint: "Record or pick a lecture: notes, equations, a mind map and flashcards",
  words: "lecture class lesson recording record transcribe transcript audio video podcast notes summary whisper",
};

/** A mind map, written in Orbit with the map beside the code (src/components/mindmap). */
export const MINDMAP_ACTION: ActionDef = {
  id: "mindmap",
  label: "Mind map",
  key: "n",
  Icon: Network,
  hint: "Branches of ideas, from code or by clicking",
  words: "mindmap brainstorm diagram tree ideas orbit code",
};

/** A block of code: coloured on the board, edited and run in its editor (src/components/code). */
export const CODE_ACTION: ActionDef = {
  id: "code",
  label: "Code block",
  key: "q",
  Icon: CodeXml,
  hint: "Python, JavaScript and more; run Python and JS. To run handwritten code a step at a time, select it and press Run code",
  words: "code programming python javascript java c sql html css snippet run pseudocode handwritten step through debug trace variables visualise",
};

/** A physics lab: a live 3D experiment with sliders and a graph (src/components/lab). */
export const LAB_ACTION: ActionDef = {
  id: "lab",
  label: "Physics lab",
  key: "w",
  Icon: Atom,
  hint: "Live 3D experiments: projectiles, pendulums, springs, crashes, orbits",
  words: "physics simulation experiment projectile pendulum spring collision momentum orbit gravity planet 3d mechanics",
};

/** Science stencils: circuit symbols, glassware, forces and cells (src/components/editor/stencil-panel.tsx). */
export const STENCIL_ACTION: ActionDef = {
  id: "stencils",
  label: "Science stencils",
  key: "x",
  Icon: FlaskConical,
  hint: "Circuit symbols, lab glassware, forces, cells",
  words: "circuit resistor battery bulb lamp switch ammeter voltmeter beaker flask test tube burette bunsen force spring pulley magnet cell biology diagram symbol",
};

/** A slot in the tool dock: one tool, or a group of related ones behind one button. */
export type ToolGroup = { id: string; label: string; items: (Tool | ActionId)[] };

/**
 * Every tool and action, how they're grouped in the dock, and which key
 * picks each. One for the app (a singleton): the dock, the tool search and
 * the board's shortcuts all ask it, so a new tool is added in one place.
 */
export class ToolRegistry {
  static readonly shared = new ToolRegistry();

  readonly tools: readonly ToolDef[] = TOOLS;
  readonly actions: readonly ActionDef[] = [IMAGE_ACTION, PDF_ACTION, TRACE_ACTION, VOICE_ACTION, LECTURE_ACTION, MINDMAP_ACTION, CODE_ACTION, LAB_ACTION, STENCIL_ACTION];

  /** The dock's slots, left to right. Groups remember the last one used. */
  readonly groups: readonly ToolGroup[] = [
    { id: "pointer", label: "Select", items: ["select", "lasso", "hand", "laser", "spotlight"] },
    { id: "pen", label: "Pen", items: ["pen", "fill"] },
    { id: "eraser", label: "Eraser", items: ["eraser"] },
    { id: "shapes", label: "Shapes", items: ["rect", "ellipse", "shape", "line", "arrow"] },
    { id: "text", label: "Text", items: ["text"] },
    { id: "insert", label: "Insert", items: ["equation", "graph", "numberline", "coordgrid", "kanban", "mindmap", "code", "lab", "stencils", "frame", "media", "pdf", "trace", "voice", "lecture"] },
  ];

  private readonly byId = new Map(TOOLS.map((t) => [t.id, t] as const));
  private readonly byKey = new Map<string, ToolDef | ActionDef>([
    ...TOOLS.map((t) => [t.key, t] as const),
    ...this.actions.map((a) => [a.key, a] as const),
  ]);

  private constructor() {}

  tool(id: Tool): ToolDef {
    return this.byId.get(id)!;
  }

  action(id: ActionId): ActionDef {
    return this.actions.find((a) => a.id === id)!;
  }

  isAction(id: Tool | ActionId): id is ActionId {
    return this.actions.some((a) => a.id === id);
  }

  /** The tool or action a single key picks, if any. */
  forKey(key: string): ToolDef | ActionDef | undefined {
    return this.byKey.get(key.toLowerCase());
  }

  /** View-only collaborators select, lasso and pan; nothing that changes the drawing. */
  allowed(id: Tool | ActionId, readOnly: boolean) {
    return !readOnly || (!this.isAction(id) && VIEW_TOOLS.includes(id));
  }

  /** The group a tool or action sits in. */
  groupOf(id: Tool | ActionId): ToolGroup | undefined {
    return this.groups.find((g) => g.items.includes(id));
  }
}

/** What the file pickers offer: pictures, GIFs and the video formats browsers play. */
export const MEDIA_ACCEPT = "image/*,video/mp4,video/webm,video/quicktime,.mp4,.m4v,.webm,.mov";

/** Drawing colours: the app palette plus white. */
export const SWATCHES = [
  { hex: "#201f24", name: "Ink" },
  { hex: "#c94736", name: "Red" },
  { hex: "#be6c49", name: "Orange" },
  { hex: "#cab361", name: "Gold" },
  { hex: "#277c78", name: "Green" },
  { hex: "#82c9d7", name: "Cyan" },
  { hex: "#3f82b2", name: "Blue" },
  { hex: "#626070", name: "Navy" },
  { hex: "#826cb0", name: "Purple" },
  { hex: "#f2cdac", name: "Sand" },
  { hex: "#ffffff", name: "White" },
] as const;

/** Each new curve on a graph takes the next of these. */
export const GRAPH_COLORS = ["#277c78", "#c94736", "#3f82b2", "#826cb0", "#be6c49", "#cab361"];

export type EraserMode = "stroke" | "pixel";

/** The shape new frames are drawn in: a screen, a classroom projector, a square post, or any. */
export type FrameAspect = "16:9" | "4:3" | "1:1" | "free";
export const FRAME_ASPECTS: { id: FrameAspect; label: string; ratio: number | null }[] = [
  { id: "16:9", label: "16:9", ratio: 16 / 9 },
  { id: "4:3", label: "4:3", ratio: 4 / 3 },
  { id: "1:1", label: "Square", ratio: 1 },
  { id: "free", label: "Any", ratio: null },
];

export type Style = {
  color: string;
  penSize: number;
  brush: Brush;
  highlighterSize: number;
  eraserMode: EraserMode;
  eraserSize: number;
  shapeSize: number;
  /** What the Other shapes tool draws. */
  shapeKind: ShapeKind;
  fill: boolean;
  sketchy: boolean;
  roughness: number;
  fillStyle: Sketch["fillStyle"];
  font: FontKind;
  fontSize: number;
  frameAspect: FrameAspect;
  /** Pen strokes mirrored or turned round a centre (src/lib/canvas/symmetry.ts). */
  symmetry: SymmetryMode;
};

export const DEFAULT_STYLE: Style = {
  color: "#201f24",
  penSize: 4,
  brush: "ink",
  highlighterSize: 22,
  eraserMode: "stroke",
  eraserSize: 24,
  shapeSize: 3,
  shapeKind: "triangle",
  fill: false,
  sketchy: true,
  roughness: 1.2,
  fillStyle: "hachure",
  font: "hand",
  fontSize: 36,
  frameAspect: "16:9",
  symmetry: "off",
};

export const isShapeTool = (t: Tool) => t === "line" || t === "arrow" || t === "rect" || t === "ellipse" || t === "shape";
export const isDrawingTool = (t: Tool) => t === "pen" || t === "eraser" || isShapeTool(t);
