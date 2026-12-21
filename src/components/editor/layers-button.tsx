"use client";

import { Eye, EyeOff, Layers, PenLine } from "lucide-react";
import { Button, Popover, PopoverContent, PopoverTrigger, Switch, Tip } from "@/components/kit";
import { LAYER_NAMES, LAYER_ORDER, type Layer } from "@/lib/canvas/layers";
import { cn } from "@/lib/utils";

/*
 * The board's layers (src/lib/canvas/layers.ts): which one new work goes on,
 * which ones are hidden on this screen, and, for the owner, whether viewers
 * get the answers. Viewers only see the layers they're sent.
 */

const ABOUT: Record<Layer, string> = {
  sketch: "Everyone who can see the board sees it.",
  answers: "A worksheet's answers. You can keep them from viewers.",
  notes: "Only you and editors ever see these.",
};
const DOT: Record<Layer, string> = { sketch: "bg-grey-900", answers: "bg-green", notes: "bg-[#c99a2e]" };

export function LayersButton({
  counts,
  hidden,
  onHidden,
  active,
  onActive,
  canEdit,
  isOwner,
  answersHidden,
  onAnswersHidden,
}: {
  counts: Record<Layer, number>;
  hidden: ReadonlySet<Layer>;
  onHidden: (layer: Layer, hide: boolean) => void;
  active: Layer;
  onActive?: (layer: Layer) => void;
  canEdit: boolean;
  isOwner: boolean;
  answersHidden: boolean;
  onAnswersHidden?: (hide: boolean) => void;
}) {
  const layers = LAYER_ORDER.filter((l) => canEdit || l === "sketch" || (l === "answers" && counts.answers > 0));
  const marked = active !== "sketch" || hidden.size > 0;
  return (
    <Popover>
      <Tip content={active === "sketch" ? "Layers" : `Layers: drawing on ${LAYER_NAMES[active]}`}>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Layers" className="relative" data-testid="layers-button">
            <Layers />
            {marked ? (
              <span
                aria-hidden
                className={cn("absolute top-1 right-1 size-2 rounded-full ring-2 ring-card", DOT[active === "sketch" ? "answers" : active])}
              />
            ) : null}
          </Button>
        </PopoverTrigger>
      </Tip>
      <PopoverContent align="end" side="top" className="w-80" data-testid="layers-panel">
        <p className="mb-2 font-bold">Layers</p>
        <ul className="grid gap-1">
          {layers.map((l) => {
            const isHidden = hidden.has(l);
            return (
              <li
                key={l}
                className={cn("flex items-center gap-2 rounded-lg px-2 py-1.5", active === l && canEdit && "bg-beige-100")}
                data-testid={`layer-${l}`}
              >
                <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", DOT[l])} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">
                    {LAYER_NAMES[l]} <span className="font-normal text-muted-foreground tabular-nums">{counts[l]}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">{ABOUT[l]}</p>
                </div>
                {canEdit && onActive ? (
                  <Button
                    variant={active === l ? "primary" : "ghost"}
                    size="icon-sm"
                    aria-pressed={active === l}
                    aria-label={`Draw on ${LAYER_NAMES[l]}`}
                    title={`New work goes on ${LAYER_NAMES[l]}`}
                    onClick={() => onActive(l)}
                    data-testid={`layer-draw-${l}`}
                  >
                    <PenLine />
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-pressed={!isHidden}
                  aria-label={`${isHidden ? "Show" : "Hide"} ${LAYER_NAMES[l]}`}
                  title={isHidden ? "Hidden on your screen" : "Shown"}
                  onClick={() => onHidden(l, !isHidden)}
                  data-testid={`layer-eye-${l}`}
                >
                  {isHidden ? <EyeOff /> : <Eye />}
                </Button>
              </li>
            );
          })}
        </ul>
        {canEdit ? (
          <p className="mt-2 text-xs text-muted-foreground">
            Select things and choose <strong>Layer</strong> in the bar above them to move them to another layer.
          </p>
        ) : null}
        {isOwner && onAnswersHidden ? (
          <label className="mt-3 flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-sm">
            <span>
              <span className="font-semibold">Hide answers from viewers</span>
              <span className="block text-xs text-muted-foreground">
                Viewers, the published page and students&apos; copies won&apos;t get them.
              </span>
            </span>
            <Switch checked={answersHidden} onCheckedChange={onAnswersHidden} data-testid="answers-hidden" />
          </label>
        ) : !canEdit && answersHidden ? (
          <p className="mt-3 text-xs text-muted-foreground">The answers on this board are hidden.</p>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
