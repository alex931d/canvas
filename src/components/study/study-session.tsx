"use client";

import { Check, CornerDownLeft, Flame, Keyboard, Repeat2, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, useTransition, type CSSProperties } from "react";
import { reviewCard } from "@/app/study/actions";
import { emitBuddy } from "@/lib/buddy/events";
import { Button, Kbd, toast } from "@/components/kit";
import { ChatMarkdown } from "@/components/editor/chat-markdown";
import { judgeTyped, type TypedVerdict } from "@/lib/study/typed";
import { gapLabel, type Grade } from "@/lib/study/schedule";
import { cn } from "@/lib/utils";
import { Confetti } from "./confetti";

export type SessionCard = {
  id: string;
  deck: string;
  front: string;
  back: string;
  imageSide: "front" | "back" | null;
  imageWidth: number | null;
  imageHeight: number | null;
  box: number;
  drawingId?: string | null;
};

export type SessionMode = "due" | "cram" | "weak";

const GRADES: { grade: Grade; label: string; key: string; arrow: string; tone: string }[] = [
  { grade: "again", label: "Again", key: "1", arrow: "←", tone: "bg-red text-white hover:bg-[#b13e2f] dark:hover:bg-red/85" },
  { grade: "good", label: "Good", key: "2", arrow: "↑", tone: "bg-grey-900 text-white hover:bg-grey-900/85" },
  { grade: "easy", label: "Easy", key: "3", arrow: "→", tone: "bg-green text-white hover:bg-[#1f6965] dark:hover:bg-green/85" },
];

/** A hue for each deck, so its cards are told apart at a glance. */
export function deckHue(deck: string): number {
  let h = 0;
  for (const ch of deck) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 360;
}

const OPTIONS_KEY = "studiables:study-options";
type Options = { typeAnswer: boolean; reverse: boolean };
function readOptions(): Options {
  try {
    const o = JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? "{}");
    return { typeAnswer: o.typeAnswer === true, reverse: o.reverse === true };
  } catch {
    return { typeAnswer: false, reverse: false };
  }
}

const SWIPE = 110;
const VERDICT: Record<TypedVerdict, { label: string; suggest: Grade; tone: string }> = {
  right: { label: "That matches", suggest: "good", tone: "bg-green text-white" },
  close: { label: "Nearly: check it against the answer", suggest: "good", tone: "bg-[#c99a2e] text-white" },
  wrong: { label: "Not the same as the answer", suggest: "again", tone: "bg-red text-white" },
};

/**
 * A study session: cards are dealt onto a pile, turn over (tap, Space or a
 * typed answer) and go off the way you graded them: Again to the left, Good
 * up, Easy to the right, by button, key, arrow or swipe. "Again" brings a
 * card back later in the same session. Cramming and weak spots are extra
 * practice and don't change when cards are next due (src/app/study/actions.ts).
 */
