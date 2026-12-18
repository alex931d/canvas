"use client";

import { Check, Minus, NotebookText, Plus } from "lucide-react";
import { Button, Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuShortcut, MenuTrigger, Tip } from "@/components/kit";
import { BOARD_PAPERS, PAPER_LABELS, type BoardPaper } from "@/lib/canvas/paper";
import { cn } from "@/lib/utils";

export function ZoomControls({
  zoom,
  onZoomIn,
  onZoomOut,
  onZoomTo,
  onFit,
  onFitSelection,
  paper,
  onPaper,
  snap,
  onSnap,
  extra,
}: {
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomTo: (z: number) => void;
  onFit: () => void;
  onFitSelection?: () => void;
  /** The board's paper, and a way to change it (left out when the board can't be changed). */
  paper?: BoardPaper;
  onPaper?: (paper: BoardPaper) => void;
  /** Whether lines, shapes and pen dots snap to graph paper, and a way to switch it. */
  snap?: boolean;
  onSnap?: (on: boolean) => void;
  /** More buttons at the start of the bar (the ruler and protractor). */
  extra?: React.ReactNode;
}) {
  return (
    <div
      className="absolute right-3 bottom-[68px] z-20 flex items-center gap-0.5 rounded-xl border bg-card p-1 shadow-float lg:bottom-3"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {extra}
      {onPaper ? (
        <Menu>
          <Tip content="Paper: dots, lines, squares, graph paper or a chalkboard">
            <MenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Paper" data-testid="paper-button">
                <NotebookText />
              </Button>
            </MenuTrigger>
          </Tip>
          <MenuContent align="end" side="top" className="w-56">
            <MenuLabel>Paper for this board</MenuLabel>
            {BOARD_PAPERS.map((k) => (
              <MenuItem key={k} onSelect={() => onPaper(k)} data-testid={`paper-${k}`}>
                <PaperSwatch kind={k} /> {PAPER_LABELS[k]}
                {paper === k ? <Check className="ml-auto" aria-label="Chosen" /> : null}
              </MenuItem>
            ))}
            {onSnap ? (
              <>
                <MenuSeparator />
                <MenuItem
                  onSelect={(e) => {
                    e.preventDefault();
                    onSnap(!snap);
                  }}
                  data-testid="grid-snap"
                  aria-checked={!!snap}
                  role="menuitemcheckbox"
                >
                  <span className="grid size-[18px] shrink-0 place-items-center">{snap ? <Check className="size-4" aria-hidden /> : null}</span>
                  Snap to graph paper
                </MenuItem>
              </>
            ) : null}
            <MenuSeparator />
            <p className="px-2 py-1.5 text-xs leading-snug text-grey-500">
              A frame can have its own paper: select it and pick one. On graph paper, lines and shapes snap to the squares; hold Alt to draw freely.
            </p>
          </MenuContent>
        </Menu>
      ) : null}
      {extra || onPaper ? <span className="mx-0.5 h-5 w-px bg-border" aria-hidden /> : null}
      <Tip content="Zoom out" shortcut="Ctrl −">
        <Button variant="ghost" size="icon-sm" onClick={onZoomOut} aria-label="Zoom out">
          <Minus />
        </Button>
      </Tip>

      <Menu>
        <MenuTrigger asChild>
          <Button variant="ghost" size="sm" className="w-16 font-semibold tabular-nums" aria-label="Zoom level">
            {Math.round(zoom * 100)}%
          </Button>
        </MenuTrigger>
        <MenuContent align="end" side="top" className="w-52">
          <MenuItem onSelect={onFit}>
            Zoom to fit <MenuShortcut>⇧1</MenuShortcut>
          </MenuItem>
          {onFitSelection ? (
            <MenuItem onSelect={onFitSelection}>
              Zoom to selection <MenuShortcut>⇧2</MenuShortcut>
            </MenuItem>
          ) : null}
          <MenuSeparator />
          {[0.5, 1, 2].map((z) => (
            <MenuItem key={z} onSelect={() => onZoomTo(z)}>
              Zoom to {z * 100}%{z === 1 ? <MenuShortcut>Ctrl 0</MenuShortcut> : null}
            </MenuItem>
          ))}
        </MenuContent>
      </Menu>

      <Tip content="Zoom in" shortcut="Ctrl +">
        <Button variant="ghost" size="icon-sm" onClick={onZoomIn} aria-label="Zoom in">
          <Plus />
        </Button>
      </Tip>
    </div>
  );
}

/** A tiny picture of a kind of paper, for menus. */
export function PaperSwatch({ kind }: { kind: string }) {
  const line = "rgba(70,110,150,.45)";
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden className={cn("shrink-0 rounded-[3px] border", kind === "chalkboard" ? "bg-[#24342e]" : "bg-white")}>
      {kind === "dots" && [4.5, 9, 13.5].flatMap((x) => [4.5, 9, 13.5].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r=".9" fill="#c9c0b7" />))}
      {kind === "lined" && [5, 9, 13].map((y) => <line key={y} x1="2" x2="16" y1={y} y2={y} stroke={line} />)}
      {(kind === "grid" || kind === "graph") &&
        [4.5, 9, 13.5].flatMap((v) => [
          <line key={`h${v}`} x1="1" x2="17" y1={v} y2={v} stroke={line} strokeWidth=".7" />,
          <line key={`v${v}`} y1="1" y2="17" x1={v} x2={v} stroke={line} strokeWidth=".7" />,
        ])}
      {kind === "graph" && (
        <>
          <line x1="1" x2="17" y1="9" y2="9" stroke="#201f24" strokeWidth="1.2" />
          <line y1="1" y2="17" x1="9" x2="9" stroke="#201f24" strokeWidth="1.2" />
        </>
      )}
      {kind === "chalkboard" && <path d="M3.5 12.5c2-3 3.5-5.5 4.5-5.5s.5 3 2 3 2.5-3 4.5-4" fill="none" stroke="#f1eee4" strokeWidth="1.3" strokeLinecap="round" />}
      {kind === "cornell" && (
        <>
          <line x1="1" x2="17" y1="4.5" y2="4.5" stroke={line} />
          <line x1="1" x2="17" y1="13" y2="13" stroke={line} />
          <line x1="6" x2="6" y1="4.5" y2="13" stroke="rgba(201,71,54,.6)" />
        </>
      )}
    </svg>
  );
}
