"use client";

import { Eye, RotateCcw, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/kit";
import { cn } from "@/lib/utils";
import type { MindmapScene, PlayIdea } from "./mindmap-scene";

/*
 * A mind map to play with on the front page, in 3D: the centre is shown and
 * every other idea is a "?" to click open, which grows the ideas under it.
 * Drag to spin it. Where WebGL doesn't work, the same map is a list of
 * buttons that open the same way.
 */

const MAP: PlayIdea = {
  label: "Photosynthesis",
  model: "/models/plant.glb",
  children: [
    { label: "Needs", children: [{ label: "Light" }, { label: "Water" }, { label: "CO₂" }] },
    { label: "Light reactions", children: [{ label: "Chlorophyll" }, { label: "Water is split" }, { label: "Makes ATP" }] },
    { label: "Calvin cycle", children: [{ label: "Fixes CO₂" }, { label: "Makes glucose" }] },
    { label: "Gives off", children: [{ label: "Oxygen" }, { label: "Glucose", model: "/models/avocado.glb" }] },
  ],
};
const count = (i: PlayIdea): number => (i.children ?? []).reduce((t, c) => t + 1 + count(c), 0);
const TOTAL = count(MAP);

type Mode = "loading" | "live" | "plain";

export function MindmapPlayground({ className }: { className?: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<MindmapScene | null>(null);
  const [mode, setMode] = useState<Mode>("loading");
  const [found, setFound] = useState(0);
  const [said, setSaid] = useState("");
  const [pointing, setPointing] = useState(false);

  useEffect(() => {
    const box = boxRef.current;
    const canvas = canvasRef.current;
    if (!box || !canvas) return;
    const probe = document.createElement("canvas");
    if (!(probe.getContext("webgl2") || probe.getContext("webgl"))) {
      // (After this render: the list of buttons instead.)
      void Promise.resolve().then(() => setMode("plain"));
      return;
    }
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let disposed = false;
    let ro: ResizeObserver | null = null;
    let io: IntersectionObserver | null = null;
    // Only once it's near the screen: three.js is big.
    const near = new IntersectionObserver(
      async ([e]) => {
        if (!e.isIntersecting) return;
        near.disconnect();
        const { createMindmapScene } = await import("./mindmap-scene");
        await document.fonts?.load(`700 30px "Public Sans Variable"`).catch(() => {});
        if (disposed) return;
        let scene: MindmapScene;
        try {
          scene = createMindmapScene(
            canvas,
            MAP,
            {
              onReveal: (label, n) => {
                setFound(n);
                setSaid(n === TOTAL ? `${label}. That's all ${TOTAL}!` : `${label}. ${n} of ${TOTAL} found.`);
              },
              onHover: setPointing,
            },
            calm,
          );
        } catch {
          setMode("plain");
          return;
        }
        sceneRef.current = scene;
        const fit = () => {
          const r = box.getBoundingClientRect();
          if (r.width && r.height) scene.resize(r.width, r.height);
        };
        fit();
        ro = new ResizeObserver(fit);
        ro.observe(box);
        io = new IntersectionObserver(([v]) => scene.setRunning(v.isIntersecting));
        io.observe(box);
        setMode("live");
      },
      { rootMargin: "400px" },
    );
    near.observe(box);
    return () => {
      disposed = true;
      near.disconnect();
      ro?.disconnect();
      io?.disconnect();
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, []);

  const done = found === TOTAL;

  return (
    <div className={cn("relative overflow-hidden rounded-2xl border bg-[#fbfaf7] shadow-float", className)} data-testid="mindmap-playground">
      <div
        ref={boxRef}
        className={cn("relative h-[440px] w-full sm:h-[500px]", mode === "plain" && "hidden")}
        style={{ cursor: pointing ? "pointer" : "grab" }}
      >
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full touch-none"
          role="img"
          aria-label="A 3D mind map of photosynthesis. Click a question mark to open the idea. Use Show the next idea to open them in order."
        />
        {mode === "loading" ? <p className="absolute inset-0 grid place-items-center text-sm text-[#6b6a72]">Growing a mind map…</p> : null}
      </div>

      {mode === "plain" ? <PlainMap onFound={(n, label) => (setFound(n), setSaid(`${label}. ${n} of ${TOTAL} found.`))} /> : null}

      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 p-4">
        <p className="rounded-full border border-[#e4e1da] bg-[#fbfaf7]/90 px-3 py-1.5 text-sm font-bold text-[#201f24] tabular-nums" data-testid="mindmap-playground-count">
          {done ? (
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="size-4 text-[#d27a2c]" aria-hidden /> All {TOTAL} found
            </span>
          ) : (
            `${found} of ${TOTAL} ideas found`
          )}
        </p>
        {mode === "live" ? <p className="hidden rounded-full bg-[#fbfaf7]/90 px-3 py-1.5 text-sm text-[#6b6a72] sm:block">Click a ? to open it. Drag to spin.</p> : null}
      </div>
      {mode === "live" ? (
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap justify-center gap-2 px-4 pt-4 pb-7">
          <Button
            size="sm"
            variant="light"
            className="paper"
            onClick={() => {
              const label = sceneRef.current?.revealNext();
              if (!label) setSaid("Open an idea to grow the ones under it.");
            }}
            disabled={done}
            data-testid="mindmap-playground-next"
          >
            <Eye /> Show the next idea
          </Button>
          <Button
            size="sm"
            variant="light"
            className="paper"
            onClick={() => {
              sceneRef.current?.reset();
              setFound(0);
              setSaid("Started again.");
            }}
            disabled={!found}
            data-testid="mindmap-playground-reset"
          >
            <RotateCcw /> Start again
          </Button>
        </div>
      ) : null}
      {mode !== "plain" ? (
        <p className="absolute inset-x-0 bottom-1.5 truncate px-4 text-center text-[10px] text-[#6b6a72]">
          Plant by Rico Cilliers and Eric Chadwick (
          <a className="underline" href="https://creativecommons.org/licenses/by/4.0/" rel="license noreferrer" target="_blank">
            CC BY 4.0
          </a>
          ), avocado by Microsoft, from the{" "}
          <a className="underline" href="https://github.com/KhronosGroup/glTF-Sample-Assets" rel="noreferrer" target="_blank">
            glTF samples
          </a>
        </p>
      ) : null}
      <p className="sr-only" aria-live="polite">
        {said}
      </p>
    </div>
  );
}

/** Without WebGL: the same map as buttons that open. */
function PlainMap({ onFound }: { onFound: (n: number, label: string) => void }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const branch = (i: PlayIdea, path: string, depth: number) => (
    <li key={path} className="grid gap-2">
      {depth === 0 ? (
        <span className="w-fit rounded-full bg-[#201f24] px-4 py-1.5 font-bold text-white">{i.label}</span>
      ) : open.has(path) ? (
        <span className="w-fit rounded-full border-2 border-[#277c78] bg-white px-3 py-1 font-bold text-[#201f24]">{i.label}</span>
      ) : (
        <button
          type="button"
          className="w-fit rounded-full border-2 border-dashed border-[#9a958b] bg-white px-4 py-1 font-bold text-[#6b6a72] hover:border-[#277c78]"
          onClick={() => {
            const next = new Set(open).add(path);
            setOpen(next);
            onFound(next.size, i.label);
          }}
          aria-label="Open this idea"
        >
          ?
        </button>
      )}
      {i.children && (depth === 0 || open.has(path)) ? <ul className="ml-6 grid gap-2 border-l-2 border-[#e4e1da] pl-4">{i.children.map((c, k) => branch(c, `${path}/${k}`, depth + 1))}</ul> : null}
    </li>
  );
  return <ul className="grid gap-2 p-6 pt-16 pb-8">{branch(MAP, "0", 0)}</ul>;
}
