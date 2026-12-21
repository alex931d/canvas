"use client";

import { CalendarClock, Link2, Pencil, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { renameDeck, setExamDate, shareDeck } from "@/app/study/actions";
import { Button, Dialog, DialogContent, DialogFooter, Input, Label, Switch, toast } from "@/components/kit";
import { examLabel } from "@/lib/study/schedule";
import { CopyBlock } from "@/components/settings/api-tokens-section";

/*
 * Tools for the deck being looked at: the exam it's for (cards are then
 * spaced to be seen before it), renaming or merging it into another deck,
 * a link to share it, and cramming it.
 */

export function DeckBar({
  deck,
  decks,
  examDate,
  shareId,
  origin,
  total,
}: {
  deck: string;
  decks: string[];
  examDate: string | null;
  shareId: string | null;
  origin: string;
  total: number;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(deck);
  const [sharing, setSharing] = useState(false);

  const run = <T,>(action: () => Promise<({ ok: true } & T) | { ok: false; error: string }>, then?: (r: T) => void) =>
    start(async () => {
      const res = await action().catch(() => ({ ok: false as const, error: "Couldn't reach the server." }));
      if (!res.ok) toast.error(res.error);
      else then?.(res as T);
    });

  const merging = name.trim() !== deck && decks.includes(name.trim());

  return (
    <section aria-label={`Deck: ${deck}`} className="flex flex-wrap items-center gap-2 rounded-2xl bg-card p-3" data-testid="deck-bar">
      <label className="flex items-center gap-2 rounded-xl bg-beige-100 px-3 py-1.5 text-sm">
        <CalendarClock className="size-4 text-muted-foreground" />
        <span className="font-semibold">Exam</span>
        <input
          type="date"
          value={examDate ?? ""}
          onChange={(e) =>
            run(
              () => setExamDate(deck, e.target.value || null),
              () => toast.success(e.target.value ? "Cards are spaced to be ready by then." : "Exam date cleared."),
            )
          }
          className="bg-transparent text-sm outline-none"
          aria-label={`Exam date for ${deck}`}
          data-testid="exam-date"
          disabled={pending}
        />
      </label>
      {examDate ? (
        <span
          className="rounded-full bg-[#f5c542] px-3 py-1 text-xs font-bold text-grey-900"
          data-testid="exam-countdown"
          suppressHydrationWarning
        >
          {examLabel(examDate)}
        </span>
      ) : null}
      <div className="ml-auto flex flex-wrap gap-2">
        <Button asChild variant="secondary" size="sm">
          <Link href={`/study?deck=${encodeURIComponent(deck)}&mode=cram`} data-testid="cram-deck">
            <Zap /> Cram all {total}
          </Link>
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setRenaming(true)} data-testid="rename-deck">
          <Pencil /> Rename or merge
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setSharing(true)} data-testid="share-deck">
          <Link2 /> Share
        </Button>
      </div>

      <Dialog open={renaming} onOpenChange={setRenaming}>
        <DialogContent title={`Rename “${deck}”`} description="Give it the name of another deck to merge the two." size="sm">
          <div className="grid gap-1.5">
            <Label htmlFor="deck-name">Name</Label>
            <Input
              id="deck-name"
              list="deck-names"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={120}
              data-testid="deck-name"
            />
            <datalist id="deck-names">
              {decks
                .filter((d) => d !== deck)
                .map((d) => (
                  <option key={d} value={d} />
                ))}
            </datalist>
            {merging ? <p className="text-sm text-muted-foreground">Its cards join “{name.trim()}”, and this deck goes away.</p> : null}
          </div>
          <DialogFooter>
            <Button
              loading={pending}
              onClick={() =>
                run(
                  () => renameDeck(deck, name),
                  (r: { merged: boolean }) => {
                    toast.success(r.merged ? `Merged into “${name.trim()}”.` : "Renamed.");
                    setRenaming(false);
                    router.replace(`/study?deck=${encodeURIComponent(name.trim())}`);
                  },
                )
              }
              data-testid="deck-rename-save"
            >
              {merging ? "Merge decks" : "Rename"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={sharing} onOpenChange={setSharing}>
        <DialogContent
          title={`Share “${deck}”`}
          description="Anyone with the link can see the cards and copy them into their own Study tab. Your progress isn't shared."
          size="md"
        >
          <label className="flex items-center justify-between gap-4 rounded-xl border px-4 py-3 text-sm font-semibold">
            Share with a link
            <Switch
              checked={!!shareId}
              disabled={pending}
              onCheckedChange={(on) =>
                run(
                  () => shareDeck(deck, on),
                  () => router.refresh(),
                )
              }
              data-testid="share-switch"
            />
          </label>
          {shareId ? <CopyBlock label="Link" text={`${origin}/decks/${shareId}`} testId="share-link" /> : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}
