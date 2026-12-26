"use client";

import {
  ArrowLeft,
  ChevronDown,
  Ellipsis,
  Eye,
  FileDown,
  FileImage,
  FileUp,
  FlaskConical,
  Lock,
  MessagesSquare,
  MessageSquareText,
  CloudUpload,
  NotebookPen,
  Play,
  Presentation as PresentationIcon,
  Redo2,
  Share2,
  Sigma,
  Sparkles,
  Trash2,
  Undo2,
  MessageCircleQuestion,
  BookOpenText,
  GraduationCap,
  GalleryHorizontalEnd,
  WifiOff,
  Globe,
  History,
  Send,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { renameDrawing, savePresentation } from "@/app/actions";
import { StudyBuddies } from "@/components/buddy/study-buddies";
import { UpgradeDialog } from "@/components/billing/upgrade-dialog";
import {
  Badge,
  Button,
  ConfirmDialog,
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
  Tip,
  toast,
} from "@/components/kit";
import { GuestMenu, HeaderUserMenu, type MenuUser } from "@/components/user-menu";
import { canUse, type MemberFeature, type Plan } from "@/lib/billing/plan";
import { emitBuddy } from "@/lib/buddy/events";
import { finishedCards } from "@/lib/canvas/kanban";
import { mathCheckSchema, type MathCheck } from "@/lib/ai/math-check-schema";
import { slidesOf, type Point } from "@/lib/canvas/geometry";
import { AssetCache, inspectGif } from "@/lib/canvas/images";
import { reorderSlides } from "@/lib/canvas/present";
import { makeThumbnail, type RenderEnv } from "@/lib/canvas/render";
import { ExportDialog } from "./export-dialog";
import { PublishDialog } from "./publish-dialog";
import { StepThrough } from "./step-through";
import { ReplayDialog } from "./replay-dialog";
import { HandinDialog } from "./handin-dialog";
import type { ReplayRequest } from "./board/types";
import { rememberBoard } from "@/lib/offline/boards";
import {
  assetIdsOf,
  drawingDataSchema,
  isAssetElement,
  type CanvasElement,
  type DrawingData,
  type FlashcardElement,
  type FrameElement,
  type CodeElement,
  type LabElement,
  type VoiceElement,
  type VideoElement,
  type SimElement,
  type TraceElement,
  type MindmapElement,
  type Presentation,
} from "@/lib/canvas/schema";
import { mindmapSize } from "@/lib/mindmap/draw";
import { starterCode } from "@/lib/mindmap/orbit";
import type { Role } from "@/lib/collab/access-types";
import { CollabDoc, type HistoryAction } from "@/lib/collab/doc";
import { LAYER_NAMES, LAYER_ORDER, layerOf, withLayer, type Layer, forAudience, viewer } from "@/lib/canvas/layers";
import { LayersButton } from "./layers-button";
import { peerColor, type Peer, type Spot } from "@/lib/collab/peers";
import { PeerDrafts } from "@/lib/collab/peer-drafts";
import { DrawingSync, type PresenceMessage, type SyncStatus } from "@/lib/collab/sync-client";
import { BrowserDrawingSession, type BrowserSaveState } from "@/lib/local-store/browser-session";
import { BrowserDrawingMover } from "@/lib/local-store/mover";
import { LocalDrawingStore, type LocalStatus } from "@/lib/local-store/store";
import { typesetMath } from "@/lib/math/layout";
import { DEFAULT_PREFERENCES, type Preferences } from "@/lib/preferences";
import { cn } from "@/lib/utils";
import { Board, type BoardHandle, type ChatCapture, type FlashcardCapture } from "./board";
import { answerNote } from "./chat-note";
import type { StudyCardText, SummaryResult } from "@/lib/study/ai-study";

/** The AI chat, loaded the first time it opens (it brings KaTeX). */
const AiChatPanel = dynamic(() => import("./ai-chat-panel").then((m) => m.AiChatPanel), { ssr: false });
/** Summaries and tests, loaded the first time they're used (they bring KaTeX). */
const StudyPanel = dynamic(() => import("./study-panel").then((m) => m.StudyPanel), { ssr: false });
const TestModal = dynamic(() => import("./test-modal").then((m) => m.TestModal), { ssr: false });
/** The mind map editor, loaded the first time it opens (it brings CodeMirror). */
/** What a new code block starts with. */
const CODE_STARTER = 'def greet(name):\n    return f"Hello, {name}!"\n\nfor name in ["Ada", "Alan"]:\n    print(greet(name))\n';
const CodeEditor = dynamic(() => import("@/components/code/code-editor").then((m) => m.CodeEditor), { ssr: false });
const LabEditor = dynamic(() => import("@/components/lab/lab-editor").then((m) => m.LabEditor), { ssr: false });
import { SimPanel } from "./sim-panel";
import { CodeRunPanel } from "./code-run-panel";
import type { CodeReading } from "@/lib/trace/reading";
import { LectureDialog } from "./lecture-dialog";
import { TranscriptPanel } from "./transcript-panel";
import type { SimModel } from "@/lib/sim/model";
const MindmapEditor = dynamic(() => import("@/components/mindmap/mindmap-editor").then((m) => m.MindmapEditor), { ssr: false });
import { noteAiCallsLeft } from "./ai-allowance";
import { ChemPanel } from "./chem-panel";
import { StencilPanel } from "./stencil-panel";
import { CloudBackupDialog, useCloudBackup } from "./cloud-backup";
import { exportFile, exportPages } from "@/lib/canvas/export";
import { useVoiceRecorder, VoiceRecorderBar, type Recording } from "./voice-recorder";
import { HistoryPanel } from "./history-panel";
import { CommentsLayer, useComments } from "./comments-layer";
import { MathPanel, type MathTab } from "./math-tools/math-panel";
import type { Place } from "./math-tools/shared";
import { FlashcardDialog } from "./flashcard-dialog";
import { PeerAvatars } from "./peer-avatars";
import { StudySessionButton, useStudySession } from "./study-session";
import type { SessionWire } from "@/lib/collab/notify";
import { DrawingChat, useDrawingChat } from "./drawing-chat";
import type { ChatMessage } from "@/lib/collab/notify";
import { Presenter } from "./presenter";
import { ShareDialog } from "./share-dialog";
import { SlidesPanel } from "./slides-panel";
import { BrowserSavePopover, StoragePopover, type ServerState } from "./storage-panel";
import { StyleBar } from "./style-bar";
import { ToolDock } from "./tool-dock";
import { ToolSearch, type SearchItem } from "./tool-search";
import { DEFAULT_STYLE, MEDIA_ACCEPT, ToolRegistry, type ActionId, type Style, type Tool } from "./tools";
import { TracePictureDialog, type PhotoMode } from "./trace-picture-dialog";
import type { ReadBlock } from "@/lib/canvas/page";

function fileSafe(name: string) {
  return (
    name
      .replace(/[^\w\- ]+/g, "")
      .trim()
      .replace(/\s+/g, "-") || "drawing"
  );
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });


/** This tab's id in the collaboration protocol. */
function newClientId() {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36).padStart(2, "0")).join("");
}

/** The white buttons along the top: 40 px, icon-only on phones. */
const BAR_BUTTON = "h-10 px-4 max-sm:w-10 max-sm:px-0";

const PEER_TIMEOUT_MS = 30_000;
const THUMBNAIL_IDLE_MS = 2_000;

const INITIAL_STATUS: SyncStatus = {
  connection: "connecting",
  sending: false,
  error: null,
  signedOut: false,
  membershipEnded: false,
  lastSyncedAt: null,
};

