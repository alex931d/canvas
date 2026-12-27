"use client";

import { BookOpenText, ChartSpline, Check, Layers, ListOrdered, Move, Columns3, Copy, Download, GalleryVerticalEnd, GraduationCap, History, LayoutGrid, Lock, LockOpen, MessageCircleQuestion, Network, NotebookText, Pencil, Play, Repeat2, ScrollText, Sigma, Sparkles, SquareTerminal, Trash2, Zap } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { Button, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/kit";
import { FRAME_PAPERS, PAPER_LABELS, type FramePaper } from "@/lib/canvas/paper";
import { LAYER_NAMES, LAYER_ORDER, type Layer } from "@/lib/canvas/layers";
import { PaperSwatch } from "../zoom-controls";
import type { AssetCache } from "@/lib/canvas/images";
import type { CanvasElement, FlashcardElement, KanbanElement } from "@/lib/canvas/schema";
import { MediaControls } from "../media-controls";

/**
 * The bar above (or below) what's selected: Check math and Flashcard for
 * anything, then what fits the one thing selected (summarise, test or
 * present a frame, flip or edit a flashcard, add a column to a to-do board,
 * edit a text, equation or graph, play a GIF or video), then duplicate and
 * delete. View-only: no changes offered.
 */
export function SelectionToolbar({
  position,
  selected,
  single,
  readOnly,
  images,
  onCheck,
  checkLocked = false,
  onFlashcard,
  onExport,
  onReplay,
  onToMaths,
  onStepThrough,
  layer,
  onGraph,
  graphBusy = false,
  explore,
  onTidy,
  align,
  onSimulate,
  simulateBusy = false,
  onRunCode,
  runCodeBusy = false,
  onTranscript,
  pageLock,
  toMathsBusy = false,
  onAskAi,
  askLocked = false,
  onPresent,
  onRenameFrame,
  onFramePaper,
  onSummarise,
  onTest,
  onMindmap,
  studyLocked = false,
  onFlip,
  onSaveCard,
  onAddColumn,
  onRenameBoard,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  /** Where the bar goes: its top edge, or its bottom edge when `above`. */
  position: { left: number; top: number; above?: boolean };
  selected: readonly string[];
  /** The selected element, when there's exactly one. */
  single: CanvasElement | null;
  readOnly: boolean;
  images: AssetCache | null;
  onCheck: () => void;
  /** Part of the membership, which this person doesn't have: Check math offers it. */
  checkLocked?: boolean;
  onFlashcard?: () => void;
  /** Save a picture or PDF of what's selected (offered for mind maps and frames). */
  onExport?: () => void;
  /** Replay how what's selected was written (offered when it has handwriting). */
  onReplay?: () => void;
  /** Type up the selected handwriting as equations. */
  onToMaths?: () => void;
  /** Show the selected working one line at a time (two lines or more). */
  onStepThrough?: () => void;
  /** The selection's layer (null: more than one), and moving it to another. */
  layer?: { current: Layer | null; move: (layer: Layer) => void } | null;
  /** Graph the selected equation(s) (handwritten or typed). */
  onGraph?: () => void;
  graphBusy?: boolean;
  /** A single graph: drag inside it to move around, scroll to zoom. */
  explore?: { on: boolean; toggle: () => void } | null;
  /** Line the selection up and space it evenly. */
  onTidy?: () => void;
  /** The Align menu (two or more selected). */
  align?: React.ReactNode;
  /** Turn a hand-drawn circuit or force diagram into a live simulation. */
  onSimulate?: () => void;
  simulateBusy?: boolean;
  /** Run code: handwriting (Python or pseudocode), a typed text or a Python block, a step at a time. */
  onRunCode?: () => void;
  runCodeBusy?: boolean;
  /** Open a recording's transcript. */
  onTranscript?: () => void;
  /** Lock a picture in place under the ink, or unlock a frame's pages. */
  pageLock?: { locked: boolean; toggle: () => void } | null;
  toMathsBusy?: boolean;
  /** Ask the AI chat about what's selected. */
  onAskAi?: () => void;
  askLocked?: boolean;
  onPresent?: (frameId: string) => void;
  onRenameFrame?: (frameId: string) => void;
  /** Give a frame its own paper (null: the board's). */
  onFramePaper?: (frame: Extract<CanvasElement, { type: "frame" }>, paper: FramePaper | null) => void;
  /** Summarise the frame's topic, in the study panel. */
  onSummarise?: (frameId: string) => void;
  /** Be tested by the AI on the frame's topic. */
  onTest?: (frameId: string) => void;
  /** Have the AI make a mind map of the frame's topic. */
  onMindmap?: (frameId: string) => void;
  /** Summaries and tests are part of the membership, which this person doesn't have. */
  studyLocked?: boolean;
  onFlip?: (card: FlashcardElement) => void;
  /** Keep a card from the canvas in the study deck. */
  onSaveCard?: (card: FlashcardElement) => void;
  onAddColumn: (board: KanbanElement) => void;
  onRenameBoard: (board: KanbanElement) => void;
  onEdit: (el: CanvasElement) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const el = single;
  const editLabel =
    el?.type === "text"
      ? "Edit text"
      : el?.type === "math"
        ? "Edit equation"
        : el?.type === "graph"
          ? "Edit graph"
          : el?.type === "flashcard"
            ? "Edit card"
            : el?.type === "mindmap"
              ? "Edit mind map"
              : el?.type === "theorem"
                ? "Edit card"
                : el?.type === "code"
                  ? "Edit code"
                  : el?.type === "lab"
                    ? "Edit lab"
                    : el?.type === "sim"
                      ? "Edit simulation"
                      : el?.type === "trace"
                        ? "Step through"
                        : null;
  // Centred over the selection, but kept inside the board: near an edge it slides along.
  const barRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const bar = barRef.current;
    const box = bar?.offsetParent as HTMLElement | null;
    if (!bar || !box) return;
    bar.style.marginLeft = "0px";
    const w = bar.offsetWidth;
    const left = position.left - w / 2;
    const fits = Math.min(Math.max(left, 8), Math.max(8, box.clientWidth - w - 8));
    bar.style.marginLeft = `${Math.round(fits - left)}px`;
    // Above the selection: the bar's bottom edge sits at `top`, however many rows it wraps onto.
    // Never past the top of the board, even when it wraps onto more rows than were allowed for.
    // Below: never under the tool dock, even with more rows than were allowed for.
    const roomBelow = (bar.offsetParent?.clientHeight ?? Infinity) - 84;
    bar.style.marginTop = position.above
      ? `${Math.max(-bar.offsetHeight, 8 - position.top)}px`
      : `${Math.min(0, roomBelow - (position.top + bar.offsetHeight))}px`;
  });
  const lockIcon = studyLocked ? <Lock className="size-3.5 opacity-80" aria-label="Members" /> : null;
  return (
    <div
      ref={barRef}
      role="toolbar"
      aria-label="Selection"
      className="absolute z-20 flex max-w-[calc(100%-1rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-1 rounded-xl border bg-card p-1 shadow-float"
      style={{ left: position.left, top: position.top }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* A mind map has its own AI (in its editor): no math check or chat about it. */}
      {el?.type !== "mindmap" && el?.type !== "lab" && el?.type !== "sim" && el?.type !== "trace" ? (
        <Button size="sm" className="bg-green hover:bg-green/90" onClick={onCheck} data-locked={checkLocked || undefined}>
          <Sparkles /> Check math
          {checkLocked ? <Lock className="size-3.5 opacity-80" aria-label="Members" /> : null}
        </Button>
      ) : null}
      {onAskAi && el?.type !== "mindmap" ? (
        <Button
          size="sm"
          variant="ghost"
          onClick={onAskAi}
          title="Ask the AI about this"
          data-testid="ask-ai"
          data-locked={askLocked || undefined}
        >
          <MessageCircleQuestion /> Ask AI
          {askLocked ? <Lock className="size-3.5 opacity-80" aria-label="Members" /> : null}
        </Button>
      ) : null}
      {pageLock ? (
        <Button
          size="sm"
          variant="ghost"
          onClick={pageLock.toggle}
          title={pageLock.locked ? "Let the page be moved and resized on its own" : "Keep it in place under your writing"}
          data-testid={pageLock.locked ? "unlock-page" : "lock-page"}
        >
          {pageLock.locked ? <LockOpen /> : <Lock />} {pageLock.locked ? "Unlock page" : "Lock in place"}
        </Button>
      ) : null}
      {onTidy ? (
        <Button size="sm" variant="ghost" onClick={onTidy} title="Line these up and space them evenly" data-testid="tidy">
          <LayoutGrid /> Tidy
        </Button>
      ) : null}
      {align}
      {onToMaths ? (
        <Button size="sm" variant="ghost" onClick={onToMaths} disabled={toMathsBusy} title="Type up this handwriting as neat, editable maths" data-testid="to-maths">
          <Sigma /> {toMathsBusy ? "Typing…" : "To maths"}
        </Button>
      ) : null}
      {onSimulate ? (
        <Button size="sm" variant="ghost" onClick={onSimulate} disabled={simulateBusy} title="Turn this circuit or force diagram into a live simulation" data-testid="simulate">
          <Zap /> {simulateBusy ? "Reading…" : "Simulate"}
        </Button>
      ) : null}
      {onRunCode ? (
        <Button size="sm" variant="ghost" onClick={onRunCode} disabled={runCodeBusy} title="Run this code a step at a time and see its variables" data-testid="run-code">
          <SquareTerminal /> {runCodeBusy ? "Reading…" : "Run code"}
        </Button>
      ) : null}
      {onGraph ? (
        <Button size="sm" variant="ghost" onClick={onGraph} disabled={graphBusy} title="Draw a graph of this equation" data-testid="graph-it">
          <ChartSpline /> {graphBusy ? "Reading…" : "Graph it"}
        </Button>
      ) : null}
      {explore ? (
        <Button
          size="sm"
          variant={explore.on ? "primary" : "ghost"}
          onClick={explore.toggle}
          aria-pressed={explore.on}
          title={explore.on ? "Stop exploring: dragging moves the graph again" : "Drag inside the graph to move around, scroll to zoom"}
          data-testid="explore-graph"
        >
          <Move /> {explore.on ? "Exploring" : "Explore"}
        </Button>
      ) : null}
      {layer ? (
        <Menu>
          <MenuTrigger asChild>
            <Button size="sm" variant="ghost" title="Move to another layer" data-testid="selection-layer">
              <Layers /> {layer.current && layer.current !== "sketch" ? LAYER_NAMES[layer.current] : "Layer"}
            </Button>
          </MenuTrigger>
          <MenuContent align="start" className="w-48">
            {LAYER_ORDER.map((l) => (
              <MenuItem key={l} onSelect={() => layer.move(l)} data-testid={`move-to-${l}`}>
                {LAYER_NAMES[l]}
                {layer.current === l ? <Check className="ml-auto" /> : null}
              </MenuItem>
            ))}
          </MenuContent>
        </Menu>
      ) : null}
      {onStepThrough ? (
        <Button size="sm" variant="ghost" onClick={onStepThrough} title="Show this working one line at a time" data-testid="step-through-selection">
          <ListOrdered /> Step through
        </Button>
      ) : null}
      {onReplay ? (
        <Button size="sm" variant="ghost" onClick={onReplay} title="Watch it being written again" data-testid="replay-selection">
          <History /> Replay
        </Button>
      ) : null}
      {onExport && (el?.type === "mindmap" || el?.type === "frame") ? (
        <Button size="sm" variant="ghost" onClick={onExport} title="Save a picture or PDF of this" data-testid="export-selection">
          <Download /> Export
        </Button>
      ) : null}
      {onFlashcard && el?.type !== "frame" && el?.type !== "flashcard" ? (
        <Button size="sm" variant="ghost" onClick={onFlashcard} title="Make a flashcard from this">
          <GalleryVerticalEnd /> Flashcard
        </Button>
      ) : null}

      {el?.type === "frame" ? (
        <>
          {onSummarise ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onSummarise(el.id)}
              title="Summarise this topic and make flashcards"
              data-testid="summarise-frame"
              data-locked={studyLocked || undefined}
            >
              <BookOpenText /> Summarise
              {lockIcon}
            </Button>
          ) : null}
          {onTest ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onTest(el.id)}
              title="The AI tests you on this topic"
              data-testid="test-frame"
              data-locked={studyLocked || undefined}
            >
              <GraduationCap /> Test me
              {lockIcon}
            </Button>
          ) : null}
          {onMindmap && !readOnly ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onMindmap(el.id)}
              title="The AI makes a mind map of this topic"
              data-testid="mindmap-frame"
              data-locked={studyLocked || undefined}
            >
              <Network /> Mind map
              {lockIcon}
            </Button>
          ) : null}
          {onPresent ? (
            <Button size="sm" variant="ghost" onClick={() => onPresent(el.id)} title="Present from this slide">
              <Play /> Present
            </Button>
          ) : null}
          {onFramePaper && !readOnly ? (
            <Menu>
              <MenuTrigger asChild>
                <Button size="sm" variant="ghost" title="This frame's paper" data-testid="frame-paper">
                  <NotebookText /> Paper
                </Button>
              </MenuTrigger>
              <MenuContent align="center" className="w-52">
                {FRAME_PAPERS.map((k) => (
                  <MenuItem key={k} onSelect={() => onFramePaper(el, k)} data-testid={`frame-paper-${k}`}>
                    <PaperSwatch kind={k} /> {PAPER_LABELS[k]}
                    {el.paper === k ? <Check className="ml-auto" aria-label="Chosen" /> : null}
                  </MenuItem>
                ))}
                <MenuSeparator />
                <MenuItem onSelect={() => onFramePaper(el, null)} data-testid="frame-paper-board">
                  <PaperSwatch kind="none" /> The board&apos;s paper
                  {!el.paper ? <Check className="ml-auto" aria-label="Chosen" /> : null}
                </MenuItem>
              </MenuContent>
            </Menu>
          ) : null}
          {onRenameFrame && !readOnly ? (
            <Button size="icon-sm" variant="ghost" aria-label="Rename slide" title="Rename slide" onClick={() => onRenameFrame(el.id)}>
              <Pencil />
            </Button>
          ) : null}
        </>
      ) : null}

      {el?.type === "flashcard" ? (
        <>
          {onFlip && !readOnly ? (
            <Button size="sm" variant="ghost" onClick={() => onFlip(el)} title="Turn the card over (or double-click it)" data-testid="flip-card">
              <Repeat2 /> Flip
            </Button>
          ) : null}
          {onSaveCard ? (
            <Button size="sm" variant="ghost" onClick={() => onSaveCard(el)} title="Keep this card in your study deck" data-testid="save-card">
              <GalleryVerticalEnd /> Save to deck
            </Button>
          ) : null}
        </>
      ) : null}

      {!readOnly && el?.type === "kanban" ? (
        <>
          <Button
            size="sm"
            variant="ghost"
            disabled={el.columns.length >= 6}
            title={el.columns.length >= 6 ? "Boards have up to 6 columns" : undefined}
            onClick={() => onAddColumn(el)}
          >
            <Columns3 /> Add column
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Rename board" title="Rename board" onClick={() => onRenameBoard(el)}>
            <Pencil />
          </Button>
        </>
      ) : null}

      {!readOnly && el && editLabel ? (
        <Button size="icon-sm" variant="ghost" aria-label={editLabel} title={editLabel} onClick={() => onEdit(el)}>
          <Pencil />
        </Button>
      ) : null}

      {images && (el?.type === "gif" || el?.type === "video" || el?.type === "voice") ? <MediaControls el={el} cache={images} /> : null}
      {onTranscript && (el?.type === "video" || el?.type === "voice") && el.transcript?.length ? (
        <Button size="sm" variant="ghost" onClick={onTranscript} title="What was said, line by line" data-testid="open-transcript">
          <ScrollText /> Transcript
        </Button>
      ) : null}

      {selected.length > 0 && !readOnly ? (
        <>
          <Button size="icon-sm" variant="ghost" aria-label="Duplicate" onClick={onDuplicate}>
            <Copy />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Delete selection"
            className="hover:text-destructive"
            onClick={onDelete}
          >
            <Trash2 />
          </Button>
        </>
      ) : null}
    </div>
  );
}
