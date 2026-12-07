"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Button, Label, Textarea } from "@/components/kit";
import { FLASHCARD_COLORS } from "@/lib/canvas/flashcard-render";
import type { FlashcardElement } from "@/lib/canvas/schema";
import { cn } from "@/lib/utils";

/**
 * Popover for a flashcard on the canvas: its question, its answer and its
 * colour. "Done" (or ⌘Enter) saves it as one change; Escape leaves it as it was.
 */
export function FlashcardEditor({
  element,
  style,
  onDone,
  onCancel,
}: {
  element: FlashcardElement;
  style: CSSProperties;
  onDone: (el: FlashcardElement) => void;
  onCancel: () => void;
}) {
  const [front, setFront] = useState(element.front);
  const [back, setBack] = useState(element.back);
  const [color, setColor] = useState(element.color);
  const frontRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = frontRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  const done = () => onDone({ ...element, front: front.trim().slice(0, 1000), back: back.trim().slice(0, 1000), color });

  return (
    <form
      role="dialog"
      aria-label="Edit flashcard"
      data-testid="flashcard-editor"
      className="absolute z-30 flex w-[min(340px,calc(100%-24px))] flex-col gap-3 rounded-xl border bg-card p-3 shadow-float"
      style={style}
      onPointerDown={(e) => e.stopPropagation()}
      onSubmit={(e) => {
        e.preventDefault();
        done();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          onCancel();
        } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          done();
        }
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="card-front">Question</Label>
        <Textarea
          id="card-front"
          ref={frontRef}
          rows={2}
          maxLength={1000}
          value={front}
          onChange={(e) => setFront(e.target.value)}
          placeholder="What is the derivative of x²?"
          data-testid="card-front"
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="card-back">Answer</Label>
        <Textarea
          id="card-back"
          rows={2}
          maxLength={1000}
          value={back}
          onChange={(e) => setBack(e.target.value)}
          placeholder="2x"
          data-testid="card-back"
        />
      </div>
      <div className="flex items-center gap-2" role="radiogroup" aria-label="Card colour">
        {FLASHCARD_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={color === c}
            aria-label={`Colour ${c}`}
            onClick={() => setColor(c)}
            className={cn(
              "size-6 rounded-full border border-black/15 outline-none focus-visible:ring-[3px] focus-visible:ring-green/45",
              color === c && "ring-2 ring-grey-900 ring-offset-2",
            )}
            style={{ background: c }}
          />
        ))}
        <span className="ml-auto text-xs text-grey-500">Math: $x^2$</span>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm" data-testid="card-done">
          Done
        </Button>
      </div>
    </form>
  );
}
