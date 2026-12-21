"use client";

import { Ellipsis, FolderInput, ImageIcon, Pause, Pencil, Play, RotateCcw, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  Input,
  Label,
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
  Textarea,
  toast,
} from "@/components/kit";
import { deleteCard, moveCards, resetCard, setPaused, updateCard } from "@/app/study/actions";
import { cn } from "@/lib/utils";
import { ChatMarkdown } from "@/components/editor/chat-markdown";

export type ListCard = {
  id: string;
  deck: string;
  front: string;
  back: string;
  imageSide: "front" | "back" | null;
  dueAt: string;
  box: number;
  paused: boolean;
};

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

function dueText(iso: string, paused: boolean) {
  if (paused) return "Paused";
  const due = new Date(iso);
  if (due.getTime() <= Date.now()) return "Due now";
  return `Due ${dateFormat.format(due)}`;
}

/**
 * Every card, with edit, start over, pause, move and delete. Ticking cards
 * moves several at once to another deck (new or not): how a deck is split.
 */
export function CardList({ cards, decks = [] }: { cards: ListCard[]; decks?: string[] }) {
  const [editing, setEditing] = useState<ListCard | null>(null);
  const [pending, start] = useTransition();
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [moving, setMoving] = useState<string[] | null>(null);
  const [target, setTarget] = useState("");
  const toggle = (id: string) =>
    setChosen((c) => {
      const n = new Set(c);
      if (!n.delete(id)) n.add(id);
      return n;
    });

  const run = (action: () => Promise<{ ok: boolean; error?: string }>, done?: string) =>
    start(async () => {
      const res = await action().catch(() => ({ ok: false, error: "Couldn't reach the server." }));
      if (!res.ok) toast.error(res.error ?? "That didn't work.");
      else if (done) toast.success(done);
    });

  return (
    <>
      {chosen.size ? (
        <div className="sticky top-2 z-10 mb-2 flex items-center gap-3 rounded-xl bg-grey-900 px-4 py-2 text-sm text-white" data-testid="cards-chosen">
          <span className="font-semibold">{chosen.size} chosen</span>
          <Button size="sm" variant="light" className="ml-auto" onClick={() => setMoving([...chosen])} data-testid="move-chosen">
            <FolderInput /> Move to deck
          </Button>
          <Button size="sm" variant="ghost" className="text-white hover:bg-white/10" onClick={() => setChosen(new Set())}>
            Clear
          </Button>
        </div>
      ) : null}
      <ul className="divide-y divide-grey-100">
        {cards.map((c) => (
          <li key={c.id} className={cn("flex items-center gap-4 py-3", c.paused && "opacity-60")} data-testid="card-row" data-paused={c.paused}>
            <input
              type="checkbox"
              checked={chosen.has(c.id)}
              onChange={() => toggle(c.id)}
              aria-label={`Choose “${c.front || "picture card"}”`}
              className="size-4 shrink-0 accent-[var(--color-green)]"
            />
            <div className="min-w-0 flex-1">
              {/* Divs, not paragraphs: the card's text is Markdown, which makes paragraphs of its own. */}
              <div className="flex items-center gap-2 font-semibold">
                {c.imageSide === "front" ? <ImageIcon className="size-4 shrink-0 text-muted-foreground" aria-label="Picture" /> : null}
                <div className="min-w-0 truncate [&_div]:inline [&_p]:inline">{c.front ? <ChatMarkdown text={c.front.split("\n")[0]} /> : "Picture"}</div>
              </div>
              <div className="truncate text-sm text-muted-foreground [&_div]:inline [&_p]:inline">
                {c.back ? <ChatMarkdown text={c.back.split("\n")[0]} /> : c.imageSide === "back" ? "Picture" : ""}
              </div>
            </div>
            <span className="hidden max-w-40 truncate rounded-full bg-beige-100 px-3 py-1 text-xs font-semibold sm:inline">{c.deck}</span>
            <span className="w-28 shrink-0 text-right text-xs text-muted-foreground" suppressHydrationWarning>
              {dueText(c.dueAt, c.paused)}
            </span>
            <Menu>
              <MenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Actions for “${c.front || "picture card"}”`}
                  disabled={pending}
                >
                  <Ellipsis />
                </Button>
              </MenuTrigger>
              <MenuContent align="end" className="w-44">
                <MenuItem onSelect={() => setEditing(c)}>
                  <Pencil /> Edit
                </MenuItem>
                <MenuItem onSelect={() => run(() => resetCard(c.id), "It's due again now, like a new card.")}>
                  <RotateCcw /> Start over
                </MenuItem>
                <MenuItem onSelect={() => run(() => setPaused(c.id, !c.paused), c.paused ? "Back in your reviews." : "Paused: it's left out of reviews.")} data-testid="pause-card">
                  {c.paused ? <Play /> : <Pause />} {c.paused ? "Resume" : "Pause"}
                </MenuItem>
                <MenuItem onSelect={() => setMoving([c.id])}>
                  <FolderInput /> Move to deck
                </MenuItem>
                <MenuSeparator />
                <MenuItem tone="danger" onSelect={() => run(() => deleteCard(c.id), "Card deleted.")}>
                  <Trash2 /> Delete
                </MenuItem>
              </MenuContent>
            </Menu>
          </li>
        ))}
      </ul>

      <Dialog open={!!moving} onOpenChange={(open) => !open && setMoving(null)}>
        <DialogContent title={`Move ${moving?.length === 1 ? "this card" : `${moving?.length ?? 0} cards`}`} description="To a deck you have, or type a new name to start one." size="sm">
          <div className="grid gap-1.5">
            <Label htmlFor="move-deck">Deck</Label>
            <Input id="move-deck" list="move-decks" value={target} onChange={(e) => setTarget(e.target.value)} maxLength={120} data-testid="move-deck" />
            <datalist id="move-decks">
              {decks.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </div>
          <DialogFooter>
            <Button
              loading={pending}
              disabled={!target.trim()}
              onClick={() =>
                start(async () => {
                  const res = await moveCards(moving ?? [], target).catch(() => ({ ok: false as const, error: "Couldn't reach the server." }));
                  if (!res.ok) return void toast.error(res.error);
                  toast.success(`Moved ${res.moved} to “${target.trim()}”.`);
                  setMoving(null);
                  setChosen(new Set());
                  setTarget("");
                })
              }
              data-testid="move-save"
            >
              Move
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent
          title="Edit card"
          description={
            editing?.imageSide ? `The picture stays on the ${editing.imageSide}.` : "Change the text on either side."
          }
        >
          {editing ? (
            <EditForm
              key={editing.id}
              card={editing}
              pending={pending}
              onSave={(front, back) =>
                start(async () => {
                  const res = await updateCard(editing.id, front, back).catch(() => ({ ok: false as const, error: "Couldn't reach the server." }));
                  if (res.ok) setEditing(null);
                  else toast.error(res.error);
                })
              }
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function EditForm({ card, pending, onSave }: { card: ListCard; pending: boolean; onSave: (front: string, back: string) => void }) {
  const [front, setFront] = useState(card.front);
  const [back, setBack] = useState(card.back);
  const field = "resize-none px-3 py-2";
  return (
    <>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Front
        <Textarea
          value={front}
          onChange={(e) => setFront(e.target.value)}
          rows={3}
          maxLength={2000}
          className={field}
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Back
        <Textarea value={back} onChange={(e) => setBack(e.target.value)} rows={4} maxLength={2000} className={field} />
      </label>
      <DialogFooter>
        <Button onClick={() => onSave(front, back)} loading={pending}>
          Save
        </Button>
      </DialogFooter>
    </>
  );
}
