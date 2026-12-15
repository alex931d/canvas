"use client";

import { Pause, Play, RotateCcw, RotateCw } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  Button,
  Dialog,
  DialogContent,
  Slider,
  Switch,
} from "@/components/kit";
import type { LabElement, LabSim } from "@/lib/canvas/schema";
import { ExperimentTemplates } from "@/lib/lab/custom/templates";
import { newLab } from "@/lib/lab/defaults";
import { drawLabGraph } from "@/lib/lab/graph";
import {
  GRAVITY_PRESETS,
  runTimeScale,
  BuiltInExperiments,
  type Run,
} from "@/lib/lab/physics";
import { cn } from "@/lib/utils";
import { CustomLabPanel } from "./custom-lab";
import type { LabScene } from "./lab-scene";
import { LabScenes } from "./scenes";

const LABS = BuiltInExperiments.shared;

/*
 * A physics lab's editor: the experiment live in 3D (drag to turn it),
 * play, pause and scrub, a slider for each setting, and the graph and
 * numbers that go with it. Cannon runs the physics (src/lib/lab/physics.ts);
 * three.js draws it (lab-scene.ts). Done keeps the settings on the board.
 */

const SPEEDS = [0.25, 0.5, 1, 2] as const;

const fmt = (v: number, step: number) => {
  const digits = step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3;
  return v.toFixed(digits).replace("-", "−");
};

