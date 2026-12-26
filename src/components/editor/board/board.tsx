"use client";

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type Ref,
} from "react";
import {
  contentBounds,
  cueButton,
  elementBounds,
  elementBox,
  hitTest,
  hitTestAll,
  insideFrame,
  insidePolygon,
  padRect,
  pointInPolygon,
  polygonBounds,
  rectContainsRect,
  rectFromPoints,
  rectsIntersect,
  resetTextMetrics,
  scaleElement,
  translateElement,
  unionRects,
  type Point,
  type Rect,
} from "@/lib/canvas/geometry";
import { AssetError, type AssetCache } from "@/lib/canvas/images";
import { clearMindmapCache, mindmapSize } from "@/lib/mindmap/draw";
import {
  addColumn,
  findCard,
  kanbanLayout,
  kanbanPartAt,
  type KanbanPart,
} from "@/lib/canvas/kanban";
import { useReducedMotion } from "motion/react";
import { ElementEffects } from "@/lib/canvas/effects";
import { KanbanEffects } from "@/lib/canvas/kanban-fx";
import { drawScene, type RenderEnv } from "@/lib/canvas/render";
import {
  isLocked,
  TEXT_LINE_HEIGHT,
  type CanvasElement,
  type CodeLang,
  type LabSim,
  type FlashcardElement,
  type FrameElement,
  type GraphElement,
  type GraphFunction,
  type KanbanElement,
  type LineElement,
  type MathElement,
  type StrokeElement,
  type TextElement,
} from "@/lib/canvas/schema";
import type { MathCheck } from "@/lib/ai/math-check-schema";
import type { HistoryAction } from "@/lib/collab/doc";
import type { PeerDrafts } from "@/lib/collab/peer-drafts";
import type { Peer } from "@/lib/collab/peers";
import { subscribeMath, texSource, typesetMath } from "@/lib/math/layout";
import type { FigurePart } from "@/lib/math/figures";
import type { MemberFeature } from "@/lib/billing/plan";
import type { DrawEffect } from "@/lib/preferences";
import { publishScene, publishView } from "@/lib/canvas/view-bus";
import { EquationEditor, type EquationValue } from "../equation-editor";
import { FlashcardEditor } from "../flashcard-editor";
import { codeHeight, codeLineSpans } from "@/lib/canvas/code-render";
import { labRun, posterTime } from "@/lib/lab/draw";
import { loopTime } from "@/lib/lab/physics";
import { LabEngine } from "@/lib/lab/custom/engine";
import { newCustomLab, newLab } from "@/lib/lab/defaults";
import type { LabStage } from "@/components/lab/lab-stage";
import { graphFont, graphPointAt, is3d } from "@/lib/canvas/graph-render";
import { equationToFn, GRAPH_INK, panGraph, plotRect, windowFor, zoomGraph } from "@/lib/canvas/graph-from-math";
import { stepLines } from "@/lib/canvas/steps";
import { layerOf, type Layer } from "@/lib/canvas/layers";
import { GraphEditor, type GraphEditorHandle } from "../graph-editor";
import { KanbanEditor, type KanbanEdit, type KanbanEditorHandle } from "../kanban-editor";
import { MathCard, type MathState } from "../math-card";
import { MEDIA_ACCEPT, type Style, type Tool } from "../tools";
import { ZoomControls } from "../zoom-controls";
import { Camera, CameraMemory, MAX_Z, MIN_Z, type Size } from "./camera";
import { BoardClipboard, cloneElements } from "./clipboard";
import { DraftSession } from "./drafts";
import { CARDS_MIME, flashcardParts, readDraggedCards, type CardText } from "./flashcards";
import { frameBox, hitForSelect, nextSlide, withFrameContents } from "./frames";
import { corners } from "./overlays";
import { AvatarImages } from "./avatars";
import { BoardPainter, DOTS, type PaintFrame } from "./painter";
import { tidy } from "@/lib/canvas/tidy";
import { onVoicePlay, VOICE_H, VOICE_W } from "@/lib/canvas/voice";
import { layoutPage, type PagePart, type ReadBlock } from "@/lib/canvas/page";
import { isPdf, MAX_PDF_PAGES, openPdf, pagePicture, pdfTitle, PdfError } from "@/lib/pdf/read";
import { isStencil, STENCILS, type StencilKind } from "@/lib/canvas/stencils";
import { STENCIL_MIME } from "../stencil-panel";
import { attachEnds, attachTarget, connectorFixes, detachMoved } from "@/lib/canvas/connectors";
import { Button, Tip, toast } from "@/components/kit";
import {
  edgeAt,
  hasGuides,
  hitGuide,
  NO_GUIDES,
  placeCompass,
  placeProtractor,
  placeRuler,
  placeSetSquare,
  RULER_UNIT,
  turnTo,
  type AnyGuide,
  type Compass,
  type GridReadout,
  type Guides,
} from "./guides";
import { coordLabel, graphGridAt, snapLength, snapToGrid, type GraphGrid } from "@/lib/canvas/grid-snap";
import { GuideButtons } from "./guide-buttons";
import type { BoardPaper } from "@/lib/canvas/paper";
import {
  equationEditorSpot,
  flashcardEditorSpot,
  graphEditorSpot,
  kanbanEditorSpot,
  mathCardSpot,
  selectionToolbarSpot,
  textEditorStyle,
} from "./placement";
import { SelectionToolbar } from "./selection-toolbar";
import { Shortcuts, type BoardCommand } from "./shortcuts";
import type {
  BoardHandle,
  ClickAction,
  EquationEdit,
  ChatCapture,
  FlashcardCapture,
  Handle,
  Interaction,
  LectureRecording,
  MathRequest,
  ReplayRequest,
  TextEdit,
  TracedPicture,
} from "./types";
import { writingLines, type WritingLine } from "@/lib/canvas/replay";
import { PenInput, penSeenHere, readPenMode, savePenMode, type PenMode } from "./pen-input";
import { PenModeButton } from "./pen-mode-button";
import { chatImage, mathCheckImage, mathNote, regionBlob, selectionScene, textOf } from "./capture";
import { cardMoveResult, cardTargetAt, kanbanById, newBoardAt } from "./kanban-drag";
import { MediaImporter, isMediaFile, tracedStrokes } from "./media";
import { LaserTrails } from "./pointer-fx";
import { BoardMap } from "./board-map";
import { AlignMenu } from "./align-menu";
import type { Spot } from "@/lib/collab/peers";
import { alignOffsets, distributeOffsets, snapBox, type Align, type GapMark, type SnapLine } from "@/lib/canvas/align";
import { fillArea, ringsToWorld } from "@/lib/canvas/fill";
import { mirrorCopies, SYMMETRY_LABELS } from "@/lib/canvas/symmetry";
import type { SimModel } from "@/lib/sim/model";
import { mergeRead } from "@/lib/sim/merge";
import { anyPlaying, isRereading, onSimPlay, setRereading } from "@/lib/sim/play";
import { traceBoxFor } from "@/lib/trace/draw";
import { onTraceChange } from "@/lib/trace/play";
import type { CodeReading } from "@/lib/trace/reading";
import { lectureLayout, type LectureMedia, type LecturePlan, type Segment } from "@/lib/lecture/layout";
import { baseMime, type SimElement, type TraceElement } from "@/lib/canvas/schema";

/** Is a point on a cued text's play chip (with room for a finger)? */
function onCue(el: TextElement, p: Point, tol = 0) {
  const b = cueButton(el);
  return (p.x - b.cx) ** 2 + (p.y - b.cy) ** 2 <= (b.r + tol) ** 2;
}

/** How long after the last change to a simulation's sketch it's read again. */
const SIM_REREAD_MS = 2500;

/** What can be read as a diagram: ink, lines, shapes and stencils. */
const SKETCHY = new Set<string>(["stroke", "line", "rect", "ellipse"]);
const roundBox = (r: { x: number; y: number; w: number; h: number }) => ({ x: round1(r.x), y: round1(r.y), w: round1(r.w), h: round1(r.h) });
import { Map as MapIcon } from "lucide-react";
import { clamp, isEditableTarget, KEEP_ASPECT, newId, randomSeed, round1, UNERASABLE } from "./util";

// ------------------------------------------------------------------ board

/** A search result's spot and how far through its pulse it is, read when a frame is painted. */
/** The time for a painted frame (laser trails fade by it). */
function frameNow() {
  return performance.now();
}

function foundNow(found: { rect: Rect; start: number } | null) {
  return found ? { rect: found.rect, t: Math.min(1, (performance.now() - found.start) / 2600) } : null;
}

/** How long a flashcard takes to turn over. */
const FLIP_MS = 420;

/** How close (CSS px) a line's end must be to a shape to attach to it. */
const ATTACH_SLOP = 10;

/** How far a stroke's ends are apart (a line along the ruler: its length). */
function strokeSpan(points: readonly number[]): number {
  const n = points.length;
  return n < 4 ? 0 : Math.hypot(points[n - 2] - points[0], points[n - 1] - points[1]);
}

/** Hold to straighten: how long the pen must stay still, within how many CSS pixels, on a stroke at least this big on screen. */
const HOLD_MS = 550;
const HOLD_SLOP = 5;
const HOLD_MIN_SIZE = 48;

/** Tools whose ends and corners snap to graph paper. */
const SNAP_TOOLS = new Set<string>(["line", "arrow", "rect", "ellipse", "shape"]);
/** Tools that show where they'd start on graph paper. */
const READOUT_TOOLS = new Set<string>(["pen", "line", "arrow", "rect", "ellipse", "shape"]);

/** The points to label while a line or shape is drawn on graph paper: its ends, or its corners. */
function readoutOf(d: CanvasElement, grid: GraphGrid): GridReadout | null {
  const pts =
    d.type === "line"
      ? [
          { x: d.x1, y: d.y1 },
          { x: d.x2, y: d.y2 },
        ]
      : d.type === "rect" || d.type === "ellipse"
        ? [
            { x: d.x, y: d.y },
            { x: d.x + d.w, y: d.y + d.h },
          ]
        : [];
  return pts.length ? { points: pts.map((at) => ({ at, label: coordLabel(at, grid) })) } : null;
}

/** A pen dot (a stroke no bigger than a few pixels) moved onto the nearest corner of the squares. */
function snapDot(el: Extract<CanvasElement, { type: "stroke" }>, grid: GraphGrid, z: number) {
  const b = elementBounds({ ...el, size: 0 });
  if (Math.max(b.w, b.h) * z > 6) return el;
  const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const t = snapToGrid(c, grid);
  const dx = t.x - c.x,
    dy = t.y - c.y;
  return { ...el, points: el.points.map((v, i) => Math.round((v + (i % 2 ? dy : dx)) * 10) / 10) };
}

