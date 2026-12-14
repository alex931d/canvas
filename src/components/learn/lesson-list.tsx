import { Check, ClipboardCheck, Lock } from "lucide-react";
import Link from "next/link";
import type { LessonProgress } from "@/lib/learn/data";
import { passedTest, quizScore } from "@/lib/learn/score";
import type { Course, Lesson } from "@/lib/learn/types";

/**
 * A course's lessons, grouped by chapter when it has them. Chapter tests show
 * whether they're passed (or the last score). Used on the course page and,
 * with no progress and nothing open, on the public course page.
 */
export function LessonList({
  course,
  progress,
  hrefFor,
  freeLabel,
  locks = true,
}: {
  course: Course;
  progress: Map<string, LessonProgress> | null;
  /** Where a lesson opens, or null when it's locked. */
  hrefFor: (lesson: Lesson, index: number) => string | null;
  /** The tag on the free first lesson, if it should show. */
  freeLabel?: string;
  /** Show a lock on lessons that don't open (off on the public outline). */
  locks?: boolean;
}) {
  const groups = course.units?.length
    ? course.units.map((u) => ({
        unit: u,
        items: course.lessons
          .map((l, i) => ({ l, i }))
          .filter(({ l }) => l.unit === u.id),
      }))
    : [{ unit: null, items: course.lessons.map((l, i) => ({ l, i })) }];
  let n = 0;
  return (
    <div className="grid gap-8" data-testid="course-lessons">
      {groups.map(({ unit, items }, g) => {
        const done = items.filter(({ l }) => progress?.get(l.id)?.done).length;
        return (
          <section
            key={unit?.id ?? "all"}
            className="grid gap-2"
            data-testid={unit ? `course-unit-${unit.id}` : undefined}
          >
            {unit ? (
              <header className="mb-1 grid gap-0.5">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="headline text-[22px]">
                    <span className="text-grey-500">Chapter {g + 1}.</span>{" "}
                    {unit.title}
                  </h3>
                  {progress ? (
                    <span className="shrink-0 text-sm text-grey-500">
                      {done} of {items.length}
                    </span>
                  ) : null}
                </div>
                <p className="text-sm text-grey-500">{unit.blurb}</p>
              </header>
            ) : null}
            <ol className="grid gap-2">
              {items.map(({ l, i }) => {
                const p = progress?.get(l.id);
                const href = hrefFor(l, i);
                if (!l.test) n++;
                const score = l.test && p ? quizScore(l, p.answers) : null;
                const tried =
                  !!score && Object.keys(p?.answers ?? {}).length > 0;
                const passed = !!p && l.test && passedTest(l, p.answers);
                const row = (
                  <>
                    <span
                      className={
                        p?.done
                          ? "grid size-8 shrink-0 place-items-center rounded-full bg-green text-white"
                          : "grid size-8 shrink-0 place-items-center rounded-full border text-sm font-semibold"
                      }
                    >
                      {p?.done ? (
                        <Check className="size-4" />
                      ) : l.test ? (
                        <ClipboardCheck className="size-4" aria-label="Test" />
                      ) : (
                        n
                      )}
                    </span>
                    <span className="grid min-w-0 flex-1 gap-0.5">
                      <span className="font-semibold">{l.title}</span>
                      <span className="text-sm text-grey-500">{l.goal}</span>
                    </span>
                    {l.test && score && tried ? (
                      <span
                        className={
                          passed
                            ? "shrink-0 rounded-full bg-green px-2 py-0.5 text-xs font-semibold text-white"
                            : "shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold"
                        }
                        data-testid={`course-test-${l.id}`}
                      >
                        {passed ? "Passed" : "Last try"}{" "}
                        {Math.round((score.right / score.total) * 100)}%
                      </span>
                    ) : null}
                    {href ? (
                      freeLabel && i === 0 ? (
                        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold">
                          {freeLabel}
                        </span>
                      ) : null
                    ) : !locks ? null : (
                      <Lock
                        className="size-4 shrink-0 text-grey-500"
                        aria-label="Locked"
                      />
                    )}
                  </>
                );
                return (
                  <li key={l.id} data-testid={`course-lesson-${l.id}`}>
                    {href ? (
                      <Link
                        href={href}
                        className="box flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted"
                      >
                        {row}
                      </Link>
                    ) : (
                      <div className="box flex items-center gap-3 px-4 py-3 opacity-80">
                        {row}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