/** The graph under the 3D view, at time t. */
function paintGraph(c: HTMLCanvasElement, run: Run, key: string, t: number) {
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

type LabState = Pick<
  LabElement,
  "sim" | "params" | "graph" | "trail" | "vectors" | "speed" | "view"
>;

/**
 * The lab itself (3D view, transport, settings, graph, readouts), for the
 * editor dialog and for lessons. `fixedSim` hides the experiment picker.
 */
export function LabPanel<T extends LabState>({
  lab,
  setLab,
  readOnly = false,
  fixedSim = false,
  compact = false,
}: {
  lab: T;
  setLab: (update: (l: T) => T) => void;
  readOnly?: boolean;
  fixedSim?: boolean;
  compact?: boolean;
}) {
  const run = useMemo(() => LABS.run(lab.sim, lab.params), [lab.sim, lab.params]);
  const def = LABS.def(lab.sim);
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);

  // Live values the animation loop reads without restarting.
  const live = useRef({ lab, run, playing, time: 0 });
  useLayoutEffect(() => {
    live.current.lab = lab;
    live.current.run = run;
    live.current.playing = playing;
  });

  // The view's box arrives after the dialog mounts: hold it in state so the 3D starts then.
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const graphRef = useRef<HTMLCanvasElement>(null);
  const [no3d, setNo3d] = useState(false);

  // The 3D view: its own renderer, a scene rebuilt when the run changes, and a loop.
  const sceneRef = useRef<LabScene | null>(null);
  useEffect(() => {
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      // Without WebGL there's still the graph and the numbers.
      queueMicrotask(() => setNo3d(true));
      return;
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = "block h-full w-full touch-none";
    renderer.domElement.dataset.testid = "lab-view";
    host.appendChild(renderer.domElement);
    let last = performance.now();
    let raf = 0;
    let builtFor: typeof run | null = null;
    let shownAt = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const { lab: l, run: r, playing: p } = live.current;
      if (builtFor !== r) {
        sceneRef.current?.dispose();
        sceneRef.current = LabScenes.shared.build(r);
        builtFor = r;
      }
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (p) {
        let t = live.current.time + dt * runTimeScale(r) * l.speed;
        // Loop: hold the end a moment, then start again.
        if (t > r.duration + 1.2 * runTimeScale(r) * l.speed) t = 0;
        live.current.time = t;
      }
      const t = Math.min(live.current.time, r.duration);
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (w > 0 && h > 0) {
        renderer.setSize(w, h, false);
        const s = sceneRef.current!;
        s.look(l.view, w / h);
        s.pose(t, { trail: l.trail, vectors: l.vectors });
        renderer.render(s.scene, s.camera);
      }
      if (graphRef.current && l.graph !== "none")
        paintGraph(graphRef.current, r, l.graph, t);
      // The clock and slider follow along a few times a second (React needn't redraw every frame).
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

  // Without 3D, the loop isn't running: draw the graph when things change.
  useEffect(() => {
    if (no3d && graphRef.current && lab.graph !== "none")
      paintGraph(
        graphRef.current,
        run,
        lab.graph,
        Math.min(time, run.duration),
      );
  });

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
  const change = (next: Partial<LabState>) => {
    if (readOnly) return;
    setLab((l) => ({ ...l, ...next }));
  };
  const setParam = (key: string, v: number) =>
    change({ params: { ...lab.params, [key]: v } });
  const pickSim = (sim: LabSim) => {
    if (sim === lab.sim) return;
    change({ ...newLab(sim), speed: lab.speed });
    restart();
  };

  // Drag the view to turn the camera around the experiment.
  const drag = useRef<{
    x: number;
    y: number;
    yaw: number;
    pitch: number;
  } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      yaw: lab.view.yaw,
      pitch: lab.view.pitch,
    };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const yaw = Math.max(-7, Math.min(7, d.yaw - (e.clientX - d.x) * 0.008));
    const pitch = Math.max(
      -2,
      Math.min(2, d.pitch + (e.clientY - d.y) * 0.006),
    );
    setLab((l) => ({ ...l, view: { yaw, pitch } }));
  };
  const onPointerUp = () => (drag.current = null);

  const params = LABS.params(lab.sim, lab.params);
  const shown = Math.min(time, run.duration);

  return (
    <div
      className="grid gap-4"
      onKeyDown={(e) => {
        if (
          e.key === " " &&
          !(
            e.target instanceof HTMLInputElement ||
            e.target instanceof HTMLSelectElement ||
            e.target instanceof HTMLButtonElement ||
            e.target instanceof HTMLTextAreaElement
          )
        ) {
          e.preventDefault();
          setPlaying((p) => !p);
        }
      }}
    >
      {fixedSim ? null : (
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Experiment"
        >
          {LABS.ids.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => pickSim(id)}
              disabled={readOnly}
              aria-pressed={lab.sim === id}
              data-testid={`lab-sim-${id}`}
              className={cn(
                "h-9 rounded-full border px-3.5 text-sm font-medium transition-colors",
                lab.sim === id
                  ? "border-grey-900 bg-grey-900 text-white"
                  : "bg-card hover:bg-muted",
              )}
            >
              {LABS.def(id).title}
            </button>
          ))}
        </div>
      )}

      <div
        className={cn(
          "grid gap-5",
          compact
            ? "md:grid-cols-[minmax(0,1fr)_260px]"
            : "lg:grid-cols-[minmax(0,1fr)_300px]",
        )}
      >
        <div className="grid min-w-0 gap-3">
          <div
            ref={setHost}
            className="paper relative aspect-[16/9] w-full cursor-grab overflow-hidden rounded-lg border bg-[#fbfaf7] active:cursor-grabbing"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            title="Drag to turn it"
          >
            {no3d ? (
              <p className="grid h-full place-items-center p-6 text-center text-sm text-grey-500">
                3D needs WebGL, which this browser has turned off. The graph and
                numbers still work.
              </p>
            ) : null}
            <span
              className="pointer-events-none absolute top-2.5 left-2.5 rounded-full bg-white/90 px-2.5 py-1 font-mono text-xs text-grey-900"
              data-testid="lab-time"
            >
              t = {shown.toFixed(2)} {def.timeUnit}
            </span>
            {lab.view.yaw || lab.view.pitch ? (
              <button
                type="button"
                className="absolute top-2.5 right-2.5 rounded-full bg-white/90 px-2.5 py-1 text-xs font-medium text-grey-900 hover:bg-white"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => change({ view: { yaw: 0, pitch: 0 } })}
                data-testid="lab-view-reset"
              >
                Reset view
              </button>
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
              max={run.duration}
              step={run.duration / 500}
              value={shown}
              onValueChange={seek}
              aria-label="Time"
              data-testid="lab-scrub"
              className="flex-1"
            />
            <select
              value={lab.speed}
              onChange={(e) => change({ speed: Number(e.target.value) })}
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

          {lab.graph !== "none" ? (
            <canvas
              ref={graphRef}
              className="h-48 w-full rounded-lg border bg-white"
              data-testid="lab-graph"
            />
          ) : null}
        </div>

        <div className="grid content-start gap-4">
          <p className="text-sm leading-relaxed text-grey-500">{def.blurb}</p>
          {def.params.map((p) => (
            <label key={p.key} className="grid gap-1.5">
              <span className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium">{p.label}</span>
                <span
                  className="font-mono text-xs text-grey-900"
                  data-testid={`lab-value-${p.key}`}
                >
                  {fmt(params[p.key], p.step)} {p.unit}
                </span>
              </span>
              <Slider
                min={p.min}
                max={p.max}
                step={p.step}
                value={params[p.key]}
                onValueChange={(v) => setParam(p.key, v)}
                disabled={readOnly}
                data-testid={`lab-param-${p.key}`}
              />
              {p.key === "g" ? (
                <span className="flex flex-wrap gap-1">
                  {GRAVITY_PRESETS.map((g) => (
                    <button
                      key={g.label}
                      type="button"
                      disabled={readOnly}
                      onClick={() => setParam("g", g.g)}
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-xs",
                        Math.abs(params.g - g.g) < 0.005
                          ? "border-grey-900 bg-grey-900 text-white"
                          : "hover:bg-muted",
                      )}
                      data-testid={`lab-gravity-${g.label.toLowerCase()}`}
                    >
                      {g.label}
                    </button>
                  ))}
                </span>
              ) : null}
            </label>
          ))}

          <div className="grid gap-2.5 border-t pt-4">
            <label className="flex items-center justify-between gap-2 text-sm">
              Trail
              <Switch
                checked={lab.trail}
                onCheckedChange={(v) => change({ trail: v })}
                disabled={readOnly}
                data-testid="lab-trail"
              />
            </label>
            <label className="flex items-center justify-between gap-2 text-sm">
              Velocity arrows
              <Switch
                checked={lab.vectors}
                onCheckedChange={(v) => change({ vectors: v })}
                disabled={readOnly}
                data-testid="lab-vectors"
              />
            </label>
            <label className="flex items-center justify-between gap-2 text-sm">
              Graph
              <select
                value={lab.graph}
                onChange={(e) => change({ graph: e.target.value })}
                disabled={readOnly}
                aria-label="Graph"
                data-testid="lab-graph-select"
                className="h-8 max-w-44 rounded-lg border bg-background px-2 text-sm"
              >
                {def.quantities.map((q) => (
                  <option key={q.key} value={q.key}>
                    {q.label}
                  </option>
                ))}
                <option value="none">No graph</option>
              </select>
            </label>
          </div>

          <dl
            className="grid gap-1.5 rounded-lg bg-muted p-3 text-sm"
            data-testid="lab-readouts"
          >
            {run.readouts.map((r) => (
              <div key={r.label} className="flex justify-between gap-3">
                <dt className="text-grey-500">{r.label}</dt>
                <dd className="text-right font-medium">{r.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <p className="flex items-center gap-1.5 text-xs text-grey-500">
        <RotateCw className="size-3.5" /> Drag the experiment to turn it. Space
        plays and pauses.
      </p>
    </div>
  );
}

export function LabEditor({
  element,
  readOnly = false,
  onDone,
}: {
  element: LabElement;
  readOnly?: boolean;
  onDone: (next: LabElement) => void;
}) {
  const [lab, setLab] = useState<LabElement>(element);
  const custom = lab.source !== undefined;
  // The custom panel's changes, kept as the same object when nothing changed (it sets the code in an effect).
  type CustomLab = Parameters<typeof CustomLabPanel>[0]["lab"];
  const setCustom = useCallback(
    (update: (l: CustomLab) => CustomLab) =>
      setLab((l) => {
        const cur: CustomLab = { ...l, source: l.source ?? "" };
        const next = update(cur);
        return next === cur ? l : { ...l, ...next };
      }),
    [],
  );
  const close = () =>
    onDone(custom ? lab : { ...lab, params: LABS.params(lab.sim, lab.params) });
  // A lab from before custom experiments: the same experiment as Lua, to build on.
  const makeOwn = () => {
    const { source, graph } = ExperimentTemplates.shared.fromBuiltIn(lab.sim, LABS.params(lab.sim, lab.params));
    setLab((l) => ({ ...l, source, graph, view: { yaw: 0, pitch: 0 } }));
  };
  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent
        title="Physics lab"
        size="xl"
        className="sm:max-w-[min(1240px,calc(100vw-2rem))]"
        // The board's shortcuts stay out of the lab.
        onKeyDown={(e) => e.stopPropagation()}
        data-testid="lab-editor"
      >
        {custom ? (
          <CustomLabPanel lab={{ ...lab, source: lab.source! }} setLab={setCustom} readOnly={readOnly} />
        ) : (
          <LabPanel lab={lab} setLab={setLab} readOnly={readOnly} />
        )}
        <div className="flex items-center justify-end gap-2">
          {!custom && !readOnly ? (
            <Button variant="secondary" onClick={makeOwn} data-testid="lab-make-own">
              Build on it with the toolbox and code
            </Button>
          ) : null}
          <Button onClick={close} data-testid="lab-done">
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