export function Board({
  drawingId,
  elements,
  background,
  paper,
  onPaperChange,
  dispatch: dispatchProp,
  tool,
  setTool,
  style,
  ready,
  images,
  imageVersion,
  onCheckMath,
  onReadMath,
  onReplay,
  onStepThrough,
  hiddenLayers,
  layersButton,
  onMoveToLayer,
  mathCheckLocked = false,
  onLocked,
  readOnly = false,
  drawEffect = "off",
  boardEffects = false,
  peers = [],
  onPointerWorld,
  onSelectionChange,
  onMakeFlashcard,
  onExportSelection,
  onAskAi,
  askAiLocked = false,
  onTracePicture,
  onNewMindmap,
  onNewCode,
  onNewLab,
  onStencils,
  onVoice,
  placeLabel = "Click where the comment goes",
  commentMode = false,
  onCommentAt,
  overlay,
  onOpenFrame,
  onPresentFrame,
  onSummariseFrame,
  onTestFrame,
  onMindmapFrame,
  onOpenMindmap,
  onOpenTheorem,
  onOpenCode,
  onOpenLab,
  studyLocked = false,
  onSaveFlashcard,
  onDraft,
  peerDrafts,
  onPointerFx,
  onSimulate,
  onOpenSim,
  onReadCode,
  onOpenTrace,
  onLecture,
  onOpenTranscript,
  ref,
}: {
  drawingId: string;
  elements: CanvasElement[];
  background: string;
  /** The board's paper (frames can have their own). */
  paper?: BoardPaper;
  onPaperChange?: (paper: BoardPaper) => void;
  dispatch: Dispatch<HistoryAction>;
  tool: Tool;
  setTool: (t: Tool) => void;
  style: Style;
  ready: boolean;
  images: AssetCache | null;
  imageVersion: number;
  onCheckMath: (imageDataUrl: string, lines: number) => Promise<MathCheck>;
  /** Type up handwriting: each numbered line read as maths (src/lib/ai/read-math.ts). */
  onReadMath?: (imageDataUrl: string, lines: number) => Promise<{ line: number; typed?: string | null; latex?: string | null }[]>;
  /** Replay how something was written (the whole board when `ids` is null). */
  onReplay?: (request: ReplayRequest) => void;
  /** Show the selected working one line at a time, full screen. */
  onStepThrough?: (ids: string[]) => void;
  /** Layers hidden on this screen: their elements are neither drawn nor picked (src/lib/canvas/layers.ts). */
  hiddenLayers?: ReadonlySet<Layer>;
  /** The Layers button, beside the paper and guides. */
  layersButton?: React.ReactNode;
  /** Move what's selected to a layer (editors). */
  onMoveToLayer?: (ids: string[], layer: Layer) => void;
  /** Checking math is part of the membership and this person isn't a member: offer it instead. */
  mathCheckLocked?: boolean;
  /** They reached for something that's part of the membership. */
  onLocked?: (feature: MemberFeature) => void;
  /** View-only: select, pan and lasso, nothing that changes the drawing. */
  readOnly?: boolean;
  /** How things arriving on the board animate (settings page); off when the device asks for less motion. */
  drawEffect?: DrawEffect;
  /** To-do board cards glide, pop in and get crossed out as you watch. */
  boardEffects?: boolean;
  /** Other people on this drawing: their cursors and selections are drawn. */
  peers?: Peer[];
  /** Where the pointer is, in world coordinates (null = left the canvas). */
  onPointerWorld?: (p: Point | null) => void;
  onSelectionChange?: (ids: string[]) => void;
  /** Capture the selection as a picture and start a flashcard from it. */
  onMakeFlashcard?: (capture: FlashcardCapture) => void;
  /** Open the export dialog for what's selected. */
  onExportSelection?: () => void;
  /** Ask the AI chat about a picture of what's selected (or inside a lasso loop). */
  onAskAi?: (capture: ChatCapture) => void;
  askAiLocked?: boolean;
  /** Open "Trace a picture" (the U key). */
  onTracePicture?: () => void;
  /** The Mind map key: a new mind map, in its editor. */
  onNewMindmap?: () => void;
  /** Q: a new code block. */
  onNewCode?: () => void;
  /** W: a new physics lab. */
  onNewLab?: () => void;
  /** Open the science stencils. */
  onStencils?: () => void;
  /** Start a voice note (the editor asks where it goes). */
  onVoice?: () => void;
  /** Pointing with the laser, and this tab's spotlight: sent to everyone on the board. */
  onPointerFx?: (laser: boolean, spot: Spot | null) => void;
  /** Read a picture of a sketch as a circuit or force diagram (null: neither). */
  onSimulate?: (image: string) => Promise<SimModel | null>;
  /** Open a simulation's panel. */
  onOpenSim?: (id: string) => void;
  /** Read a picture of handwriting as code (null: it isn't code). */
  onReadCode?: (image: string) => Promise<CodeReading | null>;
  /** Open a code run's panel. */
  onOpenTrace?: (id: string) => void;
  /** The Lecture to board key. */
  onLecture?: () => void;
  /** Open a recording's transcript panel. */
  onOpenTranscript?: (id: string) => void;
  /** What the placing layer (commentMode) says to screen readers. */
  placeLabel?: string;
  /** Pinning comments: a click anywhere on the board calls onCommentAt there instead of using the tool. */
  commentMode?: boolean;
  onCommentAt?: (at: Point) => void;
  /** Things drawn over the board that follow it (comment pins): given world-to-screen and the zoom. */
  overlay?: (toScreen: (p: Point) => Point, zoom: number, viewport: { w: number; h: number }) => React.ReactNode;
  /** A frame's title was double-clicked: show it in the slides panel. */
  onOpenFrame?: (id: string) => void;
  /** Present the slides, starting from this frame. */
  onPresentFrame?: (id: string) => void;
  /** Summarise what's in a frame (the study panel). */
  onSummariseFrame?: (id: string) => void;
  /** Be tested by the AI on what's in a frame. */
  onTestFrame?: (id: string) => void;
  /** Have the AI make a mind map of what's in a frame. */
  onMindmapFrame?: (id: string) => void;
  /** Open a mind map's code and map side by side. */
  onOpenMindmap?: (id: string) => void;
  /** Change a definition / theorem card (in the math tools). */
  onOpenTheorem?: (id: string) => void;
  /** Open a code block's editor. */
  onOpenCode?: (id: string) => void;
  /** Open a physics lab's editor. */
  onOpenLab?: (id: string) => void;
  /** Summaries and tests are part of the membership and this person isn't a member. */
  studyLocked?: boolean;
  /** Keep a flashcard on the canvas in the study deck too. */
  onSaveFlashcard?: (card: FlashcardElement) => void;
  /** The stroke or shape being drawn here (changed in place as it grows), or null when it ends: shared live. */
  onDraft?: (draft: CanvasElement | null) => void;
  /** What other people are drawing right now, to draw as it grows. */
  peerDrafts?: PeerDrafts;
  ref?: Ref<BoardHandle>;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const paperRef = useRef<HTMLCanvasElement>(null);

  const [cam, setCam] = useState<Camera>(Camera.initial);
  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const [selected, setSelected] = useState<string[]>([]);
  const [lassoRegion, setLassoRegion] = useState<Point[] | null>(null);
  const [interacting, setInteracting] = useState(false);
  const [editing, setEditing] = useState<TextEdit | null>(null);
  const [math, setMath] = useState<{ req: MathRequest; state: MathState } | null>(null);
  const [equation, setEquation] = useState<EquationEdit | null>(null);
  const [graphEdit, setGraphEdit] = useState<GraphElement | null>(null);
  const [graphPreview, setGraphPreview] = useState<GraphElement | null>(null);
  const [kanbanEdit, setKanbanEdit] = useState<(KanbanEdit & { newCardId: string }) | null>(null);
  /** The flashcard whose editor is open. */
  const [cardEdit, setCardEdit] = useState<string | null>(null);

  // Something deleted (here, by someone else, or by undo) takes its editor,
  // and its place in the selection, with it.
  const [seenElements, setSeenElements] = useState(elements);
  if (seenElements !== elements) {
    setSeenElements(elements);
    const now = new Set(elements.map((e) => e.id));
    const before = new Set(seenElements.map((e) => e.id));
    const gone = (id: string) => before.has(id) && !now.has(id);
    if (graphEdit && gone(graphEdit.id)) {
      setGraphEdit(null);
      setGraphPreview(null);
    }
    if (kanbanEdit && gone(kanbanEdit.boardId)) setKanbanEdit(null);
    if (cardEdit && gone(cardEdit)) setCardEdit(null);
    if (equation?.existing && gone(equation.existing.id)) setEquation(null);
    if (editing?.existing && gone(editing.id)) setEditing(null);
    if (selected.some(gone)) setSelected(selected.filter((id) => !gone(id)));
  }

  // Mutable state read by the render loop and pointer handlers.
  const camRef = useRef(cam);
  const elementsRef = useRef(elements);
  const propsRef = useRef({
    background,
    paper,
    images,
    tool,
    style,
    selected,
    lassoRegion,
    editingId: null as string | null,
    graphPreview: null as GraphElement | null,
    peers: [] as Peer[],
    peerDrafts: undefined as PeerDrafts | undefined,
    readOnly: false,
    hiddenLayers: undefined as ReadonlySet<Layer> | undefined,
  });
  const interRef = useRef<Interaction>({ kind: "none" });
  /** Pen, finger or palm (pen-input.ts); its mode is this device's choice. */
  const penRef = useRef(new PenInput());
  const [penUi, setPenUi] = useState<{ mode: PenMode; seen: boolean; touch: boolean }>({ mode: "auto", seen: false, touch: false });
  useEffect(() => {
    const pen = penRef.current;
    pen.mode = readPenMode();
    pen.penSeen = penSeenHere();
    const show = () => setPenUi({ mode: pen.mode, seen: pen.penSeen, touch: window.matchMedia("(any-pointer: coarse)").matches });
    pen.onPenSeen = show;
    show();
    return () => {
      pen.onPenSeen = null;
    };
  }, []);
  const overridesRef = useRef<Map<string, CanvasElement> | null>(null);
  /** When this tab last changed the board itself (a simulation re-reads only for its own user's drawing). */
  const localEditAt = useRef(0);
  const dispatch = useCallback(
    (action: HistoryAction) => {
      localEditAt.current = performance.now();
      dispatchProp(action);
    },
    [dispatchProp],
  );
  /** Laser trails (yours and other people's) and this tab's spotlight (pointer-fx.ts). */
  const [laser] = useState(() => new LaserTrails());
  const [spot, setSpotState] = useState<Spot | null>(null);
  const spotRef = useRef<Spot | null>(null);
  const setSpot = (s: Spot | null) => {
    spotRef.current = s;
    setSpotState(s);
  };
  /** Smart guides while dragging (src/lib/canvas/align.ts). */
  const snapLinesRef = useRef<{ lines: SnapLine[]; gaps: GapMark[] } | null>(null);
  /** Where the mirror pen copies round; set to the middle of the view when it's turned on. */
  const symCenterRef = useRef<Point | null>(null);
  /** A search result's spot, pulsing (src/components/editor/board/overlays.ts). */
  const foundRef = useRef<{ rect: Rect; start: number } | null>(null);
  const hiddenRef = useRef(new Set<string>());
  const pointersRef = useRef(new Map<number, Point>());
  const hoverRef = useRef<Point | null>(null);
  // The ruler and protractor (src/components/editor/board/guides.ts): this device's, not the drawing's.
  const [guides, setGuidesState] = useState<Guides>(NO_GUIDES);
  const guidesRef = useRef(guides);
  // Snap to graph paper (src/lib/canvas/grid-snap.ts): this device's choice, on unless switched off.
  const [snapOn, setSnapOnState] = useState(() => {
    try {
      return typeof localStorage === "undefined" || localStorage.getItem("grid-snap") !== "off";
    } catch {
      return true;
    }
  });
  const setSnapOn = (on: boolean) => {
    setSnapOnState(on);
    try {
      localStorage.setItem("grid-snap", on ? "on" : "off");
    } catch {
      /* private mode: just this time */
    }
  };
  /** The graph paper the shape being drawn snaps to, and the coordinates shown. */
  const drawGridRef = useRef<GraphGrid | null>(null);
  const gridReadoutRef = useRef<GridReadout | null>(null);
  /** The graph paper under `p`, when snapping is on. */
  const gridAt = (p: Point): GraphGrid | null => {
    if (!snapOn) return null;
    const frames = elementsRef.current.filter((e): e is FrameElement => e.type === "frame" && !!e.paper);
    return graphGridAt(p, propsRef.current.paper, frames);
  };
  const setReadout = (r: GridReadout | null) => {
    const was = gridReadoutRef.current;
    if (JSON.stringify(was) === JSON.stringify(r)) return;
    gridReadoutRef.current = r;
    schedulePaint();
  };
  const setGuides = (g: Guides) => {
    guidesRef.current = g;
    setGuidesState(g);
    schedulePaint();
  };
  /** The frame whose title or edge is under the pointer (select tool). */
  const frameHoverRef = useRef<string | null>(null);
  const spaceRef = useRef(false);
  const camReadyRef = useRef(false);
  const checkAfterLassoRef = useRef(false);
  const mathTokenRef = useRef(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const kanbanEditorRef = useRef<KanbanEditorHandle>(null);
  const graphEditorRef = useRef<GraphEditorHandle>(null);
  /** Where a drag turning a 3D graph was last. */
  const turnRef = useRef<{ x: number; y: number } | null>(null);
  /** Drawing and to-do board effects (created before the first paint, below). */
  const fxRef = useRef<ElementEffects | null>(null);
  const kanbanFxRef = useRef<KanbanEffects | null>(null);
  /** Elements as of the last change we compared, to see what arrived and what left. */
  const seenRef = useRef<Map<string, CanvasElement> | null>(null);
  /** Added by drawing or typing here: already on screen, so no entrance. */
  const ownAddsRef = useRef(new Set<string>());
  /** Removed in a way that already showed it going (the eraser, emptying a text). */
  const quietRemovesRef = useRef(new Set<string>());
  const openedRef = useRef(false);
  /** Flashcards turning over: when each flip started (performance.now()). */
  const flipsRef = useRef(new Map<string, number>());
  const reduceMotion = useReducedMotion();
  const reduceMotionRef = useRef(reduceMotion);
  useEffect(() => {
    reduceMotionRef.current = reduceMotion;
  }, [reduceMotion]);
  const effect: DrawEffect = reduceMotion ? "off" : drawEffect;
  const cardEffects = !reduceMotion && boardEffects;

  useLayoutEffect(() => {
    camRef.current = cam;
    elementsRef.current = elements;
    propsRef.current = {
      background,
      paper,
      images,
      tool,
      style,
      selected,
      lassoRegion,
      editingId: editing?.id ?? null,
      graphPreview,
      peers,
      peerDrafts,
      readOnly,
      hiddenLayers,
    };
  });

  const env: RenderEnv = {
    getImage: (id) => propsRef.current.images?.get(id) ?? null,
    getMedia: (el) => propsRef.current.images?.media(el) ?? null,
    // The paint callback keeps the first env, so read the drag as it happens.
    get draggingCardId() {
      const inter = interRef.current;
      return inter.kind === "card" && inter.active ? inter.cardId : null;
    },
    get kanbanFx() {
      return kanbanFxRef.current;
    },
    frameLabel: (el) => el.title,
    // On chalkboard paper, ink is drawn as chalk (the painter draws the paper itself).
    get chalk() {
      return propsRef.current.paper === "chalkboard";
    },
    flashcardFlip: (id) => {
      const start = flipsRef.current.get(id);
      if (start === undefined) return null;
      const t = (performance.now() - start) / FLIP_MS;
      if (t >= 1) {
        flipsRef.current.delete(id);
        return null;
      }
      return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    },
    // Physics labs play on a loop (a still with reduced motion), their 3D drawn by the shared stage.
    labTime: (el) => (reduceMotionRef.current ? posterTime(labRun(el)) : loopTime(labRun(el), performance.now() / 1000, el.speed)),
    labFrame: (el, t, w, h) => labStageRef.current?.frame(el, t, w, h) ?? null,
    // Selected frames and the one under the pointer: drawn stronger.
    get activeFrameIds() {
      const ids = new Set(propsRef.current.selected);
      if (frameHoverRef.current) ids.add(frameHoverRef.current);
      return ids;
    },
  };
  /** For pictures of the board (checking maths, flashcards): no frame outlines. */
  const pictureEnv = (): RenderEnv => ({ getImage: env.getImage, getMedia: env.getMedia, labFrame: env.labFrame });

  // ------------------------------------------------------------- helpers

  /** The canvas's size in CSS pixels. */
  const canvasSize = (): Size => {
    const canvas = canvasRef.current;
    const dpr = window.devicePixelRatio || 1;
    return { w: (canvas?.width ?? 0) / dpr, h: (canvas?.height ?? 0) / dpr };
  };
  const screenToWorld = (sx: number, sy: number): Point => camRef.current.toWorld(sx, sy);
  const worldToScreen = (p: Point): Point => camRef.current.toScreen(p);
  const eventPoint = (e: { clientX: number; clientY: number }) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { sx: e.clientX - r.left, sy: e.clientY - r.top };
  };

  /** Elements as currently shown (with in-progress moves/resizes applied). */
  /** Elements on layers showing on this screen. */
  const showing = (list: readonly CanvasElement[]) => {
    const h = propsRef.current.hiddenLayers;
    return h?.size ? list.filter((e) => !h.has(layerOf(e))) : list;
  };
  const liveElements = () => {
    let o = overridesRef.current;
    const g = propsRef.current.graphPreview;
    if (!o && !g) return showing(elementsRef.current);
    // Lines attached to what's being moved follow it (src/lib/canvas/connectors.ts).
    if (o && o.size) {
      const fixes = connectorFixes(elementsRef.current, o);
      if (fixes.length) {
        o = new Map(o);
        for (const f of fixes) o.set(f.id, f);
      }
    }
    return showing(elementsRef.current.map((e) => o?.get(e.id) ?? (g && e.id === g.id ? g : e)));
  };

  const selectionBox = (ids: readonly string[]): Rect | null => {
    if (ids.length === 0) return null;
    const set = new Set(ids);
    return unionRects(liveElements().filter((e) => set.has(e.id)).map(elementBounds));
  };

  // ------------------------------------------------------------ rendering

  const [painter] = useState(() => new BoardPainter());
  const paint = painter.paint;
  const schedulePaint = painter.schedule;

  /** One painted frame's worth of the board, read from refs (so the painter never needs remaking). */
  const readFrame = (): PaintFrame | null => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return null;
    const p = propsRef.current;
    const inter = interRef.current;
    const hidden = hiddenRef.current;
    const elements = liveElements();
    const hover = hoverRef.current;
    return {
      canvas,
      paperCanvas: paperRef.current,
      paper: p.paper ?? "dots",
      guides: guidesRef.current,
      guidePointer: hoverRef.current,
      gridReadout: gridReadoutRef.current,
      measure:
        inter.kind === "draw" && inter.session.edgeOf === "ruler" && inter.session.draft.type === "stroke"
          ? strokeSpan(inter.session.draft.points)
          : null,
      wrap,
      cam: camRef.current,
      background: p.background,
      env,
      elements,
      skip: p.editingId ? new Set([...hidden, p.editingId]) : hidden,
      // A fresh copy each frame, so render caches never hold a half-finished shape.
      draft: inter.kind === "draw" ? inter.session.snapshot() : null,
      // With the mirror pen, its copies are drawn as it grows.
      peerDrafts: [...drawnPeerDrafts(), ...mirroredDrafts(inter)],
      fx: fxRef.current,
      overlay: {
        interaction: inter,
        elements,
        committed: elementsRef.current,
        selected: p.selected,
        selectionBox: selectionBox(p.selected),
        lassoRegion: p.lassoRegion,
        eraser: p.tool === "eraser" && hover && !spaceRef.current ? { at: hover, size: p.style.eraserSize } : null,
        peers: p.peers,
        avatar: (peer) => (peer.avatarUrl ? AvatarImages.shared.get(peer.avatarUrl, schedulePaint) : null),
        found: foundNow(foundRef.current),
        view: camRef.current.view(canvasSize()),
        now: frameNow(),
        spots: [...(spotRef.current ? [spotRef.current] : []), ...p.peers.flatMap((peer) => (peer.spot ? [peer.spot] : []))],
        laser,
        symmetry:
          p.tool === "pen" && p.style.symmetry !== "off" && symCenterRef.current && !p.readOnly
            ? { mode: p.style.symmetry, center: symCenterRef.current }
            : null,
        snap: inter.kind === "move" ? snapLinesRef.current : null,
      },
    };
  };

  /** The mirror pen's copies of a stroke being drawn (or finished: `el`). */
  const mirrored = (el: CanvasElement): CanvasElement[] => {
    const p = propsRef.current;
    const c = symCenterRef.current;
    if (el.type !== "stroke" || p.tool !== "pen" || p.style.symmetry === "off" || !c) return [];
    return mirrorCopies(el.points, p.style.symmetry, c).map((points) => ({ ...el, id: newId(), points }));
  };
  const mirroredDrafts = (inter: Interaction): CanvasElement[] =>
    inter.kind === "draw" && inter.session.freehand ? mirrored(inter.session.snapshot()) : [];

  /** Ids on the board now, for telling which peers' drafts have landed. */
  const elementIdsRef = useRef<Set<string>>(new Set());
  useLayoutEffect(() => {
    elementIdsRef.current = new Set(elements.map((e) => e.id));
  }, [elements]);
  // A draft whose finished element never comes (someone's click, not a stroke) goes after a moment.
  useEffect(() => {
    if (!peers.length) return;
    const t = setTimeout(schedulePaint, 1700);
    return () => clearTimeout(t);
  }, [peers, schedulePaint]);
  /**
   * Other people's strokes and shapes as they draw them. Each is noted as
   * already on screen, so it doesn't play an entrance when it lands.
   */
  const drawnPeerDrafts = () => {
    const drafts = propsRef.current.peerDrafts;
    if (!drafts) return [];
    const ids = elementIdsRef.current;
    const list = drafts.visible((id) => ids.has(id));
    for (const d of list) ownAddsRef.current.add(d.id);
    return list;
  };
  useLayoutEffect(() => painter.connect(readFrame));

  useEffect(() => {
    schedulePaint();
  }, [elements, cam, selected, lassoRegion, editing, imageVersion, background, paper, tool, style, ready, graphPreview, peers, schedulePaint]);

  // ------------------------------------------------------------ effects

  /** The part of the drawing on screen, in world coordinates. */
  const viewRect = useCallback((): Rect => camRef.current.view(canvasSize()), []);

  // Made before the first paint, so a drawing that's opening stays hidden until its replay starts.
  useLayoutEffect(() => {
    const fx = new ElementEffects(effect, schedulePaint);
    const kanban = new KanbanEffects(cardEffects, schedulePaint);
    fxRef.current = fx;
    kanbanFxRef.current = kanban;
    const release = setTimeout(() => fx.release(), 2500);
    return () => {
      clearTimeout(release);
      fx.dispose();
      kanban.dispose();
      fxRef.current = null;
      kanbanFxRef.current = null;
    };
    // Made once per board; setting changes go through the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schedulePaint]);

  useEffect(() => fxRef.current?.setEffect(effect), [effect]);
  useEffect(() => kanbanFxRef.current?.setEnabled(cardEffects), [cardEffects]);

  // The drawing opened: once it's loaded and has a size, replay what's in view.
  useLayoutEffect(() => {
    if (openedRef.current || !ready || viewport.w === 0) return;
    openedRef.current = true;
    fxRef.current?.open(elementsRef.current, viewRect(), camRef.current.z);
  }, [ready, viewport.w, viewRect]);

  // What arrived and what left since last time: they come and go with the effect.
  useLayoutEffect(() => {
    if (!ready) return;
    const next = new Map(elements.map((e) => [e.id, e] as const));
    const prev = seenRef.current;
    seenRef.current = next;
    if (!prev) return;
    const own = ownAddsRef.current;
    const quiet = quietRemovesRef.current;
    const added: CanvasElement[] = [];
    for (const el of elements) if (!prev.has(el.id) && !own.delete(el.id)) added.push(el);
    const removed: CanvasElement[] = [];
    for (const [id, el] of prev) if (!next.has(id) && !quiet.delete(id)) removed.push(el);
    const fx = fxRef.current;
    if (fx?.enabled && (added.length > 0 || removed.length > 0)) {
      const view = viewRect();
      if (added.length) fx.enterMany(added, view, camRef.current.z);
      if (removed.length) fx.leaveMany(removed, view);
    }
    // A flashcard turned over, here or by someone else: it flips as you watch.
    if (!reduceMotion) {
      let flipped = false;
      for (const el of elements) {
        const before = prev.get(el.id);
        if (el.type === "flashcard" && before?.type === "flashcard" && before.side !== el.side) {
          flipsRef.current.set(el.id, performance.now());
          flipped = true;
        }
      }
      if (flipped) {
        const tick = () => {
          schedulePaint();
          if (flipsRef.current.size) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }
    }
    const kanban = kanbanFxRef.current;
    if (kanban) {
      for (const el of elements) {
        const before = prev.get(el.id);
        if (el.type === "kanban" && before?.type === "kanban" && before !== el) kanban.change(before, el);
      }
    }
  }, [elements, ready, viewRect, reduceMotion, schedulePaint]);

  // Ease other people's cursors toward their latest position.
  useEffect(() => {
    if (!peers.some((p) => p.cursor)) return;
    let raf = 0;
    const tick = () => {
      if (painter.cursors.moving) schedulePaint();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [peers, painter, schedulePaint]);

  // GIFs animate and playing videos show new frames: a light loop while any are on the board.
  const hasMedia = elements.some((e) => e.type === "gif" || e.type === "video" || e.type === "voice");
  useEffect(() => {
    if (!hasMedia || !images) return;
    let raf = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const canvas = canvasRef.current;
      if (!canvas) return;
      const c = camRef.current;
      const dpr = window.devicePixelRatio || 1;
      const view = { x: c.x, y: c.y, w: canvas.width / dpr / c.z, h: canvas.height / dpr / c.z };
      const visible = new Set<string>();
      const onBoard = new Set<string>();
      for (const el of elementsRef.current) {
        if (el.type !== "gif" && el.type !== "video" && el.type !== "voice") continue;
        onBoard.add(el.assetId);
        if (rectsIntersect(elementBounds(el), view)) visible.add(el.assetId);
      }
      if (images.tick(now, visible, onBoard)) schedulePaint();
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      // Nothing left to play (or leaving): stop any sound.
      images.tick(performance.now(), new Set(), new Set());
    };
  }, [hasMedia, images, schedulePaint]);

  // Physics labs: load the 3D (three.js) once there's a lab, and keep the ones in view playing.
  const labStageRef = useRef<LabStage | null>(null);
  const labIds = elements
    .filter((e) => e.type === "lab")
    .map((e) => e.id)
    .join(",");
  useEffect(() => {
    if (!labIds) return;
    let live = true;
    let raf = 0;
    // A custom lab's run arrives from its worker: draw it then.
    const unlisten = LabEngine.shared.onRun(schedulePaint);
    void import("@/components/lab/lab-stage").then(({ LabStage }) => {
      if (!live) return;
      // The app's one 3D stage for labs (loaded with three.js once there is a lab).
      labStageRef.current = LabStage.shared;
      labStageRef.current.prune(new Set(labIds.split(",")));
      schedulePaint();
      if (reduceMotion) return;
      const tick = () => {
        raf = requestAnimationFrame(tick);
        const canvas = canvasRef.current;
        if (!canvas || document.hidden) return;
        const c = camRef.current;
        const dpr = window.devicePixelRatio || 1;
        const view = { x: c.x, y: c.y, w: canvas.width / dpr / c.z, h: canvas.height / dpr / c.z };
        if (elementsRef.current.some((el) => el.type === "lab" && rectsIntersect(elementBounds(el), view))) schedulePaint();
      };
      raf = requestAnimationFrame(tick);
    });
    return () => {
      live = false;
      unlisten();
      cancelAnimationFrame(raf);
    };
  }, [labIds, reduceMotion, schedulePaint]);
  // Leaving the board lets its labs go from the shared stage (it keeps its renderer for the next board).
  useEffect(() => () => labStageRef.current?.prune(new Set()), []);

  // Share this tab's selection with the others.
  useEffect(() => {
    onSelectionChange?.(selected);
  }, [selected, onSelectionChange]);

  // Equations typeset in the background; repaint as each one is ready.
  useEffect(() => subscribeMath(schedulePaint), [schedulePaint]);

  useEffect(() => () => painter.dispose(), [painter]);

  // Re-measure text once web fonts (Caveat, Public Sans) are ready.
  useEffect(() => {
    const onFonts = () => {
      resetTextMetrics();
      // Mind maps were laid out with the fallback font's widths: lay them out again.
      clearMindmapCache();
      schedulePaint();
    };
    void document.fonts?.ready.then(onFonts);
    document.fonts?.addEventListener?.("loadingdone", onFonts);
    return () => document.fonts?.removeEventListener?.("loadingdone", onFonts);
  }, [schedulePaint]);

  // ------------------------------------------------------------- camera

  const cameraMemory = useMemo(() => new CameraMemory(drawingId), [drawingId]);

  const applyCam = useCallback(
    (next: Camera) => {
      camRef.current = next;
      setCam(next);
      schedulePaint();
      // The study buddies walking on the canvas follow it in the same frame.
      publishView(next);
    },
    [schedulePaint],
  );
  useEffect(() => () => publishView(null), []);
  // …and what's drawn, so they can keep off it.
  useEffect(() => publishScene(elements), [elements]);
  useEffect(() => () => publishScene(null), []);

  /** Zoom to `z`, keeping what's under the screen point (sx, sy) in place. */
  const zoomAt = useCallback(
    (sx: number, sy: number, z: number) => applyCam(camRef.current.zoomedAt(sx, sy, z)),
    [applyCam],
  );

  /** Fit a rectangle on screen (zoomed in no further than `maxZ`), beside a panel covering the right. */
  const zoomToRect = useCallback(
    (r: Rect | null, maxZ = 1, coveredRight = 0) => {
      if (!canvasRef.current || !r) return;
      applyCam(Camera.fitting(r, canvasSize(), maxZ, coveredRight));
    },
    [applyCam],
  );

  // Remember the view per drawing (per device): debounced while moving,
  // and flushed when leaving so a quick navigation doesn't lose it.
  const saveCamera = useCallback(() => {
    if (camReadyRef.current) cameraMemory.save(camRef.current);
  }, [cameraMemory]);

  useEffect(() => {
    const t = setTimeout(saveCamera, 300);
    return () => clearTimeout(t);
  }, [cam, saveCamera]);

  useEffect(() => {
    window.addEventListener("pagehide", saveCamera);
    return () => {
      window.removeEventListener("pagehide", saveCamera);
      saveCamera();
    };
  }, [saveCamera]);

  // Canvas size follows its container; the first measurement also sets up
  // the camera (saved view, or fit the drawing on first open).
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      setViewport({ w: width, h: height });
      if (!camReadyRef.current && width > 0 && height > 0) {
        camReadyRef.current = true;
        const saved = cameraMemory.load();
        if (saved) {
          applyCam(saved);
        } else {
          const b = contentBounds(elementsRef.current);
          if (b) zoomToRect(padRect(b, 40), 1);
          else applyCam(new Camera(-width / 2 + 200, -80, 1));
        }
      }
      paint();
    });
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [applyCam, zoomToRect, paint, cameraMemory]);

  /** A graph being explored: dragging inside it pans its window, scrolling zooms. */
  const [exploring, setExploring] = useState<string | null>(null);
  const exploreId = !readOnly && exploring && selected.length === 1 && selected[0] === exploring ? exploring : null;
  const exploreRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    exploreRef.current = exploreId;
  });
  const zoomCommit = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Wheel: pan by default, zoom with Ctrl/⌘ (also what trackpad pinch sends).
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const onWheel = (e: WheelEvent) => {
      if (isEditableTarget(e.target) && !(e.target as HTMLElement).closest("canvas")) {
        if ((e.target as HTMLElement).closest("[data-scrollable]")) return;
      }
      e.preventDefault();
      const r = wrap.getBoundingClientRect();
      const c = camRef.current;
      // Over a graph being explored, the wheel zooms the graph (kept after a moment's pause).
      const gid = exploreRef.current;
      if (gid) {
        const at = c.toWorld(e.clientX - r.left, e.clientY - r.top);
        const g = (overridesRef.current?.get(gid) as GraphElement | undefined) ?? elementsRef.current.find((el) => el.id === gid);
        if (g?.type === "graph" && at.x >= g.x && at.x <= g.x + g.w && at.y >= g.y && at.y <= g.y + g.h) {
          const delta = clamp(e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY, -60, 60);
          overridesRef.current = new Map([[gid, zoomGraph(g, plotRect(g, graphFont(g)), at, Math.exp(-delta * 0.01))]]);
          schedulePaint();
          if (zoomCommit.current) clearTimeout(zoomCommit.current);
          zoomCommit.current = setTimeout(() => {
            const now = overridesRef.current?.get(gid);
            if (now) dispatch({ type: "update", elements: [now] });
            overridesRef.current = null;
          }, 350);
          return;
        }
      }
      if (e.ctrlKey || e.metaKey) {
        const delta = clamp(e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY, -60, 60);
        zoomAt(e.clientX - r.left, e.clientY - r.top, c.z * Math.exp(-delta * 0.01));
      } else {
        const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
        const dy = e.shiftKey && !e.deltaX ? 0 : e.deltaY;
        const unit = e.deltaMode === 1 ? 16 : 1;
        applyCam(c.panned(dx * unit, dy * unit));
      }
    };
    wrap.addEventListener("wheel", onWheel, { passive: false });
    return () => wrap.removeEventListener("wheel", onWheel);
    // The rest is read from refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applyCam, zoomAt]);

  // --------------------------------------------------------- text editing

  const commitText = useCallback(() => {
    setEditing((cur) => {
      if (!cur) return null;
      const text = cur.text.replace(/\s+$/, "");
      if (!text) {
        if (cur.existing) {
          quietRemovesRef.current.add(cur.existing.id);
          dispatch({ type: "remove", ids: [cur.existing.id] });
        }
      } else if (cur.existing) {
        if (text !== cur.existing.text) dispatch({ type: "update", elements: [{ ...cur.existing, text }] });
      } else {
        const s = propsRef.current.style;
        ownAddsRef.current.add(cur.id);
        dispatch({
          type: "add",
          elements: [
            {
              id: cur.id,
              type: "text",
              x: round1(cur.x),
              y: round1(cur.y),
              text,
              color: s.color,
              fontSize: s.fontSize,
              font: s.font,
            },
          ],
        });
      }
      return null;
    });
  }, [dispatch]);

  const startEditing = (p: Point, existing: TextElement | null) => {
    if (editing) commitText();
    setSelected([]);
    setLassoRegion(null);
    const s = propsRef.current.style;
    // Click places the middle of the first line at the cursor.
    setEditing(
      existing
        ? { id: existing.id, existing, x: existing.x, y: existing.y, text: existing.text }
        : { id: newId(), existing: null, x: p.x, y: p.y - (s.fontSize * TEXT_LINE_HEIGHT) / 2, text: "" },
    );
  };

  useEffect(() => {
    if (editing) requestAnimationFrame(() => textareaRef.current?.focus());
  }, [editing?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------- equations and graphs

  const openEquation = (at: Point, existing: MathElement | null) => {
    if (editing) commitText();
    setLassoRegion(null);
    setMath(null);
    setSelected(existing ? [existing.id] : []);
    setEquation({ at, existing });
  };

  const submitEquation = (v: EquationValue) => {
    const cur = equation;
    setEquation(null);
    if (!cur) return;
    const fit = (size: number) => ({
      w: Math.max(0.1, v.layout.width * size),
      h: Math.max(0.1, v.layout.height * size),
    });
    if (cur.existing) {
      const el = cur.existing;
      if (el.source === v.source && el.syntax === v.syntax) return;
      dispatch({ type: "update", elements: [{ ...el, syntax: v.syntax, source: v.source, ...fit(el.size) }] });
      return;
    }
    const s = propsRef.current.style;
    const size = s.fontSize;
    const { w, h } = fit(size);
    const el: MathElement = {
      id: newId(),
      type: "math",
      syntax: v.syntax,
      source: v.source,
      color: s.color,
      x: round1(cur.at.x),
      y: round1(cur.at.y - h / 2),
      size,
      w,
      h,
    };
    dispatch({ type: "add", elements: [el] });
  };

  const insertMath = async (value: Pick<MathElement, "syntax" | "source">) => {
    const layout = await typesetMath(texSource(value));
    const s = propsRef.current.style;
    const c = camRef.current;
    const size = Math.max(16, s.fontSize);
    const w = Math.max(0.1, layout.width * size);
    const h = Math.max(0.1, layout.height * size);
    const center = { x: c.x + viewport.w / 2 / c.z, y: c.y + viewport.h / 2 / c.z };
    // In the middle of the view, moved down past anything already there.
    let at = { x: round1(center.x - w / 2), y: round1(center.y - h / 2) };
    const boxes = elementsRef.current.filter((e) => e.type !== "eraser").map(elementBounds);
    for (let i = 0; i < 12; i++) {
      const box = padRect({ ...at, w, h }, 12);
      const hit = boxes.find((r) => rectsIntersect(r, box));
      if (!hit) break;
      at = { x: at.x, y: round1(hit.y + hit.h + 24) };
    }
    const el: MathElement = {
      id: newId(),
      type: "math",
      syntax: value.syntax,
      source: value.source,
      color: s.color === "#ffffff" ? "#201f24" : s.color,
      x: at.x,
      y: at.y,
      size,
      w,
      h,
    };
    dispatch({ type: "add", elements: [el] });
    setSelected([el.id]);
    setLassoRegion(null);
    setTool("select");
  };

  /** Close the graph editor, saving what it shows (or not, when cancelled). */
  const finishGraphEdit = (save: boolean, next?: GraphElement) => {
    const original = graphEdit;
    const result = next ?? graphPreview;
    setGraphEdit(null);
    setGraphPreview(null);
    if (!original) return;
    if (save && result && JSON.stringify(result) !== JSON.stringify(original)) {
      dispatch({ type: "update", elements: [result] });
    }
    setSelected([original.id]);
    if (["graph", "numberline", "coordgrid"].includes(propsRef.current.tool)) setTool("select");
  };

  const openGraph = (el: GraphElement) => {
    if (editing) commitText();
    setLassoRegion(null);
    setMath(null);
    setSelected([el.id]);
    setGraphPreview(null);
    setGraphEdit(el);
  };

  // ---------------------------------------------------------- to-do boards

  const openKanban = (edit: KanbanEdit) => {
    if (editing) commitText();
    setLassoRegion(null);
    setMath(null);
    setSelected([edit.boardId]);
    setKanbanEdit({ ...edit, newCardId: newId() });
  };

  /** Put a new board where the pointer is, sized to look the same at any zoom, and ask for its first card. */
  const placeKanban = (p: Point) => {
    const board = newBoardAt(p, camRef.current.z);
    dispatch({ type: "add", elements: [board] });
    setTool("select");
    openKanban({ mode: "card", boardId: board.id, columnId: board.columns[0].id, cardId: null });
  };

  const runClick = (click: ClickAction) => {
    if (click.kind === "add-card") {
      openKanban({ mode: "card", boardId: click.boardId, columnId: click.columnId, cardId: null });
      return;
    }
    const el = elementsRef.current.find((e) => e.id === click.id);
    if (click.kind === "cue") {
      if (el?.type !== "text" || !el.cue) return;
      const { media, t } = el.cue;
      const player = elementsRef.current.find((e) => (e.type === "voice" || e.type === "video") && e.assetId === media);
      if (player && (player.type === "voice" || player.type === "video")) propsRef.current.images?.playFrom(player, t);
      else toast.info("The recording for this isn't on the board any more.", { id: "cue" });
      return;
    }
    if (el && (el.type === "gif" || el.type === "video" || el.type === "voice")) propsRef.current.images?.toggle(el);
  };

  // ---------------------------------------------------------- math check

  const runCheck = useCallback(
    async (region: Rect, polygon: Point[] | null) => {
      const token = ++mathTokenRef.current;
      // What's being checked: things whose middle is in the region (and inside the loop, for a lasso).
      const inside = elementsRef.current.filter((e) => {
        const b = elementBounds(e);
        const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
        return c.x >= region.x && c.x <= region.x + region.w && c.y >= region.y && c.y <= region.y + region.h && (!polygon || pointInPolygon(c, polygon));
      });
      const lines = writingLines(inside);
      const req: MathRequest = { region, polygon, token, lines, ids: inside.map((e) => e.id) };
      setMath({ req, state: { status: "loading" } });
      const dataUrl = mathCheckImage(elementsRef.current, propsRef.current.background, region, polygon, pictureEnv(), lines);

      try {
        const result = await onCheckMath(dataUrl, lines.length > 1 ? lines.length : 0);
        if (mathTokenRef.current === token) setMath({ req, state: { status: "done", result } });
      } catch (err) {
        if (mathTokenRef.current === token) {
          setMath({
            req,
            state: { status: "error", error: err instanceof Error ? err.message : "Checking failed." },
          });
        }
      }
    },
    // env reads refs only
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onCheckMath],
  );

  /**
   * Turn the selected handwriting into typed maths: each line of writing is
   * read by the AI and becomes an equation where it was written, in the
   * same colour and about the same size. One undo brings the handwriting back.
   */
  const [readingMath, setReadingMath] = useState(false);

  /**
   * Graph it: the selected equations (handwriting read by the AI, or typed
   * maths read as it is) become lines on a new graph beside them, ready to
   * explore: drag inside it to move around, scroll to zoom.
   */
  const [graphing, setGraphing] = useState(false);
  /** Sketch to simulation: the selected drawing read by the AI, simulated over the top of it. */
  const [simulating, setSimulating] = useState(false);
  const simulateSelection = async () => {
    if (simulating || !onSimulate) return;
    if (mathCheckLocked) return void onLocked?.("math-check");
    const ids = new Set(selected);
    const chosen = elementsRef.current.filter((e) => ids.has(e.id) && e.type !== "sim" && e.type !== "frame");
    const box = unionRects(chosen.map(elementBounds));
    if (!box) return;
    const region = padRect(box, Math.max(16, Math.min(box.w, box.h) * 0.06));
    const image = mathCheckImage(chosen, propsRef.current.background, region, null, pictureEnv());
    setSimulating(true);
    toast.loading("Reading the diagram…", { id: "simulate" });
    try {
      const model = await onSimulate(image);
      if (!model) {
        toast.info("Couldn't see a circuit or a force diagram there. Draw the symbols clearly, with values written beside them.", { id: "simulate" });
        return;
      }
      const el: CanvasElement = { id: newId(), type: "sim", x: round1(region.x), y: round1(region.y), w: round1(region.w), h: round1(region.h), model };
      ownAddsRef.current.add(el.id);
      dispatch({ type: "add", elements: [el] });
      setSelected([el.id]);
      setLassoRegion(null);
      toast.success(model.kind === "circuit" ? "It's live: change values and flip switches in the panel." : "It's live: change the forces in the panel.", { id: "simulate" });
      onOpenSim?.(el.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't read that diagram.", { id: "simulate" });
    } finally {
      setSimulating(false);
    }
  };

  // ---------------------------------------------- code you write by hand that runs

  /**
   * Run code: handwriting read by the AI (Python or pseudocode), a typed text, or a Python
   * code block, run a step at a time on a card beside it. The written line that's running
   * lights up as it goes.
   */
  const [readingCode, setReadingCode] = useState(false);
  const runCodeSelection = async () => {
    if (readingCode) return;
    const ids = new Set(selected);
    const chosen = elementsRef.current.filter((e) => ids.has(e.id) && e.type !== "trace" && e.type !== "sim" && e.type !== "frame");
    const box = unionRects(chosen.map(elementBounds));
    if (!box) return;
    const place = (fields: Omit<TraceElement, "id" | "type" | "x" | "y" | "w" | "h">, sketch: Rect, message: string) => {
      const at = traceBoxFor(sketch);
      const el: TraceElement = { id: newId(), type: "trace", x: round1(at.x), y: round1(at.y), w: round1(at.w), h: round1(at.h), ...fields };
      ownAddsRef.current.add(el.id);
      dispatch({ type: "add", elements: [el] });
      // Nothing selected (its toolbar would cover the card), and both in view beside the panel.
      setSelected([]);
      setLassoRegion(null);
      const both = unionRects([sketch, at])!;
      const cam = camRef.current;
      const s = cam.toScreen(both);
      const size = canvasSize();
      const PANEL = 430;
      if (s.x < 8 || s.y < 8 || s.x + both.w * cam.z > size.w - PANEL || s.y + both.h * cam.z > size.h - 8) zoomToRect(padRect(both, 24), cam.z, PANEL);
      toast.success(message, { id: "run-code" });
      onOpenTrace?.(el.id);
    };
    const only = chosen.length === 1 ? chosen[0] : null;
    // Typed code: no AI needed.
    if (only?.type === "code") {
      if (only.lang !== "python") return void toast.info("Stepping through works for Python code.", { id: "run-code" });
      const sketch = { x: only.x, y: only.y, w: only.w, h: only.h };
      const spans = codeLineSpans(only);
      return place({ source: only.source, sketch: roundBox(sketch), written: spans, map: spans.map((_, i) => i) }, sketch, "Step through it with the arrows in the panel.");
    }
    if (only?.type === "text") {
      return place({ source: only.text }, box, "Step through it with the arrows in the panel.");
    }
    if (!onReadCode) return;
    if (mathCheckLocked) return void onLocked?.("math-check");
    const region = padRect(box, Math.max(12, Math.min(box.w, box.h) * 0.04));
    const image = mathCheckImage(chosen, propsRef.current.background, region, null, pictureEnv());
    setReadingCode(true);
    toast.loading("Reading the code…", { id: "run-code" });
    try {
      const read = await onReadCode(image);
      if (!read) {
        toast.info("Couldn't see code there. Write Python or pseudocode a line at a time, with clear indents.", { id: "run-code" });
        return;
      }
      place(
        { source: read.source, sketch: roundBox(region), written: read.written, map: read.map, ...(read.pseudo ? { pseudo: true } : {}) },
        region,
        read.pseudo ? "Turned into Python and ready: step through it in the panel." : "Ready: step through it in the panel.",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't read that code.", { id: "run-code" });
    } finally {
      setReadingCode(false);
    }
  };
  // Stepping through (or playing): paint the new step.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => onTraceChange(() => schedulePaint()), []);

  // ---------------------------------------------- simulations follow their sketch

  /** The sketch in a box: ink, lines and shapes touching it. */
  const sketchIn = (box: Rect, list: readonly CanvasElement[]) =>
    list.filter((e) => SKETCHY.has(e.type) && !(e.type === "stroke" && e.fill) && rectsIntersect(elementBounds(e), box));
  /** What the sketch in a box is: which pieces, where. A change means it's been drawn on. */
  const sketchKey = (box: Rect, list: readonly CanvasElement[]) =>
    sketchIn(box, list)
      .map((e) => {
        const b = elementBounds(e);
        // Relative to the box: moving the sketch and its simulation together isn't a change.
        return `${e.id}:${Math.round(b.x - box.x)},${Math.round(b.y - box.y)},${Math.round(b.w)},${Math.round(b.h)}`;
      })
      .join("|");
  const simBox = (el: { x: number; y: number; w: number; h: number }) => ({ x: el.x, y: el.y, w: el.w, h: el.h });
  const simSeenRef = useRef(new Map<string, string>());
  const simTimersRef = useRef(new Map<string, number>());
  useEffect(() => () => simTimersRef.current.forEach((t) => clearTimeout(t)), []);

  /** Read a simulation's sketch again, keeping what the student changed; the box follows the sketch. */
  const rereadSim = async (id: string) => {
    const sim = elementsRef.current.find((e): e is SimElement => e.id === id && e.type === "sim");
    if (!sim || !onSimulate || readOnly || isRereading(id)) return;
    if (mathCheckLocked) return void onLocked?.("math-check");
    const parts = sketchIn(simBox(sim), elementsRef.current);
    const box = unionRects(parts.map(elementBounds));
    if (!box) return;
    const region = padRect(box, Math.max(16, Math.min(box.w, box.h) * 0.06));
    const image = mathCheckImage(parts, propsRef.current.background, region, null, pictureEnv());
    setRereading(id, true);
    schedulePaint();
    try {
      const model = await onSimulate(image);
      const now = elementsRef.current.find((e): e is SimElement => e.id === id && e.type === "sim");
      if (!now) return;
      if (!model) {
        toast.info("The changed sketch couldn't be read as a diagram, so the simulation stays as it was.", { id: "simulate" });
        return;
      }
      const next = { ...now, model: mergeRead(now.model, model), x: round1(region.x), y: round1(region.y), w: round1(region.w), h: round1(region.h) };
      simSeenRef.current.set(id, sketchKey(simBox(next), elementsRef.current));
      dispatch({ type: "update", elements: [next] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't read the sketch again.", { id: "simulate" });
    } finally {
      setRereading(id, false);
      schedulePaint();
    }
  };

  // Drawing on (or rubbing out) the sketch under a simulation reads it again, after a pause.
  useEffect(() => {
    if (readOnly || !onSimulate) return;
    for (const el of elements) {
      if (el.type !== "sim" || el.auto === false) continue;
      const key = sketchKey(simBox(el), elements);
      const before = simSeenRef.current.get(el.id);
      simSeenRef.current.set(el.id, key);
      if (before === undefined || before === key) continue;
      // Only for this tab's own drawing: everyone else's tab leaves it to them.
      if (performance.now() - localEditAt.current > 2000) continue;
      clearTimeout(simTimersRef.current.get(el.id));
      simTimersRef.current.set(
        el.id,
        window.setTimeout(() => void rereadSim(el.id), SIM_REREAD_MS),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elements]);

  const graphSelection = async () => {
    if (graphing) return;
    const ids = new Set(selected);
    const chosen = elementsRef.current.filter((e) => ids.has(e.id));
    const fns: GraphFunction[] = [];
    for (const m of chosen) {
      if (m.type !== "math" || m.syntax === "chem") continue;
      const f = equationToFn(m.source, m.syntax, GRAPH_INK[fns.length % GRAPH_INK.length]);
      if (f) fns.push(f);
    }
    const strokes = chosen.filter((e): e is StrokeElement => e.type === "stroke");
    if (strokes.length && onReadMath) {
      if (mathCheckLocked) return void onLocked?.("math-check");
      const lines = writingLines(strokes);
      const region = padRect(unionRects(strokes.map(elementBounds))!, 16);
      const image = mathCheckImage(strokes, propsRef.current.background, region, null, pictureEnv(), lines);
      setGraphing(true);
      toast.loading("Reading the equation…", { id: "graph-it" });
      try {
        const read = await onReadMath(image, lines.length);
        for (const r of read) {
          const color = GRAPH_INK[fns.length % GRAPH_INK.length];
          const f = (r.typed ? equationToFn(r.typed, "plain", color) : null) ?? (r.latex ? equationToFn(r.latex, "tex", color) : null);
          if (f) fns.push(f);
        }
        toast.dismiss("graph-it");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Couldn't read that.", { id: "graph-it" });
        return;
      } finally {
        setGraphing(false);
      }
    }
    if (!fns.length) {
      toast.error("Couldn't find an equation to graph there. Write it like y = x² − 3.", { id: "graph-it" });
      return;
    }
    const box = unionRects(chosen.map(elementBounds))!;
    const h = Math.round(Math.min(640, Math.max(260, box.h * 1.4)));
    const w = Math.round(h * 1.33);
    const graph: GraphElement = { id: newId(), type: "graph", x: round1(box.x + box.w + 40), y: round1(box.y), w, h, fns: fns.slice(0, 6), ...windowFor(fns), grid: true };
    ownAddsRef.current.add(graph.id);
    dispatch({ type: "add", elements: [graph] });
    setSelected([graph.id]);
    setExploring(graph.id);
    toast.success(fns.length > 1 ? `Graphed ${fns.length} equations. Drag inside to move around, scroll to zoom.` : "Graphed. Drag inside it to move around, scroll to zoom.", { id: "graph-it" });
  };

  const convertToMaths = async () => {
    if (!onReadMath || readingMath) return;
    if (mathCheckLocked) return void onLocked?.("math-check");
    const ids = new Set(selected);
    const strokes = elementsRef.current.filter((e): e is StrokeElement => ids.has(e.id) && e.type === "stroke");
    const lines = writingLines(strokes);
    if (lines.length === 0) return;
    const region = padRect(unionRects(strokes.map(elementBounds))!, 16);
    const image = mathCheckImage(strokes, propsRef.current.background, region, null, pictureEnv(), lines);
    setReadingMath(true);
    toast.loading(lines.length > 1 ? `Typing up ${lines.length} lines…` : "Typing it up…", { id: "read-math" });
    try {
      const read = await onReadMath(image, lines.length);
      const made: CanvasElement[] = [];
      const gone = new Set<string>();
      for (const r of read) {
        const line = lines[r.line - 1];
        if (!line) continue;
        // Typed plainly when that typesets, else the LaTeX.
        let syntax: MathElement["syntax"] = "plain";
        let source = r.typed?.trim() ?? "";
        let layout = source ? await typesetMath(texSource({ syntax, source })).catch(() => null) : null;
        if (!layout && r.latex) {
          syntax = "tex";
          source = r.latex.trim();
          layout = await typesetMath(source).catch(() => null);
        }
        if (!layout || !source) continue;
        const ink = strokes.find((s) => line.ids.includes(s.id));
        const size = Math.round(Math.min(200, Math.max(10, (line.box.h * 0.78) / Math.max(0.6, layout.height))));
        const w = Math.max(0.1, layout.width * size);
        const h = Math.max(0.1, layout.height * size);
        made.push({
          id: newId(),
          type: "math",
          syntax,
          source,
          color: ink?.color ?? propsRef.current.style.color,
          x: round1(line.box.x),
          y: round1(line.box.y + (line.box.h - h) / 2),
          size,
          w,
          h,
        });
        for (const id of line.ids) gone.add(id);
      }
      toast.dismiss("read-math");
      if (made.length === 0) {
        toast.error("Couldn't read any maths there. Try writing a little larger, or select less at once.");
        return;
      }
      dispatch({ type: "replace", elements: [...elementsRef.current.filter((e) => !gone.has(e.id)), ...made] });
      setSelected(made.map((m) => m.id));
      const left = lines.length - made.length;
      toast.success(
        left > 0 ? `Typed up ${made.length} of ${lines.length} lines. The rest stays handwritten.` : made.length > 1 ? `Typed up ${made.length} lines` : "Typed up",
      );
    } catch (err) {
      toast.dismiss("read-math");
      toast.error(err instanceof Error ? err.message : "Couldn't type that up.");
    } finally {
      setReadingMath(false);
    }
  };

  /** Check whatever is selected (lasso region or selected items). */
  const checkSelection = () => {
    if (mathCheckLocked) return void onLocked?.("math-check");
    if (lassoRegion && lassoRegion.length > 2) {
      const b = polygonBounds(lassoRegion);
      if (b) return void runCheck(padRect(b, 8), lassoRegion);
    }
    const box = selectionBox(selected);
    if (box) return void runCheck(padRect(box, 16), null);
  };

  /** The selection (or lasso) as a picture: only what's selected, or everything inside the loop. */
  const captureSelection = async (): Promise<FlashcardCapture | null> => {
    const what = selectionScene(elementsRef.current, selected, lassoRegion);
    if (!what) return null;
    const picture = await regionBlob(what.scene, propsRef.current.background, what.region, what.polygon, pictureEnv());
    return picture ? { ...picture, text: textOf(what.chosen) } : null;
  };

  const askAi = () => {
    if (askAiLocked) return void onLocked?.("ai-chat");
    const what = selectionScene(elementsRef.current, selected, lassoRegion);
    if (!what) return;
    onAskAi?.({ ...chatImage(what.scene, propsRef.current.background, what.region, what.polygon, pictureEnv()), text: textOf(what.chosen) });
  };

  const makeFlashcard = async () => {
    const capture = await captureSelection();
    if (capture) onMakeFlashcard?.(capture);
  };

  /** The line the check found the first mistake on, if it could tell. */
  const mistakeOf = (m: NonNullable<typeof math>): WritingLine | null =>
    m.state.status === "done" && m.state.result.firstWrongLine ? (m.req.lines[m.state.result.firstWrongLine - 1] ?? null) : null;

  const addMathNote = (result: MathCheck) => {
    if (!math) return;
    const note = mathNote(result, math.req.region);
    dispatch({ type: "add", elements: [note] });
    setSelected([note.id]);
    setLassoRegion(null);
    setMath(null);
  };

  // ---------------------------------------------------- images, GIFs, videos

  /**
   * A PDF to write on: each page a locked picture in its own frame, stacked
   * down the board from the view (or `at`), as one change. Frames make each
   * page a page again when the board is exported as a PDF.
   */
  const insertPdf = async (file: File, at?: Point): Promise<number> => {
    const cache = propsRef.current.images;
    if (readOnly || !cache) return 0;
    const toastId = "pdf-import";
    toast.loading("Opening the PDF…", { id: toastId });
    try {
      const doc = await openPdf(file);
      try {
        const title = await pdfTitle(doc, file.name);
        const count = Math.min(doc.numPages, MAX_PDF_PAGES);
        const c = camRef.current;
        const view = c.view(canvasSize());
        const GAP = 80;
        let { order } = nextSlide(elementsRef.current);
        let y = at?.y ?? view.y + 40 / c.z;
        const made: CanvasElement[] = [];
        let first: Rect | null = null;
        for (let n = 1; n <= count; n++) {
          toast.loading(`Adding page ${n} of ${count}…`, { id: toastId });
          const pic = await pagePicture(doc, n);
          const asset = await cache.add(pic.blob);
          const w = round1(pic.width);
          const h = round1(pic.height);
          const x = round1((at?.x ?? view.x + view.w / 2) - w / 2);
          const frameEl: FrameElement = { id: newId(), type: "frame", title: count > 1 ? `${title}, page ${n}` : title, order: order++, x, y: round1(y), w, h };
          const page: CanvasElement = { id: newId(), type: "image", assetId: asset.id, x, y: round1(y), w, h, locked: true };
          made.push(frameEl, page);
          first ??= { x, y, w, h };
          y += h + GAP;
        }
        for (const m of made) ownAddsRef.current.add(m.id);
        dispatch({ type: "add", elements: made });
        setSelected([]);
        setLassoRegion(null);
        setTool("pen");
        if (first) zoomToRect(padRect(first, 24 / c.z), 1.5);
        toast.success(
          doc.numPages > count
            ? `Added the first ${count} of ${doc.numPages} pages. Split the PDF to add the rest.`
            : `Added ${count} ${count === 1 ? "page" : "pages"}. Write on ${count === 1 ? "it" : "them"} with the pen.`,
          { id: toastId },
        );
        return count;
      } finally {
        void doc.loadingTask.destroy();
      }
    } catch (err) {
      toast.error(err instanceof PdfError || err instanceof AssetError ? err.message : "Couldn't add that PDF.", { id: toastId });
      return 0;
    }
  };

  const insertFiles = useCallback(
    async (all: File[], at?: Point) => {
      const cache = propsRef.current.images;
      if (!cache || !canvasRef.current) return;
      // PDFs open as pages to write on; everything else goes on as it is.
      for (const pdf of all.filter(isPdf)) await insertPdf(pdf, at);
      const files = all.filter((f) => !isPdf(f));
      if (!files.length) return;
      const c = camRef.current;
      const view = c.view(canvasSize());
      const added = await new MediaImporter(cache).import(files, at ?? c.center(canvasSize()), view, c.z);
      if (!added.length) return;
      dispatch({ type: "add", elements: added });
      setSelected(added.map((a) => a.id));
      setLassoRegion(null);
      setTool("select");
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- insertPdf reads the board through refs
    [dispatch, setTool],
  );

  /**
   * A voice note: the recording kept (and uploaded) like any file, and a
   * player put on the board with its left end at `at`, sized for the
   * current zoom. Selection stays as it is, so drawing can go on.
   */
  const insertVoice = async (recording: Blob, info: { at: Point; duration: number; recordedAt: number }): Promise<string | null> => {
    const cache = propsRef.current.images;
    if (readOnly || !cache) return null;
    try {
      const a = await cache.addAudio(recording);
      const z = camRef.current.z;
      const w = round1(VOICE_W / z);
      const h = round1(VOICE_H / z);
      const el: CanvasElement = {
        id: newId(),
        type: "voice",
        assetId: a.id,
        duration: Math.round(info.duration * 10) / 10,
        recordedAt: Math.round(info.recordedAt),
        color: propsRef.current.style.color === "#ffffff" ? "#201f24" : propsRef.current.style.color,
        // The spot clicked is the note's play button.
        x: round1(info.at.x - h / 2),
        y: round1(info.at.y - h / 2),
        w,
        h,
      };
      ownAddsRef.current.add(el.id);
      dispatch({ type: "add", elements: [el] });
      return el.id;
    } catch (err) {
      toast.error(err instanceof AssetError ? err.message : "Couldn't keep that recording.", { id: "voice" });
      return null;
    }
  };

  /**
   * A typed-up page (Photo to board): its headings and text as text, its
   * equations typeset (plainly when that works, else the LaTeX), in one
   * column in the view, as one change. Diagrams aren't typed; they're
   * counted so the editor can say so.
   */
  const insertTypedPage = async (blocks: readonly ReadBlock[]): Promise<{ added: number; diagrams: number }> => {
    if (readOnly) return { added: 0, diagrams: 0 };
    const parts: PagePart[] = [];
    let diagrams = 0;
    for (const b of blocks) {
      if (b.kind === "diagram") diagrams++;
      else if (b.kind === "math") {
        let syntax: "plain" | "tex" = "plain";
        let source = b.typed?.trim() ?? "";
        let layout = source ? await typesetMath(texSource({ syntax, source })).catch(() => null) : null;
        if (!layout && b.latex) {
          syntax = "tex";
          source = b.latex.trim();
          layout = await typesetMath(source).catch(() => null);
        }
        // Maths that won't typeset still goes on, as text, so nothing read is lost.
        if (layout && source) parts.push({ kind: "math", syntax, source, width: layout.width, height: layout.height });
        else if (b.typed || b.latex) parts.push({ kind: "text", text: (b.typed || b.latex)! });
      } else if (b.text?.trim()) parts.push({ kind: b.kind, text: b.text });
    }
    if (!parts.length) return { added: 0, diagrams };
    const c = camRef.current;
    const view = c.view(canvasSize());
    const unit = 1 / c.z;
    const width = Math.min(640 * unit, view.w * 0.8);
    const color = propsRef.current.style.color === "#ffffff" ? "#201f24" : propsRef.current.style.color;
    const { elements: made } = layoutPage(parts, { x: view.x + (view.w - width) / 2, y: view.y + view.h * 0.12, width, unit, color, newId });
    for (const m of made) ownAddsRef.current.add(m.id);
    dispatch({ type: "add", elements: made });
    setSelected(made.map((m) => m.id));
    setLassoRegion(null);
    setTool("select");
    return { added: made.length, diagrams };
  };

  /**
   * Lecture to board: the recording kept with the board (when it can be), the
   * equations typeset, and the plan laid out in the view as one change.
   */
  const insertLecture = async (
    plan: LecturePlan,
    recording: LectureRecording | null,
    transcript: readonly Segment[] = [],
  ): Promise<{ frames: number; kept: boolean; mediaId: string | null } | null> => {
    if (readOnly) return null;
    const cache = propsRef.current.images;
    let media: LectureMedia | null = null;
    if (recording && cache) {
      try {
        if (recording.kind === "video") {
          try {
            const v = await cache.addVideo(recording.blob, baseMime(recording.blob.type));
            media = v.width > 1 && v.height > 1 ? { id: v.id, kind: "video", duration: recording.duration } : null;
          } catch {
            media = null;
          }
          // A "video" with no picture (an audio-only WebM or MP4) is kept as a recording.
          if (!media) {
            const audioType = baseMime(recording.blob.type).replace(/^video\//, "audio/");
            const a = await cache.addAudio(new Blob([recording.blob], { type: audioType }));
            media = { id: a.id, kind: "voice", duration: recording.duration };
          }
        } else {
          const a = await cache.addAudio(recording.blob);
          media = { id: a.id, kind: "voice", duration: recording.duration };
        }
      } catch {
        // Too big or a kind of file the board can't keep: the notes go on with times written in.
        media = null;
      }
    }
    const sizes = new Map<string, { width: number; height: number } | null>();
    for (const t of plan.topics) {
      for (const e of t.equations) if (!sizes.has(e.latex)) sizes.set(e.latex, await typesetMath(e.latex).catch(() => null));
    }
    const parts = lectureLayout(plan, { media, transcript, math: (latex) => sizes.get(latex) ?? null, mindmap: (code) => mindmapSize(code, 1100) });
    const ids = insertFigure(parts);
    for (const id of ids) ownAddsRef.current.add(id);
    const player = parts.findIndex((p) => p.type === "voice" || p.type === "video");
    return { frames: parts.filter((p) => p.type === "frame").length, kept: !!media, mediaId: player >= 0 ? (ids[player] ?? null) : null };
  };

  /** Traced strokes, placed like a picture, as one change that one undo removes. */
  const insertTraced = (picture: TracedPicture): number => {
    if (!canvasRef.current || picture.strokes.length === 0) return 0;
    const added = tracedStrokes(picture, camRef.current.view(canvasSize()), propsRef.current.style.color);
    dispatch({ type: "add", elements: added });
    setSelected(added.map((a) => a.id));
    setLassoRegion(null);
    setTool("select");
    return added.length;
  };

  /**
   * A figure from the math or chemistry tools, as one change that one undo
   * removes: in the middle of the view (moved down past what's there),
   * selected, and zoomed out to fit when it's bigger than the view. Frames
   * in it become the next slides. Returns the new ids.
   */
  const insertFigure = (parts: FigurePart[], coveredRight = 0): string[] => {
    if (readOnly || parts.length === 0) return [];
    const slides = nextSlide(elementsRef.current);
    let order = slides.order;
    const els = parts.map((p) => {
      const el = { ...p, id: newId() } as CanvasElement;
      if (el.type === "frame") el.order = order++;
      return el;
    });
    const box = unionRects(els.map(elementBounds));
    if (!box) return [];
    const c = camRef.current;
    // A side panel over the right of the board: centre in what's left.
    const covered = coveredRight < viewport.w * 0.6 ? coveredRight : 0;
    const center = { x: c.x + (viewport.w - covered) / 2 / c.z, y: c.y + viewport.h / 2 / c.z };
    let at = { x: round1(center.x - box.w / 2), y: round1(center.y - box.h / 2) };
    const boxes = elementsRef.current.filter((e) => e.type !== "eraser").map(elementBounds);
    for (let i = 0; i < 20; i++) {
      const placed = padRect({ ...at, w: box.w, h: box.h }, 24);
      const hit = boxes.find((r) => rectsIntersect(r, placed));
      if (!hit) break;
      at = { x: at.x, y: round1(hit.y + hit.h + 48) };
    }
    const dx = at.x - box.x;
    const dy = at.y - box.y;
    const moved = els.map((el) => translateElement(el, dx, dy));
    dispatch({ type: "add", elements: moved });
    setSelected(moved.map((e) => e.id));
    setLassoRegion(null);
    setTool("select");
    const placed = { ...at, w: box.w, h: box.h };
    const view = { x: c.x, y: c.y, w: (viewport.w - covered) / c.z, h: viewport.h / c.z };
    if (!rectContainsRect(view, placed)) zoomToRect(padRect(placed, 40), c.z, covered);
    return moved.map((e) => e.id);
  };

  /** A new frame's box in the frame tool's shape: around `content`, or most of the view around `at`. */
  const frameAround = (at: Point, content: Rect | null): Rect =>
    frameBox(at, content, propsRef.current.style.frameAspect, viewport, camRef.current.z);

  const viewPoint = () => {
    const c = camRef.current.center(canvasSize());
    return { x: Math.round(c.x), y: Math.round(c.y), z: Math.round(camRef.current.z * 100) / 100 };
  };

  const lookAt = (at: { x: number; y: number; z: number }) => {
    const size = canvasSize();
    const z = Math.min(Math.max(at.z, MIN_Z), MAX_Z);
    applyCam(new Camera(at.x - size.w / 2 / z, at.y - size.h / 2 / z, z));
  };

  const goToFrame = (id: string, coveredRight = 0) => {
    const frame = elementsRef.current.find((el) => el.id === id);
    if (!frame || frame.type !== "frame") return;
    zoomToRect(elementBox(frame), 8, coveredRight);
    setSelected([id]);
    setLassoRegion(null);
  };

  const frameSelection = () => {
    if (readOnly) return null;
    const set = new Set(selected);
    const content =
      lassoRegion && lassoRegion.length > 2
        ? polygonBounds(lassoRegion)
        : unionRects(elementsRef.current.filter((el) => set.has(el.id) && el.type !== "eraser").map(elementBounds));
    const c = camRef.current;
    const center = { x: c.x + viewport.w / 2 / c.z, y: c.y + viewport.h / 2 / c.z };
    const frame: FrameElement = {
      id: newId(),
      type: "frame",
      ...frameAround(center, content),
      ...nextSlide(elementsRef.current),
    };
    ownAddsRef.current.add(frame.id);
    dispatch({ type: "add", elements: [frame] });
    setSelected([frame.id]);
    setLassoRegion(null);
    setTool("select");
    return frame.id;
  };

  // -------------------------------------------------------------- flashcards

  /** Turn a card over (it flips on screen through the change above). */
  const flipCard = (card: FlashcardElement) => {
    if (readOnly) return;
    dispatch({ type: "update", elements: [{ ...card, side: card.side === "front" ? "back" : "front" }] });
  };

  /**
   * Cards onto the board as one change: where they were dropped (`at`, in
   * world units, the first card centred there), or like a figure in the
   * middle of the view. With `edit`, the first card's editor opens.
   */
  const insertFlashcards = (cards: readonly CardText[], opts: { at?: Point; coveredRight?: number; edit?: boolean } = {}): string[] => {
    if (readOnly || cards.length === 0) return [];
    const parts = flashcardParts(cards, camRef.current.z);
    let ids: string[];
    if (opts.at) {
      const first = parts[0] as Omit<FlashcardElement, "id">;
      const dx = round1(opts.at.x - first.w / 2);
      const dy = round1(opts.at.y - first.h / 2);
      const els = parts.map((p) => translateElement({ ...p, id: newId() } as CanvasElement, dx, dy));
      dispatch({ type: "add", elements: els });
      setSelected(els.map((e) => e.id));
      setLassoRegion(null);
      setTool("select");
      ids = els.map((e) => e.id);
    } else ids = insertFigure(parts, opts.coveredRight ?? 0);
    if (opts.edit && ids[0]) {
      ownAddsRef.current.add(ids[0]);
      setCardEdit(ids[0]);
    }
    return ids;
  };

  const insertMindmap = (source: string, opts: { beside?: string } = {}): string | null => {
    if (readOnly) return null;
    const z = camRef.current.z;
    const natural = mindmapSize(source, Math.min(900, viewport.w * 0.7));
    const w = round1(natural.w / z);
    const h = round1(natural.h / z);
    const frame = opts.beside ? elementsRef.current.find((e): e is FrameElement => e.id === opts.beside && e.type === "frame") : undefined;
    if (!frame) return insertFigure([{ type: "mindmap", x: 0, y: 0, w, h, source } as FigurePart])[0] ?? null;
    // Beside the frame it was made from, scaled to the frame's height if that's bigger.
    const k = Math.max(1, frame.h / h);
    const el: CanvasElement = { id: newId(), type: "mindmap", x: round1(frame.x + frame.w + 60 / z), y: frame.y, w: round1(w * k), h: round1(h * k), source };
    dispatch({ type: "add", elements: [el] });
    setSelected([el.id]);
    setLassoRegion(null);
    setTool("select");
    const c = camRef.current;
    const view = { x: c.x, y: c.y, w: viewport.w / c.z, h: viewport.h / c.z };
    const placed = elementBounds(el);
    if (!rectContainsRect(view, placed)) zoomToRect(padRect(unionRects([elementBounds(frame), placed])!, 40), c.z, 0);
    return el.id;
  };

  const insertCode = (lang: CodeLang, source: string): string | null => {
    if (readOnly) return null;
    const z = camRef.current.z;
    const w = round1(Math.min(560, viewport.w * 0.6) / z);
    const h = round1(codeHeight({ source, w }));
    return insertFigure([{ type: "code", x: 0, y: 0, w, h, lang, source } as FigurePart])[0] ?? null;
  };

  /** A new physics lab in view, selected; its id. A custom one (Lua) unless a built-in experiment is asked for. */
  const insertLab = (sim?: LabSim): string | null => {
    if (readOnly) return null;
    const z = camRef.current.z;
    const w = round1(Math.min(720, viewport.w * 0.6) / z);
    const h = round1(w * 0.56);
    return insertFigure([{ type: "lab", x: 0, y: 0, w, h, ...(sim ? newLab(sim) : newCustomLab()) } as FigurePart])[0] ?? null;
  };

  /**
   * A science stencil (src/lib/canvas/stencils.ts) at `at` (its middle), or
   * in the middle of the view: a shape in the shape colour, line width and
   * sketchiness, at its own proportions.
   */
  const insertStencil = (kind: StencilKind, at?: Point): string | null => {
    if (readOnly) return null;
    const z = camRef.current.z;
    const def = STENCILS[kind];
    const scale = 1.2 / z;
    const w = round1(def.w * scale);
    const h = round1(def.h * scale);
    const c = at ?? camRef.current.toWorld(viewport.w / 2, viewport.h / 2);
    const s = propsRef.current.style;
    const el: CanvasElement = {
      id: newId(),
      type: "rect",
      shape: kind,
      color: s.color,
      size: Math.max(1.5, s.shapeSize),
      fill: null,
      x: round1(c.x - w / 2),
      y: round1(c.y - h / 2),
      w,
      h,
      ...(s.sketchy ? { sketch: { seed: randomSeed(), roughness: Math.min(1.2, s.roughness), fillStyle: s.fillStyle } } : {}),
    };
    ownAddsRef.current.add(el.id);
    dispatch({ type: "add", elements: [el] });
    setSelected([el.id]);
    setTool("select");
    return el.id;
  };

  /**
   * Tidy up the selection (src/lib/canvas/tidy.ts): line it up and space it
   * evenly, as one undo step. A frame takes what's in it along; lines stuck
   * to shapes follow them (the doc fixes connectors).
   */
  const tidySelection = () => {
    if (readOnly) return;
    const set = new Set(selected);
    const chosen = elementsRef.current.filter((el) => set.has(el.id));
    const plan = tidy(chosen, elementBounds);
    if (!plan || plan.moves.size === 0) {
      toast("Already tidy.", { id: "tidy" });
      return;
    }
    const moves = new Map(plan.moves);
    for (const el of chosen) {
      const m = plan.moves.get(el.id);
      if (!m || el.type !== "frame") continue;
      for (const inner of withFrameContents(elementsRef.current, new Set([el.id]))) if (!moves.has(inner.id)) moves.set(inner.id, m);
    }
    const moved = elementsRef.current.flatMap((el) => {
      const m = moves.get(el.id);
      return m ? [translateElement(el, m.dx, m.dy)] : [];
    });
    dispatch({ type: "update", elements: moved });
  };

  /**
   * Locking pictures in place: a selected frame's locked pages can be
   * unlocked; a selected picture can be locked (it then lies under the ink
   * like a PDF's page). Null when there's nothing to lock or unlock.
   */
  const pageLockFor = (all: readonly CanvasElement[], ids: readonly string[]): { locked: boolean; toggle: () => void } | null => {
    const set = new Set(ids);
    const chosen = all.filter((el) => set.has(el.id));
    const pages = withFrameContents(all, set).filter((el) => el.type === "image" && isLocked(el));
    if (pages.length && chosen.some((el) => el.type === "frame")) {
      return { locked: true, toggle: () => dispatch({ type: "update", elements: pages.map((p) => ({ ...p, locked: false }) as CanvasElement) }) };
    }
    if (chosen.length === 1 && chosen[0].type === "image") {
      const img = chosen[0];
      return {
        locked: false,
        toggle: () => {
          dispatch({ type: "update", elements: [{ ...img, locked: true }] });
          setSelected([]);
        },
      };
    }
    return null;
  };

  /** A picture of a frame and the words in it, for summaries and tests. */
  const captureFrame = (id: string): ChatCapture | null => {
    const frame = elementsRef.current.find((el) => el.id === id);
    if (!frame || frame.type !== "frame") return null;
    const inside = insideFrame(elementsRef.current, frame);
    const picture = chatImage(
      elementsRef.current.filter((el) => el.id !== frame.id),
      propsRef.current.background,
      elementBox(frame),
      undefined,
      pictureEnv(),
    );
    return { ...picture, text: textOf(inside) };
  };

  useImperativeHandle(ref, () => ({
    rereadSim: (id: string) => void rereadSim(id),
    insertLecture,
    insertFlashcards,
    insertMindmap,
    insertCode,
    insertLab,
    insertStencil,
    insertVoice,
    insertTypedPage,
    insertPdf,
    pickPdf: () => pdfInputRef.current?.click(),
    captureFrame,
    goToFrame,
    viewPoint,
    lookAt,
    showSpot: (rect) => {
      zoomToRect(padRect(rect, Math.max(60, Math.max(rect.w, rect.h) * 0.4)), 2);
      const start = performance.now();
      foundRef.current = { rect, start };
      const tick = () => {
        if (foundRef.current?.start !== start) return;
        if (performance.now() - start > 2600) foundRef.current = null;
        else requestAnimationFrame(tick);
        schedulePaint();
      };
      requestAnimationFrame(tick);
    },
    frameSelection,
    insertFiles: (files) => void insertFiles(files),
    insertTraced,
    insertMath,
    insertFigure,
    startMathCheck: () => {
      if (mathCheckLocked) onLocked?.("math-check");
      else if (selected.length > 0 || (lassoRegion && lassoRegion.length > 2)) checkSelection();
      else {
        checkAfterLassoRef.current = true;
        setTool("lasso");
      }
    },
  }));

  // ------------------------------------------------------------ pointer

  const hitTolerance = () => 6 / camRef.current.z;

  /** What a select-tool click lands on: a frame's title first, then the topmost thing drawn. */
  /** What's under `p` to select: locked pages let clicks through to what's drawn on them. */
  const hitAt = (p: Point) => hitForSelect(showing(elementsRef.current).filter((el) => !isLocked(el)), p, camRef.current.z, hitTolerance());

  /** These elements, and what's inside any frame among them. */
  const carried = (ids: ReadonlySet<string>) => withFrameContents(elementsRef.current, ids);

  const handleAt = (sx: number, sy: number): Handle | null => {
    const box = selectionBox(selected);
    if (!box) return null;
    const b = padRect(box, 4 / camRef.current.z);
    const names: Handle[] = ["nw", "ne", "sw", "se"];
    const cs = corners(b);
    for (let i = 0; i < 4; i++) {
      const s = worldToScreen({ x: cs[i][0], y: cs[i][1] });
      if (Math.abs(s.x - sx) <= 8 && Math.abs(s.y - sy) <= 8) return names[i];
    }
    return null;
  };

  /** One end of the one selected line, under the pointer (screen px). */
  const lineEndAt = (sx: number, sy: number): { line: LineElement; end: "start" | "end" } | null => {
    if (selected.length !== 1) return null;
    const line = elementsRef.current.find((e) => e.id === selected[0]);
    if (line?.type !== "line") return null;
    const a = worldToScreen({ x: line.x1, y: line.y1 });
    const b = worldToScreen({ x: line.x2, y: line.y2 });
    if (Math.hypot(a.x - sx, a.y - sy) <= 10) return { line, end: "start" };
    if (Math.hypot(b.x - sx, b.y - sy) <= 10) return { line, end: "end" };
    return null;
  };

  const setCursor = (c: string) => {
    if (canvasRef.current && canvasRef.current.style.cursor !== c) canvasRef.current.style.cursor = c;
  };

  const hoverCursor = (hit: CanvasElement | null, p: Point) => {
    if (!hit) return "default";
    if (hit.type === "gif" || hit.type === "video" || readOnly) return "pointer";
    if (hit.type === "voice") return onVoicePlay(hit, p, 4 / camRef.current.z) ? "pointer" : "move";
    if (hit.type === "text" && hit.cue && onCue(hit, p, 4 / camRef.current.z)) return "pointer";
    if (hit.type === "kanban") {
      const part = kanbanPartAt(hit, p);
      return part.kind === "card" ? "grab" : part.kind === "add" ? "pointer" : "move";
    }
    return "move";
  };

  // ------------------------------------------------------- pointing, snapping, fill

  /** Keep painting while a laser trail fades (yours or someone else's). */
  const fxRafRef = useRef(0);
  const runFx = () => {
    if (fxRafRef.current) return;
    const tick = () => {
      schedulePaint();
      const busy = laser.busy(performance.now()) || propsRef.current.peers.some((p) => p.laser) || anyPlaying();
      fxRafRef.current = busy ? requestAnimationFrame(tick) : 0;
    };
    fxRafRef.current = requestAnimationFrame(tick);
  };
  useEffect(() => () => cancelAnimationFrame(fxRafRef.current), []);
  // A simulation playing its motion, or being read again: keep painting.
  useEffect(
    () =>
      onSimPlay(() => {
        runFx();
        schedulePaint();
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  // Someone else pointing with the laser: follow their trail.
  useEffect(() => {
    if (peers.some((p) => p.laser)) runFx();
    else schedulePaint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peers]);
  // Everyone sees your laser and spotlight.
  useEffect(() => {
    onPointerFx?.(tool === "laser", spot);
  }, [tool, spot, onPointerFx]);
  // The mirror pen copies round the middle of the view, from when it's turned on.
  const symmetryOn = tool === "pen" && style.symmetry !== "off";
  useEffect(() => {
    if (!symmetryOn) return;
    if (!symCenterRef.current) symCenterRef.current = camRef.current.toWorld(viewport.w / 2, viewport.h / 2);
    schedulePaint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symmetryOn, style.symmetry]);
  // The board map: open or shut is remembered on this device.
  const [mapOpen, setMapOpen] = useState(false);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (localStorage.getItem("board-map") === "1") setMapOpen(true);
    } catch {
      /* storage blocked: shut */
    }
  }, []);
  const toggleMap = (open: boolean) => {
    setMapOpen(open);
    try {
      localStorage.setItem("board-map", open ? "1" : "0");
    } catch {
      /* not remembered */
    }
  };
  const centreSymmetry = () => {
    symCenterRef.current = camRef.current.toWorld(viewport.w / 2, viewport.h / 2);
    schedulePaint();
  };

  /**
   * Smart guides for a move by (dx, dy): what's moving lines up with the edges
   * and middles of other things in view, within a few pixels.
   */
  const snapMove = (moving: readonly CanvasElement[], dx: number, dy: number) => {
    const box = unionRects(moving.map(elementBounds));
    if (!box) return null;
    const ids = new Set(moving.map((el) => el.id));
    const view = padRect(viewRect(), 200 / camRef.current.z);
    const others: Rect[] = [];
    for (const el of showing(elementsRef.current)) {
      if (ids.has(el.id) || el.type === "eraser") continue;
      const b = elementBounds(el);
      if (rectsIntersect(b, view)) others.push(b);
      if (others.length > 400) break;
    }
    const at = { ...box, x: box.x + dx, y: box.y + dy };
    const r = snapBox(at, others, 6 / camRef.current.z);
    if (!r.lines.length && !r.gaps.length) return null;
    return { dx: dx + r.dx, dy: dy + r.dy, lines: r.lines, gaps: r.gaps };
  };

  /** Line up or space out what's selected (frames take what's in them along). */
  const arrange = (how: Align | "spread-x" | "spread-y") => {
    if (readOnly || selected.length < 2) return;
    const set = new Set(selected);
    const chosen = elementsRef.current.filter((el) => set.has(el.id) && !isLocked(el));
    const boxes = chosen.map(elementBounds);
    const offsets = how === "spread-x" ? distributeOffsets(boxes, "x") : how === "spread-y" ? distributeOffsets(boxes, "y") : alignOffsets(boxes, how);
    const moved: CanvasElement[] = [];
    chosen.forEach((el, i) => {
      const { dx, dy } = offsets[i];
      if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) return;
      const group = el.type === "frame" ? carried(new Set([el.id])) : [el];
      for (const g of group) if (!moved.some((m) => m.id === g.id)) moved.push(translateElement(g, dx, dy));
    });
    if (moved.length) dispatch({ type: "update", elements: moved });
  };

  /** What a paint fill stops at: lines drawn in ink (not highlighter, text or pictures). */
  const isWall = (el: CanvasElement) =>
    (el.type === "stroke" && !el.fill && el.brush !== "highlighter") || el.type === "eraser" || el.type === "line" || el.type === "rect" || el.type === "ellipse";

  /** Fill the area around `p` that's closed in by ink, under that ink; or recolour a fill clicked on. */
  const paintFill = (p: Point) => {
    if (readOnly) return;
    const color = style.color;
    const shown = showing(elementsRef.current);
    const tol = hitTolerance();
    // The topmost thing under the click: a fill is recoloured; ink can't be filled.
    for (let i = shown.length - 1; i >= 0; i--) {
      const el = shown[i];
      if (!hitTest(el, p, el.type === "stroke" && el.fill ? 0 : tol)) continue;
      if (el.type === "stroke" && el.fill) {
        if (el.fill !== color) dispatch({ type: "update", elements: [{ ...el, fill: color, color }] });
        return;
      }
      if (isWall(el)) {
        toast.info("Click inside an area outlined in ink to fill it.", { id: "fill" });
        return;
      }
      break;
    }
    const view = viewRect();
    const scale = Math.min(camRef.current.z * 1.5, 1600 / Math.max(view.w, view.h));
    const w = Math.max(1, Math.round(view.w * scale));
    const h = Math.max(1, Math.round(view.h * scale));
    const pic = document.createElement("canvas");
    pic.width = w;
    pic.height = h;
    const ctx = pic.getContext("2d", { willReadFrequently: true })!;
    ctx.setTransform(scale, 0, 0, scale, -view.x * scale, -view.y * scale);
    const walls = shown.filter(isWall);
    drawScene(ctx, walls, env, view);
    const data = ctx.getImageData(0, 0, w, h).data;
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3] >= 64 ? 1 : 0;
    const got = fillArea(mask, w, h, (p.x - view.x) * scale, (p.y - view.y) * scale, 2, 2);
    if (!got.ok) {
      toast.info(
        got.reason === "open"
          ? "That area isn't closed in. Join up the gap in the outline (or zoom out to see all of it) and try again."
          : "Click inside an area outlined in ink to fill it.",
        { id: "fill" },
      );
      return;
    }
    const { points, rings } = ringsToWorld(got.rings, view, scale);
    if (points.length / 2 > 20_000) {
      toast.info("That area's outline is too detailed to fill. Try a smaller area.", { id: "fill" });
      return;
    }
    const el: CanvasElement = { id: newId(), type: "stroke", color, size: 1, fill: color, points, ...(rings.length > 1 ? { rings: rings.slice(1) } : {}) };
    // Under the ink round it: just below the lowest outline it touches, but never under a frame it's in.
    const fb = elementBounds(el);
    const all = elementsRef.current;
    let at = all.findIndex((x) => isWall(x) && rectsIntersect(elementBounds(x), fb));
    if (at < 0) at = all.length;
    for (let i = 0; i < at; i++) if (all[i].type === "frame" && rectContainsRect(elementBounds(all[i]), fb)) at = Math.max(at, i + 1);
    ownAddsRef.current.add(el.id);
    dispatch({ type: "add", elements: [el], after: at >= all.length ? undefined : at === 0 ? null : all[at - 1].id });
  };

  const toolCursor = () => {
    if (spaceRef.current || tool === "hand") return interRef.current.kind === "pan" ? "grabbing" : "grab";
    switch (tool) {
      case "select":
        return "default";
      case "text":
        return "text";
      case "eraser":
        return "none";
      case "fill":
        return "cell";
      default:
        return "crosshair";
    }
  };

  // Hold to straighten: a pen stroke that stops for a moment (pen still down)
  // is redrawn as the shape it looks like (src/lib/canvas/straighten.ts).
  const holdRef = useRef<{ sx: number; sy: number; timer: number } | null>(null);
  const clearHold = () => {
    if (holdRef.current) window.clearTimeout(holdRef.current.timer);
    holdRef.current = null;
  };
  const watchHold = (session: DraftSession, sx: number, sy: number) => {
    const h = holdRef.current;
    if (h && Math.hypot(sx - h.sx, sy - h.sy) < HOLD_SLOP) return; // still holding
    clearHold();
    if (!session.canStraighten) return;
    holdRef.current = {
      sx,
      sy,
      timer: window.setTimeout(() => {
        holdRef.current = null;
        const inter = interRef.current;
        if (inter.kind !== "draw" || inter.session !== session) return;
        const d = session.draft;
        if (d.type !== "stroke") return;
        // Small marks (letters, digits) are left alone.
        const b = elementBounds(d);
        if (Math.max(b.w, b.h) * camRef.current.z < HOLD_MIN_SIZE) return;
        if (!session.straightenNow()) return;
        navigator.vibrate?.(8);
        onDraft?.(session.draft);
        schedulePaint();
      }, HOLD_MS),
    };
  };

  /** A stroke or shape starting at `p` with the current tool, held over a picture of the scene. */
  const startDrawing = (p: Point, e: React.PointerEvent) => {
    // On graph paper, lines and shapes start on a corner of the squares.
    const grid = SNAP_TOOLS.has(tool) && !e.altKey ? gridAt(p) : null;
    drawGridRef.current = tool === "pen" && !e.altKey ? gridAt(p) : grid;
    if (grid) p = snapToGrid(p, grid);
    const session = DraftSession.start(tool, p, style, {
      pressure: e.pointerType === "pen" && e.pressure > 0 ? e.pressure : undefined,
      slide: () => nextSlide(elementsRef.current),
    });
    if (!session) return false;
    holdScene();
    interRef.current = { kind: "draw", session };
    onDraft?.(session.draft);
    setSelected([]);
    setLassoRegion(null);
    return true;
  };

  /** While a stroke is drawn, the rest of the scene is a still picture (effects settled first). */
  const holdScene = () =>
    painter.hold(() => {
      fxRef.current?.finishAll();
      kanbanFxRef.current?.dispose();
    });

  const eraseAt = (p: Point) => {
    const r = style.eraserSize / 2;
    const hidden = hiddenRef.current;
    for (const el of showing(elementsRef.current)) {
      if (UNERASABLE.has(el.type) || hidden.has(el.id)) continue;
      if (hitTest(el, p, r)) {
        hidden.add(el.id);
        // It leaves now, as the eraser passes; the removal itself comes when the pointer lifts.
        quietRemovesRef.current.add(el.id);
        fxRef.current?.leave(el);
      }
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!ready) return;
    // Pen and fingers (src/components/editor/board/pen-input.ts): a palm is
    // ignored, and with pen-only on a finger moves the board.
    const pen = penRef.current.down(e.nativeEvent, tool !== "select" && tool !== "hand");
    if (pen.verdict === "ignore") return;
    if (pen.drop.length) {
      // A pen came down on a resting palm: drop whatever the palm started.
      for (const id of pen.drop) pointersRef.current.delete(id);
      if (interRef.current.kind !== "none") {
        hiddenRef.current.clear();
        overridesRef.current = null;
        painter.release();
        if (interRef.current.kind === "draw") onDraft?.(null);
        interRef.current = { kind: "none" };
        schedulePaint();
      }
    }
    if (editing) {
      commitText();
      if (tool !== "text") return;
    }
    // A click on the canvas closes an open equation or graph editor.
    if (equation) {
      setEquation(null);
      return;
    }
    if (graphEdit) {
      // A click on a slope field being edited draws a solution through that point.
      const g = graphPreview ?? graphEdit;
      const { sx, sy } = eventPoint(e);
      const w = screenToWorld(sx, sy);
      // A drag on a 3D surface being edited turns it.
      if (is3d(g) && graphPointAt(g, w.x, w.y)) {
        turnRef.current = { x: sx, y: sy };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
      // A click on the graph plots a point or draws a solution, when the editor wants one.
      const at = graphPointAt(g, w.x, w.y);
      if (at && graphEditorRef.current?.click(at)) return;
      finishGraphEdit(true);
      return;
    }
    if (kanbanEdit) {
      setKanbanEdit(null);
      // Saves what's typed (the editor is gone if its board was deleted meanwhile).
      if (kanbanEditorRef.current) {
        kanbanEditorRef.current.commit();
        return;
      }
    }
    const { sx, sy } = eventPoint(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: sx, y: sy });

    // Two fingers on the ruler or protractor: it moves and turns with them.
    if (pointersRef.current.size === 2 && interRef.current.kind === "guide") {
      const [a, b] = [...pointersRef.current.values()];
      const g = interRef.current;
      interRef.current = { kind: "guide2", which: g.which, a0: a, b0: b, g0: (guidesRef.current[g.which] ?? g.g0) as AnyGuide };
      return;
    }
    // Two fingers: pinch-zoom / pan, abandoning whatever the first finger began.
    if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()];
      hiddenRef.current.clear();
      overridesRef.current = null;
      painter.release();
      if (interRef.current.kind === "draw") onDraft?.(null);
      interRef.current = {
        kind: "pinch",
        dist0: Math.hypot(a.x - b.x, a.y - b.y),
        mid0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        cam0: camRef.current,
      };
      schedulePaint();
      return;
    }
    if (pointersRef.current.size > 2) return;

    const p = screenToWorld(sx, sy);
    // The ruler and protractor: a pen starting on an edge runs along it; otherwise they're picked up.
    const g = guidesRef.current;
    if (hasGuides(g) && e.button !== 1 && !spaceRef.current) {
      const px = 1 / camRef.current.z;
      const fingerPans = pen.verdict === "pan";
      // Knobs and buttons first; then a pen on an edge draws along it; otherwise the guide is picked up.
      const hit = hitGuide(g, p, px);
      const control = hit && hit.part !== "body" && hit.part !== "pencil";
      const edge = !control && tool === "pen" && !readOnly && !fingerPans ? edgeAt(g, p, px) : null;
      if (edge && startDrawing(p, e)) {
        const inter = interRef.current;
        if (inter.kind === "draw") inter.session.alongEdge(edge.project, edge.of);
        return;
      }
      if (hit?.part === "swap" && g.setSquare) {
        // The set square's button: 45° or 30°–60°.
        setGuides({ ...g, setSquare: { ...g.setSquare, shape: g.setSquare.shape === "45" ? "30-60" : "45" } });
        return;
      }
      if (hit) {
        const part = hit.part === "pencil" ? "radius" : hit.part;
        interRef.current = { kind: "guide", which: hit.kind, part, start: p, g0: g[hit.kind]! };
        setCursor("grabbing");
        return;
      }
    }
    // View-only: anything but selecting and lassoing pans.
    const viewOnlyPan = readOnly && tool !== "select" && tool !== "lasso" && tool !== "laser" && tool !== "spotlight";
    const pan = e.button === 1 || tool === "hand" || spaceRef.current || viewOnlyPan || pen.verdict === "pan";
    if (pan) {
      interRef.current = { kind: "pan", sx, sy, cam0: camRef.current };
      setCursor("grabbing");
      return;
    }
    if (e.pointerType === "mouse" && e.button !== 0) return;
    setMath(null);

    switch (tool) {
      case "select": {
        if (exploreId) {
          const g = elementsRef.current.find((el) => el.id === exploreId);
          if (g?.type === "graph" && p.x >= g.x && p.x <= g.x + g.w && p.y >= g.y && p.y <= g.y + g.h) {
            interRef.current = { kind: "graphPan", id: g.id, start: p, g0: (overridesRef.current?.get(g.id) as GraphElement | undefined) ?? g };
            setCursor("grabbing");
            break;
          }
        }
        const end = readOnly ? null : lineEndAt(sx, sy);
        if (end) {
          interRef.current = { kind: "lineEnd", line: end.line, end: end.end, target: null };
          break;
        }
        const handle = readOnly ? null : handleAt(sx, sy);
        if (handle) {
          const ids = new Set(selected);
          const originals = elementsRef.current.filter((el) => ids.has(el.id));
          const keepAspect = originals.some((el) => KEEP_ASPECT.has(el.type)) !== e.shiftKey;
          interRef.current = { kind: "resize", handle, box0: unionRects(originals.map(elementBox))!, originals, keepAspect };
          break;
        }
        const hit = hitAt(p);
        if (hit) {
          let ids = selected;
          if (e.shiftKey) {
            ids = selected.includes(hit.id) ? selected.filter((i) => i !== hit.id) : [...selected, hit.id];
          } else if (!selected.includes(hit.id)) {
            ids = [hit.id];
          }
          setSelected(ids);
          setLassoRegion(null);
          const set = new Set(ids);
          const part: KanbanPart | null = hit.type === "kanban" ? kanbanPartAt(hit, p) : null;
          if (part?.kind === "card" && !readOnly && !e.shiftKey) {
            // Pressing a card picks it up (dragging it), rather than the whole board.
            const box = kanbanLayout(hit as KanbanElement).columns.flatMap((c) => c.cards).find((c) => c.card.id === part.cardId);
            interRef.current = {
              kind: "card",
              boardId: hit.id,
              cardId: part.cardId,
              start: p,
              grab: box ? { x: p.x - box.rect.x, y: p.y - box.rect.y } : { x: 0, y: 0 },
              at: p,
              active: false,
              target: null,
            };
            break;
          }
          const click: ClickAction | null = e.shiftKey
            ? null
            : part?.kind === "add" && !readOnly
              ? { kind: "add-card", boardId: hit.id, columnId: part.columnId }
              : hit.type === "gif" || hit.type === "video" || (hit.type === "voice" && onVoicePlay(hit, p, 6 / camRef.current.z))
                ? { kind: "media", id: hit.id }
                : hit.type === "text" && hit.cue && onCue(hit, p, 6 / camRef.current.z)
                  ? { kind: "cue", id: hit.id }
                  : null;
          // View-only selections can be checked, copied or played, not moved.
          interRef.current = {
            kind: "move",
            start: p,
            // Alt moves a frame without what's in it.
            originals: readOnly ? [] : e.altKey ? elementsRef.current.filter((el) => set.has(el.id)) : carried(set),
            moved: false,
            click,
          };
        } else {
          if (!e.shiftKey) setSelected([]);
          setLassoRegion(null);
          interRef.current = { kind: "marquee", start: p, current: p, base: e.shiftKey ? selected : [] };
        }
        break;
      }
      case "laser":
        laser.addOwn(p, performance.now());
        runFx();
        return;
      case "spotlight": {
        // Press in the spotlight to move it; elsewhere, a new one (drag out its size).
        const s = spotRef.current;
        if (s && Math.hypot(p.x - s.x, p.y - s.y) <= s.r) {
          interRef.current = { kind: "spot", mode: "move", start: p, s0: s };
        } else {
          const fresh = { x: round1(p.x), y: round1(p.y), r: round1(150 / camRef.current.z) };
          setSpot(fresh);
          interRef.current = { kind: "spot", mode: "new", start: p, s0: fresh };
        }
        schedulePaint();
        return;
      }
      case "fill":
        paintFill(p);
        return;
      case "lasso":
        setSelected([]);
        setLassoRegion(null);
        interRef.current = { kind: "lasso", points: [p], checkAfter: checkAfterLassoRef.current };
        checkAfterLassoRef.current = false;
        break;
      case "text": {
        const hit = hitTestAll(elementsRef.current, p, hitTolerance());
        startEditing(p, hit?.type === "text" ? hit : null);
        return;
      }
      case "equation": {
        const hit = hitTestAll(elementsRef.current, p, hitTolerance());
        openEquation(p, hit?.type === "math" ? hit : null);
        return;
      }
      case "kanban":
        placeKanban(p);
        return;
      case "graph":
      case "numberline":
      case "coordgrid": {
        const hit = hitTestAll(elementsRef.current, p, hitTolerance());
        if (hit?.type === "graph") {
          openGraph(hit);
          return;
        }
        if (!startDrawing(p, e)) return;
        break;
      }
      case "eraser":
        if (style.eraserMode === "stroke") {
          interRef.current = { kind: "erase" };
          eraseAt(p);
          break;
        }
      // falls through: pixel eraser draws like a pen
      default:
        if (!startDrawing(p, e)) return;
    }
    setInteracting(true);
    schedulePaint();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (penRef.current.isIgnored(e.pointerId)) return;
    const { sx, sy } = eventPoint(e);
    if (turnRef.current) {
      graphEditorRef.current?.turn(sx - turnRef.current.x, sy - turnRef.current.y);
      turnRef.current = { x: sx, y: sy };
      return;
    }
    if (pointersRef.current.has(e.pointerId)) pointersRef.current.set(e.pointerId, { x: sx, y: sy });
    const p = screenToWorld(sx, sy);
    hoverRef.current = p;
    // the protractor's angle readout follows the pointer
    if (guidesRef.current.protractor) schedulePaint();
    onPointerWorld?.(p);
    const inter = interRef.current;

    switch (inter.kind) {
      case "none": {
        if (tool === "laser") {
          laser.addOwn(p, performance.now());
          runFx();
        }
        if (tool === "select" && !spaceRef.current) {
          const h = readOnly ? null : handleAt(sx, sy);
          if (h) setCursor(h === "nw" || h === "se" ? "nwse-resize" : "nesw-resize");
          const hit = hitAt(p);
          const frameId = hit?.type === "frame" ? hit.id : null;
          if (frameId !== frameHoverRef.current) {
            frameHoverRef.current = frameId;
            schedulePaint();
          }
          if (!h) setCursor(hoverCursor(hit, p));
        } else {
          setCursor(toolCursor());
        }
        // On graph paper: where a line, shape or dot would start.
        if (READOUT_TOOLS.has(tool) && !readOnly && !e.altKey) {
          const grid = gridAt(p);
          setReadout(grid ? { points: [{ at: snapToGrid(p, grid), label: coordLabel(snapToGrid(p, grid), grid) }] } : null);
        } else setReadout(null);
        if (tool === "eraser") schedulePaint();
        return;
      }
      case "guide": {
        const g0 = inter.g0;
        let next: AnyGuide;
        if (inter.part === "radius") {
          // The compass's pencil end: its distance from the needle is the radius.
          const c = g0 as Compass;
          let r = Math.hypot(p.x - c.x, p.y - c.y);
          const grid = e.altKey ? null : gridAt({ x: c.x, y: c.y });
          if (grid) r = snapLength(r);
          else {
            // Lands on tenths of the ruler's unit when close.
            const tenth = RULER_UNIT / 10;
            const near = Math.max(tenth, Math.round(r / tenth) * tenth);
            if (Math.abs(near - r) <= 4 / camRef.current.z) r = near;
          }
          next = { ...c, r: Math.max(RULER_UNIT / 4, r), angle: Math.atan2(p.y - c.y, p.x - c.x) };
        } else if (inter.part === "body") {
          let x = g0.x + p.x - inter.start.x;
          let y = g0.y + p.y - inter.start.y;
          // The compass's needle goes on a corner of graph paper.
          if (inter.which === "compass" && !e.altKey) {
            const grid = gridAt({ x, y });
            if (grid) ({ x, y } = snapToGrid({ x, y }, grid));
          }
          next = { ...g0, x, y };
        } else {
          const a0 = Math.atan2(inter.start.y - g0.y, inter.start.x - g0.x);
          const a1 = Math.atan2(p.y - g0.y, p.x - g0.x);
          next = { ...g0, angle: turnTo(g0.angle + a1 - a0) };
        }
        setGuides({ ...guidesRef.current, [inter.which]: next });
        return;
      }
      case "guide2": {
        if (pointersRef.current.size < 2) return;
        const [a, b] = [...pointersRef.current.values()];
        const cam = camRef.current;
        const m0 = cam.toWorld((inter.a0.x + inter.b0.x) / 2, (inter.a0.y + inter.b0.y) / 2);
        const m1 = cam.toWorld((a.x + b.x) / 2, (a.y + b.y) / 2);
        const turn = Math.atan2(b.y - a.y, b.x - a.x) - Math.atan2(inter.b0.y - inter.a0.y, inter.b0.x - inter.a0.x);
        const g0 = inter.g0;
        // turn about the fingers' midpoint, and follow it
        const ox = g0.x - m0.x, oy = g0.y - m0.y;
        const cos = Math.cos(turn), sin = Math.sin(turn);
        setGuides({
          ...guidesRef.current,
          [inter.which]: { ...g0, x: m1.x + ox * cos - oy * sin, y: m1.y + ox * sin + oy * cos, angle: turnTo(g0.angle + turn) },
        });
        return;
      }
      case "pinch": {
        if (pointersRef.current.size < 2) return;
        const [a, b] = [...pointersRef.current.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        applyCam(inter.cam0.pinched(inter.mid0, inter.dist0, mid, dist));
        return;
      }
      case "pan": {
        applyCam(inter.cam0.panned(inter.sx - sx, inter.sy - sy));
        return;
      }
      case "draw": {
        const session = inter.session;
        if (session.freehand) {
          const coalesced = e.nativeEvent.getCoalescedEvents?.();
          const events = coalesced && coalesced.length > 0 ? coalesced : [e.nativeEvent];
          const samples = events.map((ev) => {
            const q = eventPoint(ev);
            return { ...screenToWorld(q.sx, q.sy), pressure: ev.pressure };
          });
          const done = session.addSamples(samples, 0.75 / camRef.current.z);
          watchHold(session, sx, sy);
          if (done) {
            // A very long stroke: what's drawn so far is added, and the stroke carries on as a new one.
            ownAddsRef.current.add(done.id);
            dispatch({ type: "add", elements: [done] });
            holdScene();
          }
        } else {
          const grid = drawGridRef.current;
          session.reshape(grid && !e.altKey ? snapToGrid(p, grid) : p, e.shiftKey, style.frameAspect);
          if (grid) setReadout(readoutOf(session.draft, grid));
        }
        onDraft?.(session.draft);
        break;
      }
      case "erase": {
        const coalesced = e.nativeEvent.getCoalescedEvents?.();
        const events = coalesced && coalesced.length > 0 ? coalesced : [e.nativeEvent];
        for (const ev of events) {
          const q = eventPoint(ev);
          eraseAt(screenToWorld(q.sx, q.sy));
        }
        break;
      }
      case "spot": {
        const z = camRef.current.z;
        const s0 = inter.s0;
        const d = Math.hypot(p.x - inter.start.x, p.y - inter.start.y);
        const next =
          inter.mode === "move"
            ? { ...s0, x: round1(s0.x + p.x - inter.start.x), y: round1(s0.y + p.y - inter.start.y) }
            : d * z > 12
              ? { ...s0, r: round1(Math.max(40 / z, d)) }
              : s0;
        setSpot(next);
        schedulePaint();
        return;
      }
      case "move": {
        let dx = p.x - inter.start.x;
        let dy = p.y - inter.start.y;
        if (!inter.moved && Math.hypot(dx, dy) * camRef.current.z < 3) return;
        inter.moved = true;
        if (inter.originals.length === 0) return;
        // Smart guides: the box catches on the edges and middles of things nearby (Alt drags freely).
        snapLinesRef.current = null;
        if (!e.altKey) {
          const snapped = snapMove(inter.originals, dx, dy);
          if (snapped) {
            dx = snapped.dx;
            dy = snapped.dy;
            snapLinesRef.current = { lines: snapped.lines, gaps: snapped.gaps };
          }
        }
        overridesRef.current = new Map(inter.originals.map((el) => [el.id, translateElement(el, dx, dy)]));
        break;
      }
      case "card": {
        inter.at = p;
        if (!inter.active) {
          if (Math.hypot(p.x - inter.start.x, p.y - inter.start.y) * camRef.current.z < 4) return;
          inter.active = true;
          setCursor("grabbing");
        }
        inter.target = cardTargetAt(elementsRef.current, inter.boardId, inter.cardId, p, camRef.current.z);
        // Preview: the card's slot opens up where it would land.
        const moved = cardMoveResult(elementsRef.current, inter.boardId, inter.cardId, inter.target);
        overridesRef.current = moved ? new Map(moved.map((el) => [el.id, el])) : null;
        break;
      }
      case "lineEnd": {
        // The end follows the pointer; a shape under it is outlined (it'll attach there).
        const l = inter.line;
        const moved = inter.end === "start" ? { ...l, x1: round1(p.x), y1: round1(p.y) } : { ...l, x2: round1(p.x), y2: round1(p.y) };
        const { start: _s, end: _e, ...free } = moved;
        void _s;
        void _e;
        const keep = inter.end === "start" ? (l.end ? { end: l.end } : {}) : l.start ? { start: l.start } : {};
        overridesRef.current = new Map([[l.id, { ...free, ...keep }]]);
        inter.target = attachTarget(elementsRef.current, p, ATTACH_SLOP / camRef.current.z, l.id)?.id ?? null;
        break;
      }
      case "resize": {
        const b = inter.box0;
        const fixed = {
          x: inter.handle.includes("w") ? b.x + b.w : b.x,
          y: inter.handle.includes("n") ? b.y + b.h : b.y,
        };
        let w = p.x - fixed.x;
        let h = p.y - fixed.y;
        if (inter.keepAspect && b.w > 0 && b.h > 0) {
          const s = Math.max(Math.abs(w) / b.w, Math.abs(h) / b.h);
          w = Math.sign(w || 1) * b.w * s;
          h = Math.sign(h || 1) * b.h * s;
        }
        const minSize = 4 / camRef.current.z;
        w = Math.sign(w || 1) * Math.max(Math.abs(w), minSize);
        h = Math.sign(h || 1) * Math.max(Math.abs(h), minSize);
        const to = rectFromPoints(fixed, { x: fixed.x + w, y: fixed.y + h });
        overridesRef.current = new Map(inter.originals.map((el) => [el.id, scaleElement(el, b, to)]));
        break;
      }
      case "marquee":
        inter.current = p;
        break;
      case "graphPan": {
        const g0 = inter.g0;
        overridesRef.current = new Map([[g0.id, panGraph(g0, plotRect(g0, graphFont(g0)), p.x - inter.start.x, p.y - inter.start.y)]]);
        break;
      }
      case "lasso": {
        const last = inter.points[inter.points.length - 1];
        if (Math.hypot(p.x - last.x, p.y - last.y) * camRef.current.z >= 3) inter.points.push(p);
        break;
      }
    }
    schedulePaint();
  };

  const finishPointer = (e: React.PointerEvent<HTMLCanvasElement>, cancelled: boolean) => {
    const ignored = penRef.current.isIgnored(e.pointerId);
    penRef.current.up(e.nativeEvent);
    if (ignored) return;
    pointersRef.current.delete(e.pointerId);
    if (turnRef.current) {
      turnRef.current = null;
      return;
    }
    const inter = interRef.current;
    if (inter.kind === "pinch") {
      if (pointersRef.current.size === 0) interRef.current = { kind: "none" };
      return;
    }
    if (inter.kind === "guide" || inter.kind === "guide2") {
      // Lifting one of two fingers: the other keeps moving it.
      const left = [...pointersRef.current.entries()][0];
      interRef.current =
        inter.kind === "guide2" && left
          ? { kind: "guide", which: inter.which, part: "body", start: screenToWorld(left[1].x, left[1].y), g0: guidesRef.current[inter.which]! }
          : { kind: "none" };
      setCursor(toolCursor());
      return;
    }
    interRef.current = { kind: "none" };
    snapLinesRef.current = null;
    clearHold();
    painter.release();
    if (inter.kind === "draw") onDraft?.(null);
    const drawGrid = drawGridRef.current;
    drawGridRef.current = null;
    setReadout(null);

    if (!cancelled) {
      switch (inter.kind) {
        case "draw": {
          let el = inter.session.finish(camRef.current.z, (at) => frameAround(at, null));
          if (!el) break;
          // A dot on graph paper goes on the nearest corner of the squares.
          if (el.type === "stroke" && drawGrid) el = snapDot(el, drawGrid, camRef.current.z);
          if (el.type === "line") el = attachEnds(el, elementsRef.current, ATTACH_SLOP / camRef.current.z);
          if (el.type === "graph") {
            dispatch({ type: "add", elements: [el] });
            openGraph(el);
          } else if (el.type === "frame") {
            ownAddsRef.current.add(el.id);
            dispatch({ type: "add", elements: [el] });
            setSelected([el.id]);
            setTool("select");
          } else {
            // The mirror pen's copies go on with the stroke, as one change.
            const copies = mirrored(el);
            ownAddsRef.current.add(el.id);
            for (const c of copies) ownAddsRef.current.add(c.id);
            dispatch({ type: "add", elements: [el, ...copies] });
          }
          break;
        }
        case "erase":
          if (hiddenRef.current.size) dispatch({ type: "remove", ids: [...hiddenRef.current] });
          break;
        case "lineEnd": {
          const now = overridesRef.current?.get(inter.line.id);
          if (now?.type === "line") dispatch({ type: "update", elements: [attachEnds(now, elementsRef.current, ATTACH_SLOP / camRef.current.z, inter.end)] });
          break;
        }
        case "graphPan": {
          const now = overridesRef.current?.get(inter.id);
          if (now) dispatch({ type: "update", elements: [now] });
          setCursor("grab");
          break;
        }
        case "move":
        case "resize":
          if (overridesRef.current?.size && (inter.kind === "resize" || inter.moved)) {
            const moved = new Set(overridesRef.current.keys());
            dispatch({
              type: "update",
              elements: [...overridesRef.current.values()].map((el) => (el.type === "line" && inter.kind === "move" ? detachMoved(el, moved) : el)),
            });
          }
          if (inter.kind === "move" && !inter.moved && inter.click) runClick(inter.click);
          break;
        case "card": {
          if (!inter.active) {
            // A click (no drag) opens the card.
            const board = kanbanById(elementsRef.current, inter.boardId);
            const found = board ? findCard(board, inter.cardId) : null;
            if (found) openKanban({ mode: "card", boardId: inter.boardId, columnId: found.column.id, cardId: inter.cardId });
            break;
          }
          // Recomputed from the latest boards, in case someone else changed them meanwhile.
          const moved = cardMoveResult(elementsRef.current, inter.boardId, inter.cardId, inter.target);
          if (moved) {
            // It glides into its slot from where it was let go.
            const to = inter.target?.boardId ?? inter.boardId;
            kanbanFxRef.current?.noteDrop(
              to,
              inter.cardId,
              { x: inter.at.x - inter.grab.x, y: inter.at.y - inter.grab.y },
              moved,
            );
            dispatch({ type: "update", elements: moved });
          }
          break;
        }
        case "marquee": {
          const r = rectFromPoints(inter.start, inter.current);
          if (r.w * camRef.current.z > 3 || r.h * camRef.current.z > 3) {
            const inside = elementsRef.current
              .filter((el) => el.type !== "eraser" && !isLocked(el) && rectContainsRect(r, elementBounds(el)) && showing([el]).length > 0)
              .map((el) => el.id);
            setSelected([...new Set([...inter.base, ...inside])]);
          }
          break;
        }
        case "lasso": {
          const poly = inter.points;
          const b = polygonBounds(poly);
          if (poly.length > 4 && b && b.w * camRef.current.z > 8 && b.h * camRef.current.z > 8) {
            setLassoRegion(poly);
            setSelected(
              showing(elementsRef.current).filter((el) => el.type !== "eraser" && !isLocked(el) && insidePolygon(el, poly)).map((el) => el.id),
            );
            if (inter.checkAfter) void runCheck(padRect(b, 8), poly);
          }
          break;
        }
      }
    }

    hiddenRef.current.clear();
    overridesRef.current = null;
    setInteracting(false);
    setCursor(toolCursor());
    schedulePaint();
  };

  const onDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (readOnly) {
      // Viewers can open a mind map to read it and its code, and step through a code run (nothing else opens for them).
      const { sx, sy } = eventPoint(e);
      const hit = hitTestAll(elementsRef.current, screenToWorld(sx, sy), hitTolerance());
      if (hit?.type === "mindmap") onOpenMindmap?.(hit.id);
      else if (hit?.type === "trace") onOpenTrace?.(hit.id);
      return;
    }
    if (tool !== "select" && tool !== "text") return;
    const { sx, sy } = eventPoint(e);
    const p = screenToWorld(sx, sy);
    const hit = tool === "select" ? hitAt(p) : hitTestAll(elementsRef.current, p, hitTolerance());
    if (hit?.type === "frame") onOpenFrame?.(hit.id);
    else if (hit?.type === "flashcard") flipCard(hit);
    else if (hit?.type === "mindmap") onOpenMindmap?.(hit.id);
    else if (hit?.type === "theorem") onOpenTheorem?.(hit.id);
    else if (hit?.type === "code") onOpenCode?.(hit.id);
    else if (hit?.type === "lab") onOpenLab?.(hit.id);
    else if (hit?.type === "sim") onOpenSim?.(hit.id);
    else if (hit?.type === "trace") onOpenTrace?.(hit.id);
    else if (hit?.type === "text") startEditing(p, hit);
    else if (hit?.type === "math") openEquation(p, hit);
    else if (hit?.type === "graph") openGraph(hit);
    else if (hit?.type === "kanban") {
      const part = kanbanPartAt(hit, p);
      if (part.kind === "card") openKanban({ mode: "card", boardId: hit.id, columnId: part.columnId, cardId: part.cardId });
      else if (part.kind === "header") openKanban({ mode: "column", boardId: hit.id, columnId: part.columnId });
      else if (part.kind === "title") openKanban({ mode: "title", boardId: hit.id });
    } else if (!hit && tool === "select") startEditing(p, null);
  };

  // ----------------------------------------------------------- keyboard

  const deleteSelection = () => {
    if (selected.length === 0) return;
    dispatch({ type: "remove", ids: selected });
    setSelected([]);
    setLassoRegion(null);
  };

  const duplicateSelection = () => {
    const set = new Set(selected);
    const copies = cloneElements(
      elementsRef.current.filter((el) => set.has(el.id)),
      20 / camRef.current.z,
    );
    if (copies.length === 0) return;
    dispatch({ type: "add", elements: copies });
    setSelected(copies.map((c) => c.id));
    setLassoRegion(null);
  };

  const copySelection = (cut: boolean) => {
    const set = new Set(selected);
    const els = elementsRef.current.filter((el) => set.has(el.id));
    if (els.length === 0) return false;
    BoardClipboard.shared.copy(els);
    if (cut) deleteSelection();
    return true;
  };

  /** Do what a key asked, if it applies now. */
  const run = (command: BoardCommand, e: KeyboardEvent) => {
    const center = { w: viewport.w / 2, h: viewport.h / 2 };
    switch (command.kind) {
      case "select-all":
        e.preventDefault();
        setSelected(showing(elementsRef.current).filter((el) => el.type !== "eraser").map((el) => el.id));
        setLassoRegion(null);
        setTool("select");
        break;
      case "duplicate":
        e.preventDefault();
        duplicateSelection();
        break;
      case "copy":
        if (copySelection(command.cut)) e.preventDefault();
        break;
      case "zoom":
        e.preventDefault();
        zoomAt(center.w, center.h, camRef.current.z * command.by);
        break;
      case "zoom-reset":
        e.preventDefault();
        zoomAt(center.w, center.h, 1);
        break;
      case "delete":
        if (selected.length) {
          e.preventDefault();
          deleteSelection();
        }
        break;
      case "escape":
        if (spotRef.current) {
          setSpot(null);
          schedulePaint();
          break;
        }
        if (graphEdit) finishGraphEdit(false);
        setKanbanEdit(null);
        setCardEdit(null);
        setEquation(null);
        setSelected([]);
        setLassoRegion(null);
        setMath(null);
        break;
      case "nudge": {
        if (!selected.length) break;
        e.preventDefault();
        const z = camRef.current.z;
        const set = new Set(selected);
        const moving = command.alone ? elementsRef.current.filter((el) => set.has(el.id)) : carried(set);
        dispatch({ type: "update", elements: moving.map((el) => translateElement(el, command.dx / z, command.dy / z)) });
        break;
      }
      case "fit-all":
        zoomToRect(padRect(contentBounds(elementsRef.current) ?? { x: 0, y: 0, w: 400, h: 300 }, 40), 2);
        break;
      case "fit-selection":
        zoomToRect(selectionBox(selected), 4);
        break;
      case "type-equation": {
        const c = camRef.current;
        e.preventDefault(); // the "=" isn't typed into the box as it opens
        openEquation(hoverRef.current ?? { x: c.x + viewport.w / 2 / c.z - 60, y: c.y + viewport.h / 2 / c.z - 20 }, null);
        break;
      }
      case "tool":
        setTool(command.tool);
        break;
      case "action":
        if (command.action === "media") fileInputRef.current?.click();
        else if (command.action === "pdf") pdfInputRef.current?.click();
        else if (command.action === "mindmap") onNewMindmap?.();
        else if (command.action === "code") onNewCode?.();
        else if (command.action === "lab") onNewLab?.();
        else if (command.action === "stencils") onStencils?.();
        else if (command.action === "voice") onVoice?.();
        else if (command.action === "lecture") onLecture?.();
        else onTracePicture?.();
        break;
    }
  };

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (isEditableTarget(e.target)) return;
    if (e.key === " " && !e.repeat) {
      spaceRef.current = true;
      setCursor("grab");
      e.preventDefault();
      return;
    }
    if (!ready) return;
    const command = Shortcuts.commandFor(e, readOnly);
    if (command) run(command, e);
  });

  const onKeyUp = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === " ") {
      spaceRef.current = false;
      setCursor(toolCursor());
      schedulePaint();
    }
  });

  const onPaste = useEffectEvent((e: ClipboardEvent) => {
    if (!ready || readOnly || isEditableTarget(e.target)) return;
    const dt = e.clipboardData;
    if (!dt) return;
    const files = [...dt.files].filter(isMediaFile);
    const c = camRef.current;
    const hover = hoverRef.current;
    if (files.length) {
      e.preventDefault();
      void insertFiles(files, hover ?? undefined);
      return;
    }
    const text = dt.getData("text/plain");
    const els = BoardClipboard.shared.read(text);
    if (els) {
      e.preventDefault();
      const copies = cloneElements(els, 24 / c.z);
      dispatch({ type: "add", elements: copies });
      setSelected(copies.map((x) => x.id));
      setTool("select");
      return;
    }
    if (text.trim()) {
      e.preventDefault();
      const at = hover ?? { x: c.x + viewport.w / 2 / c.z, y: c.y + viewport.h / 2 / c.z };
      const el: TextElement = {
        id: newId(),
        type: "text",
        x: round1(at.x),
        y: round1(at.y),
        text: text.slice(0, 10_000),
        color: style.color,
        fontSize: style.fontSize,
        font: style.font,
      };
      dispatch({ type: "add", elements: [el] });
      setSelected([el.id]);
    }
  });

  useEffect(() => {
    const down = (e: KeyboardEvent) => onKeyDown(e);
    const up = (e: KeyboardEvent) => onKeyUp(e);
    const paste = (e: ClipboardEvent) => onPaste(e);
    const blur = () => {
      spaceRef.current = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    document.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      document.removeEventListener("paste", paste);
    };
  }, []);

  // Keep the cursor in step with the active tool.
  useEffect(() => {
    if (canvasRef.current) canvasRef.current.style.cursor = toolCursor();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool]);

  // ---------------------------------------------------------------- UI

  // A board editor is open (unless its board was deleted meanwhile).
  const kanbanEditOpen = !!kanbanEdit && elements.some((e) => e.id === kanbanEdit.boardId);
  const editedCard = cardEdit ? elements.find((e): e is FlashcardElement => e.id === cardEdit && e.type === "flashcard") : undefined;
  const cardEditing = !!editedCard && !readOnly;

  // Outside of a drag there are no overrides, so props are the source of truth.
  const selBox =
    !interacting && !editing && !equation && !graphEdit && !kanbanEditOpen && !cardEditing
      ? lassoRegion && lassoRegion.length > 2
        ? polygonBounds(lassoRegion)
        : unionRects(elements.filter((e) => selected.includes(e.id)).map(elementBounds))
      : null;

  const sized = viewport.w > 0;
  const toolbarPos = selBox && sized ? selectionToolbarSpot(selBox, cam, viewport, elements.some((e) => e.type === "frame" && selected.includes(e.id)) ? 26 : 0) : null;
  const mathPos = math && sized ? mathCardSpot(math.req.region, cam, viewport) : null;
  const equationPos = equation && sized ? equationEditorSpot(equation, cam, viewport) : null;
  const graphPos = graphEdit && sized ? graphEditorSpot(graphPreview ?? graphEdit, cam, viewport) : null;
  const kanbanView = (() => {
    if (!kanbanEdit || !sized) return null;
    const board = elements.find((e) => e.id === kanbanEdit.boardId);
    if (board?.type !== "kanban") return null;
    const spot = kanbanEditorSpot(board, kanbanEdit, cam, viewport);
    return spot ? { board, style: spot } : null;
  })();
  const editingStyle = editing ? textEditorStyle(editing, style, cam) : null;
  const cardPos = cardEditing && editedCard && sized ? flashcardEditorSpot(editedCard, cam, viewport) : null;

  return (
    <div
      ref={wrapRef}
      // Study buddies on the canvas live in here (src/components/buddy/canvas-buddies.tsx).
      data-buddy-stage
      // Absolutely filling the card avoids percentage heights, which don't
      // resolve inside nested column flex layouts on phones.
      className="absolute inset-0 overflow-hidden"
      style={{ backgroundImage: (paper ?? "dots") === "dots" ? DOTS : "none" }}
      onDragOver={(e) => {
        if ((e.dataTransfer.types.includes(CARDS_MIME) || e.dataTransfer.types.includes(STENCIL_MIME)) && !readOnly) {
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
        } else if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
        }
      }}
      onDrop={(e) => {
        if (readOnly) return;
        const stencil = e.dataTransfer.getData(STENCIL_MIME);
        if (stencil && isStencil(stencil)) {
          e.preventDefault();
          const { sx, sy } = eventPoint(e);
          insertStencil(stencil, screenToWorld(sx, sy));
          return;
        }
        const cards = readDraggedCards(e.dataTransfer);
        if (cards) {
          e.preventDefault();
          const { sx, sy } = eventPoint(e);
          insertFlashcards(cards, { at: screenToWorld(sx, sy) });
          return;
        }
        const files = [...e.dataTransfer.files];
        if (files.length === 0) return;
        e.preventDefault();
        const { sx, sy } = eventPoint(e);
        void insertFiles(files, screenToWorld(sx, sy));
      }}
    >
      <canvas ref={paperRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={`Drawing with ${elements.length} items. Zoom ${Math.round(cam.z * 100)}%.`}
        data-testid="board"
        data-cam={`${Math.round(cam.x * 100) / 100},${Math.round(cam.y * 100) / 100},${Math.round(cam.z * 1000) / 1000}`}
        className="absolute inset-0 h-full w-full touch-none select-none [-webkit-touch-callout:none]"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => finishPointer(e, false)}
        onPointerCancel={(e) => finishPointer(e, true)}
        onPointerLeave={() => {
          hoverRef.current = null;
          frameHoverRef.current = null;
          onPointerWorld?.(null);
          if (tool === "eraser") schedulePaint();
        }}
        onDoubleClick={onDoubleClick}
        onContextMenu={(e) => e.preventDefault()}
      />
      {commentMode ? (
        <div
          className="absolute inset-0 z-10 cursor-crosshair touch-none"
          data-testid="comment-layer"
          aria-label={placeLabel}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            const { sx, sy } = eventPoint(e);
            onCommentAt?.(screenToWorld(sx, sy));
          }}
        />
      ) : null}
      {overlay ? overlay((p) => cam.toScreen(p), cam.z, viewport) : null}

      <input
        ref={fileInputRef}
        type="file"
        accept={MEDIA_ACCEPT}
        multiple
        hidden
        data-testid="image-input"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          void insertFiles(files);
        }}
      />
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        data-testid="pdf-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void insertPdf(file);
        }}
      />

      {editing && editingStyle ? (
        <textarea
          ref={textareaRef}
          aria-label="Text"
          value={editing.text}
          spellCheck={false}
          onChange={(e) => setEditing({ ...editing, text: e.target.value })}
          onBlur={commitText}
          onKeyDown={(e) => {
            if (e.key === "Escape" || (e.key === "Enter" && (e.metaKey || e.ctrlKey))) {
              e.preventDefault();
              commitText();
            }
          }}
          className="absolute z-20 resize-none overflow-hidden border-0 bg-transparent p-0 whitespace-pre outline-2 outline-offset-4 outline-green/60 outline-dashed"
          style={editingStyle}
        />
      ) : null}

      {toolbarPos && selBox ? (
        <SelectionToolbar
          position={toolbarPos}
          selected={selected}
          single={selected.length === 1 ? (elements.find((x) => x.id === selected[0]) ?? null) : null}
          readOnly={readOnly}
          images={images}
          onCheck={checkSelection}
          checkLocked={mathCheckLocked}
          onFlashcard={onMakeFlashcard ? () => void makeFlashcard() : undefined}
          onExport={onExportSelection}
          onToMaths={
            onReadMath && !readOnly && elements.some((e) => e.type === "stroke" && selected.includes(e.id)) ? () => void convertToMaths() : undefined
          }
          toMathsBusy={readingMath}
          onGraph={
            !readOnly &&
            ((onReadMath && elements.some((e) => e.type === "stroke" && selected.includes(e.id))) ||
              elements.some((e) => e.type === "math" && e.syntax !== "chem" && selected.includes(e.id)))
              ? () => void graphSelection()
              : undefined
          }
          graphBusy={graphing}
          explore={
            !readOnly && selected.length === 1 && elements.find((e) => e.id === selected[0])?.type === "graph"
              ? { on: !!exploreId, toggle: () => setExploring(exploreId ? null : selected[0]) }
              : null
          }
          layer={
            onMoveToLayer && !readOnly && selected.length
              ? {
                  current: (() => {
                    const ls = new Set(elements.filter((e) => selected.includes(e.id)).map(layerOf));
                    return ls.size === 1 ? [...ls][0] : null;
                  })(),
                  move: (l: Layer) => onMoveToLayer([...selected], l),
                }
              : null
          }
          onStepThrough={
            onStepThrough && selected.length > 1 && stepLines(elements.filter((e) => selected.includes(e.id))).length > 1
              ? () => onStepThrough([...selected])
              : undefined
          }
          onTidy={!readOnly && selected.length > 1 ? tidySelection : undefined}
          align={!readOnly && selected.length > 1 ? <AlignMenu count={selected.length} onArrange={arrange} /> : undefined}
          onSimulate={
            onSimulate && !readOnly && elements.some((e) => selected.includes(e.id) && SKETCHY.has(e.type) && !(e.type === "stroke" && e.fill))
              ? () => void simulateSelection()
              : undefined
          }
          simulateBusy={simulating}
          onRunCode={
            !readOnly &&
            ((onReadCode && elements.some((e) => selected.includes(e.id) && e.type === "stroke" && !e.fill)) ||
              (selected.length === 1 && elements.some((e) => e.id === selected[0] && (e.type === "text" || (e.type === "code" && e.lang === "python")))))
              ? () => void runCodeSelection()
              : undefined
          }
          runCodeBusy={readingCode}
          onTranscript={onOpenTranscript && selected.length === 1 ? () => onOpenTranscript(selected[0]) : undefined}
          pageLock={readOnly ? null : pageLockFor(elements, selected)}
          onReplay={
            onReplay && elements.some((e) => e.type === "stroke" && selected.includes(e.id))
              ? () => onReplay({ ids: [...selected] })
              : undefined
          }
          onAskAi={onAskAi ? askAi : undefined}
          askLocked={askAiLocked}
          onPresent={onPresentFrame}
          onRenameFrame={onOpenFrame}
          onFramePaper={(f, k) => {
            const { paper: _old, ...rest } = f;
            void _old;
            dispatch({ type: "update", elements: [k ? { ...rest, paper: k } : rest] });
          }}
          onSummarise={onSummariseFrame}
          onTest={onTestFrame}
          onMindmap={onMindmapFrame}
          studyLocked={studyLocked}
          onFlip={flipCard}
          onSaveCard={onSaveFlashcard}
          onAddColumn={(board) => dispatch({ type: "update", elements: [addColumn(board, newId())] })}
          onRenameBoard={(board) => openKanban({ mode: "title", boardId: board.id })}
          onEdit={(el) => {
            if (el.type === "text") startEditing({ x: el.x, y: el.y }, el);
            else if (el.type === "math") openEquation({ x: el.x, y: el.y }, el);
            else if (el.type === "graph") openGraph(el);
            else if (el.type === "flashcard") setCardEdit(el.id);
            else if (el.type === "mindmap") onOpenMindmap?.(el.id);
            else if (el.type === "theorem") onOpenTheorem?.(el.id);
            else if (el.type === "code") onOpenCode?.(el.id);
            else if (el.type === "lab") onOpenLab?.(el.id);
            else if (el.type === "sim") onOpenSim?.(el.id);
            else if (el.type === "trace") onOpenTrace?.(el.id);
          }}
          onDuplicate={duplicateSelection}
          onDelete={deleteSelection}
        />
      ) : null}

      {equation && equationPos ? (
        <EquationEditor
          key={equation.existing?.id ?? `${equation.at.x},${equation.at.y}`}
          initial={equation.existing}
          color={equation.existing?.color ?? style.color}
          style={equationPos}
          onSubmit={submitEquation}
          onCancel={() => setEquation(null)}
        />
      ) : null}

      {graphEdit && graphPos ? (
        <GraphEditor
          ref={graphEditorRef}
          key={graphEdit.id}
          element={graphEdit}
          style={graphPos}
          onPreview={setGraphPreview}
          onDone={(el) => finishGraphEdit(true, el)}
          onCancel={() => finishGraphEdit(false)}
        />
      ) : null}

      {editedCard && cardPos ? (
        <FlashcardEditor
          key={editedCard.id}
          element={editedCard}
          style={cardPos}
          onDone={(next) => {
            if (next.front !== editedCard.front || next.back !== editedCard.back || next.color !== editedCard.color) {
              dispatch({ type: "update", elements: [next] });
            }
            setCardEdit(null);
          }}
          onCancel={() => setCardEdit(null)}
        />
      ) : null}

      {kanbanEdit && kanbanView ? (
        <KanbanEditor
          key={`${kanbanEdit.mode}:${kanbanEdit.boardId}:${"columnId" in kanbanEdit ? kanbanEdit.columnId : ""}:${
            kanbanEdit.mode === "card" ? (kanbanEdit.cardId ?? kanbanEdit.newCardId) : ""
          }`}
          ref={kanbanEditorRef}
          edit={kanbanEdit}
          board={kanbanView.board}
          newCardId={kanbanEdit.newCardId}
          style={kanbanView.style}
          onCommit={(next) => dispatch({ type: "update", elements: [next] })}
          onClose={() => setKanbanEdit(null)}
        />
      ) : null}

      {math && mathPos ? (
        <MathCard
          state={math.state}
          style={mathPos}
          onClose={() => setMath(null)}
          onRetry={() => void runCheck(math.req.region, math.req.polygon)}
          onAddNote={addMathNote}
          mistake={mistakeOf(math)}
          onCircle={(line) => {
            // A red box round the line, on the board (undo takes it away).
            const box = padRect(line.box, 10);
            const ring: CanvasElement = { id: newId(), type: "rect", x: round1(box.x), y: round1(box.y), w: round1(box.w), h: round1(box.h), color: "#c94736", size: 3, fill: null };
            dispatch({ type: "add", elements: [ring] });
          }}
          onReplay={onReplay ? (line) => onReplay({ ids: math.req.ids, mistake: line }) : undefined}
        />
      ) : null}

      {tool === "lasso" && !lassoRegion && !interacting ? (
        <p className="pointer-events-none absolute top-4 left-1/2 z-10 -translate-x-1/2 rounded-full bg-foreground px-4 py-1.5 text-sm text-background">
          Draw a loop around the math you want to check
        </p>
      ) : null}

      {spot ? (
        <div
          className="absolute top-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full bg-foreground py-1 pr-1 pl-4 text-sm text-background shadow-float"
          onPointerDown={(e) => e.stopPropagation()}
          data-testid="spotlight-pill"
        >
          Spotlight on{tool === "spotlight" ? ": drag it to move it" : ""}
          <button
            type="button"
            className="rounded-full bg-background/15 px-3 py-1 font-medium outline-none hover:bg-background/25 focus-visible:ring-2 focus-visible:ring-background"
            onClick={() => {
              setSpot(null);
              schedulePaint();
            }}
            data-testid="spotlight-off"
          >
            Turn off
          </button>
        </div>
      ) : symmetryOn && !readOnly ? (
        <div
          className="absolute top-[76px] left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border bg-card py-1 pr-1 pl-4 text-sm shadow-float"
          onPointerDown={(e) => e.stopPropagation()}
          data-testid="mirror-pill"
        >
          <span className="text-grey-700">Mirror pen: {SYMMETRY_LABELS[style.symmetry].toLowerCase()}</span>
          <button
            type="button"
            className="rounded-full px-3 py-1 font-medium text-green outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-green"
            onClick={centreSymmetry}
            data-testid="mirror-centre"
          >
            Centre on view
          </button>
        </div>
      ) : null}

      {mapOpen ? (
        <BoardMap
          elements={hiddenLayers?.size ? elements.filter((e) => !hiddenLayers.has(layerOf(e))) : elements}
          view={cam.view(viewport)}
          env={env}
          background={background}
          onGo={(at) => lookAt({ x: at.x, y: at.y, z: camRef.current.z })}
          onFit={(r) => zoomToRect(padRect(r, 40), 2)}
          onClose={() => toggleMap(false)}
        />
      ) : null}

      {penUi.touch || penUi.seen ? (
        <PenModeButton
          mode={penUi.mode}
          penOnly={penUi.mode === "on" || (penUi.mode === "auto" && penUi.seen)}
          onChange={(mode) => {
            penRef.current.mode = mode;
            savePenMode(mode);
            setPenUi((u) => ({ ...u, mode }));
          }}
        />
      ) : null}

      <ZoomControls
        zoom={cam.z}
        onZoomIn={() => zoomAt(viewport.w / 2, viewport.h / 2, cam.z * 1.25)}
        onZoomOut={() => zoomAt(viewport.w / 2, viewport.h / 2, cam.z / 1.25)}
        onZoomTo={(z) => zoomAt(viewport.w / 2, viewport.h / 2, z)}
        onFit={() =>
          zoomToRect(padRect(contentBounds(elements) ?? { x: 0, y: 0, w: 400, h: 300 }, 40), 2)
        }
        onFitSelection={selected.length ? () => zoomToRect(selectionBox(selected), 4) : undefined}
        paper={paper ?? "dots"}
        onPaper={readOnly ? undefined : onPaperChange}
        snap={snapOn}
        onSnap={setSnapOn}
        extra={
          <>
          <Tip content="Board map and outline">
            <Button
              variant={mapOpen ? "secondary" : "ghost"}
              size="icon-sm"
              aria-label="Board map"
              aria-pressed={mapOpen}
              onClick={() => toggleMap(!mapOpen)}
              data-testid="map-button"
            >
              <MapIcon />
            </Button>
          </Tip>
          {layersButton}
          <GuideButtons
            guides={guides}
            onToggle={(kind) => {
              const g = guidesRef.current;
              const c = camRef.current;
              const center = c.toWorld(viewport.w / 2, viewport.h / 2);
              const place = {
                ruler: () => placeRuler(center, viewport.w, c.z),
                protractor: () => placeProtractor(center, c.z),
                setSquare: () => placeSetSquare(center, viewport.w, c.z),
                compass: () => {
                  // On graph paper, the needle starts on a corner of the squares.
                  const grid = gridAt(center);
                  return placeCompass(grid ? snapToGrid(center, grid) : center, c.z);
                },
              }[kind];
              setGuides({ ...g, [kind]: g[kind] ? null : place() });
            }}
          />
          </>
        }
      />
    </div>
  );
}

