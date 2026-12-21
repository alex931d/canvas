"use client";

import { Eraser, PenLine, Plus, Sigma } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button, Dialog, DialogContent, DialogFooter, Input, Label, Textarea, ToggleGroup, ToggleGroupItem, toast } from "@/components/kit";
import { ChatMarkdown } from "@/components/editor/chat-markdown";

/*
 * Making a card on the Study tab, without a board: typed words (maths
 * between $…$, previewed as it'll show), and a quick sketch on either side
 * if a picture says it better. Saved through /api/flashcards like cards
 * made on the canvas.
 */

const PAD_W = 560;
const PAD_H = 260;

export function AddCardDialog({
  decks,
  defaultDeck,
  open,
  onOpenChange,
}: {
  decks: string[];
  defaultDeck?: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const router = useRouter();
  const [deck, setDeck] = useState(defaultDeck ?? decks[0] ?? "My cards");
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [sketch, setSketch] = useState<"none" | "front" | "back">("none");
  const [drawn, setDrawn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(0);
  const pad = useRef<HTMLCanvasElement>(null);
  const focus = useRef<"front" | "back">("front");

  const insertMath = () => {
    const set = focus.current === "front" ? setFront : setBack;
    set((t) => `${t}${t && !t.endsWith(" ") ? " " : ""}$x^2$`);
  };

  const clearPad = () => {
    const c = pad.current;
    c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    setDrawn(false);
  };

  const save = async (again: boolean) => {
    const hasPicture = sketch !== "none" && drawn;
    if ((!front.trim() && !(hasPicture && sketch === "front")) || (!back.trim() && !(hasPicture && sketch === "back"))) {
      toast.error("Put something on both sides of the card.");
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.set("deck", deck.trim() || "My cards");
      form.set("front", front.trim());
      form.set("back", back.trim());
      if (hasPicture && pad.current) {
        const blob = await new Promise<Blob | null>((r) => pad.current!.toBlob(r, "image/png"));
        if (blob) {
          form.set("image", new File([blob], "sketch.png", { type: "image/png" }));
          form.set("imageSide", sketch);
          form.set("width", String(PAD_W));
          form.set("height", String(PAD_H));
        }
      }
      const res = await fetch("/api/flashcards", { method: "POST", body: form });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Couldn't save the card.");
      setAdded((n) => n + 1);
      toast.success(`Added to “${body.deck}”.`, { id: "add-card" });
      setFront("");
      setBack("");
      clearPad();
      router.refresh();
      if (!again) onOpenChange(false);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Add a card" description="Write maths between dollar signs, like $\frac{1}{2}mv^2$." size="xl">
        <div className="grid gap-4" data-testid="add-card-dialog">
          <div className="grid gap-1.5">
            <Label htmlFor="card-deck">Deck</Label>
            <Input
              id="card-deck"
              list="card-decks"
              value={deck}
              onChange={(e) => setDeck(e.target.value)}
              maxLength={120}
              data-testid="card-deck"
            />
            <datalist id="card-decks">
              {decks.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {(["front", "back"] as const).map((side) => {
              const value = side === "front" ? front : back;
              return (
                <div key={side} className="grid content-start gap-1.5">
                  <Label htmlFor={`card-${side}`}>{side === "front" ? "Front (the question)" : "Back (the answer)"}</Label>
                  <Textarea
                    id={`card-${side}`}
                    value={value}
                    onFocus={() => (focus.current = side)}
                    onChange={(e) => (side === "front" ? setFront : setBack)(e.target.value)}
                    rows={3}
                    maxLength={2000}
                    className="resize-none px-3 py-2"
                    data-testid={`card-${side}`}
                  />
                  {/\$|\\\(|\\ce/.test(value) ? (
                    <div
                      className="min-h-10 rounded-lg bg-beige-100 px-3 py-2 text-sm"
                      aria-label={`${side} preview`}
                      data-testid={`preview-${side}`}
                    >
                      <ChatMarkdown text={value} />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={insertMath}>
              <Sigma /> Insert maths
            </Button>
            <span className="ml-auto text-sm font-semibold">Sketch</span>
            <ToggleGroup value={sketch} onValueChange={(v) => setSketch(v as typeof sketch)} aria-label="Sketch on a side">
              <ToggleGroupItem value="none">None</ToggleGroupItem>
              <ToggleGroupItem value="front" data-testid="sketch-front">
                On the front
              </ToggleGroupItem>
              <ToggleGroupItem value="back" data-testid="sketch-back">
                On the back
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
          {sketch !== "none" ? (
            <div className="grid gap-2">
              <SketchPad ref={pad} onDraw={() => setDrawn(true)} />
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <PenLine className="size-3.5" /> Draw with a finger, pen or mouse.
                </span>
                <Button type="button" variant="ghost" size="sm" onClick={clearPad}>
                  <Eraser /> Clear
                </Button>
              </div>
            </div>
          ) : null}
          <DialogFooter>
            {added ? <span className="mr-auto self-center text-sm text-muted-foreground">{added} added</span> : null}
            <Button variant="secondary" onClick={() => void save(true)} loading={busy} data-testid="card-save-another">
              <Plus /> Save and add another
            </Button>
            <Button onClick={() => void save(false)} loading={busy} data-testid="card-save">
              Save card
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SketchPad({ ref, onDraw }: { ref: React.RefObject<HTMLCanvasElement | null>; onDraw: () => void }) {
  const last = useRef<{ x: number; y: number } | null>(null);
  const at = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * PAD_W, y: ((e.clientY - r.top) / r.height) * PAD_H };
  };
  return (
    <canvas
      ref={ref}
      width={PAD_W}
      height={PAD_H}
      className="aspect-[56/26] w-full touch-none rounded-xl bg-white ring-1 ring-black/10"
      aria-label="Sketch pad"
      data-testid="sketch-pad"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        last.current = at(e);
      }}
      onPointerMove={(e) => {
        if (!last.current) return;
        const ctx = e.currentTarget.getContext("2d")!;
        const p = at(e);
        ctx.strokeStyle = "#201f24";
        ctx.lineWidth = 2.5 + (e.pressure > 0 && e.pointerType === "pen" ? e.pressure * 2 : 0);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(last.current.x, last.current.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        last.current = p;
        onDraw();
      }}
      onPointerUp={() => (last.current = null)}
      onPointerCancel={() => (last.current = null)}
    />
  );
}
