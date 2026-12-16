"use client";

import { Download, LoaderCircle } from "lucide-react";
import { useMemo, useState } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  Select,
  toast,
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/kit";
import {
  exportFile,
  exportPages,
  framesInOrder,
  type ExportBackground,
  type ExportFormat,
  type ExportWhat,
} from "@/lib/canvas/export";
import type { Paper } from "@/lib/canvas/pdf";
import { renderRegion, type RenderEnv } from "@/lib/canvas/render";
import type { CanvasElement } from "@/lib/canvas/schema";

type WhatKind = ExportWhat["kind"];

/** US and Canadian readers print on Letter; everyone else on A4. */
const defaultPaper = (): Paper =>
  /^en-(US|CA)$|^es-US$|^fr-CA$/.test(globalThis.navigator?.language ?? "")
    ? "letter"
    : "a4";

/**
 * Export a drawing to hand in: the whole board, what's selected (a mind map,
 * say), one frame, or every frame as the pages of a PDF; as PNG, JPEG or PDF.
 */
export function ExportDialog({
  open,
  onClose,
  elements,
  background,
  selected,
  env,
  title,
  fileName,
}: {
  open: boolean;
  onClose: () => void;
  elements: readonly CanvasElement[];
  background: string;
  selected: readonly string[];
  env: RenderEnv;
  title: string;
  /** The file's name without its extension. */
  fileName: string;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        size="lg"
        title="Export"
        description="Save a picture or a PDF of your drawing, to hand in or print."
      >
        {open ? (
          <Form
            elements={elements}
            background={background}
            selected={selected}
            env={env}
            title={title}
            fileName={fileName}
            onClose={onClose}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function Form({
  elements,
  background,
  selected,
  env,
  title,
  fileName,
  onClose,
}: {
  elements: readonly CanvasElement[];
  background: string;
  selected: readonly string[];
  env: RenderEnv;
  title: string;
  fileName: string;
  onClose: () => void;
}) {
  const frames = useMemo(() => framesInOrder(elements), [elements]);
  const chosen = useMemo(
    () => elements.filter((e) => selected.includes(e.id)),
    [elements, selected],
  );
  const [kind, setKind] = useState<WhatKind>(
    chosen.length ? "selection" : "board",
  );
  const [pickedFrame, setFrameId] = useState(frames[0]?.id ?? "");
  // The frame picked, or the first if that one's gone.
  const frameId = frames.some((f) => f.id === pickedFrame)
    ? pickedFrame
    : (frames[0]?.id ?? "");
  const [format, setFormat] = useState<ExportFormat>("png");
  const [bg, setBg] = useState<ExportBackground>("board");
  const [paper, setPaper] = useState<Paper>(defaultPaper);
  const [busy, setBusy] = useState(false);

  const what = useMemo<ExportWhat>(
    () => (kind === "frame" ? { kind, id: frameId } : { kind }),
    [kind, frameId],
  );
  const pages = useMemo(
    () => exportPages(elements, what, selected),
    [elements, selected, what],
  );
  // Several pages only make sense as a PDF, and only PNG can be see-through.
  const fmt: ExportFormat = kind === "frames" ? "pdf" : format;
  const background_ = fmt !== "png" && bg === "transparent" ? "white" : bg;

  const selectionName =
    chosen.length === 1
      ? chosen[0].type === "mindmap"
        ? "This mind map"
        : chosen[0].type === "frame"
          ? "This frame"
          : "Selection"
      : "Selection";

  // A small picture of the first page, as it will come out.
  const preview = useMemo(() => {
    const page = pages[0];
    if (!page) return null;
    const scale = Math.min(2, 560 / Math.max(page.region.w, page.region.h, 1));
    const fill =
      background_ === "white"
        ? "#ffffff"
        : background_ === "transparent"
          ? "transparent"
          : background;
    try {
      return renderRegion({
        elements: page.scene,
        background: fill,
        region: page.region,
        scale,
        env,
      }).toDataURL("image/png");
    } catch {
      return null;
    }
  }, [pages, background_, background, env]);

  const save = async () => {
    setBusy(true);
    try {
      const blob = await exportFile({
        pages,
        format: fmt,
        background,
        bg: background_,
        paper,
        env,
        title,
      });
      const part =
        kind === "frame"
          ? `-${pages[0]?.title ?? "frame"}`
          : kind === "selection"
            ? chosen.length === 1 && chosen[0].type === "mindmap"
              ? "-mind-map"
              : "-selection"
            : "";
      const name = `${fileName}${part
        .toLowerCase()
        .replace(/[^\w-]+/g, "-")
        .replace(/-+$/, "")}.${fmt === "jpeg" ? "jpg" : fmt}`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(`Saved ${name}.`);
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't make the file.");
    } finally {
      setBusy(false);
    }
  };

  const row = "flex flex-wrap items-center gap-x-3 gap-y-2 text-sm";
  const label = "w-24 shrink-0 font-semibold";

  return (
    <div className="grid gap-4" data-testid="export-dialog">
      <div className={row}>
        <span className={label}>What</span>
        <ToggleGroup
          value={kind}
          onValueChange={(v) => v && setKind(v as WhatKind)}
          aria-label="What to export"
        >
          <ToggleGroupItem value="board" data-testid="export-what-board">
            Whole board
          </ToggleGroupItem>
          {chosen.length ? (
            <ToggleGroupItem
              value="selection"
              data-testid="export-what-selection"
            >
              {selectionName}
            </ToggleGroupItem>
          ) : null}
          {frames.length ? (
            <ToggleGroupItem value="frame" data-testid="export-what-frame">
              A frame
            </ToggleGroupItem>
          ) : null}
          {frames.length > 1 ? (
            <ToggleGroupItem value="frames" data-testid="export-what-frames">
              All {frames.length} frames
            </ToggleGroupItem>
          ) : null}
        </ToggleGroup>
        {kind === "frame" && frames.length ? (
          <Select
            fieldSize="sm"
            value={frameId}
            onChange={(e) => setFrameId(e.target.value)}
            aria-label="Frame"
            data-testid="export-frame"
            className="w-auto"
          >
            {frames.map((f, i) => (
              <option key={f.id} value={f.id}>
                {i + 1}. {f.title}
              </option>
            ))}
          </Select>
        ) : null}
      </div>

      <div className={row}>
        <span className={label}>Format</span>
        <ToggleGroup
          value={fmt}
          onValueChange={(v) => v && setFormat(v as ExportFormat)}
          aria-label="Format"
        >
          {(["png", "jpeg", "pdf"] as const).map((f) => (
            <ToggleGroupItem
              key={f}
              value={f}
              disabled={kind === "frames" && f !== "pdf"}
              data-testid={`export-format-${f}`}
            >
              {f === "jpeg" ? "JPEG" : f.toUpperCase()}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {kind === "frames" ? (
          <span className="text-muted-foreground">
            One page per frame, in slide order.
          </span>
        ) : null}
      </div>

      <div className={row}>
        <span className={label}>Background</span>
        <ToggleGroup
          value={background_}
          onValueChange={(v) => v && setBg(v as ExportBackground)}
          aria-label="Background"
        >
          <ToggleGroupItem value="board" data-testid="export-bg-board">
            Board
          </ToggleGroupItem>
          <ToggleGroupItem value="white" data-testid="export-bg-white">
            White
          </ToggleGroupItem>
          <ToggleGroupItem
            value="transparent"
            disabled={fmt !== "png"}
            data-testid="export-bg-transparent"
          >
            None
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      {fmt === "pdf" ? (
        <div className={row}>
          <span className={label}>Page</span>
          <ToggleGroup
            value={paper}
            onValueChange={(v) => v && setPaper(v as Paper)}
            aria-label="Page size"
          >
            <ToggleGroupItem value="a4" data-testid="export-paper-a4">
              A4
            </ToggleGroupItem>
            <ToggleGroupItem value="letter" data-testid="export-paper-letter">
              Letter
            </ToggleGroupItem>
            <ToggleGroupItem value="fit" data-testid="export-paper-fit">
              Fit the drawing
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      ) : null}

      <div
        className="grid min-h-40 place-items-center rounded-lg border p-3"
        style={{
          background:
            "repeating-conic-gradient(#f1efe9 0 25%, #fff 0 50%) 0 0 / 16px 16px",
        }}
      >
        {preview ? (
          // A data URL drawn here; next/image can't optimise these.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={preview}
            alt="What the export will look like"
            className="max-h-64 max-w-full rounded shadow-sm"
            data-testid="export-preview"
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            There&apos;s nothing to export yet.
          </p>
        )}
      </div>
      <p
        className="-mt-2 text-sm text-muted-foreground"
        data-testid="export-summary"
      >
        {pages.length > 1
          ? `${pages.length} pages`
          : pages.length
            ? "1 page"
            : "Nothing"}
        {fmt === "pdf"
          ? ` on ${paper === "fit" ? "pages the drawing's shape" : paper === "a4" ? "A4" : "Letter"} paper`
          : ""}
        .
      </p>

      <DialogFooter>
        <Button variant="light" onClick={onClose}>
          Cancel
        </Button>
        <Button
          onClick={() => void save()}
          disabled={!pages.length || busy}
          data-testid="export-download"
        >
          {busy ? <LoaderCircle className="animate-spin" /> : <Download />}{" "}
          Download {fmt === "jpeg" ? "JPEG" : fmt.toUpperCase()}
        </Button>
      </DialogFooter>
    </div>
  );
}
