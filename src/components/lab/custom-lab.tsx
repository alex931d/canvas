"use client";

import { redo, undo, isolateHistory } from "@codemirror/commands";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import {
  ArrowRight,
  Box,
  Circle,
  Hand,
  Link2,
  Loader2,
  MousePointer2,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  RotateCw,
  Slash,
  Spline,
  Square,
  Trash2,
  Undo2,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
import {
  Button,
  Input,
  Slider,
  Switch,
  Tab,
  TabList,
  Tabs,
} from "@/components/kit";
import type { LabElement } from "@/lib/canvas/schema";
import { runCustom } from "@/lib/lab/custom/client";
import {
  addPart,
  findParts,
  freshName,
  numText,
  type Part,
  partFor,
  partText,
  removeBody,
  removePart,
  setFields,
  setWorld,
} from "@/lib/lab/custom/code";
import { LAB_REFERENCE, TEMPLATES } from "@/lib/lab/custom/templates";
import {
  BODY_COLORS,
  type BodyInfo,
  type CustomRun,
  emptyRun,
} from "@/lib/lab/custom/types";
import { drawLabGraph } from "@/lib/lab/graph";
import { GRAVITY_PRESETS, runTimeScale, runTimeUnit } from "@/lib/lab/physics";
import { cn } from "@/lib/utils";
import {
  buildCustomScene,
  type CustomScene,
  type Frame,
  frameOf,
} from "./custom-scene";
import { luaExtensions, showError } from "./lua-cm";

/*
 * A custom physics experiment's editor. The experiment is Lua code; the
 * toolbox (place balls, boxes, ramps, walls, springs, rods and pushes, drag
 * them about, pull out their velocity) and the code tab both edit that one
 * piece of code, the way the mind map's map and Orbit code do. The code
 * runs in a worker (src/lib/lab/custom) and the run plays in 3D, seen side
 * on, with the graph, numbers and print() output beside it.
 */

type Lab = Pick<
  LabElement,
  "graph" | "trail" | "vectors" | "speed" | "view"
> & { source: string };
type Tool =
  "select" | "ball" | "box" | "ramp" | "wall" | "spring" | "rod" | "push";

const SPEEDS = [0.25, 0.5, 1, 2] as const;
const TOOLS: {
  id: Tool;
  label: string;
  icon: React.ReactNode;
  hint: string;
}[] = [
  {
    id: "select",
    label: "Move",
    icon: <MousePointer2 />,
    hint: "Drag things to move them, or pull the blue handle to set how fast they start.",
  },
  {
    id: "ball",
    label: "Ball",
    icon: <Circle />,
    hint: "Click where the ball goes.",
  },
  {
    id: "box",
    label: "Box",
    icon: <Square />,
    hint: "Click where the box goes.",
  },
  {
    id: "ramp",
    label: "Ramp",
    icon: <Slash />,
    hint: "Click where the ramp goes. It's fixed in place, tilted 20°.",
  },
  {
    id: "wall",
    label: "Wall",
    icon: <Box />,
    hint: "Click where the wall goes. It's fixed in place.",
  },
  {
    id: "spring",
    label: "Spring",
    icon: <Spline />,
    hint: "Click a body, then another body or an empty spot to tie it to.",
  },
  {
    id: "rod",
    label: "Rod",
    icon: <Link2 />,
    hint: "Click a body, then another body or a point to hang it from.",
  },
  {
    id: "push",
    label: "Push",
    icon: <Hand />,
    hint: "Click a body to push it with a steady force.",
  },
];

const round = (v: number, step = 0.01) => Math.round(v / step) * step;
const fmtT = (t: number) => t.toFixed(2);

function diff(a: string, b: string) {
  let s = 0;
  while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let e = 0;
  while (
    e < a.length - s &&
    e < b.length - s &&
    a[a.length - 1 - e] === b[b.length - 1 - e]
  )
    e++;
  return { from: s, to: a.length - e, insert: b.slice(s, b.length - e) };
}

function paintGraph(
  c: HTMLCanvasElement,
  run: CustomRun,
  key: string,
  t: number,
) {
  const dpr = window.devicePixelRatio || 1;
  const w = c.clientWidth;
  const h = c.clientHeight;
  if (!w || !h) return;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  }
  const ctx = c.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  drawLabGraph(ctx, run, key, t, { x: 0, y: 0, w, h }, { scale: 1 });
}

/** Whether the run failed before it started (nothing to show of it). */
const setupFailed = (r: CustomRun) => !!r.error && r.error.t === null;

