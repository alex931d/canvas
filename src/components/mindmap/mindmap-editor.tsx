"use client";

import { isolateHistory } from "@codemirror/commands";
import { EditorSelection, EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  ChevronUp,
  CircleAlert,
  CirclePlus,
  Copy,
  CornerDownLeft,
  Download,
  Eraser,
  Expand,
  Eye,
  Focus,
  Flag,
  GraduationCap,
  LayoutTemplate,
  LoaderCircle,
  Lock,
  Minus,
  MoreHorizontal,
  MousePointer2,
  Network,
  Palette,
  Pencil,
  PenLine,
  Plus,
  Presentation,
  Search,
  Sparkles,
  Spline,
  SquareDashed,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button, Kbd, Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger, Popover, PopoverContent, PopoverTrigger, toast } from "@/components/kit";
import { MINDMAP_SOURCE_MAX } from "@/lib/canvas/schema";
import { subscribeMath } from "@/lib/math/layout";
import { drawMapLayout, mindmapView, type MindmapView } from "@/lib/mindmap/draw";
import { addChild, addLink, addSibling, deleteLink, deleteNode, freshId, linkName, lockedReason, moveNode, quote, renameNode, setOption, type EditResult } from "@/lib/mindmap/edit";
import { describeMeaning, linkAt, nearest, strokeMeaning, type Drop } from "@/lib/mindmap/gesture";
import { cardsAbout, fromOutline, mapCards, toOutline, type MapCard } from "@/lib/mindmap/study";
import { MAP_STYLES, STYLES, type MapStyleName } from "@/lib/mindmap/styles";
import { type LaidNode, type MapLayout } from "@/lib/mindmap/layout";
import { MAP_LAYOUTS, NODE_COLORS, NODE_SHAPES, run, type MapLayoutKind, type NodeShape } from "@/lib/mindmap/orbit";
import { EXAMPLES, REFERENCE } from "@/lib/mindmap/reference";
import { cn } from "@/lib/utils";
import { noteAiCallsLeft } from "@/components/editor/ai-allowance";
import { MapView, type MapTool, type MapViewHandle, type View } from "./map-view";
import { orbitExtensions } from "./orbit-cm";
import { MapCardsDialog, OutlineDialog } from "./study-dialogs";
import { MapPresenter } from "./map-presenter";

/*
 * The mind map editor: Orbit code on the left, the live map on the right.
 * Typing redraws the map; working on the map (adding, renaming,
 * recolouring, deleting nodes) rewrites the code in place, so both stay one
 * thing, and undo (Ctrl+Z in the code) undoes either. The AI can change
 * the map when asked (members). Closing keeps what's there.
 */

const SHAPE_LABEL: Record<NodeShape, string> = { pill: "Pill", box: "Box", plain: "Underlined", circle: "Oval" };

const LAYOUT_LABEL: Record<MapLayoutKind, string> = {
  mind: "Mind map",
  tree: "Tree",
  org: "Org chart",
  radial: "Radial",
  timeline: "Timeline",
  fishbone: "Fishbone",
  hasse: "Hasse diagram",
};

/** The map's tools: what each is called, its key, and what it does. */
const TOOLS: { tool: MapTool; label: string; key: string; icon: typeof Pencil; help: string }[] = [
  { tool: "select", label: "Select", key: "V", icon: MousePointer2, help: "Click an idea to work on it; drag the paper to move around." },
  {
    tool: "draw",
    label: "Draw",
    key: "P",
    icon: PenLine,
    help: "Draw out from an idea to add one, from one idea to another to link them, a loop for a new oval (or box), or scribble over an idea to delete it.",
  },
  { tool: "add", label: "Add ideas", key: "N", icon: CirclePlus, help: "Click an idea to add one under it, or click the paper to add one to the nearest idea." },
  { tool: "link", label: "Link", key: "L", icon: Spline, help: "Drag from one idea to another to draw a dashed link between them." },
  { tool: "erase", label: "Erase", key: "E", icon: Eraser, help: "Click an idea to delete it (and what's under it), or a dashed link to remove it." },
];

/** The smallest change that turns a into b. */
function diff(a: string, b: string) {
  let s = 0;
  while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let e = 0;
  while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
  return { from: s, to: a.length - e, insert: b.slice(s, b.length - e) };
}

/** The innermost node whose code holds a position. */
function nodeAtCode(layout: MapLayout, pos: number): LaidNode | null {
  let best: LaidNode | null = null;
  for (const n of layout.nodes) {
    const s = n.node.src;
    if (pos >= s.from && pos <= s.to && (!best || s.to - s.from <= best.node.src.to - best.node.src.from)) best = n;
  }
  return best;
}