export function StudySession({ cards, mode = "due", title }: { cards: SessionCard[]; mode?: SessionMode; title?: string }) {
  const [queue, setQueue] = useState(cards);
  const [revealed, setRevealed] = useState(false);
  /** Graded cards flying off the pile, while the next one is already in play. */
  const [ghosts, setGhosts] = useState<{ key: number; card: SessionCard; side: "front" | "back"; grade: Grade; from: string | undefined }[]>([]);
  const ghostKey = useRef(0);
  const [options, setOptions] = useState<Options>({ typeAnswer: false, reverse: false });
  const [typed, setTyped] = useState("");
  const [verdict, setVerdict] = useState<TypedVerdict | null>(null);
  const [stats, setStats] = useState({ reviewed: 0, remembered: 0, combo: 0, best: 0, ms: 0 });
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const [, start] = useTransition();
  const shownAt = useRef(0);
  const dragFrom = useRef<{ x: number; y: number; id: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const total = cards.length;
  const card = queue[0];

  useEffect(() => {
    // Read once on the client: the server can't know them.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOptions(readOptions());
  }, []);
  const setOption = (k: keyof Options, v: boolean) =>
    setOptions((o) => {
      const next = { ...o, [k]: v };
      try {
        localStorage.setItem(OPTIONS_KEY, JSON.stringify(next));
      } catch {
        /* private mode: just this session */
      }
      return next;
    });

  // Time on a card counts from when it's dealt.
  useEffect(() => {
    shownAt.current = performance.now();
  }, [card?.id, stats.reviewed]);
  useEffect(() => {
    if (options.typeAnswer && !revealed && card) inputRef.current?.focus();
  }, [options.typeAnswer, revealed, card, stats.reviewed]);

  // With "reverse", the back is the question.
  const sides = card && options.reverse ? ({ q: "back", a: "front" } as const) : ({ q: "front", a: "back" } as const);

  const reveal = useCallback(() => {
    if (!card || revealed) return;
    if (options.typeAnswer) {
      const answer = sides.a === "back" ? card.back : card.front;
      setVerdict(answer.trim() ? judgeTyped(answer, typed) : null);
    }
    setRevealed(true);
  }, [card, revealed, options.typeAnswer, typed, sides.a]);

  /**
   * Grade the card on top: it flies off (a ghost of it) the way it was
   * graded, and the next card is dealt at once, so quick answers by key
   * never wait for the animation.
   */
  const grade = (g: Grade) => {
    if (!card || !revealed) return;
    const reviewed = card;
    const ms = Math.min(120_000, Math.round(performance.now() - shownAt.current));
    const typedVerdict = options.typeAnswer ? verdict : null;
    const from = drag ? `translate3d(${drag.x}px, ${Math.min(0, drag.y)}px, 0) rotate(${drag.x / 18}deg)` : undefined;
    setGhosts((gs) => [...gs.slice(-3), { key: ++ghostKey.current, card: reviewed, side: sides.a, grade: g, from }]);
    setDrag(null);
    setStats((s) => {
      const ok = g !== "again";
      const combo = ok ? s.combo + 1 : 0;
      return { reviewed: s.reviewed + 1, remembered: s.remembered + (ok ? 1 : 0), combo, best: Math.max(s.best, combo), ms: s.ms + ms };
    });
    setQueue((q) => {
      const rest = q.slice(1);
      if (g !== "again") return rest;
      // Try it again after a few other cards.
      const at = Math.min(rest.length, 3);
      return [...rest.slice(0, at), { ...reviewed, box: 1 }, ...rest.slice(at)];
    });
    setRevealed(false);
    setTyped("");
    setVerdict(null);
    // The last card answered (not one to try again): the round is over.
    const finishing = g !== "again" && queue.length === 1;
    const count = stats.reviewed + 1;
    start(async () => {
      const res = await reviewCard(reviewed.id, g, { mode, typed: typedVerdict, ms }).catch(() => null);
      if (!res?.ok) {
        toast.error(res?.error ?? "Couldn't save that answer. Check your connection.", { id: "review" });
        return;
      }
      emitBuddy(finishing ? { kind: "session-done", reviewed: count } : { kind: "review", grade: g });
    });
  };

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const inField = (e.target as HTMLElement | null)?.closest("input, textarea, [role=dialog], [role=menu]");
    if (!card) return;
    if (!revealed) {
      if ((e.key === " " && !inField) || (e.key === "Enter" && (!inField || e.target === inputRef.current))) {
        e.preventDefault();
        reveal();
      }
      return;
    }
    if (inField && e.target !== inputRef.current) return;
    const g =
      GRADES.find((x) => x.key === e.key)?.grade ??
      ({ ArrowLeft: "again", ArrowUp: "good", ArrowRight: "easy" } as Record<string, Grade>)[e.key] ??
      (e.key === "Enter" && verdict ? VERDICT[verdict].suggest : undefined);
    if (g) {
      e.preventDefault();
      grade(g);
    }
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // Swiping a turned card grades it.
  const onPointerDown = (e: React.PointerEvent) => {
    if (!revealed || (e.target as HTMLElement).closest("a, button, input")) return;
    dragFrom.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (dragFrom.current?.id !== e.pointerId) return;
    setDrag({ x: e.clientX - dragFrom.current.x, y: e.clientY - dragFrom.current.y });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (dragFrom.current?.id !== e.pointerId) return;
    dragFrom.current = null;
    const d = drag;
    setDrag(null);
    if (!d) return;
    if (d.x < -SWIPE) grade("again");
    else if (d.x > SWIPE) grade("easy");
    else if (d.y < -SWIPE) grade("good");
  };
  const swipeGrade: Grade | null = drag ? (drag.x < -SWIPE / 2 ? "again" : drag.x > SWIPE / 2 ? "easy" : drag.y < -SWIPE / 2 ? "good" : null) : null;

  if (total === 0) return null;
  if (!card) return <Finished stats={stats} mode={mode} deck={cards[0]?.deck} single={new Set(cards.map((c) => c.deck)).size === 1} />;

  const left = queue.length;
  const progress = stats.reviewed / (stats.reviewed + left);
  const hue = deckHue(card.deck);
  const accent = `oklch(0.62 0.13 ${hue})`;
  const suggest = verdict ? VERDICT[verdict].suggest : null;

  return (
    <section aria-label={title ?? "Study session"} className="flex flex-col gap-5" data-testid="study-session" data-mode={mode}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <ProgressRing value={progress} label={`${left} left`} />
        <div className="min-w-0">
          <p className="font-bold" data-testid="study-progress">
            {left} left
          </p>
          <p className="text-muted-foreground tabular-nums">
            {stats.reviewed} done{mode === "cram" ? " · cramming: schedule unchanged" : mode === "weak" ? " · weak spots" : ""}
          </p>
        </div>
        {stats.combo >= 3 ? (
          <span
            key={stats.combo}
            className="flex items-center gap-1 rounded-full bg-[#f5c542] px-3 py-1 text-xs font-bold text-grey-900 [animation:study-pop_.45s_cubic-bezier(.2,.9,.3,1.3)]"
            data-testid="study-combo"
          >
            <Flame className="size-3.5" /> {stats.combo} in a row
          </span>
        ) : null}
        <div className="ml-auto flex gap-1.5">
          <OptionToggle on={options.typeAnswer} onChange={(v) => setOption("typeAnswer", v)} testId="opt-type" icon={<Keyboard />}>
            Type the answer
          </OptionToggle>
          <OptionToggle on={options.reverse} onChange={(v) => setOption("reverse", v)} testId="opt-reverse" icon={<Repeat2 />}>
            Back first
          </OptionToggle>
        </div>
      </div>

      {/* The pile: the card, with the next ones under it. */}
      <div className="relative [perspective:1800px]" style={{ "--accent": accent } as CSSProperties}>
        {left > 2 ? <div aria-hidden className="absolute inset-x-6 top-0 bottom-0 translate-y-5 rotate-[1.2deg] rounded-2xl bg-card/60 shadow-sm" /> : null}
        {left > 1 ? <div aria-hidden className="absolute inset-x-3 top-0 bottom-0 translate-y-2.5 -rotate-[0.8deg] rounded-2xl bg-card/80 shadow-sm" /> : null}
        <div
          key={`${card.id}:${stats.reviewed}`}
          className={cn(
            "relative touch-pan-y select-none [animation:study-deal_.55s_cubic-bezier(.2,.9,.3,1)_backwards]",
            revealed && "cursor-grab active:cursor-grabbing",
          )}
          style={drag ? { transform: `translate3d(${drag.x}px, ${Math.min(0, drag.y)}px, 0) rotate(${drag.x / 18}deg)`, transition: "none" } : { transition: "transform .3s cubic-bezier(.2,.9,.3,1.2)" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            dragFrom.current = null;
            setDrag(null);
          }}
          data-testid="study-card"
          data-revealed={revealed}
        >
          <div
            className={cn(
              "grid transition-transform duration-[650ms] ease-[cubic-bezier(.2,.8,.2,1)] [transform-style:preserve-3d]",
              revealed && "[transform:rotateY(180deg)]",
            )}
          >
            <Face card={card} side={sides.q} role="question" onTurn={options.typeAnswer ? undefined : reveal} hidden={revealed}>
              {options.typeAnswer ? (
                <form
                  className="mt-auto flex gap-2 pt-6"
                  onSubmit={(e) => {
                    e.preventDefault();
                    reveal();
                  }}
                >
                  <input
                    ref={inputRef}
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                    placeholder="Your answer (maths as 2x+1, sqrt(2), 3/4)"
                    aria-label="Your answer"
                    autoComplete="off"
                    spellCheck={false}
                    className="h-11 min-w-0 flex-1 rounded-lg border bg-background px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    data-testid="typed-answer"
                  />
                  <Button type="submit" size="lg" className="shrink-0">
                    Check <CornerDownLeft />
                  </Button>
                </form>
              ) : null}
            </Face>
            <Face card={card} side={sides.a} role="answer" back hidden={!revealed}>
              {options.typeAnswer && revealed ? (
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-6 text-sm" data-testid="typed-verdict" data-verdict={verdict ?? "none"}>
                  <span className="text-muted-foreground">You wrote</span>
                  <span className="max-w-full truncate rounded-md bg-beige-100 px-2 py-1 font-mono">{typed || "nothing"}</span>
                  {verdict ? (
                    <span
                      className={cn(
                        "flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold",
                        VERDICT[verdict].tone,
                        verdict === "wrong" ? "[animation:study-shake_.4s_.35s]" : "[animation:study-pop_.4s_.3s_both]",
                      )}
                    >
                      {verdict === "wrong" ? <X className="size-3.5" /> : <Check className="size-3.5" />} {VERDICT[verdict].label}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </Face>
          </div>
          {/* What letting go of a swipe will do. */}
          {swipeGrade ? (
            <span
              aria-hidden
              className={cn(
                "pointer-events-none absolute top-[72px] z-10 rounded-lg border-[3px] bg-card/90 px-4 py-1.5 text-xl font-black tracking-wide uppercase shadow-sm backdrop-blur-sm [animation:study-pop_.25s_both]",
                swipeGrade === "again" && "right-5 rotate-12 border-red text-red",
                swipeGrade === "easy" && "left-5 -rotate-12 border-green text-green",
                swipeGrade === "good" && "left-1/2 -translate-x-1/2 border-grey-900 text-grey-900",
              )}
            >
              {GRADES.find((g) => g.grade === swipeGrade)!.label}
            </span>
          ) : null}
        </div>
        {ghosts.map((g) => (
          <div
            key={g.key}
            aria-hidden
            inert
            className={cn(
              "pointer-events-none absolute inset-x-0 top-0 z-20 grid",
              g.grade === "again" && "[animation:study-out-again_.45s_cubic-bezier(.5,0,.75,0)_forwards]",
              g.grade === "good" && "[animation:study-out-good_.45s_cubic-bezier(.5,0,.75,0)_forwards]",
              g.grade === "easy" && "[animation:study-out-easy_.45s_cubic-bezier(.5,0,.75,0)_forwards]",
            )}
            style={{ transform: g.from, "--accent": `oklch(0.62 0.13 ${deckHue(g.card.deck)})` } as CSSProperties}
            onAnimationEnd={() => setGhosts((gs) => gs.filter((x) => x.key !== g.key))}
            data-testid="study-ghost"
          >
            <Face card={g.card} side={g.side} role="answer" hidden={false} />
          </div>
        ))}
      </div>

      {/* On wider screens the answer buttons stay in view while a tall card scrolls. */}
      <div className="md:sticky md:bottom-0 md:z-10 md:-mt-1 md:bg-background md:pt-2 md:pb-6">
        {revealed ? (
          <div className="grid grid-cols-3 gap-3" role="group" aria-label="How well did you know it?">
            {GRADES.map((g) => (
              <Button
                key={g.grade}
                onClick={() => grade(g.grade)}
                className={cn(
                  "h-auto flex-col gap-0.5 py-3 transition-transform active:scale-95",
                  g.tone,
                  suggest === g.grade && "ring-4 ring-[var(--accent)]/40 ring-offset-2 ring-offset-background",
                )}
                style={{ "--accent": accent } as CSSProperties}
                data-testid={`grade-${g.grade}`}
              >
                <span className="text-base font-bold">{g.label}</span>
                <span className="text-xs opacity-80">
                  {mode === "due" ? gapLabel(card.box, g.grade) : g.grade === "again" ? "again soon" : "practice"}{" "}
                  <Kbd tone="dark" className="ml-1">
                    {g.key}
                  </Kbd>
                </span>
              </Button>
            ))}
          </div>
        ) : (
          <Button size="xl" full className="text-base" onClick={reveal} data-testid="reveal">
            {options.typeAnswer ? "Check my answer" : "Turn it over"} <Kbd tone="dark">{options.typeAnswer ? "Enter" : "Space"}</Kbd>
          </Button>
        )}
        <p className="mt-3 text-center text-xs text-muted-foreground">
          {revealed ? "Or swipe the card: left for Again, up for Good, right for Easy." : "Cards you mark Again come back in this session."}
        </p>
      </div>
    </section>
  );
}

function Face({
  card,
  side,
  role,
  back,
  hidden,
  onTurn,
  children,
}: {
  card: SessionCard;
  side: "front" | "back";
  role: "question" | "answer";
  back?: boolean;
  hidden: boolean;
  onTurn?: () => void;
  children?: React.ReactNode;
}) {
  const text = side === "front" ? card.front : card.back;
  const hasImage = card.imageSide === side;
  return (
    <article
      aria-hidden={hidden}
      inert={hidden}
      onClick={onTurn}
      className={cn(
        "study-ruled relative flex min-h-[340px] flex-col overflow-hidden rounded-2xl bg-card p-6 shadow-[0_18px_50px_-20px_rgba(0,0,0,.35),0_0_0_1px_rgba(0,0,0,.04)] [grid-area:1/1] [backface-visibility:hidden] md:p-8",
        back && "[transform:rotateY(180deg)]",
        onTurn && "cursor-pointer",
      )}
      data-testid={`face-${role}`}
    >
      {/* The deck's colour along the top, and a glow in its corner. */}
      <span aria-hidden className="absolute inset-x-0 top-0 h-1.5 bg-[var(--accent)]" />
      <span aria-hidden className="pointer-events-none absolute -top-24 -right-24 size-64 rounded-full bg-[var(--accent)] opacity-[0.12] blur-3xl" />
      {back && !hidden ? (
        <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent [animation:study-shine_.9s_.25s_ease-out_both] dark:via-white/10" />
      ) : null}
      <p className="flex h-8 items-center justify-between gap-3 text-sm">
        <span className="truncate font-semibold text-[var(--accent)]">{card.deck}</span>
        <span className="shrink-0 rounded-full bg-beige-100 px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
          {role === "question" ? "Question" : "Answer"}
        </span>
      </p>
      <div className={cn("relative flex flex-1 flex-col gap-4 pt-8", role === "question" ? "text-2xl leading-snug font-bold md:text-[28px]" : "text-lg leading-relaxed")}>
        {text ? (
          <div className="break-words [&_p]:my-0 [&_p+p]:mt-3">
            <ChatMarkdown text={text} />
          </div>
        ) : null}
        {hasImage ? (
          // Served from /api/flashcards, private to this person; next/image adds nothing here.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/api/flashcards/${card.id}/image`}
            alt={role === "question" ? "Question picture" : "Answer picture"}
            width={card.imageWidth ?? undefined}
            height={card.imageHeight ?? undefined}
            draggable={false}
            className="max-h-[min(380px,38vh)] w-auto max-w-full self-start rounded-lg bg-white object-contain ring-1 ring-black/5"
          />
        ) : null}
        {children}
      </div>
      {onTurn ? <p className="pt-4 text-center text-xs text-muted-foreground">Tap the card to turn it over</p> : null}
    </article>
  );
}

function OptionToggle({ on, onChange, icon, children, testId }: { on: boolean; onChange: (v: boolean) => void; icon: React.ReactNode; children: React.ReactNode; testId: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onChange(!on)}
      className={cn(
        "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-3.5",
        on ? "bg-grey-900 text-white" : "bg-card text-muted-foreground hover:text-foreground",
      )}
      data-testid={testId}
    >
      {icon}
      {children}
    </button>
  );
}

function ProgressRing({ value, label }: { value: number; label: string }) {
  const r = 18;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 44 44" className="size-11 -rotate-90" role="img" aria-label={label}>
      <circle cx="22" cy="22" r={r} fill="none" strokeWidth="5" className="stroke-card" />
      <circle
        cx="22"
        cy="22"
        r={r}
        fill="none"
        strokeWidth="5"
        strokeLinecap="round"
        className="stroke-green transition-[stroke-dashoffset] duration-500"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - Math.max(0.02, value))}
      />
    </svg>
  );
}

const minutes = (ms: number) => (ms < 60_000 ? `${Math.max(1, Math.round(ms / 1000))} s` : `${Math.round(ms / 60_000)} min`);

function Finished({ stats, mode, deck, single }: { stats: { reviewed: number; remembered: number; best: number; ms: number }; mode: SessionMode; deck?: string; single: boolean }) {
  const share = stats.reviewed ? Math.round((stats.remembered / stats.reviewed) * 100) : 0;
  const tiles = useMemo(
    () => [
      { label: "Cards", value: String(stats.reviewed) },
      { label: "Knew", value: `${share}%` },
      { label: "Best run", value: String(stats.best) },
      { label: "Time", value: minutes(stats.ms) },
    ],
    [stats, share],
  );
  return (
    <section className="ink-island relative overflow-hidden rounded-2xl border border-white/10 bg-grey-900 px-6 py-12 text-center text-white" aria-live="polite" data-testid="study-done">
      <Confetti />
      <Sparkles className="mx-auto size-8 text-[#f5c542] [animation:study-pop_.6s_both]" />
      <h2 className="headline mt-3 text-[34px] leading-tight [animation:study-pop_.6s_.1s_both]">
        {mode === "cram" ? "Crammed!" : mode === "weak" ? "Weak spots done" : "Done for now"}
      </h2>
      <p className="mx-auto mt-2 max-w-md text-grey-300">
        {mode === "due"
          ? "The ones you knew come back in a few days; the rest come back sooner."
          : "That was extra practice: when cards are next due hasn't changed."}
      </p>
      <dl className="mx-auto mt-8 grid max-w-lg grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((t, i) => (
          <div key={t.label} className="rounded-xl bg-white/8 px-3 py-4 [animation:study-deal_.5s_both]" style={{ animationDelay: `${150 + i * 90}ms` }}>
            <dt className="text-xs text-grey-300">{t.label}</dt>
            <dd className="headline mt-1 text-[28px] leading-none tabular-nums">{t.value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button asChild variant="light">
          <Link href="/study">Back to Study</Link>
        </Button>
        {mode !== "cram" && single && deck ? (
          <Button asChild variant="light">
            <Link href={`/study?deck=${encodeURIComponent(deck)}&mode=cram`}>Cram this deck</Link>
          </Button>
        ) : null}
      </div>
    </section>
  );
}
