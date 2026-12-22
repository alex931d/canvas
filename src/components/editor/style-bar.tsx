"use client";

import { Brush, Check, FlipHorizontal2, Highlighter, PenLine, Plus } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  Separator,
  Slider,
  Toggle,
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/kit";
import type { Brush as BrushKind, FontKind, Sketch } from "@/lib/canvas/schema";
import { SHAPE_KINDS, SHAPE_LABELS, shapePath, type ShapeKind } from "@/lib/canvas/shapes";
import { SYMMETRY_LABELS, SYMMETRY_MODES, type SymmetryMode } from "@/lib/canvas/symmetry";
import { cn } from "@/lib/utils";
import { FRAME_ASPECTS, SWATCHES, isShapeTool, type EraserMode, type FrameAspect, type Style, type Tool } from "./tools";

/** Options for the current tool, floating at the top-left of the board. */
export function StyleBar({
  tool,
  style,
  onChange,
}: {
  tool: Tool;
  style: Style;
  onChange: (patch: Partial<Style>) => void;
}) {
  // The graph tool has its own editor.
  if (tool === "laser" || tool === "spotlight") return null;
  if (tool === "select" || tool === "lasso" || tool === "hand" || tool === "graph" || tool === "numberline" || tool === "coordgrid" || tool === "kanban") return null;
  if (tool === "frame") {
    return (
      <div
        role="toolbar"
        aria-label="Tool options"
        className="absolute top-3 left-3 z-20 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border bg-card px-3 py-2 shadow-float"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <span className="text-xs text-muted-foreground">Shape</span>
        <ToggleGroup
          size="sm"
          value={style.frameAspect}
          onValueChange={(v) => v && onChange({ frameAspect: v as FrameAspect })}
          aria-label="Frame shape"
        >
          {FRAME_ASPECTS.map((a) => (
            <ToggleGroupItem key={a.id} value={a.id} data-testid={`frame-aspect-${a.id}`}>
              {a.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <span className="hidden text-xs text-muted-foreground md:inline">Drag around what the slide shows, or click for one the size of the view.</span>
      </div>
    );
  }
  const textLike = tool === "text" || tool === "equation";

  const sizeKey: keyof Style =
    tool === "eraser"
      ? "eraserSize"
      : tool === "pen"
        ? style.brush === "highlighter"
          ? "highlighterSize"
          : "penSize"
        : textLike
          ? "fontSize"
          : "shapeSize";
  const sizeRange: [number, number] =
    sizeKey === "eraserSize" ? [6, 120] : sizeKey === "highlighterSize" ? [8, 60] : sizeKey === "fontSize" ? [12, 120] : [1, 32];
  const showColors = tool !== "eraser";
  const showSize = !(tool === "eraser" && style.eraserMode === "stroke") && tool !== "fill";

  return (
    <div
      role="toolbar"
      aria-label="Tool options"
      className="absolute top-3 left-3 z-20 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border bg-card px-3 py-2 shadow-float"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {tool === "pen" ? (
        <>
          <ToggleGroup
            size="sm"
            value={style.brush}
            onValueChange={(v) => v && onChange({ brush: v as BrushKind })}
            aria-label="Brush"
          >
            <ToggleGroupItem value="ink" aria-label="Ink (pressure sensitive)" title="Ink: width follows pen pressure">
              <PenLine /> <span className="hidden sm:inline">Ink</span>
            </ToggleGroupItem>
            <ToggleGroupItem value="marker" aria-label="Marker" title="Marker: even width">
              <Brush /> <span className="hidden sm:inline">Marker</span>
            </ToggleGroupItem>
            <ToggleGroupItem value="highlighter" aria-label="Highlighter" title="Highlighter: see-through">
              <Highlighter /> <span className="hidden sm:inline">Highlighter</span>
            </ToggleGroupItem>
          </ToggleGroup>
          <MirrorPicker value={style.symmetry} onChange={(symmetry) => onChange({ symmetry })} />
          <Separator orientation="vertical" className="h-6!" />
        </>
      ) : null}

      {tool === "eraser" ? (
        <>
          <ToggleGroup
            size="sm"
            value={style.eraserMode}
            onValueChange={(v) => v && onChange({ eraserMode: v as EraserMode })}
            aria-label="Eraser mode"
          >
            <ToggleGroupItem value="stroke" title="Removes whole strokes and shapes you touch">
              Whole strokes
            </ToggleGroupItem>
            <ToggleGroupItem value="pixel" title="Rubs out only where you drag">
              Pixels
            </ToggleGroupItem>
          </ToggleGroup>
          {showSize ? <Separator orientation="vertical" className="h-6!" /> : null}
        </>
      ) : null}

      {tool === "text" ? (
        <>
          <ToggleGroup
            size="sm"
            value={style.font}
            onValueChange={(v) => v && onChange({ font: v as FontKind })}
            aria-label="Font"
          >
            <ToggleGroupItem value="hand" className="font-hand text-lg">
              Hand
            </ToggleGroupItem>
            <ToggleGroupItem value="sans">Sans</ToggleGroupItem>
            <ToggleGroupItem value="mono" className="font-mono text-xs">
              Mono
            </ToggleGroupItem>
          </ToggleGroup>
          <Separator orientation="vertical" className="h-6!" />
        </>
      ) : null}

      {showColors ? (
        // Phones: one swatch that opens the palette, to keep the bar to one row.
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Choose colour"
              className="size-7 rounded-full ring-2 ring-grey-900 ring-offset-2 sm:hidden"
              style={{ backgroundColor: style.color }}
            />
          </PopoverTrigger>
          <PopoverContent className="w-auto p-3 sm:hidden" align="start">
            <div className="grid grid-cols-6 gap-2">
              {SWATCHES.map((s) => (
                <button
                  key={s.hex}
                  type="button"
                  aria-label={s.name}
                  aria-pressed={style.color === s.hex}
                  onClick={() => onChange({ color: s.hex })}
                  className="size-8 rounded-full ring-1 ring-black/10 aria-pressed:ring-2 aria-pressed:ring-grey-900 aria-pressed:ring-offset-2"
                  style={{ backgroundColor: s.hex }}
                />
              ))}
              <input
                type="color"
                aria-label="Custom colour"
                value={style.color}
                onChange={(e) => onChange({ color: e.target.value })}
                className="size-8 cursor-pointer rounded-full border-0 bg-transparent p-0"
              />
            </div>
          </PopoverContent>
        </Popover>
      ) : null}

      {showColors ? (
        <div role="group" aria-label="Colour" className="hidden items-center gap-1 sm:flex">
          {SWATCHES.map((s) => (
            <button
              key={s.hex}
              type="button"
              title={s.name}
              aria-label={s.name}
              aria-pressed={style.color === s.hex}
              onClick={() => onChange({ color: s.hex })}
              className={cn(
                "size-6 rounded-full ring-1 ring-black/10 transition-transform hover:scale-110",
                "aria-pressed:ring-2 aria-pressed:ring-grey-900 aria-pressed:ring-offset-2",
              )}
              style={{ backgroundColor: s.hex }}
            />
          ))}
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label="Custom colour"
                title="Custom colour"
                className="grid size-6 place-items-center rounded-full border border-dashed border-beige-500 text-grey-500 hover:text-grey-900"
              >
                <Plus className="size-3.5" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-3" align="start">
              <label className="flex items-center gap-3 text-sm font-medium">
                Custom colour
                <input
                  type="color"
                  value={style.color}
                  onChange={(e) => onChange({ color: e.target.value })}
                  className="h-8 w-12 cursor-pointer rounded border-0 bg-transparent p-0"
                />
              </label>
            </PopoverContent>
          </Popover>
        </div>
      ) : null}

      {showSize ? (
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          {textLike ? "Size" : "Width"}
          <Slider
            className="w-20 sm:w-24"
            min={sizeRange[0]}
            max={sizeRange[1]}
            step={1}
            value={style[sizeKey] as number}
            onValueChange={(v) => onChange({ [sizeKey]: v } as Partial<Style>)}
            aria-label={tool === "text" ? "Text size" : tool === "equation" ? "Equation size" : "Width"}
          />
          <span className="w-6 text-right font-semibold text-foreground tabular-nums">{style[sizeKey] as number}</span>
        </label>
      ) : null}

      {tool === "shape" ? (
        <>
          <Separator orientation="vertical" className="h-6!" />
          <ShapePicker value={style.shapeKind} onChange={(shapeKind) => onChange({ shapeKind })} />
        </>
      ) : null}

      {isShapeTool(tool) ? (
        <>
          <Separator orientation="vertical" className="h-6!" />
          <Toggle
            size="sm"
            pressed={style.sketchy}
            onPressedChange={(v) => onChange({ sketchy: v })}
            title="Hand-drawn look (rough.js)"
          >
            Sketchy
          </Toggle>
          {style.sketchy ? (
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              Rough
              <Slider
                className="w-16"
                min={0.2}
                max={3}
                step={0.1}
                value={style.roughness}
                onValueChange={(v) => onChange({ roughness: v })}
                aria-label="Roughness"
              />
            </label>
          ) : null}
          {tool === "rect" || tool === "ellipse" || tool === "shape" ? (
            <>
              <Toggle size="sm" pressed={style.fill} onPressedChange={(v) => onChange({ fill: v })}>
                Fill
              </Toggle>
              {style.fill && style.sketchy ? (
                <ToggleGroup
                  size="sm"
                  value={style.fillStyle}
                  onValueChange={(v) => v && onChange({ fillStyle: v as Sketch["fillStyle"] })}
                  aria-label="Fill pattern"
                >
                  <ToggleGroupItem value="hachure">Hatch</ToggleGroupItem>
                  <ToggleGroupItem value="cross-hatch">Cross</ToggleGroupItem>
                  <ToggleGroupItem value="solid">Solid</ToggleGroupItem>
                </ToggleGroup>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

/** A small drawing of a shape, for the picker. */
function ShapeIcon({ kind, className }: { kind: ShapeKind; className?: string }) {
  return (
    <svg viewBox="-2 -2 28 28" className={cn("size-5", className)} aria-hidden>
      <path d={shapePath(kind, 0, kind === "arrow-right" || kind === "arrow-left" || kind === "double-arrow" ? 4 : 0, 24, kind.includes("arrow") ? 16 : 24)} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" />
    </svg>
  );
}

/** Which shape the Other shapes tool draws: a grid of them in a popover. */
function ShapePicker({ value, onChange }: { value: ShapeKind; onChange: (k: ShapeKind) => void }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Shape: ${SHAPE_LABELS[value]}`}
          data-testid="shape-picker"
          className="flex h-8 items-center gap-2 rounded-md border px-2 text-xs hover:bg-muted"
        >
          <ShapeIcon kind={value} />
          {SHAPE_LABELS[value]}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-2">
        <div className="grid grid-cols-5 gap-1" role="radiogroup" aria-label="Shape">
          {SHAPE_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={k === value}
              aria-label={SHAPE_LABELS[k]}
              title={SHAPE_LABELS[k]}
              onClick={() => onChange(k)}
              className={cn("grid size-10 place-items-center rounded-md hover:bg-muted", k === value && "bg-muted ring-1 ring-foreground/30")}
            >
              <ShapeIcon kind={k} />
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** The mirror pen: strokes copied across one or two lines, or turned round like a kaleidoscope. */
function MirrorPicker({ value, onChange }: { value: SymmetryMode; onChange: (mode: SymmetryMode) => void }) {
  const on = value !== "off";
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={on ? `Mirror: ${SYMMETRY_LABELS[value]}` : "Mirror"}
          title="Mirror: copy each stroke across a line or round a centre"
          data-testid="mirror-button"
          className={cn(
            "flex h-8 items-center gap-1.5 rounded-md px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-green [&_svg]:size-4",
            on ? "bg-primary text-primary-foreground" : "hover:bg-muted",
          )}
        >
          <FlipHorizontal2 /> <span className="hidden sm:inline">Mirror</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-56 p-1" align="start">
        <p className="px-2 py-1.5 text-xs text-grey-500">Copies each stroke as you draw, round the middle of the view.</p>
        {SYMMETRY_MODES.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onChange(m)}
            data-testid={`mirror-${m}`}
            aria-pressed={value === m}
            className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm outline-none hover:bg-muted focus-visible:bg-muted"
          >
            <MirrorIcon mode={m} />
            <span className="flex-1">{SYMMETRY_LABELS[m]}</span>
            {value === m ? <Check className="size-4 text-green" aria-hidden /> : null}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

/** A little picture of each mirror: its lines through a circle. */
function MirrorIcon({ mode }: { mode: SymmetryMode }) {
  const lines: Record<SymmetryMode, number[]> = { off: [], x: [90], y: [0], xy: [0, 90], r6: [0, 60, 120], r8: [0, 45, 90, 135] };
  return (
    <svg viewBox="0 0 20 20" className="size-4 shrink-0 text-grey-500" aria-hidden>
      <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.2" />
      {mode === "off" ? <path d="M5 15 L15 5" stroke="currentColor" strokeWidth="1.2" /> : null}
      {lines[mode].map((a) => {
        const r = (a * Math.PI) / 180;
        const dx = Math.cos(r) * 8;
        const dy = Math.sin(r) * 8;
        return <path key={a} d={`M${10 - dx} ${10 - dy} L${10 + dx} ${10 + dy}`} stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 1.5" />;
      })}
    </svg>
  );
}