export function MindmapEditor({
  source,
  readOnly,
  aiLocked,
  drawingId,
  onDone,
  onLocked,
}: {
  source: string;
  readOnly: boolean;
  /** The AI needs the membership, which this person doesn't have. */
  aiLocked: boolean;
  drawingId: string;
  /** Closed: the code as it is now. */
  onDone: (code: string) => void;
  /** Asked for the AI without the membership. */
  onLocked: () => void;
}) {
  const [code, setCode] = useState(source);
  const codeRef = useRef(source);
  // Equations in labels are typeset in the background: lay out again when they're ready.
  const [mathTick, setMathTick] = useState(0);
  useEffect(() => subscribeMath(() => setMathTick((t) => t + 1)), []);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- mathTick re-runs the layout with the new sizes
  const view = useMemo<MindmapView>(() => mindmapView(code), [code, mathTick]);
  // While the code has a mistake, the last map that worked stays up.
  const [lastGood, setLastGood] = useState<MapLayout | null>(null);
  if (view.ok && lastGood !== view.layout) setLastGood(view.layout);
  const layout = view.ok ? view.layout : lastGood;
  const [selected, setSelected] = useState<number | null>(null);
  const [tool, setTool] = useState<MapTool>("select");
  const [cards, setCards] = useState<MapCard[] | null>(null);
  const [presenting, setPresenting] = useState(false);
  /** One branch shown, the rest faded. */
  const [focusKey, setFocusKey] = useState<number | null>(null);
  /** Finding ideas by name: what's typed and which match is current. */
  const [search, setSearch] = useState<{ query: string; index: number } | null>(null);
  /** Recall practice: the ideas still hidden, the one just shown, what you knew and didn't. */
  const [practice, setPractice] = useState<{ order: number[]; hidden: Set<number>; shown: number | null; right: Set<number>; wrong: Set<number> } | null>(null);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [renaming, setRenaming] = useState<{ key: number; value: string } | null>(null);
  const [showRef, setShowRef] = useState(false);
  const [pane, setPane] = useState<"code" | "map">("map");
  const [ask, setAsk] = useState("");
  const [asking, setAsking] = useState(false);
  const [planning, setPlanning] = useState(false);
  const router = useRouter();
  const [mapView, setMapView] = useState<View>({ x: 0, y: 0, z: 1 });
  const cm = useRef<EditorView | null>(null);
  const mapRef = useRef<MapViewHandle>(null);
  const layoutRef = useRef(layout);
  useLayoutEffect(() => {
    layoutRef.current = layout;
  });

  const sel = layout && selected !== null ? (layout.nodes.find((n) => n.key === selected) ?? null) : null;

  // CodeMirror, made when its box is on the page (the dialog mounts a moment after this does).
  const sourceRef = useRef(source);
  const readOnlyRef = useRef(readOnly);
  const mountCode = useCallback((host: HTMLDivElement | null) => {
    cm.current?.destroy();
    cm.current = null;
    if (!host) return;
    cm.current = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: sourceRef.current,
        extensions: [
          orbitExtensions(
            (c) => {
              codeRef.current = c;
              setCode(c);
            },
            (pos, doc) => {
              // The map for the code as it is right now (the render with it comes after).
              const now = mindmapView(doc);
              if (!now.ok) return;
              setSelected(nodeAtCode(now.layout, pos)?.key ?? null);
            },
          ),
          EditorState.readOnly.of(readOnlyRef.current),
          EditorView.editable.of(!readOnlyRef.current),
          EditorView.contentAttributes.of({ "aria-label": "Mind map code", "data-testid": "mindmap-code" }),
        ],
      }),
    });
  }, []);

  /** Put new code in the editor as one undoable change. */
  const replaceCode = useCallback((next: string, select?: { from: number; to?: number }) => {
    const v = cm.current;
    if (!v) return;
    const cur = v.state.doc.toString();
    const change = diff(cur, next);
    v.dispatch({
      changes: change,
      selection: select ? EditorSelection.single(select.from, select.to ?? select.from) : undefined,
      scrollIntoView: !!select,
      userEvent: "input.map",
      // Each change from the map is its own step for undo.
      annotations: isolateHistory.of("full"),
    });
  }, []);

  /** Show a node's statement in the code, without taking the focus. */
  const showInCode = useCallback((n: LaidNode | null, focus = false) => {
    const v = cm.current;
    if (!v || !n) return;
    const at = n.node.src.label ?? { from: n.node.src.from, to: n.node.src.from };
    v.dispatch({ selection: EditorSelection.single(at.from, at.to), effects: EditorView.scrollIntoView(at.from, { y: "center" }) });
    if (focus) {
      setPane("code");
      v.focus();
    }
  }, []);

  const selectNode = useCallback(
    (key: number | null) => {
      setSelected(key);
      setRenaming(null);
      const n = key === null ? null : (layoutRef.current?.nodes.find((x) => x.key === key) ?? null);
      if (n) {
        showInCode(n);
        mapRef.current?.reveal(n.key);
      }
    },
    [showInCode],
  );

  /** Apply a map edit to the code, then select (and maybe rename) the node it's about. */
  const apply = (r: EditResult, then: { label?: boolean; from?: number; rename?: boolean } = {}) => {
    if (readOnly) return;
    if (!r.ok) {
      toast.info(r.error, { id: "mindmap-edit" });
      if (sel) showInCode(sel);
      return;
    }
    if (r.code.length > MINDMAP_SOURCE_MAX) return void toast.error("That's as big as a mind map can get.");
    replaceCode(r.code);
    const next = mindmapView(r.code);
    if (!next.ok) return;
    const n = then.label
      ? next.layout.nodes.find((x) => x.node.src.label?.from === r.at)
      : then.from !== undefined
        ? next.layout.nodes.find((x) => x.node.src.from === then.from)
        : undefined;
    setSelected(n?.key ?? null);
    layoutRef.current = next.layout;
    if (n) {
      requestAnimationFrame(() => mapRef.current?.reveal(n.key));
      if (then.rename) setRenaming({ key: n.key, value: n.node.label });
      showInCode(n);
    }
  };

  const doAddChild = () => sel && apply(addChild(codeRef.current, sel.node, "New idea"), { label: true, rename: true });
  const doAddSibling = () => sel && apply(addSibling(codeRef.current, sel.node, "New idea"), { label: true, rename: true });
  const doDelete = () => sel && apply(deleteNode(codeRef.current, sel.node), { from: sel.parent?.node.src.from });
  const doOption = (key: string, value: string | null) => sel && apply(setOption(codeRef.current, sel.node, key, value), { from: sel.node.src.from });

  /** Fold or unfold an idea's branch: { folded = true } in its code. */
  const doFold = (key: number) => {
    const n = layoutRef.current?.nodes.find((x) => x.key === key);
    if (!n || readOnly || n.depth === 0) return;
    if (!n.node.children.length) return void toast.info("Nothing under this idea to fold.", { id: "mindmap-edit" });
    apply(setOption(codeRef.current, n.node, "folded", n.node.folded ? null : "true"), { from: n.node.src.from });
  };

  /** An idea dragged onto another (or beside it): its code moves there. */
  const doMove = (key: number, drop: Drop) => {
    const l = layoutRef.current;
    const n = l?.nodes.find((x) => x.key === key);
    if (!l || !n || readOnly) return;
    let code = codeRef.current;
    let target = drop.node.node;
    if (drop.where === "inside" && target.folded) {
      // Dropped into a folded branch: open it, so the idea can be seen there.
      const o = setOption(code, target, "folded", null);
      if (!o.ok) return apply(o);
      code = o.code;
      const again = run(code);
      if (!again.ok) return;
      target = again.map.nodes.find((x) => x.key === drop.node.key)!;
      const moved = again.map.nodes.find((x) => x.key === key)!;
      return apply(moveNode(code, moved, target, "inside"), { label: true });
    }
    const r = moveNode(code, n.node, target, drop.where);
    if (r.ok && !n.node.src.label) return apply(r, { from: r.at });
    apply(r, { label: true });
  };

  /** The map's layout: { layout = "…" } on the map (none for the mind map). */
  const setLayout = (mode: MapLayoutKind) => {
    const l = layoutRef.current;
    if (!l || readOnly) return;
    apply(setOption(codeRef.current, l.root.node, "layout", mode === "mind" ? null : quote(mode)), { from: l.root.node.src.from });
    requestAnimationFrame(() => mapRef.current?.fit());
  };

  const outlineText = () => {
    const r = run(codeRef.current);
    return r.ok ? toOutline(r.map) : null;
  };
  const copyOutline = async () => {
    const t = outlineText();
    if (!t) return void toast.info("Fix the mistake in the code first.", { id: "mindmap-edit" });
    try {
      await navigator.clipboard.writeText(t);
      toast.success("Copied the map as an outline.", { id: "mindmap-outline" });
    } catch {
      toast.error("Couldn't copy: your browser said no.");
    }
  };
  const downloadOutline = () => {
    const t = outlineText();
    if (!t) return void toast.info("Fix the mistake in the code first.", { id: "mindmap-edit" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([t], { type: "text/markdown" }));
    a.download = `${(layoutRef.current?.root.node.label ?? "Mind map").replace(/[\\/:*?"<>|]+/g, " ").trim() || "Mind map"}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const openCards = () => {
    const r = run(codeRef.current);
    if (!r.ok) return void toast.info("Fix the mistake in the code first.", { id: "mindmap-edit" });
    if (aiLocked) return onLocked();
    setCards(mapCards(r.map));
  };

  // ---------------------------------------------------------------- focus, search, practice, style

  const branchKeys = (n: LaidNode): number[] => [n.key, ...n.children.flatMap(branchKeys)];
  const focusOn = (key: number | null) => {
    setFocusKey(key);
    const n = key === null ? null : layoutRef.current?.nodes.find((x) => x.key === key);
    requestAnimationFrame(() => (n ? mapRef.current?.frame(branchKeys(n)) : mapRef.current?.fit()));
  };

  /** Every idea whose words have what's typed, in the map's order (folded ones too). */
  const matches = useMemo(() => {
    const q = search?.query.trim().toLowerCase();
    if (!q) return [];
    const r = run(code);
    return r.ok ? r.map.nodes.filter((n) => n.label.toLowerCase().includes(q) || (n.note ?? "").toLowerCase().includes(q)) : [];
  }, [search?.query, code]);
  /** Go to a match: unfold what hides it, select it and bring it into view. */
  const goToMatch = (index: number) => {
    if (!matches.length) return;
    const i = ((index % matches.length) + matches.length) % matches.length;
    setSearch((s) => (s ? { ...s, index: i } : s));
    const target = matches[i];
    if (layoutRef.current?.nodes.some((n) => n.key === target.key)) {
      selectNode(target.key);
      return;
    }
    // In a folded branch: unfold the ideas above it, top down.
    let current = codeRef.current;
    for (let guard = 0; guard < 50; guard++) {
      const r = run(current);
      if (!r.ok) return;
      const chain: typeof r.map.nodes = [];
      const find = (n: (typeof r.map.nodes)[number], trail: typeof chain): boolean => {
        if (n.key === target.key) return chain.push(...trail), true;
        return n.children.some((c) => find(c, [...trail, n]));
      };
      find(r.map.root, []);
      const folded = chain.find((n) => n.folded);
      if (!folded) {
        const t = r.map.nodes.find((n) => n.key === target.key)!;
        return apply({ ok: true, code: current, at: t.src.from }, { from: t.src.from });
      }
      const o = setOption(current, folded, "folded", null);
      if (!o.ok) return apply(o);
      current = o.code;
    }
  };

  const startPractice = (only?: Set<number>) => {
    const l = layoutRef.current;
    if (!l) return;
    const order: number[] = [];
    const queue = [...l.root.children];
    while (queue.length) {
      const n = queue.shift()!;
      if (!only || only.has(n.key)) order.push(n.key);
      queue.push(...n.children);
    }
    if (!order.length) return void toast.info("Add some ideas to the map to practise.", { id: "mindmap-edit" });
    selectNode(null);
    setTool("select");
    setFocusKey(null);
    setSearch(null);
    setPractice({ order, hidden: new Set(order), shown: null, right: new Set(), wrong: new Set() });
    requestAnimationFrame(() => mapRef.current?.fit());
  };
  /** Show the next hidden idea (or the one clicked). */
  const reveal = (key?: number) => {
    setPractice((p) => {
      if (!p || p.shown !== null) return p;
      const k = key ?? p.order.find((x) => p.hidden.has(x));
      if (k === undefined || !p.hidden.has(k)) return p;
      const hidden = new Set(p.hidden);
      hidden.delete(k);
      requestAnimationFrame(() => mapRef.current?.reveal(k));
      return { ...p, hidden, shown: k };
    });
  };
  const judge = (knew: boolean) =>
    setPractice((p) => {
      if (!p || p.shown === null) return p;
      const right = new Set(p.right);
      const wrong = new Set(p.wrong);
      (knew ? right : wrong).add(p.shown);
      return { ...p, shown: null, right, wrong };
    });
  const practiceDone = !!practice && practice.shown === null && practice.hidden.size === 0;

  /** How the map's drawn now: faded for focus and search, blanks and rings in practice. */
  const look = useMemo(() => {
    if (practice) {
      const marks = new Map<number, string>();
      for (const k of practice.right) marks.set(k, "#2f9e6e");
      for (const k of practice.wrong) marks.set(k, "#d1452f");
      const next = practice.shown ?? practice.order.find((x) => practice.hidden.has(x));
      if (next !== undefined) marks.set(next, "#2f6df6");
      return { hide: practice.hidden, marks };
    }
    if (search && matches.length) {
      const keys = new Set(matches.map((m) => m.key));
      const marks = new Map<number, string>();
      for (const k of keys) marks.set(k, "#e8b400");
      const cur = matches[search.index % matches.length];
      if (cur) marks.set(cur.key, "#d27a2c");
      return { fade: (k: number) => (keys.has(k) ? 1 : 0.28), marks };
    }
    if (focusKey !== null && layout) {
      const n = layout.nodes.find((x) => x.key === focusKey);
      if (n) {
        const keep = new Set(branchKeys(n));
        for (let p = n.parent; p; p = p.parent) keep.add(p.key);
        return { fade: (k: number) => (keep.has(k) ? 1 : 0.12) };
      }
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- branchKeys is pure
  }, [practice, search, matches, focusKey, layout]);

  /** The map's style: { style = "…" } on the map (none for classic). */
  const setStyle = (name: MapStyleName) => {
    const l = layoutRef.current;
    if (!l || readOnly) return;
    apply(setOption(codeRef.current, l.root.node, "style", name === "classic" ? null : quote(name)), { from: l.root.node.src.from });
  };

  /** A new idea under `parent`, with options like side and shape, then naming it. */
  const addIdea = (parent: LaidNode, opts: [string, string][] = []) => {
    const r = addChild(codeRef.current, parent.node, "New idea");
    if (!r.ok) return apply(r);
    let code = r.code;
    for (const [k, v] of opts) {
      const now = mindmapView(code);
      const n = now.ok ? now.layout.nodes.find((x) => x.node.src.label?.from === r.at) : undefined;
      if (!n) break;
      const o = setOption(code, n.node, k, v);
      if (!o.ok) break;
      code = o.code;
    }
    apply({ ok: true, code, at: r.at }, { label: true, rename: true });
  };

  /** A dashed link from one idea to another: link("A", "B"), giving either an id first if its label is used twice. */
  const linkIdeas = (a: LaidNode, b: LaidNode) => {
    const l = layoutRef.current;
    if (!l) return;
    if (l.links.some((x) => (x.from.key === a.key && x.to.key === b.key) || (x.from.key === b.key && x.to.key === a.key)))
      return void toast.info("Those two are linked already.", { id: "mindmap-edit" });
    let code = codeRef.current;
    const names: string[] = [];
    for (const key of [a.key, b.key]) {
      const now = mindmapView(code);
      if (!now.ok) return;
      const all = now.layout.nodes.map((x) => x.node);
      const n = all.find((x) => x.key === key);
      if (!n) return;
      let name = linkName(n, all);
      if (name === null) {
        // Two ideas share this label: give this one an id to link by.
        const id = freshId(n, all);
        const o = setOption(code, n, "id", quote(id));
        if (!o.ok) return apply(o);
        code = o.code;
        name = id;
      }
      names.push(name);
    }
    const now = mindmapView(code);
    if (!now.ok) return;
    apply(addLink(code, now.layout.root.node, names[0], names[1]));
  };

  /** What a pen stroke on the map does (see gesture.ts). */
  const onStroke = (pts: { x: number; y: number }[], zoom: number) => {
    const l = layoutRef.current;
    if (!l || readOnly) return;
    const m = strokeMeaning(l, pts, zoom);
    if (tool === "link") {
      if (m?.kind === "link") linkIdeas(m.from, m.to);
      else if (m?.kind !== "select") toast.info("Drag from one idea to another to link them.", { id: "mindmap-edit" });
      else selectNode(m.node.key);
      return;
    }
    if (!m) return void toast.info(TOOLS[1].help, { id: "mindmap-edit" });
    if (m.kind === "select") selectNode(m.node.key);
    else if (m.kind === "link") linkIdeas(m.from, m.to);
    else if (m.kind === "delete") apply(deleteNode(codeRef.current, m.node.node), { from: m.node.parent?.node.src.from });
    else {
      const opts: [string, string][] = [];
      if (m.side) opts.push(["side", quote(m.side)]);
      if (m.shape) opts.push(["shape", quote(m.shape)]);
      addIdea(m.parent, opts);
    }
  };

  /** A click with the add or erase tool. */
  const onTap = (p: { x: number; y: number }, zoom: number) => {
    const l = layoutRef.current;
    if (!l || readOnly) return;
    const hit = l.nodes.findLast((n) => p.x >= n.x - 4 && p.x <= n.x + n.w + 4 && p.y >= n.y - 4 && p.y <= n.y + n.h + 4) ?? null;
    if (tool === "add") {
      if (hit) return addIdea(hit);
      const parent = nearest(l, p);
      const side = l.mode === "mind" && parent.depth === 0 ? (p.x < parent.x + parent.w / 2 ? "left" : "right") : null;
      return addIdea(parent, side ? [["side", quote(side)]] : []);
    }
    if (tool === "erase") {
      if (hit) {
        if (hit.depth === 0) return void toast.info("The centre can't be deleted.", { id: "mindmap-edit" });
        return apply(deleteNode(codeRef.current, hit.node), { from: hit.parent?.node.src.from });
      }
      const link = linkAt(l, p, 8 / zoom);
      if (link) apply(deleteLink(codeRef.current, link.src));
    }
  };
  const describe = (pts: { x: number; y: number }[], zoom: number) => {
    const l = layoutRef.current;
    if (!l) return null;
    const m = strokeMeaning(l, pts, zoom);
    if (tool === "link" && m?.kind !== "link") return null;
    return describeMeaning(m);
  };
  const startRename = () => {
    if (!sel || readOnly) return;
    const why = lockedReason(sel.node, "label");
    if (why) {
      toast.info(why, { id: "mindmap-edit" });
      showInCode(sel, true);
      return;
    }
    setRenaming({ key: sel.key, value: sel.node.label });
  };
  const commitRename = () => {
    if (!renaming) return;
    const n = layoutRef.current?.nodes.find((x) => x.key === renaming.key);
    setRenaming(null);
    if (!n || renaming.value.trim() === "" || renaming.value === n.node.label) return;
    apply(renameNode(codeRef.current, n.node, renaming.value.trim()), { label: true });
  };

  /** Arrow keys: along branches (left and right) and between siblings (up and down). */
  const move = (dir: "left" | "right" | "up" | "down") => {
    const l = layoutRef.current;
    if (!l) return;
    if (!sel) return void selectNode(l.root.key);
    const outward = (n: LaidNode, d: "left" | "right") => (n.side === 0 ? (d === "right" ? 1 : -1) : n.side === (d === "right" ? 1 : -1) ? 1 : 0);
    if (dir === "left" || dir === "right") {
      if (sel.side === 0) {
        const kid = sel.children.find((c) => c.side === (dir === "right" ? 1 : -1));
        if (kid) selectNode(kid.key);
      } else if (outward(sel, dir)) {
        if (sel.children[0]) selectNode(sel.children[Math.floor((sel.children.length - 1) / 2)].key);
      } else if (sel.parent) selectNode(sel.parent.key);
      return;
    }
    const sibs = sel.parent ? sel.parent.children.filter((c) => c.side === sel.side) : [];
    const i = sibs.indexOf(sel);
    const next = sibs[i + (dir === "down" ? 1 : -1)];
    if (next) selectNode(next.key);
  };

  const onMapKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (renaming) return;
    const k = e.key;
    if (practice) {
      if ((k === " " || k === "Enter") && practice.shown === null) {
        e.preventDefault();
        reveal();
      } else if ((k === "1" || k === "y") && practice.shown !== null) judge(true);
      else if ((k === "2" || k === "n") && practice.shown !== null) judge(false);
      return;
    }
    if ((e.metaKey || e.ctrlKey) && k.toLowerCase() === "f") {
      e.preventDefault();
      setSearch((s) => s ?? { query: "", index: 0 });
      requestAnimationFrame(() => document.querySelector<HTMLInputElement>("[data-testid=mindmap-search-input]")?.focus());
      return;
    }
    if (k.toLowerCase() === "f" && !e.metaKey && !e.ctrlKey && !e.altKey && sel && (sel.children.length || focusKey === sel.key)) {
      e.preventDefault();
      focusOn(focusKey === sel.key ? null : sel.key);
      return;
    }
    if (k.startsWith("Arrow")) {
      e.preventDefault();
      move(k.slice(5).toLowerCase() as "left" | "right" | "up" | "down");
      return;
    }
    if (!e.metaKey && !e.ctrlKey && !e.altKey && !readOnly) {
      const t = TOOLS.find((x) => x.key.toLowerCase() === k.toLowerCase());
      if (t) {
        e.preventDefault();
        setTool(t.tool);
        return;
      }
    }
    if (!sel) return;
    if (k === " " && !readOnly) {
      e.preventDefault();
      doFold(sel.key);
    } else if (k === "Tab" && !readOnly) {
      e.preventDefault();
      doAddChild();
    } else if (k === "Enter" && !readOnly) {
      e.preventDefault();
      if (sel.depth === 0) doAddChild();
      else doAddSibling();
    } else if (k === "F2") {
      e.preventDefault();
      startRename();
    } else if ((k === "Delete" || k === "Backspace") && !readOnly) {
      e.preventDefault();
      doDelete();
    } else if (k === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      selectNode(null);
    } else if ((e.metaKey || e.ctrlKey) && k.toLowerCase() === "z") {
      // Undo lives in the code: pass it there.
      e.preventDefault();
      const v = cm.current;
      if (v) void import("@codemirror/commands").then((m) => (e.shiftKey ? m.redo(v) : m.undo(v)));
    }
  };

  const askAi = async (request: string) => {
    if (aiLocked) return onLocked();
    if (asking) return;
    setAsking(true);
    try {
      const res = await fetch(`/api/drawings/${drawingId}/mindmaps`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: codeRef.current, request }),
      });
      const body = (await res.json().catch(() => ({}))) as { code?: string; error?: string };
      if (!res.ok || !body.code) throw new Error(body.error ?? "The AI couldn't change the map. Try again.");
      noteAiCallsLeft(res);
      replaceCode(body.code);
      setAsk("");
      toast.success("The AI changed the map.", { description: "Ctrl+Z in the code undoes it." });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The AI couldn't change the map.");
    } finally {
      setAsking(false);
    }
  };

  const close = () => onDone(codeRef.current);

  /** The map as a PNG, at twice its size, on its paper. */
  const downloadImage = () => {
    if (!layout) return;
    const b = layout.bounds;
    const scale = Math.min(2, 8000 / Math.max(b.w, b.h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(b.w * scale);
    canvas.height = Math.ceil(b.h * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = layout.style.paper;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, -b.x * scale, -b.y * scale);
    drawMapLayout(ctx, layout);
    canvas.toBlob((blob) => {
      if (!blob) return void toast.error("Couldn't make the picture.");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${(layout.root.node.label || "Mind map").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80) || "Mind map"}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, "image/png");
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(codeRef.current);
      toast.success("Code copied.", { id: "mindmap-copy" });
    } catch {
      toast.error("Couldn't copy: select the code and copy it instead.");
    }
  };

  /** A goal the tutor plans from this map's branches; the map is kept first, then the goal opens. */
  const makeGoal = async () => {
    if (aiLocked) return onLocked();
    if (!view.ok) return void toast.error("Fix the mistake in the code first.");
    setPlanning(true);
    try {
      const res = await fetch("/api/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: `Learn ${view.layout.root.node.label}`.slice(0, 200), source: { kind: "mindmap", code: codeRef.current, drawingId } }),
      });
      const body = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!res.ok || !body.id) throw new Error(body.error ?? "Couldn't plan a goal from this map.");
      noteAiCallsLeft(res);
      close();
      router.push(`/goals/${body.id}`);
    } catch (err) {
      setPlanning(false);
      toast.error(err instanceof Error ? err.message : "Couldn't plan a goal from this map.");
    }
  };
  const errorLine = !view.ok ? view.error : null;
  const box = sel ? { left: (sel.x - mapView.x) * mapView.z, top: (sel.y - mapView.y) * mapView.z, width: sel.w * mapView.z, height: sel.h * mapView.z } : null;
  const locked = sel ? lockedReason(sel.node, "structure") : null;
  const title = layout?.root.node.label ?? "Mind map";

  return (
    <DialogPrimitive.Root open onOpenChange={(o) => !o && close()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          className="kit-fade fixed inset-0 z-50 flex flex-col bg-beige-100 outline-none"
          aria-describedby={undefined}
          onEscapeKeyDown={(e) => {
            // Esc first leaves renaming, then the selection, then the editor.
            if (presenting) {
              e.preventDefault();
              setPresenting(false);
              return;
            }
            if (practice) {
              e.preventDefault();
              setPractice(null);
              return;
            }
            if (search) {
              e.preventDefault();
              setSearch(null);
              return;
            }
            if (focusKey !== null && !renaming && selected === null) {
              e.preventDefault();
              focusOn(null);
              return;
            }
            if (renaming || (document.activeElement?.closest("[data-testid=mindmap-view]") && selected !== null)) e.preventDefault();
          }}
          // Keys here are the editor's: the board behind keeps its shortcuts (Delete, undo) to itself.
          onKeyDown={(e) => e.stopPropagation()}
          data-testid="mindmap-editor"
        >
          <header className="flex items-center gap-2 border-b px-3 py-2.5 sm:gap-3 sm:px-5">
            <Network className="size-5 shrink-0 text-green" aria-hidden />
            <div className="min-w-0 flex-1">
              <DialogPrimitive.Title className="headline truncate text-[22px] leading-tight" data-testid="mindmap-title">
                {title}
              </DialogPrimitive.Title>
              <p className="truncate text-xs text-grey-500">
                {errorLine ? (
                  <button type="button" className="font-bold text-red hover:underline" onClick={() => showInCode(null)} data-testid="mindmap-error-short">
                    Line {errorLine.line} has a mistake
                  </button>
                ) : (
                  `${layout?.nodes.length ?? 0} nodes${readOnly ? ". You can look but not change it." : ""}`
                )}
              </p>
            </div>
            <div className="flex rounded-lg bg-black/5 p-0.5 md:hidden" role="tablist" aria-label="Show">
              {(["code", "map"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  role="tab"
                  aria-selected={pane === p}
                  className={cn("rounded-md px-3 py-1 text-sm font-bold", pane === p ? "bg-white shadow-sm" : "text-grey-500")}
                  onClick={() => setPane(p)}
                >
                  {p === "code" ? "Code" : "Map"}
                </button>
              ))}
            </div>
            {!readOnly && layout ? (
              <Menu>
                <MenuTrigger asChild>
                  <Button size="sm" variant="ghost" className="max-sm:hidden" data-testid="mindmap-layout" title="How the map is laid out">
                    <LayoutTemplate /> {LAYOUT_LABEL[layout.mode]}
                  </Button>
                </MenuTrigger>
                <MenuContent align="end">
                  <MenuLabel>Lay the map out as</MenuLabel>
                  {MAP_LAYOUTS.map((m) => (
                    <MenuItem key={m} onSelect={() => setLayout(m)} data-testid={`mindmap-layout-${m}`}>
                      {LAYOUT_LABEL[m]}
                      {layout.mode === m ? <Check className="ml-auto size-4" /> : null}
                    </MenuItem>
                  ))}
                  <MenuSeparator />
                  <MenuLabel>Style</MenuLabel>
                  {MAP_STYLES.map((name) => (
                    <MenuItem key={name} onSelect={() => setStyle(name)} data-testid={`mindmap-look-${name}`}>
                      <span
                        className="size-4 shrink-0 rounded-full border"
                        style={{ background: `linear-gradient(135deg, ${STYLES[name].paper} 50%, ${STYLES[name].palette[0]} 50%)` }}
                        aria-hidden
                      />
                      {STYLES[name].label}
                      {layout.style.name === name ? <Check className="ml-auto size-4" /> : null}
                    </MenuItem>
                  ))}
                </MenuContent>
              </Menu>
            ) : null}
            <Button size="sm" variant="ghost" className="max-sm:hidden" onClick={() => setPresenting(true)} disabled={!layout} title="Present the map, a branch at a time" data-testid="mindmap-present">
              <Presentation /> Present
            </Button>
            <Menu>
              <MenuTrigger asChild>
                <Button size="sm" variant="ghost" className="max-sm:hidden" data-testid="mindmap-study">
                  <GraduationCap /> Study
                </Button>
              </MenuTrigger>
              <MenuContent align="end">
                <MenuItem onSelect={() => startPractice()} disabled={!layout} data-testid="mindmap-practise">
                  Practise recall
                </MenuItem>
                <MenuItem onSelect={openCards} data-testid="mindmap-make-cards">
                  Make flashcards…{aiLocked ? <Lock className="ml-auto size-3.5 opacity-60" /> : null}
                </MenuItem>
                <MenuItem onSelect={() => void copyOutline()} data-testid="mindmap-copy-outline">
                  Copy as an outline
                </MenuItem>
                <MenuItem onSelect={downloadOutline} data-testid="mindmap-download-outline">
                  Download the outline (.md)
                </MenuItem>
                {!readOnly ? (
                  <MenuItem onSelect={() => setOutlineOpen(true)} data-testid="mindmap-import-outline">
                    Make a map from an outline…
                  </MenuItem>
                ) : null}
              </MenuContent>
            </Menu>
            {!readOnly ? (
              <Menu>
                <MenuTrigger asChild>
                  <Button size="sm" variant="ghost" className="max-sm:hidden" data-testid="mindmap-examples">
                    Examples
                  </Button>
                </MenuTrigger>
                <MenuContent align="end">
                  <MenuLabel>Start from an example</MenuLabel>
                  {EXAMPLES.map((ex) => (
                    <MenuItem
                      key={ex.name}
                      onSelect={() => {
                        replaceCode(ex.code, { from: 0 });
                        setSelected(null);
                        requestAnimationFrame(() => mapRef.current?.fit());
                        toast(`${ex.name}: Ctrl+Z in the code brings yours back.`, { id: "mindmap-example" });
                      }}
                    >
                      {ex.name}
                    </MenuItem>
                  ))}
                </MenuContent>
              </Menu>
            ) : null}
            {!readOnly ? (
              <Button size="sm" variant="ghost" className="max-sm:hidden" onClick={() => void makeGoal()} disabled={planning} title="The tutor plans steps to learn what's on this map" data-testid="mindmap-goal" data-locked={aiLocked || undefined}>
                {planning ? <LoaderCircle className="animate-spin" /> : <Flag />} {planning ? "Planning" : "Make it a goal"}
                {aiLocked ? <Lock className="size-3.5 opacity-60" /> : null}
              </Button>
            ) : null}
            <Button size="icon-sm" variant="ghost" className="max-sm:hidden" onClick={() => void copyCode()} aria-label="Copy the code" title="Copy the code" data-testid="mindmap-copy">
              <Copy />
            </Button>
            <Button size="icon-sm" variant="ghost" className="max-sm:hidden" onClick={downloadImage} disabled={!layout} aria-label="Download the map as a picture" title="Download the map as a picture" data-testid="mindmap-download">
              <Download />
            </Button>
            <Button size="sm" variant={showRef ? "secondary" : "ghost"} className="max-sm:hidden" onClick={() => setShowRef((s) => !s)} aria-pressed={showRef} data-testid="mindmap-reference-toggle">
              <BookOpen /> Reference
            </Button>
            {/* Phones: the same, in one menu. */}
            <Menu>
              <MenuTrigger asChild>
                <Button size="icon-sm" variant="ghost" className="sm:hidden" aria-label="More" data-testid="mindmap-more">
                  <MoreHorizontal />
                </Button>
              </MenuTrigger>
              <MenuContent align="end" className="w-56">
                {!readOnly ? (
                  <MenuItem onSelect={() => void makeGoal()} disabled={planning}>
                    <Flag /> Make it a goal
                  </MenuItem>
                ) : null}
                <MenuItem onSelect={() => void copyCode()}>
                  <Copy /> Copy the code
                </MenuItem>
                <MenuItem onSelect={downloadImage} disabled={!layout}>
                  <Download /> Download as a picture
                </MenuItem>
                <MenuItem
                  onSelect={() => {
                    setPane("code");
                    setShowRef(true);
                  }}
                >
                  <BookOpen /> Reference
                </MenuItem>
                {!readOnly ? (
                  <>
                    <MenuLabel>Start from an example</MenuLabel>
                    {EXAMPLES.map((ex) => (
                      <MenuItem
                        key={ex.name}
                        onSelect={() => {
                          replaceCode(ex.code, { from: 0 });
                          setSelected(null);
                          requestAnimationFrame(() => mapRef.current?.fit());
                        }}
                      >
                        {ex.name}
                      </MenuItem>
                    ))}
                  </>
                ) : null}
              </MenuContent>
            </Menu>
            <Button size="sm" onClick={close} data-testid="mindmap-done">
              Done
            </Button>
          </header>

          <div className="flex min-h-0 flex-1">
            {/* The code. */}
            <section
              aria-label="Code"
              className={cn("ink-island relative flex min-h-0 w-full flex-col bg-grey-900 md:w-[44%] md:max-w-[640px] md:min-w-[340px]", pane === "map" && "max-md:hidden")}
            >
              <div ref={mountCode} className="min-h-0 flex-1 overflow-hidden [&_.cm-editor]:h-full" />
              {errorLine ? (
                <div role="alert" className="flex items-start gap-2 border-t border-white/10 bg-[#3a2424] px-4 py-2.5 text-sm text-[#f7d3cc]" data-testid="mindmap-error">
                  <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>
                    <button
                      type="button"
                      className="font-bold underline-offset-2 hover:underline"
                      onClick={() => {
                        const v = cm.current;
                        if (!v) return;
                        const at = Math.min(errorLine.from, v.state.doc.length);
                        v.dispatch({ selection: EditorSelection.single(at), effects: EditorView.scrollIntoView(at, { y: "center" }) });
                        v.focus();
                      }}
                    >
                      Line {errorLine.line}:
                    </button>{" "}
                    {errorLine.message}
                  </span>
                </div>
              ) : view.ok && view.output.length ? (
                <div className="max-h-28 overflow-y-auto border-t border-white/10 px-4 py-2 font-mono text-xs text-grey-300" aria-label="Printed" data-testid="mindmap-output">
                  {view.output.map((l, i) => (
                    <div key={i}>{l}</div>
                  ))}
                </div>
              ) : null}
              {showRef ? <Reference onClose={() => setShowRef(false)} /> : null}
              {practice ? (
                <div className="absolute inset-0 z-20 grid place-items-center bg-grey-900 p-8 text-center text-sm text-grey-300" data-testid="mindmap-code-hidden">
                  The code is hidden while you practise, so it doesn&apos;t give the answers away.
                </div>
              ) : null}
            </section>

            {/* The map. */}
            <section
              aria-label="Map"
              // The map's own paper, in either theme: its colours are made for it (as on the canvas).
              className={cn("relative min-h-0 min-w-0 flex-1 [background-size:22px_22px]", pane === "code" && "max-md:hidden")}
              style={{ backgroundColor: (layout?.style ?? STYLES.classic).paper, backgroundImage: `radial-gradient(${(layout?.style ?? STYLES.classic).dots} 1px, transparent 1px)` }}
            >
              <MapView
                ref={mapRef}
                layout={layout}
                selected={sel?.key ?? null}
                dimmed={!view.ok}
                onSelect={practice ? (key) => key !== null && practice.hidden.has(key) && reveal(key) : selectNode}
                onOpen={(key) => {
                  selectNode(key);
                  const n = layoutRef.current?.nodes.find((x) => x.key === key);
                  if (n && !readOnly) {
                    const why = lockedReason(n.node, "label");
                    if (why) {
                      toast.info(why, { id: "mindmap-edit" });
                      showInCode(n, true);
                    } else setRenaming({ key, value: n.node.label });
                  }
                }}
                onKeyDown={onMapKey}
                onViewChange={setMapView}
                tool={readOnly || practice ? "select" : tool}
                onMove={readOnly || practice ? undefined : doMove}
                onFold={readOnly || practice ? undefined : doFold}
                look={look}
                onStroke={onStroke}
                onTap={onTap}
                describe={describe}
              />

              {/* The tools: select, draw, add, link and erase. */}
              {!readOnly && !practice ? (
                <div
                  data-map-overlay
                  role="toolbar"
                  aria-label="Map tools"
                  aria-orientation="vertical"
                  className="absolute top-3 left-3 z-10 flex flex-col gap-0.5 rounded-xl border bg-card p-1 shadow-float"
                  data-testid="mindmap-tools"
                >
                  {TOOLS.map((t) => (
                    <Button
                      key={t.tool}
                      size="icon-sm"
                      variant={tool === t.tool ? "primary" : "ghost"}
                      aria-label={`${t.label} (${t.key})`}
                      aria-pressed={tool === t.tool}
                      title={`${t.label} (${t.key}): ${t.help}`}
                      onClick={() => {
                        setTool(t.tool);
                        document.querySelector<HTMLElement>("[data-testid=mindmap-view]")?.focus();
                      }}
                      data-testid={`mindmap-tool-${t.tool}`}
                    >
                      <t.icon />
                    </Button>
                  ))}
                </div>
              ) : null}
              {!readOnly && !practice && tool !== "select" ? (
                <p
                  data-map-overlay
                  className="absolute top-3 left-16 z-10 max-w-[min(440px,calc(100%-96px))] rounded-xl border bg-card px-3 py-2 text-[13px] leading-snug text-grey-500 shadow-float"
                  data-testid="mindmap-tool-help"
                >
                  <strong className="text-grey-900">{TOOLS.find((t) => t.tool === tool)!.label}.</strong> {TOOLS.find((t) => t.tool === tool)!.help}
                </p>
              ) : null}

              {/* What you can do with the selected node, above it. */}
              {sel && box && !renaming && !readOnly && !practice && tool === "select" ? (
                <div
                  data-map-overlay
                  role="toolbar"
                  aria-label="Node"
                  className="absolute z-10 flex -translate-x-1/2 -translate-y-full items-center gap-0.5 rounded-xl border bg-card p-1 shadow-float"
                  style={{ left: Math.max(150, Math.min(box.left + box.width / 2, 10000)), top: Math.max(56, box.top - 10) }}
                  data-testid="mindmap-node-bar"
                >
                  {locked ? (
                    <>
                      <span className="flex items-center gap-1.5 px-2 text-xs text-grey-500">
                        <Lock className="size-3.5" aria-hidden /> Made by a loop
                      </span>
                      <Button size="sm" variant="ghost" onClick={() => showInCode(sel, true)}>
                        Show the code
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button size="icon-sm" variant="ghost" onClick={doAddChild} aria-label="Add a child (Tab)" title="Add a child (Tab)" data-testid="mindmap-add-child">
                        <Plus />
                      </Button>
                      {sel.depth > 0 ? (
                        <Button size="icon-sm" variant="ghost" onClick={doAddSibling} aria-label="Add one below (Enter)" title="Add one below (Enter)" data-testid="mindmap-add-sibling">
                          <CornerDownLeft />
                        </Button>
                      ) : null}
                      <Button size="icon-sm" variant="ghost" onClick={startRename} aria-label="Rename (F2)" title="Rename (F2)" data-testid="mindmap-rename">
                        <Pencil />
                      </Button>
                      {sel.children.length ? (
                        <Button
                          size="icon-sm"
                          variant={focusKey === sel.key ? "secondary" : "ghost"}
                          onClick={() => focusOn(focusKey === sel.key ? null : sel.key)}
                          aria-label={focusKey === sel.key ? "Show the whole map (F)" : "Focus on this branch (F)"}
                          aria-pressed={focusKey === sel.key}
                          title={focusKey === sel.key ? "Show the whole map (F)" : "Focus on this branch (F)"}
                          data-testid="mindmap-focus"
                        >
                          <Focus />
                        </Button>
                      ) : null}
                      {sel.depth > 0 && sel.node.children.length ? (
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          onClick={() => doFold(sel.key)}
                          aria-label={sel.node.folded ? "Unfold (Space)" : "Fold (Space)"}
                          title={sel.node.folded ? "Show what's under it (Space)" : "Fold away what's under it (Space)"}
                          data-testid="mindmap-fold"
                        >
                          {sel.node.folded ? <ChevronsUpDown /> : <ChevronsDownUp />}
                        </Button>
                      ) : null}
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button size="icon-sm" variant="ghost" aria-label="Colour and shape" title="Colour and shape" data-testid="mindmap-style">
                            <Palette />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="grid w-60 gap-3 p-3" data-map-overlay>
                          <div className="grid gap-1.5">
                            <span className="text-xs font-bold text-grey-500">Colour</span>
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                className={cn("grid size-7 place-items-center rounded-full border text-grey-500", !sel.node.color && "ring-2 ring-grey-900 ring-offset-1")}
                                title={sel.depth <= 1 ? "Automatic" : "Same as its branch"}
                                aria-label={sel.depth <= 1 ? "Automatic colour" : "Same colour as its branch"}
                                onClick={() => doOption("color", null)}
                              >
                                <SquareDashed className="size-3.5" />
                              </button>
                              {Object.entries(NODE_COLORS).map(([name, hex]) => (
                                <button
                                  key={name}
                                  type="button"
                                  className={cn("size-7 rounded-full", sel.node.color === name && "ring-2 ring-grey-900 ring-offset-1")}
                                  style={{ background: hex }}
                                  title={name}
                                  aria-label={name}
                                  data-testid={`mindmap-color-${name}`}
                                  onClick={() => doOption("color", quote(name))}
                                />
                              ))}
                            </div>
                          </div>
                          <div className="grid gap-1.5">
                            <span className="text-xs font-bold text-grey-500">Shape</span>
                            <div className="grid grid-cols-2 gap-1">
                              {NODE_SHAPES.map((s) => (
                                <Button
                                  key={s}
                                  size="sm"
                                  variant={(sel.node.shape ?? sel.shape) === s ? "secondary" : "ghost"}
                                  onClick={() => doOption("shape", sel.node.shape === s ? null : quote(s))}
                                >
                                  {SHAPE_LABEL[s]}
                                </Button>
                              ))}
                            </div>
                          </div>
                        </PopoverContent>
                      </Popover>
                      {sel.depth > 0 ? (
                        <Button size="icon-sm" variant="ghost" onClick={doDelete} aria-label="Delete (Del)" title="Delete it and what's under it (Del)" data-testid="mindmap-delete">
                          <Trash2 />
                        </Button>
                      ) : null}
                    </>
                  )}
                </div>
              ) : null}

              {/* Renaming, right on the node. */}
              {renaming && box ? (
                <input
                  data-map-overlay
                  autoFocus
                  aria-label="Node label"
                  data-testid="mindmap-rename-input"
                  className="absolute z-20 rounded-lg border-2 border-[#2f6df6] bg-white px-2 text-center font-bold text-grey-900 shadow-float outline-none"
                  style={{ left: box.left - 8, top: box.top + box.height / 2 - 18, width: Math.max(160, box.width + 16), height: 36 }}
                  value={renaming.value}
                  maxLength={300}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setRenaming({ ...renaming, value: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      commitRename();
                      requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-testid=mindmap-view]")?.focus());
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      e.stopPropagation();
                      setRenaming(null);
                      document.querySelector<HTMLElement>("[data-testid=mindmap-view]")?.focus();
                    }
                  }}
                  onBlur={commitRename}
                />
              ) : null}

              {presenting && layout ? <MapPresenter layout={layout} onClose={() => setPresenting(false)} /> : null}
              <MapCardsDialog
                open={cards !== null}
                onOpenChange={(o) => !o && setCards(null)}
                cards={cards ?? []}
                deck={layout?.root.node.label ?? "Mind map"}
                drawingId={drawingId}
                onLocked={onLocked}
              />
              <OutlineDialog
                open={outlineOpen}
                onOpenChange={setOutlineOpen}
                onImport={(text) => {
                  replaceCode(fromOutline(text), { from: 0 });
                  setSelected(null);
                  requestAnimationFrame(() => mapRef.current?.fit());
                  toast("Made the map from your outline: Ctrl+Z in the code brings yours back.", { id: "mindmap-example" });
                }}
              />

              {/* Zoom. */}
              <div data-map-overlay className="absolute right-3 bottom-3 z-10 flex items-center gap-0.5 rounded-xl border bg-card p-1 shadow-float max-sm:bottom-20">
                <Button size="icon-sm" variant="ghost" aria-label="Zoom out" onClick={() => mapRef.current?.zoomBy(1 / 1.25)}>
                  <Minus />
                </Button>
                <Button size="icon-sm" variant="ghost" aria-label="Zoom in" onClick={() => mapRef.current?.zoomBy(1.25)}>
                  <Plus />
                </Button>
                <Button size="icon-sm" variant="ghost" aria-label="Fit the map" title="Fit the map" onClick={() => mapRef.current?.fit()} data-testid="mindmap-fit">
                  <Expand />
                </Button>
                <Button
                  size="icon-sm"
                  variant={search ? "secondary" : "ghost"}
                  aria-label="Find an idea (Ctrl+F)"
                  title="Find an idea (Ctrl+F)"
                  disabled={!!practice}
                  onClick={() => {
                    setSearch((x) => (x ? null : { query: "", index: 0 }));
                    requestAnimationFrame(() => document.querySelector<HTMLInputElement>("[data-testid=mindmap-search-input]")?.focus());
                  }}
                  data-testid="mindmap-search"
                >
                  <Search />
                </Button>
              </div>

              {/* Finding an idea. */}
              {search ? (
                <div
                  data-map-overlay
                  className="absolute top-3 left-1/2 z-20 flex w-[min(420px,calc(100%-120px))] -translate-x-1/2 items-center gap-1 rounded-xl border bg-card py-1 pr-1 pl-3 shadow-float"
                  data-testid="mindmap-search-bar"
                >
                  <Search className="size-4 shrink-0 text-grey-500" aria-hidden />
                  <input
                    className="min-w-0 flex-1 bg-transparent py-1 text-sm outline-none placeholder:text-grey-500"
                    placeholder="Find an idea"
                    aria-label="Find an idea"
                    value={search.query}
                    onChange={(e) => setSearch({ query: e.target.value, index: 0 })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        // Enter goes to the match, then on to the next one.
                        goToMatch(e.shiftKey ? search.index - 1 : selected === matches[search.index % (matches.length || 1)]?.key ? search.index + 1 : search.index);
                      } else if (e.key === "ArrowDown") {
                        e.preventDefault();
                        goToMatch(search.index + 1);
                      } else if (e.key === "ArrowUp") {
                        e.preventDefault();
                        goToMatch(search.index - 1);
                      }
                    }}
                    data-testid="mindmap-search-input"
                  />
                  <span className="shrink-0 px-1 text-xs text-grey-500 tabular-nums" data-testid="mindmap-search-count">
                    {search.query.trim() ? (matches.length ? `${(search.index % matches.length) + 1} of ${matches.length}` : "None") : ""}
                  </span>
                  <Button size="icon-sm" variant="ghost" aria-label="Previous match" disabled={matches.length < 2} onClick={() => goToMatch(search.index - 1)}>
                    <ChevronUp />
                  </Button>
                  <Button size="icon-sm" variant="ghost" aria-label="Next match" disabled={!matches.length} onClick={() => goToMatch(search.index + 1)} data-testid="mindmap-search-next">
                    <ChevronDown />
                  </Button>
                  <Button size="icon-sm" variant="ghost" aria-label="Stop finding" onClick={() => setSearch(null)}>
                    <X />
                  </Button>
                </div>
              ) : null}

              {/* Focused on one branch. */}
              {focusKey !== null && !search && !practice ? (
                <div
                  data-map-overlay
                  className="absolute top-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full border bg-card py-1 pr-1 pl-3 text-sm shadow-float"
                  data-testid="mindmap-focus-chip"
                >
                  <Focus className="size-4 text-green" aria-hidden />
                  <span className="max-w-60 truncate">
                    Focused on <strong>{layout?.nodes.find((n) => n.key === focusKey)?.node.label ?? "a branch"}</strong>
                  </span>
                  <Button size="sm" variant="ghost" className="rounded-full" onClick={() => focusOn(null)} data-testid="mindmap-focus-clear">
                    Show all
                  </Button>
                </div>
              ) : null}

              {/* Recall practice. */}
              {practice && !practiceDone ? (
                <div
                  data-map-overlay
                  className="absolute bottom-3 left-1/2 z-20 flex w-[min(640px,calc(100%-24px))] -translate-x-1/2 items-center gap-2 rounded-2xl border bg-card px-4 py-2.5 shadow-float"
                  data-testid="mindmap-practice"
                >
                  <span className="shrink-0 text-sm text-grey-500 tabular-nums" data-testid="mindmap-practice-count">
                    {practice.order.length - practice.hidden.size} of {practice.order.length} · {practice.right.size} known
                  </span>
                  <span className="flex-1" />
                  {practice.shown === null ? (
                    <>
                      <span className="text-sm max-xl:hidden">Say the blue one to yourself, then show it.</span>
                      <Button size="sm" onClick={() => reveal()} data-testid="mindmap-practice-show">
                        <Eye /> Show (Space)
                      </Button>
                    </>
                  ) : (
                    <>
                      <span className="min-w-0 truncate text-sm">
                        Did you know <strong>{layout?.nodes.find((n) => n.key === practice.shown)?.node.label}</strong>?
                      </span>
                      <Button size="sm" className="bg-green" onClick={() => judge(true)} data-testid="mindmap-practice-knew">
                        <Check /> Knew it (1)
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => judge(false)} data-testid="mindmap-practice-missed">
                        Not yet (2)
                      </Button>
                    </>
                  )}
                  <Button size="icon-sm" variant="ghost" aria-label="Stop practising" onClick={() => setPractice(null)}>
                    <X />
                  </Button>
                </div>
              ) : null}
              {practice && practiceDone ? (
                <div
                  data-map-overlay
                  role="status"
                  className="absolute bottom-3 left-1/2 z-20 grid w-[min(480px,calc(100%-24px))] -translate-x-1/2 gap-3 rounded-2xl border bg-card p-5 shadow-float"
                  data-testid="mindmap-practice-done"
                >
                  <p className="box-title">
                    You knew {practice.right.size} of {practice.order.length}
                    {practice.right.size === practice.order.length ? ". All of it!" : "."}
                  </p>
                  {practice.wrong.size ? (
                    <p className="text-sm text-grey-500">
                      To look at again:{" "}
                      {[...practice.wrong]
                        .map((k) => layout?.nodes.find((n) => n.key === k)?.node.label)
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    {practice.wrong.size ? (
                      <>
                        <Button size="sm" onClick={() => startPractice(practice.wrong)} data-testid="mindmap-practice-again">
                          Practise the {practice.wrong.size} again
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            const r = run(codeRef.current);
                            if (!r.ok) return;
                            if (aiLocked) return onLocked();
                            setCards(cardsAbout(r.map, practice.wrong));
                          }}
                          data-testid="mindmap-practice-cards"
                        >
                          Flashcards for them
                        </Button>
                      </>
                    ) : (
                      <Button size="sm" onClick={() => startPractice()} data-testid="mindmap-practice-again">
                        Practise again
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => setPractice(null)} data-testid="mindmap-practice-end">
                      Done
                    </Button>
                  </div>
                </div>
              ) : null}

              {/* Asking the AI. */}
              {!readOnly && !practice ? (
                <form
                  data-map-overlay
                  className="absolute bottom-3 left-1/2 z-10 flex w-[min(520px,calc(100%-24px))] -translate-x-1/2 items-center gap-2 rounded-full border bg-card py-1.5 pr-1.5 pl-4 shadow-float sm:w-[min(520px,calc(100%-200px))]"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (ask.trim()) void askAi(ask.trim());
                  }}
                  data-testid="mindmap-ask"
                >
                  <Sparkles className="size-4 shrink-0 text-green" aria-hidden />
                  <input
                    className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-grey-500"
                    placeholder={aiLocked ? "The AI can change this map for members" : "Ask the AI: add examples to each branch…"}
                    aria-label="Ask the AI to change the map"
                    value={ask}
                    maxLength={500}
                    disabled={asking}
                    onFocus={() => aiLocked && onLocked()}
                    onChange={(e) => setAsk(e.target.value)}
                  />
                  <Button size="sm" type="submit" disabled={asking || (!aiLocked && !ask.trim())} className="rounded-full" data-locked={aiLocked || undefined}>
                    {asking ? <LoaderCircle className="animate-spin" /> : aiLocked ? <Lock /> : null}
                    {asking ? "Thinking" : "Ask"}
                  </Button>
                </form>
              ) : null}
            </section>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function Reference({ onClose }: { onClose: () => void }) {
  return (
    <div className="absolute inset-x-0 bottom-0 z-10 flex max-h-[62%] flex-col border-t border-white/10 bg-[#28272d] text-grey-300 shadow-float" data-testid="mindmap-reference">
      <div className="flex items-center justify-between px-4 pt-3 pb-1">
        <h2 className="text-sm font-bold text-white">Orbit in a minute</h2>
        <Button size="icon-sm" variant="ghost" className="text-grey-300 hover:bg-white/10 hover:text-white" aria-label="Close the reference" onClick={onClose}>
          <X />
        </Button>
      </div>
      <div className="grid gap-4 overflow-y-auto px-4 pb-4">
        {REFERENCE.map((s) => (
          <section key={s.title} className="grid gap-1.5">
            <h3 className="text-xs font-bold text-[#7fd1c3]">{s.title}</h3>
            <dl className="grid gap-1.5">
              {s.entries.map((e) => (
                <div key={e.code} className="grid gap-0.5">
                  <dt>
                    <code className="font-mono text-[12.5px] text-[#f4c58a]">{e.code}</code>
                  </dt>
                  <dd className="text-xs">{e.says}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <p className="text-xs">
          On the map: click a node, then <Kbd>Tab</Kbd> adds a child, <Kbd>Enter</Kbd> one below, <Kbd>F2</Kbd> renames and <Kbd>Del</Kbd> deletes. Arrow keys move
          around.
        </p>
      </div>
    </div>
  );
}
