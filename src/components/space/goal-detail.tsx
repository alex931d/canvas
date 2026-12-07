"use client";

import { Archive, Check, CheckCircle2, ChevronDown, Flag, GraduationCap, MoreHorizontal, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ChatMarkdown } from "@/components/editor/chat-markdown";
import { Button, ConfirmDialog, Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger, Select, toast } from "@/components/kit";
import type { CourseSummary, GoalStepView, GoalView } from "@/lib/space/data";
import { cn } from "@/lib/utils";
import { dueLabel, goalProgress, STEP_STYLE } from "./goals";

/*
 * One goal: the tutor's note (and a check-in for a new one), the steps in
 * order with a Test me on each, and the goal's own settings.
 */

const TestModal = dynamic(() => import("@/components/editor/test-modal").then((m) => m.TestModal), { ssr: false });

async function call(url: string, init: RequestInit) {
  const res = await fetch(url, { headers: { "Content-Type": "application/json" }, ...init });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error ?? "That didn't work. Try again.");
  return json;
}

function StepRow({
  step,
  index,
  next,
  onTest,
  onStatus,
}: {
  step: GoalStepView;
  index: number;
  next: boolean;
  onTest: () => void;
  onStatus: (s: GoalStepView["status"]) => void;
}) {
  const style = STEP_STYLE[step.status];
  return (
    <li
      className={cn(
        "goal-step relative grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 rounded-xl p-4 ring-1 ring-black/5",
        next ? "bg-pastel-butter" : "bg-card",
      )}
      style={{ animationDelay: `${index * 60}ms` }}
      data-testid="goal-step"
      data-status={step.status}
    >
      <span
        className={cn(
          "grid size-9 place-items-center rounded-full font-mono text-sm font-semibold",
          step.status === "mastered" ? "bg-green text-white" : step.status === "learning" ? "bg-gold/30" : "bg-grey-100 text-grey-500",
        )}
        aria-hidden
      >
        {step.status === "mastered" ? <Check className="size-4" /> : index + 1}
      </span>
      <div className="grid min-w-0 gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="font-bold">{step.title}</h3>
          {next ? <span className="rounded-full bg-grey-900 px-2 py-0.5 font-mono text-[11px] text-white">next</span> : null}
          <Menu>
            <MenuTrigger
              className={cn("ml-auto flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold outline-none focus-visible:ring-2 focus-visible:ring-ring", style.chip)}
              aria-label={`${step.title}: ${style.label}. Change`}
              data-testid="step-status"
            >
              {style.label} <ChevronDown className="size-3" aria-hidden />
            </MenuTrigger>
            <MenuContent align="end">
              <MenuLabel>Mark it as</MenuLabel>
              {(["todo", "learning", "mastered"] as const).map((s) => (
                <MenuItem key={s} onSelect={() => onStatus(s)} aria-checked={s === step.status} role="menuitemradio">
                  <span className={cn("size-2 rounded-full", STEP_STYLE[s].dot)} aria-hidden /> {STEP_STYLE[s].label}
                </MenuItem>
              ))}
            </MenuContent>
          </Menu>
        </div>
        {step.detail ? (
          <div className="text-sm text-grey-500">
            <ChatMarkdown text={step.detail} />
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button size="sm" variant={next ? "primary" : "secondary"} onClick={onTest} data-testid="step-test">
            <GraduationCap /> {step.tests ? "Test me again" : "Test me"}
          </Button>
          {step.bestScore !== null ? (
            <span className="flex items-center gap-2 font-mono text-xs text-grey-500">
              best
              <span className="h-1.5 w-20 overflow-hidden rounded-full bg-grey-100" aria-hidden>
                <span className={cn("block h-full rounded-full", step.bestScore >= 0.8 ? "bg-green" : "bg-gold")} style={{ width: `${step.bestScore * 100}%` }} />
              </span>
              <span className="text-grey-900 tabular-nums" data-testid="step-best">
                {Math.round(step.bestScore * 100)}%
              </span>
              · {step.tests} {step.tests === 1 ? "test" : "tests"}
            </span>
          ) : null}
        </div>
      </div>
    </li>
  );
}

export function GoalDetail({
  goal,
  courses,
  openTestFor,
}: {
  goal: GoalView;
  courses: Pick<CourseSummary, "id" | "name" | "icon">[];
  /** A step to start a test on straight away (?test=). */
  openTestFor: string | null;
}) {
  const router = useRouter();
  const [note, setNote] = useState(goal.tutorNote);
  const [nextId, setNextId] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [test, setTest] = useState<{ key: number; step: GoalStepView } | null>(() => {
    const s = openTestFor ? goal.steps.find((x) => x.id === openTestFor) : null;
    return s ? { key: 1, step: s } : null;
  });
  const [deleting, setDeleting] = useState(false);
  const [pending, start] = useTransition();
  const { mastered, total, share } = goalProgress(goal);
  const next = nextId ?? goal.steps.find((s) => s.status !== "mastered")?.id ?? null;

  const patch = (body: Record<string, unknown>, done?: string) =>
    start(async () => {
      try {
        await call(`/api/goals/${goal.id}`, { method: "PATCH", body: JSON.stringify(body) });
        if (done) toast.success(done);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "That didn't work.");
      }
    });

  const setStatus = (step: GoalStepView, status: GoalStepView["status"]) =>
    start(async () => {
      try {
        await call(`/api/goals/${goal.id}/steps/${step.id}`, { method: "PATCH", body: JSON.stringify({ status }) });
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "That didn't work.");
      }
    });

  const checkIn = async () => {
    setChecking(true);
    try {
      const r = await call(`/api/goals/${goal.id}/check-in`, { method: "POST" });
      setNote(r.note);
      setNextId(r.next);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The tutor couldn't check in.");
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_300px]">
      <section aria-labelledby="steps-title" className="min-w-0">
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-grey-100 pb-2.5">
          <h2 id="steps-title" className="font-mono text-sm font-semibold tracking-[0.22em]">
            steps
          </h2>
          <span className="font-mono text-xs text-grey-500" data-testid="goal-progress">
            {mastered} of {total} mastered
          </span>
        </div>
        <ol className="grid gap-3">
          {goal.steps.map((s, i) => (
            <StepRow key={s.id} step={s} index={i} next={s.id === next && goal.status === "active"} onTest={() => setTest({ key: Date.now(), step: s })} onStatus={(st) => setStatus(s, st)} />
          ))}
        </ol>
        {goal.status === "active" && total > 0 && mastered === total ? (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-pastel-mint px-5 py-4" data-testid="goal-complete">
            <p className="flex items-center gap-2 font-bold">
              <CheckCircle2 className="size-5 text-green" aria-hidden /> Every step is mastered.
            </p>
            <Button onClick={() => patch({ status: "done" }, "Goal done. Well done!")} disabled={pending} data-testid="goal-done">
              <Flag /> Mark the goal done
            </Button>
          </div>
        ) : null}
      </section>

      <aside className="grid content-start gap-6" aria-label="About this goal">
        <section className="ink-island grid gap-3 rounded-2xl bg-grey-900 p-5 text-white" aria-labelledby="tutor-title" data-testid="tutor-note">
          <h2 id="tutor-title" className="flex items-center gap-2 font-mono text-xs tracking-[0.2em] text-white/70">
            <Sparkles className="size-3.5" aria-hidden /> from your tutor
          </h2>
          {checking ? (
            <div className="flex items-center gap-3 py-2" role="status">
              <span className="ai-dots flex items-end gap-1" aria-hidden>
                <span />
                <span />
                <span />
              </span>
              <span className="ai-thinking-label text-sm text-white/70">Looking at how it&apos;s going…</span>
            </div>
          ) : note ? (
            <div key={note} className="ai-answer text-[15px] leading-relaxed">
              <ChatMarkdown text={note} />
            </div>
          ) : (
            <p className="text-sm text-white/70">Take a test on a step, then check in: the tutor looks at your scores and says what to do next.</p>
          )}
          <Button variant="light" size="sm" className="justify-self-start" onClick={() => void checkIn()} disabled={checking} data-testid="check-in">
            <RotateCcw /> Check in
          </Button>
          <p className="text-[11px] text-white/50">A check-in uses one AI use.</p>
        </section>

        <section className="grid gap-3 rounded-2xl bg-card p-5" aria-label="Progress">
          <div className="flex items-baseline justify-between">
            <span className="font-mono text-3xl font-semibold tabular-nums">{Math.round(share * 100)}%</span>
            {goal.targetDate ? <span className="font-mono text-xs text-grey-500">{dueLabel(goal.targetDate)}</span> : null}
          </div>
          <span className="h-2 overflow-hidden rounded-full bg-grey-100" aria-hidden>
            <span className="goal-fill block h-full rounded-full bg-green" style={{ width: `${share * 100}%` }} />
          </span>
          {courses.length ? (
            <label className="grid gap-1.5">
              <span className="text-xs font-bold text-grey-500">Course</span>
              <Select fieldSize="sm" value={goal.courseId ?? ""} onChange={(e) => patch({ courseId: e.target.value || null })} disabled={pending}>
                <option value="">None</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.name}
                  </option>
                ))}
              </Select>
            </label>
          ) : null}
          <label className="grid gap-1.5">
            <span className="text-xs font-bold text-grey-500">By when</span>
            <input
              type="date"
              className="h-9 rounded-lg border border-input bg-white px-3 text-sm"
              defaultValue={goal.targetDate ?? ""}
              onBlur={(e) => {
                const v = e.target.value || null;
                if (v !== goal.targetDate) patch({ targetDate: v });
              }}
            />
          </label>
          <Menu>
            <MenuTrigger asChild>
              <Button size="sm" variant="ghost" className="justify-self-start" data-testid="goal-menu">
                <MoreHorizontal /> More
              </Button>
            </MenuTrigger>
            <MenuContent align="start">
              {goal.status !== "active" ? (
                <MenuItem onSelect={() => patch({ status: "active" }, "Back on your goals.")}>
                  <RotateCcw /> Work on it again
                </MenuItem>
              ) : (
                <MenuItem onSelect={() => patch({ status: "done" }, "Goal done. Well done!")}>
                  <Flag /> Mark as done
                </MenuItem>
              )}
              {goal.status !== "archived" ? (
                <MenuItem onSelect={() => patch({ status: "archived" }, "Archived.")}>
                  <Archive /> Archive
                </MenuItem>
              ) : null}
              <MenuSeparator />
              <MenuItem tone="danger" onSelect={() => setDeleting(true)}>
                <Trash2 /> Delete goal
              </MenuItem>
            </MenuContent>
          </Menu>
        </section>
      </aside>

      {test ? (
        <TestModal
          key={test.key}
          open
          onOpenChange={(o) => {
            if (!o) {
              setTest(null);
              router.replace(`/goals/${goal.id}`, { scroll: false });
              router.refresh();
            }
          }}
          source={{ kind: "step", stepId: test.step.id, stepTitle: test.step.title, goalId: goal.id }}
          canAddToCanvas={false}
          onPlaceCards={() => {}}
          onResponse={() => {}}
        />
      ) : null}

      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete “${goal.title}”?`}
        description="Its steps go too. Tests you took stay in your recent tests."
        confirmLabel="Delete goal"
        onConfirm={() =>
          start(async () => {
            try {
              await call(`/api/goals/${goal.id}`, { method: "DELETE" });
              router.push("/goals");
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Couldn't delete it.");
            }
          })
        }
      />
    </div>
  );
}
