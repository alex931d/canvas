"use client";

import { Check, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Dialog, DialogContent, DialogFooter, Label, Textarea, toast } from "@/components/kit";
import { ChatMarkdown } from "@/components/editor/chat-markdown";
import { cn } from "@/lib/utils";

/*
 * "Make cards with AI": choose a board (its typed notes and the pages of a
 * PDF on it) or a goal step, and the AI suggests cards to accept, edit or
 * skip. Only the accepted ones are made (/api/flashcards/bulk).
 */

export type BoardChoice = { id: string; title: string; pdf: boolean };
export type Source = { kind: "board"; id: string } | { kind: "goal"; id: string; title: string };
type Suggestion = { front: string; back: string; keep: boolean; editing: boolean };

export function AiCardsDialog({
  boards,
  open,
  onOpenChange,
  preset,
}: {
  boards: BoardChoice[];
  open: boolean;
  onOpenChange: (o: boolean) => void;
  preset?: Source | null;
}) {
  const router = useRouter();
  const [boardId, setBoardId] = useState(boards[0]?.id ?? "");
  const [count, setCount] = useState(12);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ deck: string; cards: Suggestion[]; source: Source } | null>(null);
  const [problem, setProblem] = useState<{ message: string; board?: string } | null>(null);
  const source: Source | null = preset ?? (boardId ? { kind: "board", id: boardId } : null);

  const reset = (o: boolean) => {
    if (!o) {
      setResult(null);
      setProblem(null);
    }
    onOpenChange(o);
  };

  const suggest = async () => {
    if (!source) return;
    setBusy(true);
    setProblem(null);
    try {
      const res = await fetch("/api/study/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          source.kind === "board" ? { drawingId: source.id, count } : { goalStepId: source.id, count: Math.min(count, 12) },
        ),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setProblem({
          message: body.error ?? "The AI couldn't make cards just now.",
          board: body.code === "handwriting" && source.kind === "board" ? source.id : undefined,
        });
        return;
      }
      setResult({
        deck: body.deck,
        source,
        cards: body.cards.map((c: { front: string; back: string }) => ({ ...c, keep: true, editing: false })),
      });
    } catch {
      setProblem({ message: "Couldn't reach the server. Check your connection." });
    } finally {
      setBusy(false);
    }
  };

  const keep = result?.cards.filter((c) => c.keep && c.front.trim() && c.back.trim()) ?? [];
  const add = async () => {
    if (!result || !keep.length) return;
    setBusy(true);
    try {
      const res = await fetch("/api/flashcards/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cards: keep.map(({ front, back }) => ({ front: front.trim(), back: back.trim() })),
          deck: result.deck,
          ...(result.source.kind === "board" ? { drawingId: result.source.id } : {}),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Couldn't add the cards.");
      toast.success(`Added ${body.made} ${body.made === 1 ? "card" : "cards"} to “${body.deck}”.`);
      router.refresh();
      reset(false);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const edit = (i: number, patch: Partial<Suggestion>) =>
    setResult((r) => (r ? { ...r, cards: r.cards.map((c, j) => (j === i ? { ...c, ...patch } : c)) } : r));

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogContent
        title="Make cards with AI"
        description={
          result
            ? `Keep the ones you want: they go in “${result.deck}”.`
            : "The AI reads a board's typed notes, equations and mind maps, and the first pages of a PDF on it."
        }
        size="xl"
      >
        <div className="grid gap-4" data-testid="ai-cards-dialog">
          {!result ? (
            <>
              {preset?.kind === "goal" ? (
                <p className="rounded-xl bg-beige-100 px-4 py-3 text-sm">
                  Cards for your goal step <strong>{preset.title}</strong>.
                </p>
              ) : boards.length ? (
                <div className="grid gap-1.5">
                  <Label>Board</Label>
                  <div className="grid max-h-64 gap-1 overflow-auto rounded-xl border p-1.5" role="radiogroup" aria-label="Board">
                    {boards.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        role="radio"
                        aria-checked={boardId === b.id}
                        onClick={() => setBoardId(b.id)}
                        className={cn(
                          "flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          boardId === b.id ? "bg-grey-900 text-white" : "hover:bg-beige-100",
                        )}
                        data-testid={`ai-board-${b.id}`}
                      >
                        <span className="truncate font-semibold">{b.title}</span>
                        {b.pdf ? (
                          <span className="shrink-0 rounded-full bg-[#f5c542] px-2 py-0.5 text-xs font-bold text-grey-900">PDF</span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">You don&apos;t have any boards yet.</p>
              )}
              <div className="flex items-center gap-3 text-sm">
                <Label htmlFor="ai-count">How many</Label>
                <input
                  id="ai-count"
                  type="range"
                  min={4}
                  max={20}
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  className="flex-1 accent-[var(--color-green)]"
                />
                <span className="w-8 text-right font-bold tabular-nums">{count}</span>
              </div>
              {problem ? (
                <p className="rounded-xl bg-red/10 px-4 py-3 text-sm text-red" role="alert" data-testid="ai-problem">
                  {problem.message}{" "}
                  {problem.board ? (
                    <Link href={`/drawings/${problem.board}`} className="font-bold underline">
                      Open the board
                    </Link>
                  ) : null}
                </p>
              ) : null}
              <DialogFooter>
                <Button onClick={() => void suggest()} loading={busy} disabled={!source} data-testid="ai-suggest">
                  <Sparkles /> Suggest cards
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <ul className="grid max-h-[55vh] gap-2 overflow-auto pr-1" data-testid="ai-suggestions">
                {result.cards.map((c, i) => (
                  <li
                    key={i}
                    className={cn(
                      "grid gap-2 rounded-xl border p-3 transition-opacity [animation:study-deal_.45s_both]",
                      !c.keep && "opacity-45",
                    )}
                    style={{ animationDelay: `${i * 60}ms` }}
                    data-testid="ai-suggestion"
                  >
                    {c.editing ? (
                      <>
                        <Textarea
                          value={c.front}
                          onChange={(e) => edit(i, { front: e.target.value })}
                          rows={2}
                          className="resize-none px-3 py-2"
                          aria-label="Front"
                        />
                        <Textarea
                          value={c.back}
                          onChange={(e) => edit(i, { back: e.target.value })}
                          rows={2}
                          className="resize-none px-3 py-2"
                          aria-label="Back"
                        />
                      </>
                    ) : (
                      <button type="button" className="grid gap-1 text-left" onClick={() => edit(i, { editing: true })} title="Edit">
                        <div className="font-semibold">
                          <ChatMarkdown text={c.front} />
                        </div>
                        <div className="text-sm text-muted-foreground">
                          <ChatMarkdown text={c.back} />
                        </div>
                      </button>
                    )}
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant={c.keep ? "primary" : "secondary"}
                        onClick={() => edit(i, { keep: true })}
                        aria-pressed={c.keep}
                        data-testid="ai-keep"
                      >
                        <Check /> Keep
                      </Button>
                      <Button
                        size="sm"
                        variant={c.keep ? "secondary" : "primary"}
                        onClick={() => edit(i, { keep: false })}
                        aria-pressed={!c.keep}
                        data-testid="ai-skip"
                      >
                        <X /> Skip
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
              <DialogFooter>
                <Button variant="secondary" onClick={() => setResult(null)}>
                  Back
                </Button>
                <Button onClick={() => void add()} loading={busy} disabled={!keep.length} data-testid="ai-add">
                  Add {keep.length} {keep.length === 1 ? "card" : "cards"}
                </Button>
              </DialogFooter>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