export function CanvasEditor({
  id,
  user,
  storage = "server",
  plan = "member",
  role: initialRole,
  ownerName,
  initialTitle,
  initialData,
  initialPresentation,
  initialVersion,
  initialAnswersHidden = false,
  serverUpdatedAt,
  preferences = DEFAULT_PREFERENCES,
}: {
  id: string;
  /** Who's drawing; null for someone without an account (the free plan). */
  user: MenuUser | null;
  /**
   * Where the drawing is kept: on the server (members), or only in this
   * browser (the free plan; see src/lib/local-store/library.ts).
   */
  storage?: "server" | "browser";
  /** Member features (math checks, chemistry, flashcards, sharing) need "member". */
  plan?: Plan;
  role: Role;
  ownerName: string | null;
  initialTitle: string;
  initialData: DrawingData;
  /** How the frames are presented (Slides panel). */
  initialPresentation: Presentation;
  initialVersion: number;
  /** The answers layer is kept from viewers (src/lib/canvas/layers.ts). */
  initialAnswersHidden?: boolean;
  serverUpdatedAt: string;
  /** Drawing and to-do board effects, from the settings page. */
  preferences?: Preferences;
}) {
  const background = initialData.background;
  const router = useRouter();

  // ---------------------------------------------------------------- state
  const [clientId] = useState(newClientId);
  const [doc] = useState(() => new CollabDoc({ elements: initialData.elements, version: initialVersion }));

  // Layers (src/lib/canvas/layers.ts): which one new work goes on, and which are hidden on this screen.
  const [activeLayer, setActiveLayer] = useState<Layer>("sketch");
  const [hiddenLayers, setHiddenLayersState] = useState<ReadonlySet<Layer>>(() => new Set());
  const [answersHidden, setAnswersHidden] = useState(initialAnswersHidden);
  const layersRef = useRef({ active: activeLayer, hidden: hiddenLayers });
  const answersHiddenRef = useRef(answersHidden);
  useLayoutEffect(() => {
    layersRef.current = { active: activeLayer, hidden: hiddenLayers };
    answersHiddenRef.current = answersHidden;
  });
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(`studiables:layers:${id}`) ?? "{}");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (Array.isArray(saved.hidden)) setHiddenLayersState(new Set(saved.hidden.filter((l: string) => LAYER_ORDER.includes(l as Layer))));
    } catch {
      /* nothing saved */
    }
  }, [id]);
  const setLayerHidden = (layer: Layer, hide: boolean) =>
    setHiddenLayersState((h) => {
      const next = new Set(h);
      if (hide) next.add(layer);
      else next.delete(layer);
      try {
        localStorage.setItem(`studiables:layers:${id}`, JSON.stringify({ hidden: [...next] }));
      } catch {
        /* private browsing */
      }
      return next;
    });

  /**
   * Every edit from the board. New things go on the layer being drawn on;
   * clearing the board clears only the layers showing.
   */
  const dispatch = useCallback(
    (action: HistoryAction) => {
      const { active, hidden } = layersRef.current;
      // To-do cards moved to Done make the study buddies cheer.
      if (action.type === "update" && action.elements.some((e) => e.type === "kanban")) {
        const before = doc.elements;
        const changed = new Map(action.elements.map((e) => [e.id, e]));
        const done = finishedCards(before, before.map((e) => changed.get(e.id) ?? e)).length;
        if (done > 0) emitBuddy({ kind: "task", count: done });
      }
      if (action.type === "add" && active !== "sketch") {
        return doc.dispatch({ ...action, elements: action.elements.map((e) => (e.layer ? e : withLayer(e, active))) });
      }
      if (action.type === "clear" && hidden.size) {
        return doc.dispatch({ type: "remove", ids: doc.getSnapshot().elements.filter((e) => !hidden.has(layerOf(e))).map((e) => e.id) });
      }
      return doc.dispatch(action);
    },
    [doc],
  );
  const snap = useSyncExternalStore(doc.subscribe, doc.getSnapshot, doc.getSnapshot);
  const elements = snap.elements;
  /** What's showing: everything but the layers hidden on this screen (for exports, presenting and replays too). */
  const shown = useMemo(() => (hiddenLayers.size ? elements.filter((e) => !hiddenLayers.has(layerOf(e))) : elements), [elements, hiddenLayers]);
  const layerCounts = useMemo(() => {
    const c: Record<Layer, number> = { sketch: 0, answers: 0, notes: 0 };
    for (const e of elements) if (e.type !== "eraser") c[layerOf(e)]++;
    return c;
  }, [elements]);

  const [role, setRole] = useState<Role>(initialRole);
  const [ended, setEnded] = useState<"revoked" | "deleted" | null>(null);
  const browser = storage === "browser";
  // On the free plan: another tab is editing this drawing, or it's on its way to the member's account.
  const [openElsewhere, setOpenElsewhere] = useState(false);
  const [moving, setMoving] = useState(false);
  const readOnly = role === "viewer" || ended !== null || openElsewhere || moving;

  const [toolChoice, setTool] = useState<Tool>(initialRole === "viewer" ? "select" : "pen");
  const tool: Tool = ToolRegistry.shared.allowed(toolChoice, readOnly) ? toolChoice : "select";
  const [style, setStyle] = useState<Style>(DEFAULT_STYLE);

  const [title, setTitle] = useState(initialTitle);
  // This board opens offline next time (the service worker keeps its page):
  // list it on the offline page.
  useEffect(() => {
    rememberBoard(browser ? `/local/${id}` : `/drawings/${id}`, title);
  }, [browser, id, title]);
  const [savedTitle, setSavedTitle] = useState(initialTitle);
  const titleFocused = useRef(false);

  // Browser storage (see src/lib/local-store/store.ts)
  const storeRef = useRef<LocalDrawingStore | null>(null);
  const [localStatus, setLocalStatus] = useState<LocalStatus | null>(null);
  const [ready, setReady] = useState(false);
  // From a search result (/search): ?find=x,y,w,h is the spot to show, once the board is in.
  useEffect(() => {
    if (!ready) return;
    const url = new URL(window.location.href);
    const find = url.searchParams.get("find")?.split(",").map(Number);
    if (!find || find.length !== 4 || find.some((n) => !Number.isFinite(n))) return;
    const [x, y, w, h] = find;
    // After the board has laid itself out.
    const t = setTimeout(() => boardRef.current?.showSpot({ x, y, w, h }), 150);
    url.searchParams.delete("find");
    window.history.replaceState(window.history.state, "", url);
    return () => clearTimeout(t);
  }, [ready]);
  const [images, setImages] = useState<AssetCache | null>(null);
  const [imageVersion, bumpImages] = useReducer((n: number) => n + 1, 0);

  // The free plan: kept in this browser only (see src/lib/local-store/browser-session.ts)
  const browserRef = useRef<BrowserDrawingSession | null>(null);
  const [browserStatus, setBrowserStatus] = useState<BrowserSaveState | null>(null);
  const [moveOpen, setMoveOpen] = useState(false);
  /** A member feature someone on the free plan reached for: offer the membership. */
  const [upgrade, setUpgrade] = useState<MemberFeature | null>(null);
  /** True if this person can use `feature`; otherwise shows what the membership offers. */
  const allow = (feature: MemberFeature) => {
    if (canUse(plan, feature)) return true;
    setUpgrade(feature);
    return false;
  };
  const locked = (feature: MemberFeature) => !canUse(plan, feature);

  // Server sync and collaborators (see src/lib/collab)
  const syncRef = useRef<DrawingSync | null>(null);
  const readOnlyRef = useRef(readOnly);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(INITIAL_STATUS);
  // Out of touch with the server: offline, or connected to a network that
  // doesn't reach it (lecture-hall Wi-Fi) for more than a few seconds.
  const [cutOff, setCutOff] = useState(false);
  const away = syncStatus.connection === "offline" || syncStatus.connection === "connecting";
  useEffect(() => {
    if (!away) {
      const t = setTimeout(() => setCutOff(false), 0);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setCutOff(true), syncStatus.connection === "offline" ? 0 : 5000);
    return () => clearTimeout(t);
  }, [away, syncStatus.connection]);
  const [peers, setPeers] = useState<Peer[]>([]);
  /** What other people are drawing right now, put together from their presence. */
  const [peerDrafts] = useState(() => new PeerDrafts());
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const selectionRef = useRef<string[]>([]);
  /** The export dialog, with what was selected when it opened. */
  const [exporting, setExporting] = useState<string[] | null>(null);
  /** Handing the board in to a school platform, with what was selected when it opened. */
  const [handingIn, setHandingIn] = useState<string[] | null>(null);
  /** Replaying how something was written. */
  const [replay, setReplay] = useState<ReplayRequest | null>(null);
  /** Working being shown a line at a time (src/components/editor/step-through.tsx). */
  const [stepping, setStepping] = useState<string[] | null>(null);
  const replayed = useMemo(() => {
    if (!replay) return [];
    const ids = replay.ids ? new Set(replay.ids) : null;
    return shown.filter((e) => !ids || ids.has(e.id));
  }, [replay, shown]);
  /** The publish dialog, with what was selected when it opened. */
  const [publishing, setPublishing] = useState<string[] | null>(null);
  /** Owners of boards kept on the server can publish them. */
  const canPublish = !browser && role === "owner";
  const [panelMessage, setPanelMessage] = useState<string | null>(null);
  const [chemOpen, setChemOpenState] = useState(false);
  const [stencilsOpen, setStencilsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [cloudOpen, setCloudOpen] = useState(false);
  // Pinned comments: placing a new one, the thread open, and whether resolved ones show.
  const [commentMode, setCommentMode] = useState(false);
  // Voice notes: choosing where one goes (then recording, in `voice`).
  const [voicePlacing, setVoicePlacing] = useState(false);
  const voice = useVoiceRecorder(
    useCallback(async (r: Recording) => {
      const added = await boardRef.current?.insertVoice(r.blob, r);
      if (added) toast.success("Voice note added. Tap its play button to listen.", { id: "voice" });
    }, []),
  );
  const [commentDraft, setCommentDraft] = useState<Point | null>(null);
  const [openComment, setOpenComment] = useState<string | null>(null);
  const [showResolved, setShowResolved] = useState(false);
  const [mathOpen, setMathOpenState] = useState(false);
  const [mathTab, setMathTab] = useState<MathTab>("triangle");
  const [theoremEditId, setTheoremEditId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [slidesOpen, setSlidesOpenState] = useState(false);
  /** A frame to show in the slides panel (its title was double-clicked). */
  const [slideFocus, setSlideFocus] = useState<string | null>(null);
  const [presentation, setPresentation] = useState<Presentation>(initialPresentation);
  const [presenting, setPresenting] = useState<{ startId: string | null } | null>(null);
  // One side panel at a time: they open in the same place.
  const [chatOpen, setChatOpenState] = useState(false);
  /** The chat with the other people on a shared drawing. */
  const [talkOpen, setTalkOpenState] = useState(false);
  const talk = useDrawingChat(id, user?.id ?? null);
  const commentsOn = storage !== "browser" && !!user;
  const comments = useComments(id, commentsOn);
  const onCommentsChanged = useEffectEvent(() => void comments.reload());
  const openThreads = comments.threads.filter((t) => !t.resolvedAt).length;
  // Back from connecting Google Drive or OneDrive: the backup panel again, and how it went.
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (!q.has("backup") && !q.has("cloud") && !q.has("cloud-error")) return;
    const name = q.get("cloud") === "onedrive" ? "OneDrive" : "Google Drive";
    const problem = q.get("cloud-error");
    if (q.get("cloud")) toast.success(`${name} is connected. Back up this board whenever you like.`, { id: "cloud-backup" });
    else if (problem)
      toast.error(
        problem === "off"
          ? "That service isn't set up on this server."
          : problem === "denied"
            ? "Not connected: access wasn't allowed."
            : problem === "expired"
              ? "That took too long. Try connecting again."
              : "Connecting didn't work. Try again.",
        { id: "cloud-backup" },
      );
    for (const k of ["backup", "cloud", "cloud-error"]) q.delete(k);
    history.replaceState(null, "", `${location.pathname}${q.size ? `?${q}` : ""}${location.hash}`);
    queueMicrotask(() => setCloudOpen(true));
  }, []);
  // Backups to Google Drive and OneDrive (cloud-backup.tsx), by hand or by themselves.
  const cloud = useCloudBackup(id, commentsOn, snap.unsynced > 0 ? null : snap.version, () => cloudFiles());
  // The study-together timer, for boards kept on the server.
  const study = useStudySession(id, !browser && !!user);
  const onSession = useEffectEvent((s: SessionWire | null) => study.receive(s));
  /** The AI chat has been opened at least once: from then on it stays mounted, keeping its messages. */
  const [chatUsed, setChatUsed] = useState(false);
  /** A picture of part of the canvas, waiting to go with the next question. */
  const [chatAttachment, setChatAttachment] = useState<ChatCapture | null>(null);
  /** The study panel (summaries and flashcards of a framed topic) and the frame it's about. */
  const [studyOpen, setStudyOpenState] = useState(false);
  const [studyUsed, setStudyUsed] = useState(false);
  const [studyFrameId, setStudyFrameId] = useState<string | null>(null);
  /** The AI test window: keyed afresh for each test. */
  const [test, setTest] = useState<{ key: number; frameId: string; cards: StudyCardText[] } | null>(null);
  /** The mind map open in its editor. */
  const [mindmapId, setMindmapId] = useState<string | null>(null);
  const [codeId, setCodeId] = useState<string | null>(null);
  const codeEl = codeId ? elements.find((e): e is CodeElement => e.id === codeId && e.type === "code") : undefined;
  const [labId, setLabId] = useState<string | null>(null);
  const labEl = labId ? elements.find((e): e is LabElement => e.id === labId && e.type === "lab") : undefined;
  const [simId, setSimId] = useState<string | null>(null);
  const [traceId, setTraceId] = useState<string | null>(null);
  const traceEl = traceId ? elements.find((e): e is TraceElement => e.id === traceId && e.type === "trace") : undefined;
  const [lectureOpen, setLectureOpen] = useState(false);
  const [transcriptId, setTranscriptId] = useState<string | null>(null);
  const transcriptEl = transcriptId
    ? elements.find((e): e is VoiceElement | VideoElement => e.id === transcriptId && (e.type === "voice" || e.type === "video") && !!e.transcript?.length)
    : undefined;
  const simEl = simId ? elements.find((e): e is SimElement => e.id === simId && e.type === "sim") : undefined;
  const mindmapEl = mindmapId ? elements.find((e): e is MindmapElement => e.id === mindmapId && e.type === "mindmap") : undefined;
  // An editor whose element is deleted (by you, someone else, or undo) closes.
  const [seenElements, setSeenElements] = useState(elements);
  if (seenElements !== elements) {
    setSeenElements(elements);
    const now = new Set(elements.map((e) => e.id));
    const before = new Set(seenElements.map((e) => e.id));
    const gone = (id: string | null) => !!id && before.has(id) && !now.has(id);
    if (gone(codeId)) setCodeId(null);
    if (gone(mindmapId)) setMindmapId(null);
    if (gone(labId)) setLabId(null);
    if (gone(simId)) setSimId(null);
    if (gone(traceId)) setTraceId(null);
    if (gone(transcriptId)) setTranscriptId(null);
    if (gone(theoremEditId)) setTheoremEditId(null);
  }
  const testKey = useRef(0);
  const setChemOpen = (open: boolean) => {
    setChemOpenState(open);
    if (open) {
      setTalkOpenState(false);
      setSlidesOpenState(false);
      setMathOpenState(false);
      setChatOpenState(false);
      setStudyOpenState(false);
    }
  };
  const setMathOpen = (open: boolean) => {
    setMathOpenState(open);
    if (open) {
      setTalkOpenState(false);
      setSlidesOpenState(false);
      setChemOpenState(false);
      setChatOpenState(false);
      setStudyOpenState(false);
    }
  };
  const setSlidesOpen = (open: boolean) => {
    setSlidesOpenState(open);
    if (open) {
      setTalkOpenState(false);
      setChemOpenState(false);
      setMathOpenState(false);
      setChatOpenState(false);
      setStudyOpenState(false);
    } else setSlideFocus(null);
  };
  /** The AI chat needs a membership and a drawing kept in the account. */
  const chatLocked = locked("ai-chat") || browser;
  const setChatOpen = (open: boolean) => {
    if (open && chatLocked) return void setUpgrade("ai-chat");
    setChatOpenState(open);
    if (open) {
      setTalkOpenState(false);
      setChatUsed(true);
      setChemOpenState(false);
      setMathOpenState(false);
      setSlidesOpenState(false);
      setStudyOpenState(false);
    }
  };
  // The chat button shows once there's someone to talk to: on a drawing
  // shared with you, when others are here, or when there are messages.
  const { load: loadTalk } = talk;
  useEffect(() => {
    if (!browser) void loadTalk();
  }, [browser, loadTalk]);
  const chatShown = talkOpen || role !== "owner" || peers.length > 0 || talk.messages.length > 0;
  const setTalkOpen = (open: boolean) => {
    setTalkOpenState(open);
    if (open) {
      setChemOpenState(false);
      setMathOpenState(false);
      setSlidesOpenState(false);
      setChatOpenState(false);
      setStudyOpenState(false);
    }
  };
  /** Summaries and tests need a membership and a drawing kept in the account. */
  const studyLocked = locked("study-ai") || browser;
  const setStudyOpen = (open: boolean) => {
    if (open && studyLocked) return void setUpgrade("study-ai");
    setStudyOpenState(open);
    if (open) {
      setTalkOpenState(false);
      setStudyUsed(true);
      setChemOpenState(false);
      setMathOpenState(false);
      setSlidesOpenState(false);
      setChatOpenState(false);
    }
  };
  /** Study a framed topic: the frame selected now, or the one picked in the panel. */
  const openStudy = (frameId: string | null) => {
    if (studyLocked) return void setUpgrade("study-ai");
    const chosen = frameId ?? (selectionRef.current.length === 1 ? selectionRef.current[0] : null);
    if (chosen && elements.some((e) => e.id === chosen && e.type === "frame")) setStudyFrameId(chosen);
    setStudyOpen(true);
  };
  const openTest = (frameId: string, cards: StudyCardText[] = []) => {
    if (studyLocked) return void setUpgrade("study-ai");
    setTest({ key: ++testKey.current, frameId, cards });
  };
  /** How much of the board's right side a side panel covers (none on phones, where it covers everything). */
  const coveredBy = (selector: string) => {
    const panel = document.querySelector(selector);
    const boardBox = document.querySelector("[data-testid=board]")?.getBoundingClientRect();
    const narrow = window.matchMedia("(max-width: 639px)").matches;
    return panel && boardBox && !narrow ? Math.max(0, boardBox.right - panel.getBoundingClientRect().left) : 0;
  };
  const placeCards = (cards: StudyCardText[]) => {
    // On a phone the panel covers the board: close it to show the cards landing.
    if (window.matchMedia("(max-width: 639px)").matches) setStudyOpenState(false);
    const ids = boardRef.current?.insertFlashcards(cards, { coveredRight: coveredBy("[data-testid=study-panel]") }) ?? [];
    if (ids.length) toast.success(ids.length === 1 ? "Card on the canvas." : `${ids.length} cards on the canvas.`, { id: "study-place", duration: 2000 });
  };
  const addSummaryToCanvas = (title: string, summary: string, keyTerms: SummaryResult["keyTerms"]) => {
    const terms = keyTerms.length ? `\n\n${keyTerms.map((t) => `**${t.term}**: ${t.meaning}`).join("\n")}` : "";
    const ids = boardRef.current?.insertFigure(answerNote(`**${title}**\n\n${summary}${terms}`), coveredBy("[data-testid=study-panel]")) ?? [];
    if (ids.length) toast.success("Added to the canvas.", { id: "study-summary", duration: 2000 });
  };
  /** A card from the canvas into the study deck (spaced repetition on the Study page). */
  const saveCardToDeck = async (card: FlashcardElement) => {
    if (!allow("flashcards")) return;
    if (!card.front.trim() || !card.back.trim()) return void toast.error("Write a question and an answer on the card first.");
    const form = new FormData();
    form.set("front", card.front);
    form.set("back", card.back);
    if (!browser) form.set("drawingId", id);
    else form.set("deck", savedTitle);
    try {
      const res = await fetch("/api/flashcards", { method: "POST", body: form });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? "Couldn't save the card.");
      toast.success(`Saved to your “${json.deck}” deck.`, { id: "save-card" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save the card.", { id: "save-card" });
    }
  };
  /** "Ask AI" on a selection: open the chat with a picture of it. */
  const askAi = (capture: ChatCapture) => {
    if (chatLocked) return void setUpgrade("ai-chat");
    setChatAttachment(capture);
    setChatOpen(true);
  };
  /** An answer as a sticky note, in the middle of the part of the board the chat doesn't cover. */
  const addAnswerToCanvas = (answer: string) => {
    const panel = document.querySelector("[data-testid=ai-chat-panel]");
    const boardBox = document.querySelector("[data-testid=board]")?.getBoundingClientRect();
    const narrow = window.matchMedia("(max-width: 639px)").matches;
    const covered = panel && boardBox && !narrow ? Math.max(0, boardBox.right - panel.getBoundingClientRect().left) : 0;
    const ids = boardRef.current?.insertFigure(answerNote(answer), covered) ?? [];
    if (ids.length) toast.success("Added to the canvas.", { id: "ai-chat-add", duration: 2000 });
  };
  const [shareOpen, setShareOpen] = useState(false);
  const [flashcard, setFlashcard] = useState<FlashcardCapture | null>(null);

  const boardRef = useRef<BoardHandle>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const traceInputRef = useRef<HTMLInputElement>(null);
  const [traceFile, setTraceFile] = useState<File | null>(null);
  // Photo to board opens as ink or typed, whichever was used last on this device.
  const [photoMode, setPhotoMode] = useState<PhotoMode>(() => {
    try {
      return typeof localStorage !== "undefined" && localStorage.getItem("photo-mode") === "typed" ? "typed" : "ink";
    } catch {
      return "ink";
    }
  });
  const rememberPhotoMode = (m: PhotoMode) => {
    setPhotoMode(m);
    try {
      localStorage.setItem("photo-mode", m);
    } catch {
      /* private mode: just this time */
    }
  };
  const closeTrace = useCallback(() => setTraceFile(null), [setTraceFile]);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const localMode = localStatus?.mode ?? "indexeddb";
  const serverState: ServerState = syncStatus.sending
    ? "syncing"
    : syncStatus.signedOut
      ? "signed-out"
      : syncStatus.membershipEnded
        ? "membership"
        : syncStatus.error
          ? "error"
          : snap.unsynced > 0
            ? "waiting"
            : "synced";

  const paper = presentation.paper ?? "dots";
  const env: RenderEnv = useMemo(
    () => ({
      getImage: (assetId) => images?.get(assetId) ?? null,
      getMedia: (el) => images?.media(el) ?? null,
      // Pictures of the board (exports, slides) print its paper.
      paper,
    }),
    [images, paper],
  );
  const audioUrl = useCallback((assetId: string) => images?.playableUrl(assetId) ?? Promise.resolve(null), [images]);
  const slides = useMemo(() => slidesOf(elements), [elements]);

  useEffect(() => {
    readOnlyRef.current = readOnly;
    doc.setReadOnly(readOnly);
  }, [doc, readOnly]);

  // ------------------------------------------------ storage + live sync

  const onSyncTitle = useEffectEvent((next: string) => {
    setSavedTitle(next);
    if (!titleFocused.current) setTitle(next);
  });

  /** People who've joined since you opened the drawing (one toast each). */
  const joinedRef = useRef(new Set<string>());
  const announceJoin = (userId: string, name: string) => {
    if (joinedRef.current.has(userId)) return;
    joinedRef.current.add(userId);
    // Not for the first presence round, which only says who was already here.
    if (!syncReadyAt.current || performance.now() - syncReadyAt.current < 4000) return;
    queueMicrotask(() =>
      toast(`${name} joined`, { id: `join-${userId}`, duration: 4000, action: { label: "Chat", onClick: () => setTalkOpen(true) } }),
    );
  };
  const syncReadyAt = useRef(0);

  const onChatMessage = useEffectEvent((m: ChatMessage) => {
    if (talk.receive(m))
      toast(m.n, {
        id: "chat-message",
        description: m.body.length > 90 ? `${m.body.slice(0, 90)}…` : m.body,
        duration: 5000,
        action: { label: "Reply", onClick: () => setTalkOpen(true) },
      });
  });

  const onChatUnmessage = useEffectEvent((messageId: string) => talk.remove(messageId));

  const onPresence = useEffectEvent((p: PresenceMessage) => {
    if (p.u === user?.id) return; // your own other tabs
    if (p.bye) peerDrafts.forget(p.c);
    else peerDrafts.apply(p.c, p.dr);
    setPeers((prev) => {
      if (p.bye) return prev.filter((x) => x.clientId !== p.c);
      const next: Peer = {
        clientId: p.c,
        userId: p.u,
        name: p.n,
        avatarUrl: typeof p.a === "string" && p.a.startsWith("/api/avatars/") ? p.a : null,
        color: peerColor(p.u),
        cursor: p.cur,
        selection: p.sel,
        laser: !!p.lz,
        spot: p.sp ?? null,
        seenAt: Date.now(),
      };
      const i = prev.findIndex((x) => x.clientId === p.c);
      if (i < 0 && !prev.some((x) => x.userId === p.u)) announceJoin(p.u, p.n);
      return i < 0 ? [...prev, next] : prev.map((x, k) => (k === i ? next : x));
    });
  });

  const onRole = useEffectEvent((next: Role) => {
    if (next === role) return;
    setRole(next);
    if (next === "viewer") toast.info("You can view this drawing now, but not change it.", { id: "role" });
    else toast.success("You can edit this drawing now.", { id: "role" });
  });

  const userId = user?.id ?? null;
  useEffect(() => {
    if (browser || !userId) return;
    const store = new LocalDrawingStore(id, userId, clientId);
    storeRef.current = store;
    const unsubscribe = store.subscribe(setLocalStatus);
    let cancelled = false;
    let cache: AssetCache | null = null;
    let sync: DrawingSync | null = null;

    const disconnect = doc.connect({
      onLocalBatch: (batch) => {
        storeRef.current?.saveBatch(batch);
        syncRef.current?.kick();
      },
      onSettled: (ids) => storeRef.current?.removeBatches(ids),
    });

    store
      .open({ elements: doc.serverElements })
      .then(({ batches, restoredChanges }) => {
        if (cancelled) return;
        if (restoredChanges > 0) {
          doc.restore(batches);
          toast.success(
            `Restored ${restoredChanges} ${restoredChanges === 1 ? "change" : "changes"} from this browser that hadn't reached the server yet.`,
            { id: "restored", duration: 8000 },
          );
        }
      })
      .catch((err) => console.error("[editor] couldn't open local storage", err))
      .finally(() => {
        if (cancelled) return;
        cache = new AssetCache(id, () => storeRef.current, bumpImages);
        setImages(cache);
        sync = new DrawingSync({
          drawingId: id,
          clientId,
          userId,
          doc,
          images: () => cache,
          canEdit: () => !readOnlyRef.current,
          events: {
            status: setSyncStatus,
            presence: onPresence,
            title: onSyncTitle,
            presentation: setPresentation,
            role: onRole,
            message: onChatMessage,
            unmessage: onChatUnmessage,
            session: onSession,
            comments: onCommentsChanged,
            layers: setAnswersHidden,
            revoked: () => setEnded("revoked"),
            deleted: () => setEnded("deleted"),
            rejected: (message) => toast.error(message, { id: "rejected" }),
          },
        });
        syncRef.current = sync;
        sync.start();
        syncReadyAt.current = performance.now();
        setReady(true);
      });

    return () => {
      cancelled = true;
      unsubscribe();
      sync?.stop();
      syncRef.current = null;
      disconnect();
      store.dispose();
      cache?.dispose();
      storeRef.current = null;
    };
  }, [browser, id, userId, clientId, doc]);

  // The free plan: save into this browser's library as you go.
  useEffect(() => {
    if (!browser) return;
    const session = new BrowserDrawingSession(id, doc);
    browserRef.current = session;
    const unsubscribe = session.subscribe(setBrowserStatus);
    const cache = new AssetCache(id, () => session.assets, bumpImages, false);
    let cancelled = false;
    // Another tab editing it: look for now; once that tab closes, edit here.
    const takeOver = () => {
      if (cancelled) return;
      setOpenElsewhere(false);
      toast.info("You can edit this drawing here now.", { id: "took-over" });
    };
    void session.open(takeOver).then(({ editable }) => {
      if (cancelled) return;
      if (!editable) setOpenElsewhere(true);
      setBrowserStatus(session.getStatus());
      setImages(cache);
      setReady(true);
    });
    // Leaving or hiding the page: write what's waiting now rather than in a moment.
    const save = () => void session.flush();
    const hidden = () => document.visibilityState === "hidden" && save();
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      cancelled = true;
      window.removeEventListener("pagehide", save);
      document.removeEventListener("visibilitychange", hidden);
      unsubscribe();
      void session.close();
      cache.dispose();
      browserRef.current = null;
    };
  }, [browser, id, doc]);

  // Forget people we haven't heard from (closed laptop, lost connection).
  useEffect(() => {
    const t = setInterval(() => {
      const cutoff = Date.now() - PEER_TIMEOUT_MS;
      setPeers((prev) => (prev.some((p) => p.seenAt < cutoff) ? prev.filter((p) => p.seenAt >= cutoff) : prev));
    }, 5000);
    return () => clearInterval(t);
  }, []);

  // Retry straight away when this page is shown again (Next keeps it alive
  // while you're on /login, so this runs after logging back in), when the tab
  // regains focus, or when the network comes back.
  useEffect(() => {
    const retry = () => {
      if (document.visibilityState === "visible") syncRef.current?.retryNow();
    };
    const shown = setTimeout(retry, 0);
    window.addEventListener("focus", retry);
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", retry);
    return () => {
      clearTimeout(shown);
      window.removeEventListener("focus", retry);
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", retry);
    };
  }, []);

  // A fresh gallery preview once things settle after edits (anyone who can edit may send it).
  const thumbVersion = useRef(initialVersion);
  const sendThumbnail = useEffectEvent(async () => {
    const version = doc.serverVersion;
    if (readOnly || version === thumbVersion.current || doc.getSnapshot().unsynced > 0) return;
    thumbVersion.current = version;
    // The gallery shows viewers this picture too: only what they'd see.
    const thumbnail = makeThumbnail({ version: 2, background, elements: forAudience(doc.elements, viewer(answersHiddenRef.current)) }, env);
    if (!thumbnail) return;
    if (browser) {
      await browserRef.current?.saveThumbnail(thumbnail).catch(() => (thumbVersion.current = -1));
      return;
    }
    try {
      const res = await fetch(`/api/drawings/${id}/thumbnail`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ thumbnail }),
      });
      if (!res.ok) thumbVersion.current = -1;
    } catch {
      thumbVersion.current = -1; // try again after the next change
    }
  });
  useEffect(() => {
    if (!ready || snap.unsynced > 0 || snap.version === thumbVersion.current) return;
    const t = setTimeout(() => void sendThumbnail(), THUMBNAIL_IDLE_MS);
    return () => clearTimeout(t);
  }, [ready, snap.unsynced, snap.version]);

  // Warn before leaving only if something could actually be lost.
  const hasUnsavedRisk = useEffectEvent(
    () =>
      (browser && snap.unsynced > 0) ||
      (localStatus?.pendingWrites ?? 0) > 0 ||
      (localMode !== "indexeddb" && (snap.unsynced > 0 || syncStatus.sending)) ||
      (images?.hasUnuploaded(assetIdsOf(elements)) ?? false),
  );
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedRisk()) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  // Toasts rise above the tool dock while the editor is open.
  useEffect(() => {
    document.documentElement.dataset.dock = "";
    return () => {
      delete document.documentElement.dataset.dock;
    };
  }, []);

  // Undo / redo / save shortcuts (tool and selection keys live in the board).
  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    // Autofill and some extensions send key events with no key name.
    if (typeof e.key !== "string") return;
    const mod = e.metaKey || e.ctrlKey;
    const key = e.key.toLowerCase();
    if (mod && key === "s") {
      e.preventDefault();
      syncRef.current?.retryNow();
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
    if (e.key === "Escape" && voicePlacing) {
      setVoicePlacing(false);
      return;
    }
    // Find a tool by name: / or ⌘K.
    if ((e.key === "/" && !mod) || (mod && key === "k")) {
      e.preventDefault();
      setSearchOpen(true);
      return;
    }
    if (!ready || !mod || readOnly) return;
    if (key === "z") {
      e.preventDefault();
      doc.dispatch({ type: e.shiftKey ? "redo" : "undo" });
    } else if (key === "y") {
      e.preventDefault();
      doc.dispatch({ type: "redo" });
    }
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKeyDown(e);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // What this tab is drawing, piece by piece, for the others to see as it grows.
  // What's being drawn goes to everyone live, so not on a layer some of them mustn't see.
  const onDraft = useCallback((draft: CanvasElement | null) => {
    const { active } = layersRef.current;
    const kept = active === "notes" || (active === "answers" && answersHiddenRef.current);
    syncRef.current?.setDraft(kept ? null : draft);
  }, []);

  // The laser and spotlight go to everyone looking.
  const onPointerFx = useCallback((laser: boolean, spot: Spot | null) => {
    syncRef.current?.setPointerFx(laser, spot);
  }, []);

  // Presence: where this tab's pointer is and what it has selected.
  const onPointerWorld = useCallback((p: { x: number; y: number } | null) => {
    pointerRef.current = p;
    syncRef.current?.setPresence(p, selectionRef.current);
  }, []);
  const onSelectionChange = useCallback((ids: string[]) => {
    selectionRef.current = ids;
    syncRef.current?.setPresence(pointerRef.current, ids);
  }, []);

  // ------------------------------------------------------------- actions

  async function commitTitle() {
    titleFocused.current = false;
    const next = title.trim();
    if (!next || next === savedTitle) {
      setTitle(savedTitle);
      return;
    }
    if (browser) {
      try {
        await browserRef.current?.rename(next);
        setSavedTitle(next);
        setTitle(next);
      } catch {
        setTitle(savedTitle);
        toast.error("Couldn't rename it: this browser didn't save the change.");
      }
      return;
    }
    try {
      const res = await renameDrawing(id, next);
      if (res.ok) {
        setSavedTitle(next);
        setTitle(next);
      } else {
        setTitle(savedTitle);
        toast.error(res.error);
      }
    } catch {
      toast.error("Couldn't rename: the server is unreachable. Try again when you're back online.");
    }
  }

  async function changePresentation(next: Presentation) {
    const before = presentation;
    setPresentation(next);
    if (browser) {
      await browserRef.current?.savePresentation(next).catch(() => {
        setPresentation(before);
        toast.error("Couldn't save that setting in this browser.");
      });
      return;
    }
    try {
      const res = await savePresentation(id, next);
      if (!res.ok) {
        setPresentation(before);
        toast.error(res.error);
      }
    } catch {
      setPresentation(before);
      toast.error("Couldn't save that setting: the server is unreachable. Try again when you're back online.");
    }
  }

  /** A member's drawing from this browser goes into their account, then opens from there. */
  async function moveToAccount() {
    setMoving(true);
    try {
      await browserRef.current?.flush();
      await BrowserDrawingMover.shared.moveOne(id);
      toast.success("Moved to your account.", { id: "moved" });
      router.replace(`/drawings/${id}`);
    } catch (err) {
      setMoving(false);
      setMoveOpen(false);
      toast.error(err instanceof Error ? err.message : "It couldn't be moved. It's still in this browser.");
    }
  }

  /** Share: on the server, the sharing dialog; in this browser, the way there. */
  function share() {
    if (!allow("sharing")) return;
    if (browser) setMoveOpen(true);
    else setShareOpen(true);
  }

  const startMathCheck = () => {
    if (allow("math-check")) boardRef.current?.startMathCheck();
  };
  const toggleChemistry = () => {
    if (chemOpen || allow("chemistry")) setChemOpen(!chemOpen);
  };
  const toggleMath = () => {
    if (mathOpen || allow("math-tools")) setMathOpen(!mathOpen);
  };
  const openMathTab = (tab: MathTab, feature: "math-tools" | "worksheets" = "math-tools") => {
    if (!allow(feature)) return;
    setMathTab(tab);
    setMathOpen(true);
  };
  const MEMBERS_HINT = "Part of the membership";

  /** A figure from the math or chemistry tools, in the pen colour, onto the canvas. */
  const place: Place = async (build) => {
    try {
      const ink = style.color === "#ffffff" ? "#201f24" : style.color;
      const parts = await build(ink, async (tex) => {
        const layout = await typesetMath(tex);
        return { width: layout.width, height: layout.height };
      });
      const panel = document.querySelector("[data-ui=side-panel]")?.getBoundingClientRect();
      const boardBox = document.querySelector("[data-testid=board]")?.getBoundingClientRect();
      const covered = panel && boardBox ? Math.max(0, boardBox.right - panel.left) : 0;
      // It lands selected in view, which says enough (a toast would cover the panel's buttons).
      boardRef.current?.insertFigure(parts, covered);
    } catch {
      toast.error("Couldn't load the equation tools. Check your connection and try again.");
    }
  };

  const updateFrame = (frame: FrameElement, patch: Partial<FrameElement>) =>
    doc.dispatch({ type: "update", elements: [{ ...frame, ...patch }] });

  /** Show a frame on the board; beside the slides panel on wide screens, instead of it on phones. */
  function showFrame(frameId: string) {
    const narrow = window.matchMedia("(max-width: 639px)").matches;
    if (narrow && slidesOpen) setSlidesOpen(false);
    const panel = slidesOpen && !narrow ? document.querySelector("[data-testid=slides-panel]") : null;
    const boardBox = document.querySelector("[data-testid=board]")?.getBoundingClientRect();
    const covered = panel && boardBox ? Math.max(0, boardBox.right - panel.getBoundingClientRect().left) : 0;
    boardRef.current?.goToFrame(frameId, covered);
  }

  function present(startId: string | null) {
    if (!slides.length) return;
    setPresenting({ startId });
  }

  /** A voice note: first where it goes (a tap on the board), then recording. */
  function startVoice() {
    if (readOnly || !ready || voice.recording) return;
    setCommentMode(false);
    setCommentDraft(null);
    setVoicePlacing(true);
  }

  /** Image or video, or Trace a picture (both start with picking a file), or a new mind map. */
  function runAction(action: ActionId) {
    if (readOnly || !ready) return;
    if (action === "media") imageInputRef.current?.click();
    else if (action === "mindmap") {
      const newId = boardRef.current?.insertMindmap(starterCode());
      if (newId) setMindmapId(newId);
    } else if (action === "code") {
      const newId = boardRef.current?.insertCode("python", CODE_STARTER);
      if (newId) setCodeId(newId);
    } else if (action === "stencils") {
      setStencilsOpen(true);
    } else if (action === "voice") {
      startVoice();
    } else if (action === "lecture") {
      if (browser || locked("math-check")) return void setUpgrade("math-check");
      setLectureOpen(true);
    } else if (action === "pdf") {
      boardRef.current?.pickPdf();
    } else if (action === "lab") {
      const newId = boardRef.current?.insertLab();
      if (newId) setLabId(newId);
    } else traceInputRef.current?.click();
  }

  /** The AI's mind map of a framed topic, put beside the frame. */
  const mindmapFromFrame = async (frameId: string) => {
    if (studyLocked) return void setUpgrade("study-ai");
    const capture = boardRef.current?.captureFrame(frameId);
    if (!capture) return;
    toast.loading("Making a mind map of this frame…", { id: "mindmap-ai" });
    try {
      const res = await fetch(`/api/drawings/${id}/mindmaps`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: capture.dataUrl, text: capture.text }),
      });
      const body = (await res.json().catch(() => ({}))) as { code?: string; title?: string; error?: string };
      if (!res.ok || !body.code) throw new Error(body.error ?? "The AI couldn't make a mind map. Try again.");
      noteAiCallsLeft(res);
      const newId = boardRef.current?.insertMindmap(body.code, { beside: frameId });
      toast.success(`Mind map: ${body.title ?? "done"}`, {
        id: "mindmap-ai",
        description: "Double-click it to change the map or its code.",
        action: newId ? { label: "Open", onClick: () => setMindmapId(newId) } : undefined,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The AI couldn't make a mind map.", { id: "mindmap-ai" });
    }
  };

  /** The editor closed: keep its code, and the map's shape (same width). */
  const finishMindmap = (code: string) => {
    const el = elements.find((e): e is MindmapElement => e.id === mindmapId && e.type === "mindmap");
    setMindmapId(null);
    if (!el || readOnly || code === el.source) return;
    const natural = mindmapSize(code);
    const h = Math.round(((el.w * natural.h) / natural.w) * 10) / 10;
    dispatch({ type: "update", elements: [{ ...el, source: code, h: Math.max(30, Math.min(1e5, h)) }] });
  };

  // Everything the tool search finds: the tools this person can use, then commands.
  const registry = ToolRegistry.shared;
  const searchItems: SearchItem[] = [
    ...registry.tools
      .filter((t) => registry.allowed(t.id, readOnly))
      .map((t) => ({ id: t.id, label: t.label, hint: t.hint, words: t.words, shortcut: t.key, Icon: t.Icon, run: () => setTool(t.id) })),
    ...(readOnly
      ? []
      : registry.actions.map((a) => ({ id: a.id, label: a.label, hint: a.hint, words: a.words, shortcut: a.key, Icon: a.Icon, run: () => runAction(a.id) }))),
    ...(readOnly
      ? []
      : [
          { id: "undo", label: "Undo", shortcut: "⌘Z", Icon: Undo2, run: () => doc.dispatch({ type: "undo" }) },
          { id: "redo", label: "Redo", shortcut: "⇧⌘Z", Icon: Redo2, run: () => doc.dispatch({ type: "redo" }) },
        ]),
    {
      id: "check",
      label: "Check math",
      hint: locked("math-check") ? MEMBERS_HINT : "Loop around an equation and the AI checks each step",
      words: "ai verify answer",
      Icon: Sparkles,
      run: startMathCheck,
    },
    {
      id: "ai-chat",
      label: "AI chat",
      hint: chatLocked ? MEMBERS_HINT : "Ask the AI about your work; loop around part of it to show it",
      words: "ask help tutor explain question hint",
      Icon: MessageCircleQuestion,
      run: () => setChatOpen(true),
    },
    {
      id: "summarise",
      label: "Summarise a topic",
      hint: studyLocked ? MEMBERS_HINT : "Frame a topic: the AI summarises it and makes flashcards",
      words: "summary notes study flashcards revise review ai",
      Icon: BookOpenText,
      run: () => openStudy(null),
    },
    {
      id: "test-me",
      label: "Test me",
      hint: studyLocked ? MEMBERS_HINT : "The AI tests you on a framed topic, one question at a time",
      words: "quiz exam test questions revise practice ai",
      Icon: GraduationCap,
      run: () => {
        const sel = selectionRef.current.length === 1 ? elements.find((e) => e.id === selectionRef.current[0] && e.type === "frame") : null;
        if (sel) openTest(sel.id);
        else openStudy(null);
      },
    },
    ...(readOnly
      ? []
      : [
          {
            id: "flashcard-card",
            label: "Flashcard on the canvas",
            hint: "A card with a question on the front and the answer on the back",
            words: "card flip question answer study",
            Icon: GalleryHorizontalEnd,
            run: () => void boardRef.current?.insertFlashcards([{ front: "", back: "" }], { edit: true }),
          },
        ]),
    { id: "slides", label: "Slides", hint: "Frames as slides: order, style, present", words: "presentation frames", Icon: PresentationIcon, run: () => setSlidesOpen(true) },
    ...(slides.length
      ? [{ id: "present", label: "Present", hint: "Show the slides full screen", words: "slideshow presentation", Icon: Play, run: () => present(null) }]
      : []),
    {
      id: "chemistry",
      label: "Chemistry",
      hint: locked("chemistry") ? MEMBERS_HINT : "Molar mass, balancing, amounts, gas laws, pH",
      words: "chem elements molar stoichiometry limiting reagent gas law molarity dilution ph",
      Icon: FlaskConical,
      run: () => allow("chemistry") && setChemOpen(true),
    },
    {
      id: "math-tools",
      label: "Math tools",
      hint: locked("math-tools") ? MEMBERS_HINT : "Triangles, trig, matrices, groups, circuits, forces, proofs",
      words:
        "geometry trigonometry triangle unit circle sin cos tan proof theorem definition lemma corollary matrix matrices determinant inverse eigenvalue eigenvector rref row reduce linear algebra system group cayley table subgroup coset lattice permutation cycle abstract algebra circuit resistor voltage current ohm kirchhoff engineering force free body diagram moment physics",
      Icon: Sigma,
      run: () => openMathTab(mathTab === "worksheet" ? "triangle" : mathTab),
    },
    {
      id: "worksheet",
      label: "Make a worksheet",
      hint: locked("worksheets") ? MEMBERS_HINT : "From this drawing's equations or a topic, with an answer key",
      words: "print practice problems homework pdf answer key",
      Icon: NotebookPen,
      run: () => openMathTab("worksheet", "worksheets"),
    },
    {
      id: "share",
      label: "Share",
      hint: locked("sharing") ? MEMBERS_HINT : "Invite people to draw with you, live",
      words: "invite collaborate link",
      Icon: Share2,
      run: share,
    },
    { id: "export", label: "Export…", hint: "A picture or PDF of the board, a frame or a mind map", words: "download image save png jpeg pdf print hand in", Icon: FileImage, run: openExport },
    ...(user
      ? [{ id: "handin", label: "Hand in…", hint: "Send it as a PDF to Canvas, Moodle or Google Classroom", words: "submit assignment teacher lms canvas moodle classroom homework", Icon: Send, run: () => setHandingIn([...selectionRef.current]) }]
      : []),
    ...(commentsOn
      ? [
          { id: "history", label: "Version history", hint: "Look back at earlier versions and put things back", words: "restore undo old previous backup snapshot", Icon: History, run: () => setHistoryOpen(true) },
          { id: "comments", label: "Comments", hint: "Pin comments to places on the board", words: "review feedback note pin discuss", Icon: MessageSquareText, run: () => setCommentMode(true) },
        ]
      : []),
    { id: "replay", label: "Replay how it was written", hint: "Watch the board being written again, step by step", words: "history playback strokes worked solution", Icon: History, run: () => setReplay({ ids: null }) },
    ...(canPublish
      ? [{ id: "publish", label: "Publish to the web…", hint: "A public page anyone can find and copy", words: "public share study guide gallery", Icon: Globe, run: openPublish }]
      : []),
    { id: "backup", label: "Download backup", hint: "The drawing as a .json file", words: "save export json", Icon: FileDown, run: () => void downloadBackup() },
    ...(readOnly
      ? []
      : [{ id: "clear", label: "Clear board", hint: "Remove everything (undo brings it back)", words: "delete all empty", Icon: Trash2, run: () => doc.dispatch({ type: "clear" }) }]),
  ];

  function openExport() {
    setExporting([...selectionRef.current]);
  }
  function openPublish() {
    if (!allow("sharing")) return;
    setPublishing([...selectionRef.current]);
  }

  /** The board as a .canvas.json backup: its drawing and every picture in it. */
  async function backupBlob(): Promise<Blob> {
    const imagesOut: Record<string, string> = {};
    for (const assetId of assetIdsOf(elements)) {
      const blob = await images?.getBlob(assetId);
      if (blob) imagesOut[assetId] = await blobToDataUrl(blob);
    }
    const payload = {
      app: "canvas",
      version: 2,
      exportedAt: new Date().toISOString(),
      id,
      title,
      data: { version: 2, background, elements },
      images: imagesOut,
    };
    return new Blob([JSON.stringify(payload)], { type: "application/json" });
  }

  /** What a cloud backup keeps: a PDF (a page per frame, or the whole board) and the .canvas.json. */
  async function cloudFiles() {
    const framed = elements.some((e) => e.type === "frame");
    const pages = exportPages(elements, framed ? { kind: "frames" } : { kind: "board" }, []);
    // An empty board has no pages: only its backup file goes.
    const pdf = !pages.length
      ? null
      : await exportFile({
      pages,
      format: "pdf",
      background,
      bg: "white",
      paper: /^en-(US|CA)$/.test(navigator.language) ? "letter" : "a4",
      env,
      title,
    });
    return { pdf, json: await backupBlob() };
  }

  async function downloadBackup() {
    downloadBlob(await backupBlob(), `${fileSafe(title)}.canvas.json`);
    setPanelMessage("Backup downloaded. Load it from the Export menu any time to restore this drawing.");
  }

  async function loadBackup(file: File) {
    try {
      const json = JSON.parse(await file.text());
      const raw = json?.data ?? json;
      // Accept v1 backups too.
      const parsed = drawingDataSchema.safeParse(raw?.version === 1 ? { ...raw, version: 2 } : raw);
      if (!parsed.success) {
        toast.error("That file isn't a canvas backup.");
        return;
      }
      // Re-add embedded images, GIFs and videos under fresh ids.
      const remap = new Map<string, string>();
      const kinds = new Map(parsed.data.elements.flatMap((el) => (isAssetElement(el) ? [[el.assetId, el.type]] : [])));
      for (const [oldId, dataUrl] of Object.entries((json?.images ?? {}) as Record<string, string>)) {
        if (!images || typeof dataUrl !== "string" || !/^data:(image|video|audio)\//.test(dataUrl)) continue;
        try {
          const blob = await (await fetch(dataUrl)).blob();
          const gif = kinds.get(oldId) === "gif" ? await inspectGif(blob) : null;
          const added =
            kinds.get(oldId) === "video"
              ? await images.addVideo(blob, blob.type)
              : kinds.get(oldId) === "voice"
                ? await images.addAudio(blob)
                : gif
                ? await images.addGif(blob, gif)
                : await images.add(blob);
          remap.set(oldId, added.id);
        } catch (err) {
          console.warn("[editor] skipped a file in the backup", err);
        }
      }
      const els = parsed.data.elements.map((el) =>
        isAssetElement(el) && remap.has(el.assetId) ? { ...el, assetId: remap.get(el.assetId)! } : el,
      );
      doc.dispatch({ type: "replace", elements: els });
      toast.success(`Loaded ${els.length} items from the backup. Undo reverts it.`);
    } catch {
      toast.error("That file couldn't be read.");
    }
  }

  async function freeUpSpace() {
    setPanelMessage(null);
    await storeRef.current?.freeUpSpace();
  }

  async function checkMath(imageDataUrl: string, lines = 0): Promise<MathCheck> {
    let res: Response;
    try {
      res = await fetch("/api/check-math", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: imageDataUrl, lines }),
      });
    } catch {
      throw new Error("Couldn't reach the server. Checking math needs a connection.");
    }
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error ?? `Checking failed (${res.status}).`);
    noteAiCallsLeft(res);
    return mathCheckSchema.parse(json);
  }

  /** Type up handwriting (src/app/api/read-math/route.ts): each numbered line read as maths. */
  async function readMath(imageDataUrl: string, lines: number) {
    let res: Response;
    try {
      res = await fetch("/api/read-math", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: imageDataUrl, lines }),
      });
    } catch {
      throw new Error("Couldn't reach the server. Typing up handwriting needs a connection.");
    }
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error ?? `Typing it up failed (${res.status}).`);
    noteAiCallsLeft(res);
    return (json?.lines ?? []) as { line: number; typed?: string | null; latex?: string | null }[];
  }

  /** Sketch to simulation: the AI reads the sketch as a circuit or force diagram (null: neither). */
  async function simulate(imageDataUrl: string): Promise<SimModel | null> {
    let res: Response;
    try {
      res = await fetch("/api/simulate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ image: imageDataUrl }) });
    } catch {
      throw new Error("Couldn't reach the server. Simulating needs a connection.");
    }
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error ?? `Reading the diagram failed (${res.status}).`);
    noteAiCallsLeft(res);
    return (json?.model ?? null) as SimModel | null;
  }

  /** Run handwritten code: the AI reads it as Python (or pseudocode turned into Python); null when it isn't code. */
  async function readCode(imageDataUrl: string): Promise<CodeReading | null> {
    let res: Response;
    try {
      res = await fetch("/api/read-code", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ image: imageDataUrl }) });
    } catch {
      throw new Error("Couldn't reach the server. Reading handwritten code needs a connection.");
    }
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error ?? `Reading the code failed (${res.status}).`);
    noteAiCallsLeft(res);
    return (json?.code ?? null) as CodeReading | null;
  }

  /** Photo to board, typed up: the AI reads the photo, the board lays it out. True once it's on. */
  async function typeUpPhoto(image: string): Promise<boolean> {
    toast.loading("Reading the page…", { id: "read-page" });
    try {
      let res: Response;
      try {
        res = await fetch("/api/read-page", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ image }) });
      } catch {
        throw new Error("Couldn't reach the server. Typing up a photo needs a connection.");
      }
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? `Typing it up failed (${res.status}).`);
      noteAiCallsLeft(res);
      const result = await boardRef.current?.insertTypedPage((json?.blocks ?? []) as ReadBlock[]);
      if (!result?.added) throw new Error("Couldn't find any writing to type up there. Try a clearer photo, or a smaller box.");
      toast.success(
        `Typed up ${result.added} ${result.added === 1 ? "part" : "parts"}.${result.diagrams ? ` ${result.diagrams === 1 ? "A drawing was" : `${result.diagrams} drawings were`} left out: add ${result.diagrams === 1 ? "it" : "them"} as ink.` : ""}`,
        { id: "read-page" },
      );
      return true;
    } catch (err) {
      toast.error((err as Error).message, { id: "read-page" });
      return false;
    }
  }

  const updateStyle = (patch: Partial<Style>) => setStyle((s) => ({ ...s, ...patch }));

  // ------------------------------------------------------------------ UI

  const banner: { text: string; action?: string; onAction?: () => unknown; calm?: boolean } | null =
    browser && openElsewhere
      ? {
          text: "This drawing is open in another tab, so it can only be changed there. Close it there to edit it here.",
          action: "Download backup",
          onAction: downloadBackup,
        }
      : browser && browserStatus?.state === "error"
        ? {
            text: browserStatus.error ?? "Your latest changes couldn't be saved in this browser.",
            action: "Download backup",
            onAction: downloadBackup,
          }
        : ended === "deleted"
      ? {
          text: "The owner deleted this drawing. What you see is no longer saved anywhere; download a backup to keep it.",
          action: "Download backup",
          onAction: downloadBackup,
        }
      : ended === "revoked"
        ? {
            text: "You no longer have access to this drawing. Changes you make here aren't saved.",
            action: "All drawings",
            onAction: () => router.push("/"),
          }
        : syncStatus.signedOut
          ? {
              text: "You've been signed out. Your changes are safe in this browser and sync as soon as you log in again.",
              action: "Log in",
              onAction: () => router.push(`/login?next=${encodeURIComponent(`/drawings/${id}`)}`),
            }
          : syncStatus.membershipEnded
            ? {
                text: "Your membership has ended. Your changes are safe in this browser and sync as soon as you renew.",
                action: "Renew",
                onAction: () => router.push("/pricing"),
              }
            : localMode !== "indexeddb" && localStatus?.notice
              ? { text: localStatus.notice, action: "Download backup", onAction: downloadBackup }
              : !browser && cutOff && localMode === "indexeddb"
                ? {
                    // Calm, not an error: nothing is lost.
                    text:
                      syncStatus.connection === "offline"
                        ? "You're offline. Keep going: your changes are saved on this device and sync when you're back online."
                        : "Can't reach the server right now. Keep going: your changes are saved on this device and sync when it's back.",
                    calm: true,
                  }
                : null;

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Study buddies are part of the membership. */}
      {plan === "member" && user ? <StudyBuddies /> : null}
      <main className="flex h-dvh min-w-0 flex-1 flex-col gap-3 p-3 md:gap-4 md:px-6 md:pt-5 md:pb-5">
        <header className="flex items-center gap-2 md:gap-3">
          <Button asChild variant="ghost" size="icon-md" aria-label="All drawings">
            <Link href={browser && !user ? "/local" : "/"}>
              <ArrowLeft />
            </Link>
          </Button>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onFocus={() => (titleFocused.current = true)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                setTitle(savedTitle);
                requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
              }
            }}
            readOnly={readOnly}
            maxLength={120}
            aria-label="Drawing title"
            className="headline min-w-28 flex-1 truncate rounded-lg bg-transparent px-2 py-1 text-2xl outline-none sm:text-[28px] md:-ml-2 md:text-[34px] [&:not([readonly])]:hover:bg-card/60 [&:not([readonly])]:focus-visible:bg-card [&:not([readonly])]:focus-visible:ring-2 [&:not([readonly])]:focus-visible:ring-ring"
          />

          <PeerAvatars peers={peers} />
          {!browser && user ? (
            <StudySessionButton
              study={study}
              peopleHere={new Set(peers.map((p) => p.userId)).size}
              onOpenChat={() => setTalkOpen(true)}
              className="max-sm:hidden"
            />
          ) : null}

          {commentsOn ? (
            <Tip content={commentMode ? "Done commenting" : "Pin a comment to the board"}>
              <Button
                variant="light"
                size="icon-md"
                className="relative size-10 shrink-0"
                onClick={() => {
                  setCommentMode(!commentMode);
                  setCommentDraft(null);
                }}
                aria-label={`Comments${openThreads ? `, ${openThreads} open` : ""}`}
                aria-pressed={commentMode}
                data-testid="comments-button"
              >
                <MessageSquareText />
                {openThreads ? (
                  <span
                    className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-green px-1 text-[11px] font-bold text-white ring-2 ring-background"
                    data-testid="comments-count"
                  >
                    {openThreads > 9 ? "9+" : openThreads}
                  </span>
                ) : null}
              </Button>
            </Tip>
          ) : null}

          {browser || !chatShown ? null : (
            <Tip content={talk.unread ? `${talk.unread} new message${talk.unread === 1 ? "" : "s"}` : "Chat with the people on this drawing"}>
              <Button
                variant="light"
                size="icon-md"
                className="relative size-10 shrink-0"
                onClick={() => setTalkOpen(!talkOpen)}
                aria-label={talk.unread ? `Chat, ${talk.unread} new` : "Chat"}
                aria-pressed={talkOpen}
                data-testid="drawing-chat-button"
              >
                <MessagesSquare />
                {talk.unread ? (
                  <span
                    className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-red px-1 text-[11px] font-bold text-white ring-2 ring-background"
                    data-testid="drawing-chat-unread"
                  >
                    {talk.unread > 9 ? "9+" : talk.unread}
                  </span>
                ) : null}
              </Button>
            </Tip>
          )}

          {role === "viewer" ? (
            <Badge tone="neutral" className="h-8 gap-1.5 px-3 text-sm shadow-none max-sm:hidden">
              <Eye /> View only
            </Badge>
          ) : null}

          {browser ? (
            <BrowserSavePopover
              status={browserStatus}
              readOnly={openElsewhere}
              member={plan === "member" && !!user}
              message={panelMessage}
              onDownloadBackup={downloadBackup}
              onMove={() => setMoveOpen(true)}
            />
          ) : (
            <StoragePopover
              local={localStatus}
              server={serverState}
              serverError={syncStatus.error}
              lastSyncedAt={syncStatus.lastSyncedAt ? new Date(syncStatus.lastSyncedAt).toISOString() : serverUpdatedAt}
              live={syncStatus.connection}
              message={panelMessage}
              onFreeUpSpace={freeUpSpace}
              onDownloadBackup={downloadBackup}
            />
          )}

          <Tip
            content={
              locked("sharing")
                ? "Drawing together is part of the membership"
                : browser
                  ? "Move it to your account to share it"
                  : role === "owner"
                    ? "Invite people to draw with you, live"
                    : `Shared by ${ownerName ?? "the owner"}`
            }
          >
            <Button variant="light" className={cn(BAR_BUTTON, "max-sm:hidden")} onClick={share} aria-label="Share">
              <Share2 /> <span className="max-lg:hidden">Share</span>
              {locked("sharing") ? <Lock className="size-3.5 opacity-60 max-lg:hidden" aria-label="Members" /> : null}
            </Button>
          </Tip>

          <Menu>
            <MenuTrigger asChild>
              <Button variant="light" className={cn(BAR_BUTTON, "max-sm:hidden")} aria-label="Export">
                <FileDown className="sm:hidden" />
                <span className="max-sm:hidden">Export</span>
                <ChevronDown className="max-sm:hidden" />
              </Button>
            </MenuTrigger>
            <MenuContent align="end" className="w-56">
              <MenuItem onSelect={openExport} data-testid="menu-export">
                <FileImage /> Export picture or PDF…
              </MenuItem>
              {user ? (
                <MenuItem onSelect={() => setHandingIn([...selectionRef.current])} data-testid="menu-handin">
                  <Send /> Hand in to Canvas, Moodle or Classroom…
                </MenuItem>
              ) : null}
              <MenuItem onSelect={() => setReplay({ ids: null })} data-testid="menu-replay">
                <History /> Replay how it was written
              </MenuItem>
              {commentsOn ? (
                <>
                  <MenuItem onSelect={() => setHistoryOpen(true)} data-testid="menu-history">
                    <History /> Version history
                  </MenuItem>
                  <MenuItem onSelect={() => setCloudOpen(true)} data-testid="menu-cloud">
                    <CloudUpload /> Back up to Google Drive or OneDrive
                  </MenuItem>
                </>
              ) : null}
              {canPublish ? (
                <MenuItem onSelect={openPublish} data-testid="menu-publish">
                  <Globe /> Publish to the web…
                </MenuItem>
              ) : null}
              <MenuItem onSelect={() => void downloadBackup()}>
                <FileDown /> Download backup (.json)
              </MenuItem>
              {readOnly ? null : (
                <>
                  <MenuSeparator />
                  <MenuItem onSelect={() => backupInputRef.current?.click()}>
                    <FileUp /> Load backup…
                  </MenuItem>
                </>
              )}
            </MenuContent>
          </Menu>

          <Tip content="Frames on the canvas as slides: order them, pick a style, present">
            <Button
              variant="light"
              className={cn(BAR_BUTTON, "max-sm:hidden")}
              onClick={() => setSlidesOpen(!slidesOpen)}
              aria-label="Slides"
              aria-pressed={slidesOpen}
              data-testid="slides-button"
            >
              <PresentationIcon /> <span className="max-2xl:hidden">Slides</span>
            </Button>
          </Tip>

          <Tip
            content={
              locked("math-tools")
                ? "The geometry, trig, proof and worksheet tools are part of the membership"
                : "Triangles, exact trig values, two-column proofs and worksheets"
            }
          >
            <Button
              variant="light"
              className={cn(BAR_BUTTON, "max-sm:hidden")}
              onClick={toggleMath}
              aria-label="Math tools"
              aria-pressed={mathOpen}
              data-testid="math-tools-button"
            >
              <Sigma /> <span className="max-2xl:hidden">Math</span>
              {locked("math-tools") ? <Lock className="size-3.5 opacity-60 max-2xl:hidden" aria-label="Members" /> : null}
            </Button>
          </Tip>

          <Tip
            content={
              locked("chemistry")
                ? "The chemistry tools are part of the membership"
                : "Molar mass, balancing, amounts, gas laws, solutions and the periodic table"
            }
          >
            <Button
              variant="light"
              className={cn(BAR_BUTTON, "max-sm:hidden")}
              onClick={toggleChemistry}
              aria-label="Chemistry"
              aria-pressed={chemOpen}
            >
              <FlaskConical /> <span className="max-2xl:hidden">Chemistry</span>
              {locked("chemistry") ? <Lock className="size-3.5 opacity-60 max-2xl:hidden" aria-label="Members" /> : null}
            </Button>
          </Tip>

          {/* Phones: Share, Export, Math and Chemistry share one menu, so the title has room. */}
          <Menu>
            <MenuTrigger asChild>
              <Button variant="light" className={cn(BAR_BUTTON, "sm:hidden")} aria-label="More">
                <Ellipsis />
              </Button>
            </MenuTrigger>
            <MenuContent align="end" className="w-56">
              <MenuItem onSelect={share}>
                <Share2 /> Share
                {locked("sharing") ? <Lock className="ml-auto size-3.5 opacity-60" aria-label="Members" /> : null}
              </MenuItem>
              <MenuItem onSelect={() => setSlidesOpen(!slidesOpen)}>
                <PresentationIcon /> {slidesOpen ? "Close slides" : "Slides"}
              </MenuItem>
              <MenuItem onSelect={toggleMath}>
                <Sigma /> {mathOpen ? "Close math tools" : "Math tools"}
                {locked("math-tools") ? <Lock className="ml-auto size-3.5 opacity-60" aria-label="Members" /> : null}
              </MenuItem>
              <MenuItem onSelect={toggleChemistry}>
                <FlaskConical /> {chemOpen ? "Close chemistry" : "Chemistry"}
                {locked("chemistry") ? <Lock className="ml-auto size-3.5 opacity-60" aria-label="Members" /> : null}
              </MenuItem>
              {commentsOn ? (
                <>
                  <MenuItem onSelect={() => setHistoryOpen(true)} data-testid="menu-history">
                    <History /> Version history
                  </MenuItem>
                  <MenuItem onSelect={() => setCloudOpen(true)} data-testid="menu-cloud">
                    <CloudUpload /> Back up to Google Drive or OneDrive
                  </MenuItem>
                </>
              ) : null}
              <MenuSeparator />
              <MenuItem onSelect={openExport} data-testid="menu-export">
                <FileImage /> Export picture or PDF…
              </MenuItem>
              {user ? (
                <MenuItem onSelect={() => setHandingIn([...selectionRef.current])} data-testid="menu-handin">
                  <Send /> Hand in to Canvas, Moodle or Classroom…
                </MenuItem>
              ) : null}
              <MenuItem onSelect={() => setReplay({ ids: null })} data-testid="menu-replay">
                <History /> Replay how it was written
              </MenuItem>
              {canPublish ? (
                <MenuItem onSelect={openPublish} data-testid="menu-publish">
                  <Globe /> Publish to the web…
                </MenuItem>
              ) : null}
              <MenuItem onSelect={() => void downloadBackup()}>
                <FileDown /> Download backup (.json)
              </MenuItem>
              {readOnly ? null : (
                <MenuItem onSelect={() => backupInputRef.current?.click()}>
                  <FileUp /> Load backup…
                </MenuItem>
              )}
            </MenuContent>
          </Menu>

          <Tip content={studyLocked ? "Summaries and tests are part of the membership" : "Summarise a framed topic, make flashcards, be tested"}>
            <Button
              variant="light"
              className={cn(BAR_BUTTON, "max-sm:hidden")}
              onClick={() => (studyOpen ? setStudyOpen(false) : openStudy(null))}
              disabled={!ready}
              aria-label="Study"
              aria-pressed={studyOpen}
              data-testid="study-button"
              data-locked={studyLocked || undefined}
            >
              <BookOpenText /> <span className="max-2xl:hidden">Study</span>
              {studyLocked ? <Lock className="size-3.5 opacity-80 max-2xl:hidden" aria-label="Members" /> : null}
            </Button>
          </Tip>

          <Tip content={chatLocked ? "The AI chat is part of the membership" : "Ask the AI about your work"}>
            <Button
              variant="light"
              className={BAR_BUTTON}
              onClick={() => setChatOpen(!chatOpen)}
              disabled={!ready}
              aria-label="AI chat"
              aria-pressed={chatOpen}
              data-testid="ai-chat-button"
              data-locked={chatLocked || undefined}
            >
              <MessageCircleQuestion /> <span className="max-2xl:hidden">AI chat</span>
              {chatLocked ? <Lock className="size-3.5 opacity-80 max-2xl:hidden" aria-label="Members" /> : null}
            </Button>
          </Tip>

          <Tip
            content={
              locked("math-check")
                ? "Checking math is part of the membership"
                : "Draw a loop around an equation and the AI checks each step"
            }
          >
            <Button
              className={cn(BAR_BUTTON, "bg-green hover:bg-green/85")}
              onClick={startMathCheck}
              disabled={!ready}
              aria-label="Check math"
              data-locked={locked("math-check") || undefined}
            >
              <Sparkles /> <span className="max-sm:hidden">Check math</span>
              {locked("math-check") ? <Lock className="size-3.5 opacity-80 max-sm:hidden" aria-label="Members" /> : null}
            </Button>
          </Tip>

          {user ? <HeaderUserMenu user={user} /> : <GuestMenu next={`/local/${id}`} />}
        </header>

        {banner ? (
          <div
            role="status"
            className={cn(
              "flex items-center gap-4 rounded-xl border-l-4 bg-card px-5 py-3 text-sm",
              banner.calm ? "border-grey-500" : "border-red",
            )}
            data-testid={banner.calm ? "editor-offline" : undefined}
          >
            {banner.calm ? <WifiOff className="size-4 shrink-0 text-grey-500" aria-hidden /> : null}
            <p className="flex-1">{banner.text}</p>
            {banner.action && banner.onAction ? (
              <Button size="sm" onClick={() => void banner.onAction?.()}>
                {banner.action}
              </Button>
            ) : null}
          </div>
        ) : null}

        {/* data-buddy-area: where study buddies may roam and stray cats turn up. */}
        <div data-buddy-area className="relative min-h-0 flex-1 overflow-hidden rounded-xl bg-card">
          <Board
            ref={boardRef}
            drawingId={id}
            elements={elements}
            background={background}
            paper={paper}
            onPaperChange={(k) => void changePresentation({ ...presentation, paper: k })}
            commentMode={commentMode || voicePlacing}
            placeLabel={voicePlacing ? "Click where the voice note goes" : "Click where the comment goes"}
            onCommentAt={(at) => {
              if (voicePlacing) {
                setVoicePlacing(false);
                void voice.start(at);
                return;
              }
              setCommentDraft(at);
              setOpenComment(null);
            }}
            overlay={
              commentsOn
                ? (toScreen, _z, viewport) => (
                    <CommentsLayer
                      api={comments}
                      toScreen={toScreen}
                      open={openComment}
                      onOpen={(cid) => {
                        setOpenComment(cid);
                        setCommentDraft(null);
                      }}
                      draft={commentDraft}
                      onDraftDone={() => setCommentDraft(null)}
                      showResolved={showResolved}
                      me={user?.id ?? null}
                      canModerate={!readOnly}
                      viewport={viewport}
                    />
                  )
                : undefined
            }
            dispatch={dispatch}
            tool={tool}
            setTool={setTool}
            style={style}
            ready={ready}
            images={images}
            imageVersion={imageVersion}
            onStencils={() => setStencilsOpen(true)}
            onVoice={startVoice}
            onCheckMath={checkMath}
            onReadMath={readMath}
            mathCheckLocked={locked("math-check")}
            onLocked={setUpgrade}
            readOnly={readOnly}
            drawEffect={preferences.drawEffect}
            boardEffects={preferences.boardEffects}
            peers={peers}
            onPointerWorld={onPointerWorld}
            onSelectionChange={onSelectionChange}
            onExportSelection={openExport}
            onReplay={setReplay}
            onStepThrough={setStepping}
            hiddenLayers={hiddenLayers}
            onMoveToLayer={(ids, layer) => {
              const set = new Set(ids);
              const moved = doc.getSnapshot().elements.filter((e) => set.has(e.id) && layerOf(e) !== layer).map((e) => withLayer(e, layer));
              if (moved.length) doc.dispatch({ type: "update", elements: moved });
              if (hiddenLayers.has(layer)) toast(`Moved to ${LAYER_NAMES[layer]}, which is hidden on your screen.`);
            }}
            layersButton={
              <LayersButton
                  counts={layerCounts}
                  hidden={hiddenLayers}
                  onHidden={setLayerHidden}
                  active={activeLayer}
                  onActive={readOnly ? undefined : setActiveLayer}
                  canEdit={!readOnly}
                  isOwner={!browser && role === "owner"}
                  answersHidden={answersHidden}
                  onAnswersHidden={async (hide) => {
                    setAnswersHidden(hide);
                    const res = await fetch(`/api/drawings/${id}/layers`, {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ answersHidden: hide }),
                    }).catch(() => null);
                    if (!res?.ok) {
                      setAnswersHidden(!hide);
                      toast.error("Couldn't change that. Check your connection.");
                    } else toast.success(hide ? "Viewers no longer get the answers." : "Viewers get the answers again.");
                  }}
                />
            }
            onMakeFlashcard={(capture) => allow("flashcards") && setFlashcard(capture)}
            onAskAi={askAi}
            askAiLocked={chatLocked}
            onTracePicture={() => traceInputRef.current?.click()}
            onOpenFrame={(frameId) => {
              setSlidesOpen(true);
              setSlideFocus(frameId);
            }}
            onPresentFrame={present}
            onSummariseFrame={(frameId) => openStudy(frameId)}
            onTestFrame={(frameId) => openTest(frameId)}
            onMindmapFrame={(frameId) => void mindmapFromFrame(frameId)}
            onOpenMindmap={setMindmapId}
            onOpenCode={setCodeId}
            onOpenLab={setLabId}
            onOpenSim={(id) => {
              setTranscriptId(null);
              setTraceId(null);
              setSimId(id);
            }}
            onOpenTranscript={(id) => {
              setSimId(null);
              setTraceId(null);
              setTranscriptId(id);
            }}
            onReadCode={readCode}
            onOpenTrace={(id) => {
              setSimId(null);
              setTranscriptId(null);
              setTraceId(id);
            }}
            onLecture={() => runAction("lecture")}
            onSimulate={simulate}
            onOpenTheorem={(id) => {
              setTheoremEditId(id);
              openMathTab("theorem");
            }}
            onNewMindmap={() => runAction("mindmap")}
            onNewCode={() => runAction("code")}
            onNewLab={() => runAction("lab")}
            studyLocked={studyLocked}
            onSaveFlashcard={(card) => void saveCardToDeck(card)}
            onDraft={onDraft}
            onPointerFx={onPointerFx}
            peerDrafts={peerDrafts}
          />
          {readOnly ? null : <StyleBar tool={tool} style={style} onChange={updateStyle} />}
          <ToolDock
            tool={tool}
            onTool={setTool}
            onAction={runAction}
            readOnly={readOnly}
            disabled={!ready}
            canUndo={snap.canUndo}
            canRedo={snap.canRedo}
            onUndo={() => doc.dispatch({ type: "undo" })}
            onRedo={() => doc.dispatch({ type: "redo" })}
            onSearch={() => setSearchOpen(true)}
          />
        </div>
      </main>

      <MathPanel
        open={mathOpen}
        onOpenChange={setMathOpen}
        tab={mathTab}
        onTabChange={setMathTab}
        place={place}
        canInsert={ready && !readOnly}
        elements={elements}
        getSelection={() => selectionRef.current}
        title={title}
        editTheoremId={theoremEditId}
        onEditTheorem={setTheoremEditId}
        onUpdate={(el) => doc.dispatch({ type: "update", elements: [el] })}
      />

      {voicePlacing ? (
        <div
          className="fixed top-20 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-full bg-foreground py-1.5 pr-1.5 pl-4 text-sm text-background shadow-lg"
          data-testid="voice-placing"
          onKeyDown={(e) => e.key === "Escape" && setVoicePlacing(false)}
        >
          <span>Click where your voice note goes</span>
          <Button size="sm" variant="light" onClick={() => setVoicePlacing(false)}>
            Cancel
          </Button>
        </div>
      ) : null}
      {voice.recording ? <VoiceRecorderBar startedAt={voice.recording.startedAt} onStop={voice.stop} onCancel={voice.cancel} /> : null}

      {commentMode ? (
        <div
          className="fixed top-20 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-full bg-foreground py-1.5 pr-1.5 pl-4 text-sm text-background shadow-lg"
          data-testid="comment-mode"
        >
          <span>Click where your comment goes</span>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} className="accent-green" data-testid="comments-show-resolved" />
            Show resolved
          </label>
          <Button
            size="sm"
            variant="light"
            onClick={() => {
              setCommentMode(false);
              setCommentDraft(null);
            }}
          >
            Done
          </Button>
        </div>
      ) : null}

      {commentsOn ? (
        <HistoryPanel
          open={historyOpen}
          onOpenChange={setHistoryOpen}
          drawingId={id}
          elements={elements}
          env={env}
          canEdit={!readOnly}
          onRestore={(els) => dispatch({ type: "replace", elements: els })}
          onBringBack={(els) => dispatch({ type: "add", elements: els })}
        />
      ) : null}

      <StencilPanel
        open={stencilsOpen}
        onOpenChange={setStencilsOpen}
        canInsert={ready && !readOnly}
        onInsert={(k) => boardRef.current?.insertStencil(k)}
      />

      <ChemPanel
        open={chemOpen}
        onOpenChange={setChemOpen}
        place={place}
        canInsert={ready && !readOnly}
        onInsert={async (value) => {
          try {
            await boardRef.current?.insertMath(value);
            toast.success("Added to the canvas.", { id: "chem-insert", duration: 2000 });
          } catch {
            toast.error("Couldn't load the equation tools. Check your connection and try again.");
          }
        }}
      />

      <ToolSearch open={searchOpen} onOpenChange={setSearchOpen} items={searchItems} />

      {chatUsed && !browser ? (
        <AiChatPanel
          open={chatOpen}
          onOpenChange={setChatOpen}
          drawingId={id}
          attachment={chatAttachment}
          onClearAttachment={() => setChatAttachment(null)}
          canAddToCanvas={!readOnly}
          onAddToCanvas={addAnswerToCanvas}
          onResponse={noteAiCallsLeft}
        />
      ) : null}

      {browser ? null : (
        <DrawingChat
          open={talkOpen}
          onOpenChange={setTalkOpen}
          drawingId={id}
          me={user?.id ?? null}
          isOwner={role === "owner"}
          chat={talk}
          othersHere={new Set(peers.map((p) => p.userId)).size}
          viewPoint={() => boardRef.current?.viewPoint() ?? null}
          onShow={(at) => boardRef.current?.lookAt(at)}
          onShare={role === "owner" ? share : null}
        />
      )}

      {studyUsed && !browser ? (
        <StudyPanel
          open={studyOpen}
          onOpenChange={setStudyOpen}
          drawingId={id}
          frame={slides.find((f) => f.id === studyFrameId) ?? null}
          frames={slides}
          onChooseFrame={(frameId) => {
            setStudyFrameId(frameId);
            boardRef.current?.goToFrame(frameId, coveredBy("[data-testid=study-panel]"));
          }}
          onShowFrame={(frameId) => boardRef.current?.goToFrame(frameId, coveredBy("[data-testid=study-panel]"))}
          capture={(frameId) => boardRef.current?.captureFrame(frameId) ?? null}
          canAddToCanvas={!readOnly}
          onPlaceCards={placeCards}
          onAddSummary={addSummaryToCanvas}
          onTest={(frameId, cards) => openTest(frameId, cards)}
          onResponse={noteAiCallsLeft}
        />
      ) : null}

      {codeEl ? (
        <CodeEditor
          key={codeEl.id}
          element={codeEl}
          readOnly={readOnly}
          onDone={(next) => {
            setCodeId(null);
            if (!readOnly && JSON.stringify(next) !== JSON.stringify(codeEl)) dispatch({ type: "update", elements: [next] });
          }}
        />
      ) : null}

      {transcriptEl ? <TranscriptPanel key={transcriptEl.id} element={transcriptEl} images={images} onClose={() => setTranscriptId(null)} /> : null}

      {traceEl ? (
        <CodeRunPanel
          key={traceEl.id}
          element={traceEl}
          readOnly={readOnly}
          onChange={(fields) => {
            if (!readOnly) dispatch({ type: "update", elements: [{ ...traceEl, ...fields }] });
          }}
          onClose={() => setTraceId(null)}
        />
      ) : null}

      {simEl ? (
        <SimPanel
          key={simEl.id}
          element={simEl}
          readOnly={readOnly}
          onChange={(model) => {
            if (!readOnly) dispatch({ type: "update", elements: [{ ...simEl, model }] });
          }}
          onFlags={(flags) => {
            if (!readOnly) dispatch({ type: "update", elements: [{ ...simEl, ...flags }] });
          }}
          onReread={() => boardRef.current?.rereadSim(simEl.id)}
          onClose={() => setSimId(null)}
        />
      ) : null}

      {labEl ? (
        <LabEditor
          key={labEl.id}
          element={labEl}
          readOnly={readOnly}
          onDone={(next) => {
            setLabId(null);
            if (!readOnly && JSON.stringify(next) !== JSON.stringify(labEl)) dispatch({ type: "update", elements: [next] });
          }}
        />
      ) : null}

      {mindmapEl ? (
        <MindmapEditor
          key={mindmapEl.id}
          source={mindmapEl.source}
          readOnly={readOnly}
          aiLocked={studyLocked}
          drawingId={id}
          onDone={finishMindmap}
          onLocked={() => setUpgrade("study-ai")}
        />
      ) : null}

      {test && !browser ? (
        <TestModal
          key={test.key}
          open
          onOpenChange={(open) => {
            if (!open) setTest(null);
          }}
          source={{
            kind: "frame",
            drawingId: id,
            frameId: test.frameId,
            frameTitle: slides.find((f) => f.id === test.frameId)?.title ?? "this topic",
            capture: () => boardRef.current?.captureFrame(test.frameId) ?? null,
            cards: test.cards,
          }}
          canAddToCanvas={!readOnly}
          onPlaceCards={placeCards}
          onResponse={noteAiCallsLeft}
        />
      ) : null}

      <SlidesPanel
        open={slidesOpen}
        onOpenChange={setSlidesOpen}
        slides={slides}
        elements={shown}
        background={background}
        env={env}
        imageVersion={imageVersion}
        presentation={presentation}
        onPresentationChange={(next) => void changePresentation(next)}
        readOnly={readOnly}
        focusId={slideFocus}
        onGoTo={showFrame}
        onPresent={present}
        onRename={(frameId, t) => {
          const frame = slides.find((f) => f.id === frameId);
          if (frame) updateFrame(frame, { title: t });
        }}
        onMove={(from, to) => {
          const changed = reorderSlides(slides, from, to);
          if (changed.length) doc.dispatch({ type: "update", elements: changed });
        }}
        onDelete={(frameId) => doc.dispatch({ type: "remove", ids: [frameId] })}
        onNewSlide={() => {
          const frameId = boardRef.current?.frameSelection();
          if (frameId) setSlideFocus(frameId);
        }}
      />

      {presenting ? (
        <Presenter
          elements={shown}
          background={background}
          env={env}
          imageVersion={imageVersion}
          presentation={presentation}
          startId={presenting.startId}
          onClose={(lastId) => {
            setPresenting(null);
            if (lastId) showFrame(lastId);
          }}
        />
      ) : null}

      <LectureDialog
        open={lectureOpen}
        onClose={() => setLectureOpen(false)}
        onCallsUsed={noteAiCallsLeft}
        onBuild={async (plan, recording, transcript) => {
          const placed = (await boardRef.current?.insertLecture(plan, recording, transcript)) ?? null;
          if (placed?.mediaId) {
            setSimId(null);
            setTranscriptId(placed.mediaId);
          }
          if (placed) {
            toast.success(
              placed.kept
                ? `“${plan.title}” is on the board: ${placed.frames - 1} topics, a mind map and flashcards. Press a topic's ▶ to hear that part.`
                : `“${plan.title}” is on the board. The recording was too big to keep, so times are written beside each topic.`,
              { id: "lecture", duration: 8000 },
            );
          }
          return placed;
        }}
      />

      <TracePictureDialog
        file={traceFile}
        color={style.color}
        onClose={closeTrace}
        onAdd={(picture) => {
          rememberPhotoMode("ink");
          return boardRef.current?.insertTraced(picture) ?? 0;
        }}
        onPickAnother={() => traceInputRef.current?.click()}
        onTypeUp={
          browser || locked("math-check")
            ? undefined
            : (image) => {
                rememberPhotoMode("typed");
                return typeUpPhoto(image);
              }
        }
        startAs={photoMode}
      />

      {canPublish ? (
        <PublishDialog
          open={!!publishing}
          onClose={() => setPublishing(null)}
          drawingId={id}
          title={title}
          elements={shown}
          background={background}
          selected={publishing ?? []}
          env={env}
        />
      ) : null}
      {commentsOn ? <CloudBackupDialog open={cloudOpen} onOpenChange={setCloudOpen} drawingId={id} api={cloud} /> : null}
      {user ? (
        <HandinDialog
          open={!!handingIn}
          onClose={() => setHandingIn(null)}
          drawingId={browser ? null : id}
          elements={shown}
          background={background}
          selected={handingIn ?? []}
          env={env}
          title={title}
          fileName={fileSafe(title)}
        />
      ) : null}
      {stepping ? <StepThrough elements={shown} ids={stepping} background={background} env={env} onClose={() => setStepping(null)} /> : null}
      <ReplayDialog
        open={!!replay}
        onClose={() => setReplay(null)}
        elements={replayed}
        background={background}
        env={env}
        mistake={replay?.mistake ?? null}
        title={replay?.mistake ? "Replay to the mistake" : replay?.ids ? "Replay" : `Replay: ${title}`}
        audioUrl={audioUrl}
      />
      <ExportDialog
        open={!!exporting}
        onClose={() => setExporting(null)}
        elements={shown}
        background={background}
        selected={exporting ?? []}
        env={env}
        title={title}
        fileName={fileSafe(title)}
      />
      <FlashcardDialog
        capture={flashcard}
        drawingId={browser ? null : id}
        deck={savedTitle}
        onClose={() => setFlashcard(null)}
      />

      {!browser && user ? (
        <ShareDialog
          drawingId={id}
          title={savedTitle}
          me={{ id: user.id, name: user.name, avatarUrl: user.avatarUrl }}
          open={shareOpen}
          onOpenChange={setShareOpen}
          onPublish={canPublish ? openPublish : undefined}
        />
      ) : null}

      <UpgradeDialog feature={upgrade} onClose={() => setUpgrade(null)} />

      {browser ? (
        <ConfirmDialog
          open={moveOpen}
          onOpenChange={(open) => !moving && setMoveOpen(open)}
          title="Move this drawing to your account?"
          description="It's uploaded with its pictures, so it's on every device you sign in on and you can share it. The copy in this browser is removed once your account has it."
          confirmLabel={moving ? "Moving…" : "Move it"}
          tone="primary"
          pending={moving}
          onConfirm={() => void moveToAccount()}
        />
      ) : null}

      <input
        ref={imageInputRef}
        type="file"
        accept={MEDIA_ACCEPT}
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          boardRef.current?.insertFiles(files);
        }}
      />
      <input
        ref={traceInputRef}
        type="file"
        accept="image/*"
        hidden
        data-testid="trace-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) setTraceFile(file);
        }}
      />
      <input
        ref={backupInputRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void loadBackup(file);
        }}
      />
    </div>
  );
}
