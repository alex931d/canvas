"use client";

import { Layers, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Button, Dialog, DialogContent, DialogFooter, Textarea, toast } from "@/components/kit";
import type { MapCard } from "@/lib/mindmap/study";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The cards a map makes, to tick and add to your flashcards. */
export function MapCardsDialog({
  open,
  onOpenChange,
  cards,
  deck,
  drawingId,
  onLocked,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cards: MapCard[];
  deck: string;
  drawingId: string;
  onLocked: () => void;
}) {
  const [off, setOff] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const chosen = cards.filter((_, i) => !off.has(i));

  async function add() {
    setBusy(true);
    try {
      const res = await fetch("/api/flashcards/bulk", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ cards: chosen.slice(0, 200), deck, ...(UUID.test(drawingId) ? { drawingId } : {}) }),
      });
      const json = await res.json().catch(() => null);
      if (res.status === 402) {
        onOpenChange(false);
        onLocked();
        return;
      }
      if (!res.ok) throw new Error(json?.error ?? `Couldn't add the cards (${res.status}).`);
      onOpenChange(false);
      setOff(new Set());
      toast.success(
        json.made
          ? `Added ${json.made} card${json.made === 1 ? "" : "s"} to “${json.deck}”${json.skipped ? ` (${json.skipped} you had already)` : ""}.`
          : `You have these cards in “${json.deck}” already.`,
        { action: { label: "Study", onClick: () => window.open("/study", "_blank") } },
      );
    } catch (err) {
      toast.error(err instanceof Error && err.message !== "Failed to fetch" ? err.message : "Couldn't add the cards. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="lg"
        title="Flashcards from this map"
        description={`One card for each idea with ideas under it, one for each note, and one for each labelled link. They go in the deck “${deck}”.`}
        data-testid="mindmap-cards"
      >
        {cards.length ? (
          <ul className="grid max-h-[50dvh] gap-2 overflow-y-auto pr-1" data-scrollable>
            {cards.map((c, i) => (
              <li key={i}>
                <label className="flex cursor-pointer gap-3 rounded-xl border p-3 has-[:checked]:border-green has-[:checked]:bg-green/5">
                  <input
                    type="checkbox"
                    className="mt-1 size-4 accent-[var(--color-green)]"
                    checked={!off.has(i)}
                    onChange={(e) =>
                      setOff((s) => {
                        const n = new Set(s);
                        if (e.target.checked) n.delete(i);
                        else n.add(i);
                        return n;
                      })
                    }
                    data-testid="mindmap-card-check"
                  />
                  <span className="grid min-w-0 flex-1 gap-1 text-sm">
                    <span className="font-bold break-words">{c.front}</span>
                    <span className="break-words whitespace-pre-line text-grey-500">{c.back}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-grey-500">Add ideas under the ones on your map, or notes to them, and they&apos;ll make cards.</p>
        )}
        {cards.length > 200 ? <p className="text-sm text-grey-500">The first 200 ticked cards are added.</p> : null}
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => void add()} disabled={!chosen.length || busy} data-testid="mindmap-cards-add">
            {busy ? <LoaderCircle className="animate-spin" /> : <Layers />} Add {chosen.length} card{chosen.length === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Paste an outline (a nested list) to turn into a map. */
export function OutlineDialog({ open, onOpenChange, onImport }: { open: boolean; onOpenChange: (open: boolean) => void; onImport: (text: string) => void }) {
  const [text, setText] = useState("");
  const lines = text.split("\n").filter((l) => l.trim()).length;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="lg"
        title="Make a map from an outline"
        description="Paste notes as a list: each line indented under another goes under it. Markdown headings and bullets work; “Idea — note” adds a note. This replaces the map's code (Ctrl+Z in the code brings it back)."
        data-testid="mindmap-outline"
      >
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={12}
          className="font-mono text-sm"
          placeholder={"# Cells\n- Organelles\n  - Nucleus — holds the DNA\n  - Ribosome\n- Membrane"}
          aria-label="Outline"
          data-testid="mindmap-outline-text"
        />
        {lines > 600 ? <p className="text-sm text-red">A map can have up to 600 ideas: this outline has {lines} lines.</p> : null}
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              onImport(text);
              setText("");
              onOpenChange(false);
            }}
            disabled={!text.trim() || lines > 600}
            data-testid="mindmap-outline-make"
          >
            Make the map
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
