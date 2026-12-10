"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/kit";
import type { LaidNode, MapLayout } from "@/lib/mindmap/layout";
import { presentSteps } from "@/lib/mindmap/study";
import { MapView, type MapViewHandle } from "./map-view";

type Tree = { key: number; label: string; note: string | null; children: Tree[] };
const tree = (n: LaidNode): Tree => ({ key: n.key, label: n.node.label, note: n.node.note, children: n.children.map(tree) });

/**
 * Presenting a mind map: full screen, one branch at a time. The view glides
 * to each branch; what's been covered stays half drawn and what's to come
 * is faint. Arrow keys, Space and the buttons move on; Escape ends it.
 */
export function MapPresenter({ layout, onClose }: { layout: MapLayout; onClose: () => void }) {
  const steps = useMemo(() => presentSteps(tree(layout.root)), [layout]);
  const [i, setI] = useState(0);
  const mapRef = useRef<MapViewHandle>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const step = steps[Math.min(i, steps.length - 1)];
  const look = useMemo(() => ({ fade: (key: number) => step.strength.get(key) ?? 1 }), [step]);

  useEffect(() => {
    const t = setTimeout(() => mapRef.current?.frame(step.frame), 30);
    return () => clearTimeout(t);
  }, [step]);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    const el = wrapRef.current;
    el?.focus();
    el?.requestFullscreen?.().catch(() => {});
    const onFs = () => {
      if (!document.fullscreenElement) onCloseRef.current();
    };
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      document.removeEventListener("fullscreenchange", onFs);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, []);
  const go = (n: number) => setI(Math.max(0, Math.min(steps.length - 1, n)));
  const onKey = (e: React.KeyboardEvent) => {
    if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(e.key)) {
      e.preventDefault();
      if (i === steps.length - 1 && e.key !== " ") return;
      go(i + 1);
    } else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(e.key)) {
      e.preventDefault();
      go(i - 1);
    } else if (e.key === "Home") go(0);
    else if (e.key === "End") go(steps.length - 1);
    // Escape is the editor's: it ends the presentation first.
  };

  return (
    <div
      ref={wrapRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`Presenting ${layout.root.node.label}`}
      onKeyDown={onKey}
      className="fixed inset-0 z-[70] outline-none"
      style={{ background: layout.style.paper }}
      data-testid="mindmap-presenter"
    >
      <MapView ref={mapRef} layout={layout} selected={null} dimmed={false} onSelect={() => {}} onOpen={() => {}} onKeyDown={() => {}} look={look} />

      <div className="pointer-events-none absolute top-5 left-6 max-w-[min(640px,70vw)]">
        <p
          className="w-fit rounded-xl px-4 py-2 text-2xl font-bold shadow-float"
          style={{ background: layout.style.paper, color: layout.style.ink, fontFamily: layout.style.font }}
          aria-live="polite"
          data-testid="mindmap-presenter-title"
        >
          {step.title}
        </p>
        {step.note ? (
          <p className="mt-2 w-fit rounded-lg px-3 py-1.5 text-base" style={{ background: layout.style.paper, color: layout.style.muted }}>
            {step.note}
          </p>
        ) : null}
      </div>

      <div className="absolute bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full border bg-card p-1.5 shadow-float">
        <Button size="icon-md" variant="ghost" onClick={() => go(i - 1)} disabled={i === 0} aria-label="Back (←)">
          <ChevronLeft />
        </Button>
        <span className="min-w-16 text-center text-sm font-bold tabular-nums" data-testid="mindmap-presenter-count">
          {i + 1} / {steps.length}
        </span>
        <Button size="icon-md" variant="ghost" onClick={() => go(i + 1)} disabled={i === steps.length - 1} aria-label="Next (→)" data-testid="mindmap-presenter-next">
          <ChevronRight />
        </Button>
        <span className="mx-1 h-6 w-px bg-border" />
        <Button size="sm" variant="ghost" onClick={onClose} data-testid="mindmap-presenter-close">
          <X /> End
        </Button>
      </div>
    </div>
  );
}
