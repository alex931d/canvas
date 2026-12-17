"use client";

import { SidePanel } from "@/components/kit";
import {
  STENCIL_GROUPS,
  STENCIL_KINDS,
  STENCILS,
  stencilPath,
  type StencilKind,
} from "@/lib/canvas/stencils";

/** What a stencil dragged from the panel carries (the board places it where it's dropped). */
export const STENCIL_MIME = "application/x-canvas-stencil";

/**
 * Science stencils (src/lib/canvas/stencils.ts): click one to put it in the
 * middle of the view, or drag it to where it goes. The board stays usable
 * while the panel is open.
 */
export function StencilPanel({
  open,
  onOpenChange,
  canInsert,
  onInsert,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canInsert: boolean;
  onInsert: (kind: StencilKind) => void;
}) {
  return (
    <SidePanel
      open={open}
      onOpenChange={onOpenChange}
      modal={false}
      title="Science stencils"
      description="Click one to add it, or drag it onto the board. They take your shape colour, line width and sketchy style, and resize like any shape."
      className="overflow-y-auto sm:max-w-[420px]"
      onInteractOutside={(e) => e.preventDefault()}
      data-scrollable
      data-testid="stencil-panel"
    >
      <div className="flex flex-col gap-6 px-5 pb-6">
        {STENCIL_GROUPS.map((g) => (
          <section key={g.id} aria-labelledby={`stencils-${g.id}`}>
            <h3 id={`stencils-${g.id}`} className="mb-2 text-sm font-bold">
              {g.label}
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {STENCIL_KINDS.filter((k) => STENCILS[k].group === g.id).map(
                (k) => (
                  <button
                    key={k}
                    type="button"
                    disabled={!canInsert}
                    draggable={canInsert}
                    onDragStart={(e) => {
                      e.dataTransfer.setData(STENCIL_MIME, k);
                      e.dataTransfer.effectAllowed = "copy";
                    }}
                    onClick={() => onInsert(k)}
                    data-testid={`stencil-${k}`}
                    className="flex cursor-grab flex-col items-center gap-1.5 rounded-lg border bg-card p-2 text-center text-xs leading-tight hover:border-green hover:bg-green/5 focus-visible:outline-2 focus-visible:outline-green active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <StencilPreview kind={k} />
                    {STENCILS[k].label}
                  </button>
                ),
              )}
            </div>
          </section>
        ))}
      </div>
    </SidePanel>
  );
}

function StencilPreview({ kind }: { kind: StencilKind }) {
  const { w, h } = STENCILS[kind];
  const s = Math.min(84 / w, 56 / h);
  const pw = w * s,
    ph = h * s;
  return (
    <svg
      width="96"
      height="64"
      viewBox="-6 -6 96 68"
      aria-hidden
      className="text-foreground"
    >
      <path
        d={stencilPath(kind, (84 - pw) / 2, (56 - ph) / 2, pw, ph)}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
