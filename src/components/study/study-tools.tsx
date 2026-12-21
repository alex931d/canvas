"use client";

import { BookOpen, Plus, Sparkles, Target } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addLessonDeck } from "@/app/study/actions";
import { Button, toast } from "@/components/kit";
import type { GoalStepDeck, ReadyDeck } from "@/lib/study/stats";
import { AddCardDialog } from "./add-card-dialog";
import { AiCardsDialog, type BoardChoice, type Source } from "./ai-cards-dialog";

/*
 * The Study tab's ways to get cards: "Add card" and "Make cards with AI" in
 * its header, and decks ready to add from finished course lessons and
 * goal steps. One component, so a goal step can open the AI dialog.
 */

type Props = { decks: string[]; deck?: string; boards: BoardChoice[]; lessons: ReadyDeck[]; steps: GoalStepDeck[] };

export function StudyHeaderActions(props: Props) {
  return <StudyTools {...props} part="header" />;
}
export function ReadyDecks(props: Props) {
  if (!props.lessons.length && !props.steps.length) return null;
  return <StudyTools {...props} part="ready" />;
}

function StudyTools({ decks, deck, boards, lessons, steps, part }: Props & { part: "header" | "ready" }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [ai, setAi] = useState<{ open: boolean; preset: Source | null }>({ open: false, preset: null });
  const [pending, start] = useTransition();
  const [busyLesson, setBusyLesson] = useState<string | null>(null);

  const dialogs = (
    <>
      <AddCardDialog key={deck ?? "all"} decks={decks} defaultDeck={deck} open={adding} onOpenChange={setAdding} />
      <AiCardsDialog boards={boards} open={ai.open} preset={ai.preset} onOpenChange={(open) => setAi((a) => ({ ...a, open }))} />
    </>
  );

  if (part === "header") {
    return (
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => setAi({ open: true, preset: null })} data-testid="ai-cards">
          <Sparkles /> Make cards with AI
        </Button>
        <Button onClick={() => setAdding(true)} data-testid="add-card">
          <Plus /> Add card
        </Button>
        {dialogs}
      </div>
    );
  }

  return (
    <section aria-labelledby="ready-title" className="rounded-2xl bg-card p-5 md:p-6" data-testid="ready-decks">
      <h2 id="ready-title" className="headline text-[24px] leading-tight">
        Ready to add
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">From the lessons you finished and the goals you&apos;re working on.</p>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {lessons.map((l) => {
          const key = `${l.courseId}:${l.lessonId}`;
          return (
            <li key={key} className="flex items-center gap-3 rounded-xl border p-3" data-testid="ready-lesson">
              <BookOpen className="size-5 shrink-0 text-green" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{l.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {l.cards} {l.cards === 1 ? "card" : "cards"} for “{l.deck}”
                </p>
              </div>
              <Button
                size="sm"
                loading={pending && busyLesson === key}
                onClick={() => {
                  setBusyLesson(key);
                  start(async () => {
                    const res = await addLessonDeck(l.courseId, l.lessonId).catch(() => ({
                      ok: false as const,
                      error: "Couldn't reach the server.",
                    }));
                    if (!res.ok) toast.error(res.error);
                    else {
                      toast.success(`Added ${res.added} ${res.added === 1 ? "card" : "cards"} to “${res.deck}”.`);
                      router.refresh();
                    }
                  });
                }}
              >
                <Plus /> Add
              </Button>
            </li>
          );
        })}
        {steps.map((s) => (
          <li key={s.stepId} className="flex items-center gap-3 rounded-xl border p-3" data-testid="ready-step">
            <Target className="size-5 shrink-0 text-[#c99a2e]" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{s.title}</p>
              <p className="truncate text-xs text-muted-foreground">Goal: {s.goal}</p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setAi({ open: true, preset: { kind: "goal", id: s.stepId, title: s.title } })}
            >
              <Sparkles /> Make cards
            </Button>
          </li>
        ))}
      </ul>
      {dialogs}
    </section>
  );
}
