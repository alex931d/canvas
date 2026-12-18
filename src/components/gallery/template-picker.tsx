"use client";

import { useMemo } from "react";
import { Dialog, DialogContent } from "@/components/kit";
import { exportRegion, renderRegion } from "@/lib/canvas/render";
import { TEMPLATES, type TemplateId } from "@/lib/canvas/templates";
import { cn } from "@/lib/utils";

/** A small picture of each template, drawn by the canvas's own renderer. */
function usePreviews(open: boolean) {
  return useMemo(() => {
    if (!open || typeof document === "undefined")
      return new Map<TemplateId, string>();
    const out = new Map<TemplateId, string>();
    for (const t of TEMPLATES) {
      const data = t.build();
      if (!data.elements.length) continue;
      const region = exportRegion(data.elements, 24);
      const scale = Math.min(280 / region.w, 180 / region.h);
      try {
        out.set(
          t.id,
          renderRegion({
            elements: data.elements,
            background: data.background,
            region,
            scale,
            // paper: null draws frames' own paper (the axes' graph paper).
            env: { getImage: () => null, paper: null },
          }).toDataURL("image/png"),
        );
      } catch {
        // No picture; the card still works.
      }
    }
    return out;
  }, [open]);
}

/**
 * Choose how a new board starts: blank, or laid out as Cornell notes, a
 * problem set, a proof, a lab report, a week planner, coordinate axes, the
 * unit circle or the periodic table.
 */
export function TemplatePicker({
  open,
  onOpenChange,
  onPick,
  busy,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (id: TemplateId) => void;
  busy?: TemplateId | null;
}) {
  const previews = usePreviews(open);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="xl"
        title="New board"
        description="Start blank, or with the page already laid out. Everything in a template can be moved and changed."
      >
        <ul
          className="grid grid-cols-2 gap-3 sm:grid-cols-3"
          data-testid="template-picker"
        >
          {TEMPLATES.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => onPick(t.id)}
                disabled={!!busy}
                className={cn(
                  "grid h-full w-full content-start gap-2 rounded-xl border bg-card p-3 text-left transition-colors hover:border-grey-900 focus-visible:ring-[3px] focus-visible:ring-green/45 focus-visible:outline-none disabled:opacity-60",
                  busy === t.id && "border-grey-900",
                )}
                data-testid={`template-${t.id}`}
              >
                <span className="grid h-28 place-items-center overflow-hidden rounded-lg bg-[#f6f4ee]">
                  {previews.get(t.id) ? (
                    // A data URL drawn here; next/image can't optimise these.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={previews.get(t.id)}
                      alt=""
                      className="max-h-full max-w-full"
                    />
                  ) : (
                    <span className="text-3xl text-grey-500" aria-hidden>
                      +
                    </span>
                  )}
                </span>
                <span className="font-semibold">
                  {busy === t.id ? "Opening…" : t.title}
                </span>
                <span className="text-sm leading-snug text-grey-500">
                  {t.blurb}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
