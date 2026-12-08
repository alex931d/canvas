"use client";

import {
  ArrowRight,
  Camera,
  Check,
  GalleryVerticalEnd,
  GraduationCap,
  PenLine,
  Plus,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  Input,
  Label,
  Select,
  toast,
} from "@/components/kit";
import type { CourseSummary, GoalView } from "@/lib/space/data";
import { TRACKS } from "@/lib/study/tracks";
import { cn } from "@/lib/utils";

/*
 * The goal tracker: a card per goal on the dashboard (how many steps are
 * mastered, the next one, the tutor's latest word), and the dialog that
 * asks the AI tutor to plan a new goal: from a description, a photo of
 * homework, or a flashcard deck.
 */

export const STEP_STYLE = {
  todo: {
    label: "To do",
    chip: "bg-grey-100 text-grey-500",
    dot: "bg-grey-300",
  },
  learning: {
    label: "Learning",
    chip: "bg-gold/25 text-grey-900",
    dot: "bg-gold",
  },
  mastered: { label: "Mastered", chip: "bg-green text-white", dot: "bg-green" },
} as const;

export function goalProgress(g: Pick<GoalView, "steps">) {
  const mastered = g.steps.filter((s) => s.status === "mastered").length;
  return {
    mastered,
    total: g.steps.length,
    share: g.steps.length ? mastered / g.steps.length : 0,
  };
}

/** Days until a yyyy-mm-dd date (negative once it's passed). */
export function daysUntil(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  const target = new Date(y, m - 1, d).getTime();
  const today = new Date();
  const t0 = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  ).getTime();
  return Math.round((target - t0) / 86400000);
}

export function dueLabel(date: string) {
  const n = daysUntil(date);
  return n > 1
    ? `${n} days left`
    : n === 1
      ? "Due tomorrow"
      : n === 0
        ? "Due today"
        : `${-n} ${n === -1 ? "day" : "days"} past`;
}

