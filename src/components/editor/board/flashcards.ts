import { DEFAULT_FLASHCARD_COLOR, FLASHCARD_COLORS, FLASHCARD_SIZE } from "@/lib/canvas/flashcard-render";
import type { FlashcardElement } from "@/lib/canvas/schema";
import type { FigurePart } from "@/lib/math/figures";
import { round1 } from "./util";

/*
 * Flashcards put on the board: from the study panel (dragged, or Place all),
 * or a blank one from tool search. Cards are laid out in rows, at a size
 * that reads well at the current zoom.
 */

/** What a card says, wherever it came from. */
export type CardText = { front: string; back: string };

/** The drag-and-drop type cards travel under from the study panel to the board. */
export const CARDS_MIME = "application/x-studiables-cards";

/** Cards in rows of up to `perRow`, starting at 0,0, about 300 by 190 screen pixels each. */
export function flashcardParts(cards: readonly CardText[], z: number, perRow = 3): FigurePart[] {
  const k = 1 / Math.max(0.1, Math.min(z, 4));
  const w = round1(FLASHCARD_SIZE.w * k);
  const h = round1(FLASHCARD_SIZE.h * k);
  const gap = round1(24 * k);
  return cards.slice(0, 60).map((c, i): Omit<FlashcardElement, "id"> => ({
    type: "flashcard",
    x: round1((i % perRow) * (w + gap)),
    y: round1(Math.floor(i / perRow) * (h + gap)),
    w,
    h,
    front: c.front.slice(0, 1000),
    back: c.back.slice(0, 1000),
    side: "front",
    // Neighbouring cards in different colours, so a row is easy to tell apart.
    color: FLASHCARD_COLORS[i % (FLASHCARD_COLORS.length - 1)] ?? DEFAULT_FLASHCARD_COLOR,
  }));
}

/** Cards carried by a drag from the study panel, or null if it isn't one. */
export function readDraggedCards(data: DataTransfer): CardText[] | null {
  try {
    const raw = JSON.parse(data.getData(CARDS_MIME) || "null");
    if (!Array.isArray(raw)) return null;
    const cards = raw
      .filter((c): c is CardText => c && typeof c.front === "string" && typeof c.back === "string")
      .map((c) => ({ front: c.front, back: c.back }));
    return cards.length ? cards : null;
  } catch {
    return null;
  }
}