export function CustomLabPanel({
  lab,
  setLab,
  readOnly = false,
}: {
  lab: Lab;
  setLab: (update: (l: Lab) => Lab) => void;
  readOnly?: boolean;
}) {
  const [code, setCode] = useState(lab.source);
  const codeRef = useRef(code);
  const [result, setResult] = useState<{
    source: string;
    run: CustomRun;
  } | null>(null);
  const [lastGood, setLastGood] = useState<CustomRun | null>(null);
  const run = result?.run ?? null;
  const working = result?.source !== code;
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  const [tool, setTool] = useState<Tool>("select");
  const [first, setFirst] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [pane, setPane] = useState<"build" | "code">("build");
  const [note, setNote] = useState<string | null>(null);
  const [replacing, setReplacing] = useState<string | null>(null);
  const [showRef, setShowRef] = useState(false);

  // ------------------------------------------------------------ running the code
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      void runCustom(code).then((r) => {
        if (!live) return;
        setResult({ source: code, run: r });
        if (!setupFailed(r)) setLastGood(r);
      });
    }, 220);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [code]);

  // What's on show: the run, or the last one that worked while the code has a mistake.
  const shown =
    run && !setupFailed(run) ? run : (lastGood ?? run ?? emptyRun(null));
  const stale = !!run && setupFailed(run) && !!lastGood;
  const error = run?.error ?? null;

  // The code back to the lab (saved when the editor closes).
  useEffect(() => {
    setLab((l) => (l.source === code ? l : { ...l, source: code }));
  }, [code, setLab]);

  // ------------------------------------------------------------ the code editor
  const cm = useRef<EditorView | null>(null);
  const readOnlyRef = useRef(readOnly);
  const mountCode = useCallback((host: HTMLDivElement | null) => {
    cm.current?.destroy();
    cm.current = null;
    if (!host) return;
    cm.current = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: codeRef.current,
        extensions: [
          luaExtensions((c) => {
            codeRef.current = c;
            setCode(c);
          }),
          EditorState.readOnly.of(readOnlyRef.current),
          EditorView.editable.of(!readOnlyRef.current),
          EditorView.contentAttributes.of({
            "aria-label": "Experiment code (Lua)",
            "data-testid": "lab-code",
          }),
        ],
      }),
    });
  }, []);
  useEffect(() => {
    if (cm.current) showError(cm.current, error);
  }, [error]);
  useEffect(() => {
    if (pane === "code") cm.current?.requestMeasure();
  }, [pane]);

  /** New code from the toolbox, as one step to undo (or grouped while a slider moves). */
  const edit = useCallback((next: string, group = false) => {
    if (readOnlyRef.current || next === codeRef.current) return;
    const v = cm.current;
    if (v) {
      v.dispatch({
        changes: diff(v.state.doc.toString(), next),
        userEvent: "input.toolbox",
        annotations: group ? [] : isolateHistory.of("full"),
      });
    } else {
      codeRef.current = next;
      setCode(next);
    }
  }, []);
  const apply = (
    r: { ok: true; code: string } | { ok: false; error: string },
    group = false,
  ) => {
    if (r.ok) {
      edit(r.code, group);
      setNote(null);
    } else setNote(r.error);
  };

  const parts = useMemo(() => findParts(code), [code]);
  /** Bodies written out at the top of the code: the toolbox can move and change them. */
  const editable = useMemo(
    () =>
      new Set(
        parts
          .filter(
            (p) =>
              (p.kind === "ball" || p.kind === "box") &&
              p.name &&
              partFor(parts, p.name),
          )
          .map((p) => p.name!),
      ),
    [parts],
  );
  const bodyAt0 = useCallback(
    (name: string) => {
      const b = shown.bodies.find((x) => x.name === name);
      if (!b) return null;
      return {
        x: shown.ch[`${name}.x`]?.[b.born] ?? 0,
        y: shown.ch[`${name}.y`]?.[b.born] ?? 0,
        vx: shown.ch[`${name}.vx`]?.[b.born] ?? 0,
        vy: shown.ch[`${name}.vy`]?.[b.born] ?? 0,
      };
    },
    [shown],
  );

  // ------------------------------------------------------------ the 3D view
  const live = useRef({
    lab,
    run: shown,
    playing,
    time: 0,
    selected,
    tool,
    editing: false,
    editable,
  });
  useLayoutEffect(() => {
    live.current.editable = editable;
    live.current.lab = lab;
    live.current.run = shown;
    live.current.playing = playing;
    live.current.selected = selected;
    live.current.tool = tool;
  });
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const graphRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<CustomScene | null>(null);
  const frameRef = useRef<Frame | null>(null);
  const [no3d, setNo3d] = useState(false);

  useEffect(() => {
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      queueMicrotask(() => setNo3d(true));
      return;
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = "block h-full w-full touch-none";
    renderer.domElement.dataset.testid = "lab-view";
    host.prepend(renderer.domElement);
    let last = performance.now();
    let raf = 0;
    let builtFor: CustomRun | null = null;
    let shownAt = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const { lab: l, run: r, playing: p } = live.current;
      if (builtFor !== r) {
        // Keep the camera where it was unless the experiment no longer fits (or is much smaller).
        const want = frameOf(r);
        const had = frameRef.current;
        const fits =
          had &&
          want.cx - want.halfW >= had.cx - had.halfW * 1.02 &&
          want.cx + want.halfW <= had.cx + had.halfW * 1.02 &&
          want.cy - want.halfH >= had.cy - had.halfH * 1.02 &&
          want.cy + want.halfH <= had.cy + had.halfH * 1.02 &&
          want.halfW > had.halfW * 0.55;
        frameRef.current = fits ? had : want;
        sceneRef.current?.dispose();
        sceneRef.current = buildCustomScene(r, frameRef.current);
        builtFor = r;
      }
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const scale = runTimeScale(r) * l.speed;
      if (p && r.duration > 0) {
        let t = live.current.time + dt * scale;
        if (t > r.duration + 1.2 * scale) t = 0;
        live.current.time = t;
      }
      const t = Math.min(live.current.time, r.duration);
      const w = host.clientWidth;
      const h = host.clientHeight;
      const s = sceneRef.current!;
      if (w > 0 && h > 0) {
        renderer.setSize(w, h, false);
        s.look(l.view, w / h);
        s.setSelected(live.current.selected);
        s.pose(t, { trail: l.trail, vectors: l.vectors });
        // The velocity handle shows while building: paused at the start, with something selected.
        const sel = live.current.selected;
        const b = sel ? r.bodies.find((x) => x.name === sel) : null;
        const handle =
          !!b &&
          !b.fixed &&
          !p &&
          t <= 1e-6 &&
          live.current.tool === "select" &&
          !readOnlyRef.current &&
          live.current.editable.has(b.name);
        if (!live.current.editing)
          s.setHandle(
            handle ? sel : null,
            r.ch[`${sel}.vx`]?.[b?.born ?? 0] ?? 0,
            r.ch[`${sel}.vy`]?.[b?.born ?? 0] ?? 0,
          );
        renderer.render(s.scene, s.camera);
      }
      if (graphRef.current && l.graph !== "none")
        paintGraph(graphRef.current, r, l.graph, t);
      if (now - shownAt > 80 || !p) {
        shownAt = now;
        setTime((prev) => (Math.abs(prev - t) > 1e-3 ? t : prev));
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      sceneRef.current?.dispose();
      sceneRef.current = null;
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [host]);

  // For tests: where a body is on screen.
  useEffect(() => {
    const w = window as unknown as {
      __labBody?: (name: string) => { x: number; y: number } | null;
    };
    w.__labBody = (name) => {
      const s = sceneRef.current;
      const p = s?.where(name);
      if (!s || !p || !host) return null;
      const v = p.clone().project(s.camera);
      const r = host.getBoundingClientRect();
      return {
        x: r.left + ((v.x + 1) / 2) * r.width,
        y: r.top + ((1 - v.y) / 2) * r.height,
      };
    };
    return () => void delete w.__labBody;
  }, [host]);

  const seek = (t: number) => {
    live.current.time = t;
    setTime(t);
    setPlaying(false);
  };
  const restart = () => {
    live.current.time = 0;
    setTime(0);
    setPlaying(true);
  };
  /** Building happens at the start, standing still. */
  const toStart = () => {
    live.current.time = 0;
    setTime(0);
    setPlaying(false);
  };

  // ------------------------------------------------------------ pointing in the view
  const ray = useRef(new THREE.Raycaster());
  const rayAt = (e: React.PointerEvent) => {
    const s = sceneRef.current;
    const el = e.currentTarget as HTMLElement;
    if (!s) return null;
    const r = el.getBoundingClientRect();
    ray.current.setFromCamera(
      new THREE.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        -((e.clientY - r.top) / r.height) * 2 + 1,
      ),
      s.camera,
    );
    return { s, ray: ray.current };
  };
  type Drag =
    | { kind: "turn"; x: number; y: number; yaw: number; pitch: number }
    | {
        kind: "body";
        name: string;
        dx: number;
        dy: number;
        x: number;
        y: number;
        moved: boolean;
      }
    | { kind: "vel"; name: string; vx: number; vy: number };
  const drag = useRef<Drag | null>(null);

  const groundY = (b: BodyInfo | undefined) =>
    shown.ground && b ? b.h / 2 : -Infinity;

  const place = (kind: Tool, x: number, y: number) => {
    const c = codeRef.current;
    const lift = (h: number) => (shown.ground ? Math.max(y, h / 2) : y);
    let text: string;
    let name: string;
    if (kind === "ball") {
      name = freshName(c, "ball");
      text = partText("ball", {
        name,
        x: round(x),
        y: round(lift(0.5)),
        radius: 0.25,
        mass: 1,
        color: "orange",
      });
    } else if (kind === "box") {
      name = freshName(c, "box");
      text = partText("box", {
        name,
        x: round(x),
        y: round(lift(0.5)),
        width: 0.5,
        height: 0.5,
        mass: 1,
        color: "teal",
      });
    } else if (kind === "ramp") {
      name = freshName(c, "ramp");
      text = partText("box", {
        name,
        x: round(x),
        y: round(lift(0.1)),
        width: 3,
        height: 0.1,
        angle: 20,
        fixed: true,
        color: "wood",
      });
    } else {
      name = freshName(c, "wall");
      text = partText("box", {
        name,
        x: round(x),
        y: round(lift(2)),
        width: 0.2,
        height: 2,
        fixed: true,
        color: "wood",
      });
    }
    edit(addPart(c, text));
    setSelected(name);
    setTool("select");
  };

  const tie = (
    kind: "spring" | "rod" | "push",
    a: string,
    b: string | null,
    at: { x: number; y: number } | null,
  ) => {
    const c = codeRef.current;
    let text: string;
    if (kind === "push") text = partText("force", { on: a, fx: 5, fy: 0 });
    else if (b)
      text = partText(kind, kind === "spring" ? { a, b, k: 20 } : { a, b });
    else
      text = partText(
        kind,
        kind === "spring"
          ? { a, x: round(at!.x), y: round(at!.y), k: 20 }
          : { a, x: round(at!.x), y: round(at!.y) },
      );
    edit(addPart(c, text));
    setFirst(null);
    setTool("select");
  };

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const hit = rayAt(e);
    const turn: Drag = {
      kind: "turn",
      x: e.clientX,
      y: e.clientY,
      yaw: lab.view.yaw,
      pitch: lab.view.pitch,
    };
    if (!hit || readOnly) {
      drag.current = turn;
      return;
    }
    const { s, ray: r } = hit;
    const name = s.pick(r);
    const p = s.planePoint(r);
    if (
      tool === "ball" ||
      tool === "box" ||
      tool === "ramp" ||
      tool === "wall"
    ) {
      toStart();
      if (p) place(tool, p.x, p.y);
      return;
    }
    if (tool === "spring" || tool === "rod" || tool === "push") {
      toStart();
      if (!first) {
        if (name) {
          if (tool === "push") tie("push", name, null, null);
          else setFirst(name);
        } else setNote("Start on a body: click the ball or box it holds.");
        return;
      }
      if (name && name !== first) tie(tool, first, name, null);
      else if (!name && p) tie(tool, first, null, p);
      return;
    }
    // Moving things.
    if (s.handleHit(r) && selected) {
      const v = bodyAt0(selected);
      drag.current = {
        kind: "vel",
        name: selected,
        vx: v?.vx ?? 0,
        vy: v?.vy ?? 0,
      };
      live.current.editing = true;
      return;
    }
    if (name) {
      setSelected(name);
      setNote(null);
      const at = bodyAt0(name);
      if (at && p && partFor(parts, name)) {
        toStart();
        drag.current = {
          kind: "body",
          name,
          dx: at.x - p.x,
          dy: at.y - p.y,
          x: at.x,
          y: at.y,
          moved: false,
        };
        live.current.editing = true;
        return;
      }
    } else setSelected(null);
    drag.current = turn;
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (d.kind === "turn") {
      const yaw = Math.max(-7, Math.min(7, d.yaw - (e.clientX - d.x) * 0.008));
      const pitch = Math.max(
        -2,
        Math.min(2, d.pitch + (e.clientY - d.y) * 0.006),
      );
      setLab((l) => ({ ...l, view: { yaw, pitch } }));
      return;
    }
    const hit = rayAt(e);
    const p = hit?.s.planePoint(hit.ray);
    if (!hit || !p) return;
    if (d.kind === "body") {
      const b = shown.bodies.find((x) => x.name === d.name);
      d.x = round(p.x + d.dx);
      d.y = round(Math.max(groundY(b), p.y + d.dy));
      d.moved = true;
      hit.s.place(d.name, d.x, d.y);
    } else {
      const at = bodyAt0(d.name);
      if (!at) return;
      d.vx = round((p.x - at.x) / hit.s.vScale, 0.1);
      d.vy = round((p.y - at.y) / hit.s.vScale, 0.1);
      hit.s.setHandle(d.name, d.vx, d.vy);
    }
  };

  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    live.current.editing = false;
    if (!d || d.kind === "turn") return;
    const part = partFor(findParts(codeRef.current), d.name);
    if (!part) return;
    if (d.kind === "body" && d.moved)
      apply(setFields(codeRef.current, part, { x: d.x, y: d.y }));
    if (d.kind === "vel")
      apply(
        setFields(codeRef.current, part, {
          vx: d.vx === 0 ? null : d.vx,
          vy: d.vy === 0 ? null : d.vy,
        }),
      );
  };

  const onKeyDownView = (e: React.KeyboardEvent) => {
    if (
      (e.key === "Delete" || e.key === "Backspace") &&
      selected &&
      !readOnly
    ) {
      e.preventDefault();
      deleteSelected();
    }
    if (e.key === "Escape") {
      setTool("select");
      setFirst(null);
    }
  };

  const deleteSelected = () => {
    if (!selected) return;
    const r = removeBody(codeRef.current, selected);
    apply(r);
    if (r.ok) setSelected(null);
  };

  // ------------------------------------------------------------ the parts of the panel
  const selBody = selected
    ? (shown.bodies.find((b) => b.name === selected) ?? null)
    : null;
  const selPart = selected ? partFor(parts, selected) : null;
  const world = parts.find((p) => p.kind === "world") ?? null;
  const worldValue = (key: string, def: number | boolean) => {
    const f = world?.fields.find((x) => x.key === key);
    return f?.value !== undefined ? f.value : def;
  };
  const ties = parts.filter(
    (p) => p.kind === "spring" || p.kind === "rod" || p.kind === "force",
  );
  const quantities = shown.quantities ?? [];
  const graphKey =
    quantities.some((q) => q.key === lab.graph) || lab.graph === "none"
      ? lab.graph
      : (quantities[0]?.key ?? "none");
  useEffect(() => {
    if (graphKey !== lab.graph && quantities.length)
      setLab((l) => ({ ...l, graph: graphKey }));
  }, [graphKey, lab.graph, quantities.length, setLab]);

  const pickTemplate = (id: string) => {
    const t = TEMPLATES.find((x) => x.id === id)!;
    const isTemplate = TEMPLATES.some((x) => x.source === codeRef.current);
    if (!isTemplate && replacing !== id) {
      setReplacing(id);
      return;
    }
    setReplacing(null);
    edit(t.source);
    setSelected(null);
    setLab((l) => ({ ...l, graph: t.graph, view: { yaw: 0, pitch: 0 } }));
    frameRef.current = null;
    restart();
  };

  const hint = first
    ? `Now click another body, or an empty spot to tie ${first} to.`
    : (TOOLS.find((x) => x.id === tool)?.hint ?? "");

  return (
    <div
      className="grid gap-4"
      data-testid="lab-custom"
      onKeyDown={(e) => {
        const target = e.target as HTMLElement;
        if (
          e.key === " " &&
          !(
            target instanceof HTMLInputElement ||
            target instanceof HTMLButtonElement ||
            target instanceof HTMLSelectElement ||
            target.closest(".cm-editor")
          )
        ) {
          e.preventDefault();
          setPlaying((p) => !p);
        }
      }}
    >
      <div
        className="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="Start from"
      >
        <span className="mr-1 text-sm text-grey-500">Start from</span>
        {TEMPLATES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => pickTemplate(t.id)}
            disabled={readOnly}
            aria-pressed={code === t.source}
            data-testid={`lab-template-${t.id}`}
            title={t.blurb}
            className={cn(
              "h-9 rounded-full border px-3.5 text-sm font-medium transition-colors",
              code === t.source
                ? "border-grey-900 bg-grey-900 text-white"
                : "bg-card hover:bg-muted",
            )}
          >
            {t.title}
          </button>
        ))}
        {replacing ? (
          <span
            className="ml-1 flex items-center gap-2 rounded-full bg-muted py-1 pr-1 pl-3 text-sm"
            data-testid="lab-template-confirm"
          >
            Replace your experiment?
            <Button
              size="sm"
              variant="secondary"
              onClick={() => pickTemplate(replacing)}
            >
              Replace
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setReplacing(null)}
            >
              Keep mine
            </Button>
          </span>
        ) : null}
        <span className="ml-auto flex gap-1">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Undo"
            title="Undo"
            disabled={readOnly}
            onClick={() => cm.current && undo(cm.current)}
            data-testid="lab-undo"
          >
            <Undo2 />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Redo"
            title="Redo"
            disabled={readOnly}
            onClick={() => cm.current && redo(cm.current)}
            data-testid="lab-redo"
          >
            <Redo2 />
          </Button>
        </span>
      </div>

      <div
        className={cn(
          "grid grid-cols-[minmax(0,1fr)] gap-5",
          pane === "code"
            ? "lg:grid-cols-[minmax(0,1fr)_minmax(420px,0.8fr)]"
            : "lg:grid-cols-[minmax(0,1fr)_340px]",
        )}
      >
        <div className="grid min-w-0 content-start gap-3">
          <div
            ref={setHost}
            tabIndex={0}
            className={cn(
              "paper relative aspect-[16/9] w-full overflow-hidden rounded-lg border bg-[#fbfaf7] outline-none focus-visible:ring-[3px] focus-visible:ring-green/45",
              tool === "select"
                ? "cursor-grab active:cursor-grabbing"
                : "cursor-crosshair",
            )}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onKeyDown={onKeyDownView}
            aria-label="The experiment"
          >
            {no3d ? (
              <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-grey-500">
                3D needs WebGL, which this browser has turned off. The graph and
                numbers still work.
              </p>
            ) : null}
            <span
              className="pointer-events-none absolute top-2.5 left-2.5 rounded-full bg-white/90 px-2.5 py-1 font-mono text-xs text-grey-900"
              data-testid="lab-time"
            >
              t = {fmtT(Math.min(time, shown.duration))} {runTimeUnit(shown)}
            </span>
            {working ? (
              <span
                className="pointer-events-none absolute top-2.5 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-xs text-grey-500"
                data-testid="lab-working"
              >
                <Loader2 className="size-3.5 animate-spin" /> Working it out
              </span>
            ) : null}
            {stale ? (
              <span className="pointer-events-none absolute inset-0 bg-white/45" />
            ) : null}
            {lab.view.yaw || lab.view.pitch ? (
              <button
                type="button"
                className="absolute top-2.5 right-2.5 rounded-full bg-white/90 px-2.5 py-1 text-xs font-medium text-grey-900 hover:bg-white"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() =>
                  setLab((l) => ({ ...l, view: { yaw: 0, pitch: 0 } }))
                }
                data-testid="lab-view-reset"
              >
                Side on
              </button>
            ) : null}
            {!readOnly && (tool !== "select" || first) ? (
              <span
                className="pointer-events-none absolute bottom-2.5 left-2.5 max-w-[80%] rounded-lg bg-grey-900/85 px-2.5 py-1.5 text-xs text-white"
                data-testid="lab-hint"
              >
                {hint}
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setPlaying((p) => !p)}
              data-testid="lab-play"
              aria-label={playing ? "Pause" : "Play"}
            >
              {playing ? <Pause /> : <Play />}
              {playing ? "Pause" : "Play"}
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              onClick={restart}
              aria-label="Start again"
              title="Start again"
            >
              <RotateCcw />
            </Button>
            <Slider
              min={0}
              max={Math.max(shown.duration, 0.01)}
              step={Math.max(shown.duration, 0.01) / 500}
              value={Math.min(time, shown.duration)}
              onValueChange={seek}
              aria-label="Time"
              data-testid="lab-scrub"
              className="flex-1"
            />
            <select
              value={lab.speed}
              onChange={(e) =>
                setLab((l) => ({ ...l, speed: Number(e.target.value) }))
              }
              aria-label="Speed"
              data-testid="lab-speed"
              className="h-8 rounded-lg border bg-background px-2 text-sm"
            >
              {SPEEDS.map((s) => (
                <option key={s} value={s}>
                  {s}×
                </option>
              ))}
            </select>
          </div>

          {error ? (
            <div
              className="rounded-lg border border-[#f0c4b8] bg-[#fdf1ed] px-3.5 py-2.5 text-sm text-[#8a2f17]"
              data-testid="lab-error"
              role="status"
            >
              <strong className="font-semibold">
                {error.line !== null ? `Line ${error.line}` : "The code"}
                {error.t !== null
                  ? `, at t = ${fmtT(error.t)} ${runTimeUnit(shown)}`
                  : ""}
                :
              </strong>{" "}
              {error.message}
              {stale
                ? " The experiment shows the last version that worked."
                : ""}
              {error.line !== null ? (
                <button
                  type="button"
                  className="ml-2 underline underline-offset-2"
                  onClick={() => {
                    setPane("code");
                    const v = cm.current;
                    if (v && error.line! <= v.state.doc.lines) {
                      const line = v.state.doc.line(error.line!);
                      v.dispatch({
                        selection: { anchor: line.from },
                        effects: EditorView.scrollIntoView(line.from, {
                          y: "center",
                        }),
                      });
                      requestAnimationFrame(() => v.focus());
                    }
                  }}
                >
                  Show me
                </button>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex min-w-0 items-center gap-2 text-sm">
              Graph
              <select
                value={graphKey}
                onChange={(e) =>
                  setLab((l) => ({ ...l, graph: e.target.value }))
                }
                aria-label="Graph"
                data-testid="lab-graph-select"
                className="h-8 max-w-60 min-w-0 rounded-lg border bg-background px-2 text-sm"
              >
                {quantities.map((q) => (
                  <option key={q.key} value={q.key}>
                    {q.label}
                  </option>
                ))}
                <option value="none">No graph</option>
              </select>
            </label>
            <span className="flex items-center gap-4 text-sm">
              <label className="flex items-center gap-2">
                Trails
                <Switch
                  checked={lab.trail}
                  onCheckedChange={(v) => setLab((l) => ({ ...l, trail: v }))}
                  data-testid="lab-trail"
                />
              </label>
              <label className="flex items-center gap-2">
                Arrows
                <Switch
                  checked={lab.vectors}
                  onCheckedChange={(v) => setLab((l) => ({ ...l, vectors: v }))}
                  data-testid="lab-vectors"
                />
              </label>
            </span>
          </div>
          {graphKey !== "none" ? (
            <canvas
              ref={graphRef}
              className="h-44 w-full rounded-lg border bg-white"
              data-testid="lab-graph"
            />
          ) : null}

          {shown.readouts.length ? (
            <dl
              className="grid gap-1.5 rounded-lg bg-muted p-3 text-sm sm:grid-cols-2 sm:gap-x-6"
              data-testid="lab-readouts"
            >
              {shown.readouts.map((r) => (
                <div key={r.label} className="flex justify-between gap-3">
                  <dt className="text-grey-500">{r.label}</dt>
                  <dd className="text-right font-medium">{r.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {shown.output.length ? (
            <pre
              className="max-h-32 overflow-auto rounded-lg bg-[#1f1e24] p-3 font-mono text-xs leading-relaxed text-[#ebeae7]"
              data-testid="lab-output"
            >
              {shown.output.join("\n")}
            </pre>
          ) : null}
        </div>

        <div className="grid min-w-0 content-start gap-4">
          <Tabs
            value={pane}
            onValueChange={(v) => setPane(v as "build" | "code")}
          >
            <TabList>
              <Tab value="build" data-testid="lab-tab-build">
                Build
              </Tab>
              <Tab value="code" data-testid="lab-tab-code">
                Lua code
              </Tab>
            </TabList>
          </Tabs>

          {/* The code is always there (hidden while building), so its undo history has everything. */}
          <div className={cn("grid gap-3", pane !== "code" && "hidden")}>
            <div
              ref={mountCode}
              className="h-[min(560px,60vh)] overflow-hidden rounded-lg bg-[#1f1e24]"
            />
            <button
              type="button"
              className="justify-self-start text-sm text-grey-500 underline underline-offset-2 hover:text-grey-900"
              onClick={() => setShowRef((v) => !v)}
              data-testid="lab-reference-toggle"
            >
              {showRef ? "Hide" : "Show"} what the code can use
            </button>
            {showRef ? (
              <dl className="grid gap-2.5 text-sm" data-testid="lab-reference">
                {LAB_REFERENCE.map((r) => (
                  <div key={r.name}>
                    <dt className="font-mono text-xs break-words text-grey-900">
                      {r.sig}
                    </dt>
                    <dd className="text-grey-500">{r.doc}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>

          {pane === "build" ? (
            <div className="grid gap-4">
              <div
                className="grid grid-cols-4 gap-1.5"
                role="group"
                aria-label="Toolbox"
              >
                {TOOLS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    disabled={readOnly}
                    aria-pressed={tool === t.id}
                    data-testid={`lab-tool-${t.id}`}
                    title={t.hint}
                    onClick={() => {
                      setTool(t.id);
                      setFirst(null);
                      setNote(null);
                      if (t.id !== "select") toStart();
                    }}
                    className={cn(
                      "flex flex-col items-center gap-1 rounded-lg border px-1 py-2 text-xs font-medium transition-colors [&_svg]:size-4",
                      tool === t.id
                        ? "border-grey-900 bg-grey-900 text-white"
                        : "bg-card hover:bg-muted",
                    )}
                  >
                    {t.icon}
                    {t.label}
                  </button>
                ))}
              </div>
              {note ? (
                <p
                  className="rounded-lg bg-muted px-3 py-2 text-sm text-grey-900"
                  data-testid="lab-note"
                >
                  {note}
                </p>
              ) : null}

              {selBody ? (
                <BodyPanel
                  body={selBody}
                  part={selPart}
                  at={bodyAt0(selBody.name)}
                  readOnly={readOnly}
                  set={(changes, group) => {
                    const part = partFor(
                      findParts(codeRef.current),
                      selBody.name,
                    );
                    if (part) {
                      toStart();
                      apply(setFields(codeRef.current, part, changes), group);
                    }
                  }}
                  onDelete={deleteSelected}
                  onClose={() => setSelected(null)}
                />
              ) : (
                <WorldPanel
                  value={worldValue}
                  readOnly={readOnly}
                  set={(changes, group) => {
                    toStart();
                    apply(setWorld(codeRef.current, changes), group);
                  }}
                />
              )}

              {ties.length ? (
                <div
                  className="grid gap-2 border-t pt-4"
                  data-testid="lab-ties"
                >
                  <h3 className="text-sm font-medium">
                    Springs, rods and pushes
                  </h3>
                  {ties.map((p) => (
                    <TieRow
                      key={`${p.kind}-${p.from}`}
                      part={p}
                      readOnly={readOnly}
                      set={(changes, group) => {
                        const now = findParts(codeRef.current).find(
                          (x) => x.kind === p.kind && x.from === p.from,
                        );
                        if (now)
                          apply(
                            setFields(codeRef.current, now, changes),
                            group,
                          );
                      }}
                      onDelete={() => edit(removePart(codeRef.current, p))}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <p className="flex items-center gap-1.5 text-xs text-grey-500">
        <RotateCw className="size-3.5" /> Drag empty space to turn the view.
        Space plays and pauses. Delete removes what&apos;s selected.
      </p>
    </div>
  );
}

// ------------------------------------------------------------ the side panels

type Set = (
  changes: Record<string, number | string | boolean | null>,
  group?: boolean,
) => void;

function NumberRow({
  label,
  unit,
  value,
  min,
  max,
  step,
  onChange,
  disabled,
  testid,
}: {
  label: string;
  unit: string;
  value: number | undefined;
  min: number;
  max: number;
  step: number;
  onChange: (v: number, group: boolean) => void;
  disabled?: boolean;
  testid: string;
}) {
  // What's typed, while the box has the focus; otherwise the value itself.
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? (value === undefined ? "" : numText(value));
  return (
    <label className="grid min-w-0 gap-1.5">
      <span className="flex items-baseline justify-between gap-2 text-sm">
        <span className="truncate font-medium">{label}</span>
        <span className="flex items-baseline gap-1">
          <Input
            value={text}
            disabled={disabled || value === undefined}
            onFocus={(e) => {
              setDraft(text);
              // Typing replaces the number.
              const box = e.currentTarget;
              requestAnimationFrame(() => box.select());
            }}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              const v = Number(text);
              // Typed numbers may go past the slider's ends, within reason.
              if (text.trim() !== "" && Number.isFinite(v) && v !== value)
                onChange(
                  Math.min(max * 100, Math.max(min < 0 ? min * 100 : min, v)),
                  false,
                );
              setDraft(null);
            }}
            onKeyDown={(e) =>
              e.key === "Enter" && (e.target as HTMLInputElement).blur()
            }
            className="h-7 w-16 px-2 text-right font-mono text-xs"
            data-testid={`lab-prop-${testid}`}
            aria-label={label}
          />
          {unit ? <span className="text-xs text-grey-500">{unit}</span> : null}
        </span>
      </span>
      {value === undefined ? (
        <span className="text-xs text-grey-500">Worked out in the code.</span>
      ) : (
        <Slider
          min={min}
          max={max}
          step={step}
          value={Math.min(max, Math.max(min, value))}
          disabled={disabled}
          onValueChange={(v) => onChange(v, true)}
          aria-label={`${label} slider`}
        />
      )}
    </label>
  );
}

function field(
  part: Part | null,
  key: string,
  actual: number,
): number | undefined {
  if (!part) return actual;
  const f = part.fields.find((x) => x.key === key);
  if (!f) return actual;
  return typeof f.value === "number" ? f.value : undefined;
}

function BodyPanel({
  body,
  part,
  at,
  readOnly,
  set,
  onDelete,
  onClose,
}: {
  body: BodyInfo;
  part: Part | null;
  at: { x: number; y: number; vx: number; vy: number } | null;
  readOnly: boolean;
  set: Set;
  onDelete: () => void;
  onClose: () => void;
}) {
  const locked = readOnly || !part;
  const angleField = part?.fields.find((f) => f.key === "angle");
  const colorField = part?.fields.find((f) => f.key === "color");
  const color =
    typeof colorField?.value === "string" ? colorField.value : body.color;
  const fixedField = part?.fields.find((f) => f.key === "fixed");
  const fixed =
    typeof fixedField?.value === "boolean" ? fixedField.value : body.fixed;
  const bounce = part?.fields.find((f) => f.key === "bounce");
  const friction = part?.fields.find((f) => f.key === "friction");
  return (
    <div className="grid gap-3.5" data-testid="lab-body-panel">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-medium">
          {body.shape === "ball" ? "Ball" : "Box"}{" "}
          <span className="font-mono text-sm text-grey-500">“{body.name}”</span>
        </h3>
        <span className="flex gap-1">
          <Button
            size="icon-sm"
            variant="ghost"
            onClick={onDelete}
            disabled={locked}
            aria-label="Delete"
            title="Delete"
            data-testid="lab-delete"
          >
            <Trash2 />
          </Button>
          <Button size="sm" variant="ghost" onClick={onClose}>
            Done
          </Button>
        </span>
      </div>
      {!part ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm text-grey-900">
          This one is made by the code while it runs, so change it in the code.
        </p>
      ) : null}
      <p className="-mb-2 text-sm font-medium">Where it starts</p>
      <div className="grid grid-cols-2 gap-3">
        <NumberRow
          label="Across"
          unit="m"
          value={field(part, "x", at?.x ?? 0)}
          min={-20}
          max={20}
          step={0.05}
          onChange={(v, g) => set({ x: v }, g)}
          disabled={locked}
          testid="x"
        />
        <NumberRow
          label="Up"
          unit="m"
          value={field(part, "y", at?.y ?? 0)}
          min={-10}
          max={20}
          step={0.05}
          onChange={(v, g) => set({ y: v }, g)}
          disabled={locked}
          testid="y"
        />
      </div>
      {body.shape === "ball" ? (
        <NumberRow
          label="Radius"
          unit="m"
          value={field(part, "radius", body.w / 2)}
          min={0.02}
          max={2}
          step={0.01}
          onChange={(v, g) => set({ radius: v }, g)}
          disabled={locked}
          testid="radius"
        />
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <NumberRow
            label="Width"
            unit="m"
            value={field(part, "width", body.w)}
            min={0.05}
            max={10}
            step={0.05}
            onChange={(v, g) => set({ width: v }, g)}
            disabled={locked}
            testid="width"
          />
          <NumberRow
            label="Height"
            unit="m"
            value={field(part, "height", body.h)}
            min={0.05}
            max={10}
            step={0.05}
            onChange={(v, g) => set({ height: v }, g)}
            disabled={locked}
            testid="height"
          />
        </div>
      )}
      {body.shape === "box" ? (
        <NumberRow
          label="Tilt"
          unit="°"
          value={
            angleField
              ? typeof angleField.value === "number"
                ? angleField.value
                : undefined
              : 0
          }
          min={-90}
          max={90}
          step={1}
          onChange={(v, g) => set({ angle: v === 0 ? null : v }, g)}
          disabled={locked}
          testid="angle"
        />
      ) : null}
      <label className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium">Fixed in place</span>
        <Switch
          checked={fixed}
          onCheckedChange={(v) => set({ fixed: v ? true : null })}
          disabled={locked}
          data-testid="lab-prop-fixed"
        />
      </label>
      {!fixed ? (
        <>
          <NumberRow
            label="Mass"
            unit="kg"
            value={field(part, "mass", body.mass)}
            min={0.1}
            max={20}
            step={0.1}
            onChange={(v, g) => set({ mass: v }, g)}
            disabled={locked}
            testid="mass"
          />
          <p className="-mb-2 text-sm font-medium">Starting velocity</p>
          <div className="grid grid-cols-2 gap-3">
            <NumberRow
              label="Across"
              unit="m/s"
              value={field(part, "vx", at?.vx ?? 0)}
              min={-30}
              max={30}
              step={0.1}
              onChange={(v, g) => set({ vx: v === 0 ? null : v }, g)}
              disabled={locked}
              testid="vx"
            />
            <NumberRow
              label="Up"
              unit="m/s"
              value={field(part, "vy", at?.vy ?? 0)}
              min={-30}
              max={30}
              step={0.1}
              onChange={(v, g) => set({ vy: v === 0 ? null : v }, g)}
              disabled={locked}
              testid="vy"
            />
          </div>
        </>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <NumberRow
          label="Bounce"
          unit=""
          value={
            bounce
              ? typeof bounce.value === "number"
                ? bounce.value
                : undefined
              : 0.3
          }
          min={0}
          max={1}
          step={0.05}
          onChange={(v, g) => set({ bounce: v }, g)}
          disabled={locked}
          testid="bounce"
        />
        <NumberRow
          label="Friction"
          unit=""
          value={
            friction
              ? typeof friction.value === "number"
                ? friction.value
                : undefined
              : 0.3
          }
          min={0}
          max={1}
          step={0.05}
          onChange={(v, g) => set({ friction: v }, g)}
          disabled={locked}
          testid="friction"
        />
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Colour">
        {Object.entries(BODY_COLORS).map(([name, hex]) => (
          <button
            key={name}
            type="button"
            disabled={locked}
            onClick={() => set({ color: name })}
            aria-label={name}
            aria-pressed={color === name}
            title={name}
            className={cn(
              "size-6 rounded-full border-2",
              color === name ? "border-grey-900" : "border-transparent",
            )}
            style={{ backgroundColor: hex }}
          />
        ))}
      </div>
      {!fixed && !locked ? (
        <p className="flex items-start gap-1.5 text-xs text-grey-500">
          <ArrowRight className="mt-0.5 size-3.5 shrink-0" /> Pull the blue
          handle in the view to set how fast it starts.
        </p>
      ) : null}
    </div>
  );
}

function WorldPanel({
  value,
  readOnly,
  set,
}: {
  value: (
    key: string,
    def: number | boolean,
  ) => number | string | boolean | undefined;
  readOnly: boolean;
  set: Set;
}) {
  const g = value("gravity", 9.81);
  const num = (v: number | string | boolean | undefined) =>
    typeof v === "number" ? v : undefined;
  return (
    <div className="grid gap-3.5" data-testid="lab-world-panel">
      <h3 className="font-medium">The world</h3>
      <NumberRow
        label="Gravity"
        unit="m/s²"
        value={num(g)}
        min={0}
        max={25}
        step={0.01}
        onChange={(v, grp) => set({ gravity: v }, grp)}
        disabled={readOnly}
        testid="gravity"
      />
      <span className="-mt-2 flex flex-wrap gap-1">
        {[{ label: "None", g: 0 }, ...GRAVITY_PRESETS].map((p) => (
          <button
            key={p.label}
            type="button"
            disabled={readOnly}
            onClick={() => set({ gravity: p.g })}
            className={cn(
              "rounded-full border px-2 py-0.5 text-xs",
              typeof g === "number" && Math.abs(g - p.g) < 0.005
                ? "border-grey-900 bg-grey-900 text-white"
                : "hover:bg-muted",
            )}
            data-testid={`lab-gravity-${p.label.toLowerCase()}`}
          >
            {p.label}
          </button>
        ))}
      </span>
      <NumberRow
        label="Runs for"
        unit="s"
        value={num(value("duration", 6))}
        min={1}
        max={60}
        step={0.5}
        onChange={(v, grp) => set({ duration: v }, grp)}
        disabled={readOnly}
        testid="duration"
      />
      <NumberRow
        label="Air resistance"
        unit="1/m"
        value={num(value("air", 0))}
        min={0}
        max={0.2}
        step={0.002}
        onChange={(v, grp) => set({ air: v === 0 ? null : v }, grp)}
        disabled={readOnly}
        testid="air"
      />
      <label className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium">Ground</span>
        <Switch
          checked={value("ground", true) !== false}
          onCheckedChange={(v) => set({ ground: v ? null : false })}
          disabled={readOnly}
          data-testid="lab-world-ground"
        />
      </label>
      <p className="text-xs text-grey-500">
        Pick a tool to add things, or click something in the experiment to
        change it.
      </p>
    </div>
  );
}

function TieRow({
  part,
  readOnly,
  set,
  onDelete,
}: {
  part: Part;
  readOnly: boolean;
  set: Set;
  onDelete: () => void;
}) {
  const v = (k: string) => part.fields.find((f) => f.key === k)?.value;
  const title =
    part.kind === "force"
      ? `Push on ${String(v("on") ?? "?")}`
      : `${part.kind === "spring" ? "Spring" : "Rod"}: ${String(v("a") ?? "?")} to ${v("b") !== undefined ? String(v("b")) : "a point"}`;
  const nums: {
    key: string;
    label: string;
    unit: string;
    min: number;
    max: number;
    step: number;
    def: number;
  }[] =
    part.kind === "spring"
      ? [
          {
            key: "k",
            label: "Stiffness",
            unit: "N/m",
            min: 1,
            max: 200,
            step: 1,
            def: 20,
          },
          {
            key: "damping",
            label: "Damping",
            unit: "kg/s",
            min: 0,
            max: 10,
            step: 0.1,
            def: 0,
          },
        ]
      : part.kind === "force"
        ? [
            {
              key: "fx",
              label: "Across",
              unit: "N",
              min: -50,
              max: 50,
              step: 0.5,
              def: 0,
            },
            {
              key: "fy",
              label: "Up",
              unit: "N",
              min: -50,
              max: 50,
              step: 0.5,
              def: 0,
            },
          ]
        : [];
  return (
    <div
      className="grid gap-2 rounded-lg border p-2.5"
      data-testid={`lab-tie-${part.kind}`}
    >
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium">{title}</span>
        <Button
          size="icon-sm"
          variant="ghost"
          onClick={onDelete}
          disabled={readOnly}
          aria-label={`Delete ${part.kind}`}
          title="Delete"
        >
          <Trash2 />
        </Button>
      </div>
      {nums.length ? (
        <div className="grid gap-3">
          {nums.map((n) => {
            const raw = v(n.key);
            return (
              <NumberRow
                key={n.key}
                label={n.label}
                unit={n.unit}
                value={
                  raw === undefined
                    ? n.def
                    : typeof raw === "number"
                      ? raw
                      : undefined
                }
                min={n.min}
                max={n.max}
                step={n.step}
                onChange={(x, g) => set({ [n.key]: x }, g)}
                disabled={readOnly}
                testid={`${part.kind}-${n.key}`}
              />
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