/** A plain one-liner from the tutor's Markdown note. */
const firstSentence = (md: string) =>
  md
    .replace(/\$\$?([^$]+)\$\$?/g, "$1")
    .replace(/[*_`#>]/g, "")
    .split(/(?<=[.!?])\s/)[0]
    ?.slice(0, 160) ?? "";

/** How far a goal is: a thin bar and "3/6" in monospace. */
function GoalMeter({ goal, className }: { goal: GoalView; className?: string }) {
  const { mastered, total, share } = goalProgress(goal);
  return (
    <span className={cn("flex items-center gap-3", className)}>
      <span
        className="h-1 flex-1 overflow-hidden rounded-full bg-grey-100"
        role="meter"
        aria-label={`${goal.title}: ${mastered} of ${total} steps mastered`}
        aria-valuenow={Math.round(share * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <span className="goal-fill block h-full rounded-full bg-green" style={{ width: `${share * 100}%` }} />
      </span>
      <span className="w-12 shrink-0 text-right font-mono text-xs text-grey-500 tabular-nums">
        {mastered}/{total}
      </span>
    </span>
  );
}

/** A goal on the goals page: a card with its serif title, progress, the next step and the tutor's latest word. */
export function GoalCard({ goal, course }: { goal: GoalView; course?: CourseSummary }) {
  const next = goal.steps.find((s) => s.status !== "mastered");
  return (
    <li data-testid="goal-card">
      <Link
        href={`/goals/${goal.id}`}
        className="group box grid h-full content-start gap-3 p-5 outline-none transition-colors hover:border-grey-300 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="flex items-start justify-between gap-3">
          <p className="eyebrow">{course ? `${course.icon} ${course.name}` : goal.status === "done" ? "Done" : "Goal"}</p>
          {goal.targetDate ? <span className="eyebrow shrink-0">{dueLabel(goal.targetDate)}</span> : null}
        </div>
        <p className="headline text-[24px] leading-tight">{goal.title}</p>
        <GoalMeter goal={goal} />
        <ol className="flex gap-1" aria-hidden>
          {goal.steps.map((s) => (
            <li key={s.id} className={cn("h-1 flex-1 rounded-full", STEP_STYLE[s.status].dot)} />
          ))}
        </ol>
        <p className="flex items-center gap-1.5 text-sm text-grey-500">
          {goal.status === "done" || !next ? (
            <>
              <Check className="size-4 text-green" aria-hidden /> Every step mastered
            </>
          ) : (
            <>
              <span className="shrink-0">Next:</span>
              <span className="truncate text-grey-900">{next.title}</span>
              <ArrowRight className="ml-auto size-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </>
          )}
        </p>
        {goal.tutorNote ? (
          <p className="line-clamp-2 font-serif text-[15px] leading-snug text-grey-500 italic">{firstSentence(goal.tutorNote)}</p>
        ) : null}
      </Link>
    </li>
  );
}

/** A goal on the dashboard: one row of a list, like a table of contents. */
export function GoalRow({ goal, course }: { goal: GoalView; course?: CourseSummary }) {
  const next = goal.steps.find((s) => s.status !== "mastered");
  return (
    <li data-testid="goal-card">
      <Link
        href={`/goals/${goal.id}`}
        className="group grid items-center gap-x-6 gap-y-1.5 px-2 py-4 outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_220px]"
      >
        <span className="min-w-0">
          <span className="headline block truncate text-[23px] leading-tight">{goal.title}</span>
          {course || goal.targetDate ? (
            <span className="eyebrow mt-1 block">
              {[course ? `${course.icon} ${course.name}` : null, goal.targetDate ? dueLabel(goal.targetDate) : null].filter(Boolean).join(" · ")}
            </span>
          ) : null}
        </span>
        <span className="min-w-0 truncate text-[15px] text-grey-500">
          {goal.status === "done" || !next ? "Every step mastered" : `Next: ${next.title}`}
        </span>
        <GoalMeter goal={goal} />
      </Link>
    </li>
  );
}

// ------------------------------------------------------------------ a new goal

type Source = "text" | "homework" | "flashcards" | "track";

/** A photo shrunk to 1600 px at most, as a WebP data URL. */
async function photoDataUrl(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/webp", 0.85);
}

const PLANNING = [
  "Reading what you want to learn…",
  "Splitting it into steps…",
  "Putting them in order…",
];

function Planning({ photo }: { photo: string | null }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % PLANNING.length), 2000);
    return () => clearInterval(t);
  }, []);
  return (
    <div
      className="grid justify-items-center gap-5 py-6"
      role="status"
      aria-live="polite"
      data-testid="goal-planning"
    >
      {photo ? (
        <span className="relative block w-full max-w-xs overflow-hidden rounded-xl ring-1 ring-black/10">
          {/* eslint-disable-next-line @next/next/no-img-element -- the photo being read */}
          <img
            src={photo}
            alt="Your homework being read"
            className="block max-h-48 w-full object-contain"
          />
          <span aria-hidden className="ai-scan absolute inset-0" />
        </span>
      ) : (
        <ol className="grid w-full max-w-xs gap-2" aria-hidden>
          {[0, 1, 2, 3].map((k) => (
            <li
              key={k}
              className="goal-plan-step flex items-center gap-3"
              style={{ animationDelay: `${k * 0.35}s` }}
            >
              <span className="size-4 rounded-full border-2 border-grey-300" />
              <span className="ai-skeleton h-3 flex-1 rounded" />
            </li>
          ))}
        </ol>
      )}
      <div className="flex items-center gap-3">
        <span className="ai-dots flex items-end gap-1" aria-hidden>
          <span />
          <span />
          <span />
        </span>
        <span key={i} className="ai-thinking-label text-sm text-grey-500">
          {PLANNING[i]}
        </span>
      </div>
    </div>
  );
}

export function NewGoalButton({
  courses,
  decks,
  defaultCourse = null,
  className,
  variant = "primary",
  label = "New goal",
}: {
  courses: Pick<CourseSummary, "id" | "name" | "icon">[];
  decks: { deck: string; cards: number }[];
  defaultCourse?: string | null;
  className?: string;
  variant?: "primary" | "secondary" | "ghost";
  label?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState<Source>("text");
  const [title, setTitle] = useState("");
  const [why, setWhy] = useState("");
  const [level, setLevel] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [courseId, setCourseId] = useState(defaultCourse ?? "");
  const [deck, setDeck] = useState(decks[0]?.deck ?? "");
  const [photo, setPhoto] = useState<string | null>(null);
  const [track, setTrack] = useState(TRACKS[0].id);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setSource("text");
    setTitle("");
    setWhy("");
    setLevel("");
    setTargetDate("");
    setPhoto(null);
    setBusy(false);
  };

  const submit = async () => {
    const goalTitle =
      title.trim() ||
      (source === "flashcards"
        ? `Learn my ${deck} cards`
        : source === "homework"
          ? "Get on top of this homework"
          : source === "track"
            ? (TRACKS.find((t) => t.id === track)?.title ?? "")
            : "");
    if (goalTitle.length < 2)
      return void toast.error("Say what you want to learn.");
    if (source === "homework" && !photo)
      return void toast.error("Add a photo of your homework.");
    if (source === "flashcards" && !deck)
      return void toast.error("Pick a deck.");
    setBusy(true);
    try {
      const res = await fetch("/api/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: goalTitle,
          why: why.trim() || undefined,
          level: level.trim() || undefined,
          targetDate: targetDate || undefined,
          courseId: courseId || null,
          source:
            source === "homework"
              ? { kind: "homework", image: photo }
              : source === "flashcards"
                ? { kind: "flashcards", deck }
                : source === "track"
                  ? { kind: "track", track }
                  : { kind: "text" },
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? "Couldn't plan that goal.");
      setOpen(false);
      reset();
      router.push(`/goals/${json.id}`);
    } catch (err) {
      setBusy(false);
      toast.error(
        err instanceof Error ? err.message : "Couldn't plan that goal.",
      );
    }
  };

  const SOURCES: { id: Source; label: string; Icon: typeof PenLine }[] = [
    { id: "text", label: "Describe it", Icon: PenLine },
    { id: "homework", label: "From homework", Icon: Camera },
    { id: "flashcards", label: "From flashcards", Icon: GalleryVerticalEnd },
    { id: "track", label: "A course track", Icon: GraduationCap },
  ];

  return (
    <>
      <Button
        size="sm"
        variant={variant}
        className={className}
        onClick={() => setOpen(true)}
        data-testid="new-goal"
      >
        <Plus /> {label}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (busy) return;
          setOpen(o);
          if (!o) reset();
        }}
      >
        <DialogContent
          title="A new goal"
          description="Say what you want to learn. The AI tutor splits it into steps, and tests on each step track how you're doing."
          size="lg"
        >
          {busy ? (
            <Planning photo={source === "homework" ? photo : null} />
          ) : (
            <form
              className="grid gap-5"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              <div
                className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                role="tablist"
                aria-label="Start from"
              >
                {SOURCES.map(({ id, label: l, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={source === id}
                    onClick={() => setSource(id)}
                    className={cn(
                      "grid justify-items-center gap-1.5 rounded-xl border-2 px-2 py-3 text-xs font-bold outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm",
                      source === id
                        ? "border-grey-900 bg-beige-100"
                        : "border-grey-100 hover:border-grey-300",
                    )}
                    data-testid={`goal-source-${id}`}
                  >
                    <Icon className="size-5" aria-hidden /> {l}
                  </button>
                ))}
              </div>

              {source === "homework" ? (
                <div className="grid gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="sr-only"
                    data-testid="goal-photo"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (!f) return;
                      try {
                        setPhoto(await photoDataUrl(f));
                      } catch {
                        toast.error("Couldn't read that picture.");
                      }
                    }}
                  />
                  {photo ? (
                    <div className="flex items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element -- their photo */}
                      <img
                        src={photo}
                        alt="Your homework"
                        className="h-20 w-28 rounded-lg object-cover ring-1 ring-black/10"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => fileRef.current?.click()}
                      >
                        Use another photo
                      </Button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="grid justify-items-center gap-2 rounded-xl border-2 border-dashed border-grey-300 px-4 py-6 text-sm text-grey-500 outline-none hover:border-grey-900 hover:text-grey-900 focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Camera className="size-6" aria-hidden />
                      Take or choose a photo of your homework
                    </button>
                  )}
                  <p className="text-xs text-grey-500">
                    The tutor reads it, works out what it practises and where
                    you went wrong, and starts with that.
                  </p>
                </div>
              ) : null}

              {source === "flashcards" ? (
                decks.length ? (
                  <div className="grid gap-1.5">
                    <Label htmlFor="goal-deck">Deck</Label>
                    <Select
                      id="goal-deck"
                      value={deck}
                      onChange={(e) => setDeck(e.target.value)}
                      data-testid="goal-deck"
                    >
                      {decks.map((d) => (
                        <option key={d.deck} value={d.deck}>
                          {d.deck} ({d.cards} {d.cards === 1 ? "card" : "cards"}
                          )
                        </option>
                      ))}
                    </Select>
                  </div>
                ) : (
                  <p className="rounded-xl bg-beige-100 px-4 py-3 text-sm text-grey-500">
                    You don&apos;t have any flashcards yet. Make some on the
                    canvas (select something and choose Flashcard, or summarise
                    a frame).
                  </p>
                )
              ) : null}

              {source === "track" ? (
                <div
                  className="grid gap-2 sm:grid-cols-2"
                  role="radiogroup"
                  aria-label="Course track"
                  data-testid="goal-tracks"
                >
                  {TRACKS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="radio"
                      aria-checked={track === t.id}
                      onClick={() => setTrack(t.id)}
                      className={cn(
                        "grid gap-0.5 rounded-xl border-2 px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        track === t.id
                          ? "border-grey-900 bg-beige-100"
                          : "border-grey-100 hover:border-grey-300",
                      )}
                      data-testid={`goal-track-${t.id}`}
                    >
                      <span className="text-sm font-bold">{t.title}</span>
                      <span className="text-xs text-grey-500">
                        {t.steps.length} steps · {t.blurb}
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}

              <div className="grid gap-1.5">
                <Label htmlFor="goal-title">
                  What do you want to learn?
                  {source !== "text" ? " (optional)" : ""}
                </Label>
                <Input
                  id="goal-title"
                  maxLength={200}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    source === "text"
                      ? "Pre-calculus before the summer"
                      : source === "track"
                        ? "Leave empty to use the track's name"
                        : "Leave empty to let the tutor name it"
                  }
                  data-testid="goal-title"
                  autoFocus
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className={cn("grid gap-1.5", source === "track" && "hidden")}>
                  <Label htmlFor="goal-level">
                    Where are you now? (optional)
                  </Label>
                  <Input
                    id="goal-level"
                    maxLength={300}
                    value={level}
                    onChange={(e) => setLevel(e.target.value)}
                    placeholder="I'm fine with algebra, shaky on functions"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="goal-why">Why? (optional)</Label>
                  <Input
                    id="goal-why"
                    maxLength={500}
                    value={why}
                    onChange={(e) => setWhy(e.target.value)}
                    placeholder="For my calculus class in September"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="goal-date">By when? (optional)</Label>
                  <Input
                    id="goal-date"
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    data-testid="goal-date"
                  />
                </div>
                {courses.length ? (
                  <div className="grid gap-1.5">
                    <Label htmlFor="goal-course">Course (optional)</Label>
                    <Select
                      id="goal-course"
                      value={courseId}
                      onChange={(e) => setCourseId(e.target.value)}
                    >
                      <option value="">None</option>
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.icon} {c.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                ) : null}
              </div>
              <DialogFooter>
                <p className="mr-auto text-xs text-grey-500 max-sm:text-center">
                  {source === "track"
                    ? "Ready-made steps: doesn't use any AI."
                    : "Uses one AI use from your month."}
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" data-testid="goal-plan">
                  <Sparkles />{" "}
                  {source === "track" ? "Start this track" : "Plan my steps"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
