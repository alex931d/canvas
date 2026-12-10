import { ArrowRight, Eye, Timer, UsersRound } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { NewDrawingButton } from "@/components/gallery/new-drawing-button";
import { DrawingCard } from "@/components/gallery/drawing-card";
import { DrawingMenu } from "@/components/gallery/drawing-menu";
import { PendingBrowserDrawings } from "@/components/gallery/browser-gallery";
import { buttonClasses } from "@/components/kit";
import { MoveBrowserProfile } from "@/components/settings/move-browser-profile";
import { listSharedWithMe } from "@/lib/drawings";
import { dashboardData, type TestSummary } from "@/lib/space/data";
import { cn } from "@/lib/utils";
import { listWorkspaces } from "@/lib/workspaces/data";
import { canEditInWorkspace } from "@/lib/workspaces/roles";
import { LearnStrip } from "@/components/learn/learn-strip";
import { CourseCard, NewCourseButton } from "./courses";
import { GoalRow, NewGoalButton } from "./goals";
import { NotesGallery } from "./notes";
import { SpaceHeader } from "./space-header";
import { ClockCard, Pomodoro, WeekStrip } from "./widgets";

/*
 * The dashboard: the cover and title; a "start here" card with the next
 * thing to do beside this week's streak; four numbers; then goals as a
 * list, courses and notes as card grids, recent tests, and a row of tools
 * (the clock, a Pomodoro timer). Headings in the serif, small labels in
 * monospace capitals, everything else in cards with hairlines.
 */

const GOAL_IDEAS = ["Learn pre-calculus", "Get on top of my chemistry homework", "Know my biology flashcards"];

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, ""));
const mins = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function scoreTone(t: TestSummary) {
  const share = t.total ? t.score / t.total : 0;
  return share >= 0.8 ? "text-green" : share >= 0.5 ? "text-gold" : "text-red";
}

/** Days in a row, up to today, with something done (today may still be empty). */
function streakOf(week: { tests: number; cards: number; drawings: number }[]) {
  const today = (new Date().getDay() + 6) % 7;
  const busy = (i: number) => !!week[i] && week[i].tests + week[i].cards + week[i].drawings > 0;
  let n = 0;
  for (let i = busy(today) ? today : today - 1; i >= 0 && busy(i); i--) n++;
  return n;
}

/** A section: a big serif heading, a small label beside it, and what you can do at the right. */
function Section({
  id,
  title,
  label,
  action,
  children,
  className,
}: {
  id: string;
  title: string;
  label?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={id} className={cn("grid gap-5", className)}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b pb-3">
        <div className="flex items-baseline gap-3">
          <h2 id={id} className="headline text-[30px] leading-none sm:text-[34px]">
            {title}
          </h2>
          {label ? <span className="eyebrow">{label}</span> : null}
        </div>
        {action ? <div className="flex items-center gap-2">{action}</div> : null}
      </div>
      {children}
    </section>
  );
}

function Stat({
  value,
  label,
  href,
  testId,
  valueTestId,
}: {
  value: ReactNode;
  label: string;
  href?: string;
  testId?: string;
  valueTestId?: string;
}) {
  const body = (
    <>
      <span className="headline block text-[40px] leading-none tabular-nums" data-testid={valueTestId}>
        {value}
      </span>
      <span className="eyebrow mt-2 block">{label}</span>
    </>
  );
  return href ? (
    <Link
      href={href}
      className="block px-6 py-5 outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      data-testid={testId}
    >
      {body}
    </Link>
  ) : (
    <div className="px-6 py-5" data-testid={testId}>
      {body}
    </div>
  );
}

export async function Dashboard({ course }: { course: string | null }) {
  const [data, shared, teams] = await Promise.all([dashboardData(), listSharedWithMe(), listWorkspaces()]);
  const { space, courses, goals, tests, cards, drawings, week, decks } = data;
  const active = course && courses.some((c) => c.id === course) ? course : null;
  const activeGoals = goals.filter((g) => g.status === "active");
  const next = activeGoals.flatMap((g) =>
    g.steps.filter((s) => s.status !== "mastered").map((s) => ({ goal: g, step: s })),
  )[0];
  const mastered = goals.reduce((n, g) => n + g.steps.filter((s) => s.status === "mastered").length, 0);
  const steps = goals.reduce((n, g) => n + g.steps.length, 0);
  const streak = streakOf(week);
  const weekTests = week.reduce((n, d) => n + d.tests, 0);
  const lastDrawing = drawings[0];

  return (
    <div className="pb-28 md:pb-16" data-testid="dashboard">
      <PendingBrowserDrawings />
      <MoveBrowserProfile userId={data.user.id} />
      <SpaceHeader space={space} version={space.version} actions={<NewDrawingButton courseId={active} />} />

      <div className="mx-auto mt-8 grid w-full max-w-[1180px] gap-14 px-4 md:px-10">
        <div className="grid gap-4">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
            {/* ------------------------------------------------ start here */}
            <section aria-label="Start here" className="box grid content-start gap-2 p-6 sm:p-7" data-testid="start-here">
              {next ? (
                <>
                  <p className="eyebrow">Up next</p>
                  <h2 className="headline text-[30px] leading-[1.1] text-balance sm:text-[36px]">{next.step.title}</h2>
                  <p className="text-[15px] text-grey-500">
                    {next.goal.title} · step {next.goal.steps.indexOf(next.step) + 1} of {next.goal.steps.length}
                    {next.step.bestScore !== null ? ` · best ${Math.round(next.step.bestScore * 100)}%` : ""}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link
                      href={`/goals/${next.goal.id}?test=${next.step.id}`}
                      className={buttonClasses({ size: "lg", className: "min-w-40" })}
                      data-testid="quick-test"
                    >
                      Test me <ArrowRight />
                    </Link>
                    <Link href={`/goals/${next.goal.id}`} className={buttonClasses({ size: "lg", variant: "secondary" })}>
                      Open the goal
                    </Link>
                  </div>
                </>
              ) : lastDrawing ? (
                <>
                  <p className="eyebrow">Pick up where you left off</p>
                  <h2 className="headline text-[30px] leading-[1.1] text-balance sm:text-[36px]">{lastDrawing.title}</h2>
                  <p className="text-[15px] text-grey-500">
                    Your latest drawing. Frame a topic on it to summarise it, test yourself, or make a mind map.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link href={`/drawings/${lastDrawing.id}`} className={buttonClasses({ size: "lg", className: "min-w-40" })}>
                      Open it <ArrowRight />
                    </Link>
                    <Link href="/goals" className={buttonClasses({ size: "lg", variant: "secondary" })} data-testid="quick-test">
                      Take a test
                    </Link>
                  </div>
                </>
              ) : (
                <>
                  <p className="eyebrow">Start here</p>
                  <h2 className="headline text-[30px] leading-[1.1] sm:text-[36px]">Set your first goal</h2>
                  <p className="max-w-xl text-[15px] text-grey-500">
                    Say what you want to learn, or give the tutor a photo of your homework or a flashcard deck. It plans the steps, and you
                    test yourself on each one.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <NewGoalButton courses={courses} decks={decks} defaultCourse={active} label="Set a goal" className="h-11 px-5.5" />
                    <Link href="/goals" className={buttonClasses({ size: "lg", variant: "secondary" })} data-testid="quick-test">
                      Take a test
                    </Link>
                  </div>
                </>
              )}
            </section>

            {/* ------------------------------------------------ this week */}
            <section aria-labelledby="week-title" className="box grid content-start gap-3 p-6">
              <p id="week-title" className="eyebrow">
                This week · streak
              </p>
              <p className="text-[15px] leading-relaxed text-grey-500">
                {streak ? (
                  <>
                    <span className="headline mr-1.5 text-[28px] text-grey-900">{streak}</span>
                    {streak === 1 ? "day" : "days"} in a row. Test yourself or review cards today to keep it going.
                  </>
                ) : (
                  <>Review a few cards or take a short test each day to start a streak.</>
                )}
              </p>
              <WeekStrip week={week} />
            </section>
          </div>

          {/* ------------------------------------------------ numbers */}
          <dl className="box grid grid-cols-2 overflow-hidden md:grid-cols-4 md:divide-x [&>*:nth-child(-n+2)]:max-md:border-b [&>*:nth-child(odd)]:max-md:border-r">
            <Stat value={cards.due} label={cards.due === 1 ? "Card due" : "Cards due"} href="/study" testId="cards-due" valueTestId="due-count" />
            <Stat value={`${mastered}/${steps}`} label="Steps mastered" href="/goals" />
            <Stat value={weekTests} label={weekTests === 1 ? "Test this week" : "Tests this week"} />
            <Stat value={drawings.length} label={drawings.length === 1 ? "Drawing" : "Drawings"} href="#notes" />
          </dl>
        </div>

        {/* ------------------------------------------------ goals */}
        <Section
          id="goals-title"
          title="Goals"
          label={activeGoals.length ? `${activeGoals.length} going` : "Goal tracker"}
          action={
            <>
              {goals.length ? (
                <Link href="/goals" className={buttonClasses({ size: "sm", variant: "ghost" })}>
                  All goals
                </Link>
              ) : null}
              <NewGoalButton courses={courses} decks={decks} defaultCourse={active} variant="secondary" />
            </>
          }
        >
          {goals.length ? (
            <ul className="-mt-5 grid divide-y" data-testid="goals">
              {goals.slice(0, 6).map((g) => (
                <GoalRow key={g.id} goal={g} course={courses.find((c) => c.id === g.courseId)} />
              ))}
            </ul>
          ) : (
            <div className="box grid gap-3 p-6" data-testid="goals-empty">
              <p className="headline text-2xl">What do you want to learn?</p>
              <p className="max-w-2xl text-[15px] leading-relaxed text-grey-500">
                Set a goal and the AI tutor splits it into steps. Take a short test on each step: score 80% and it&apos;s mastered. Start from
                a description, a photo of your homework, a flashcard deck, or a mind map.
              </p>
              <p className="flex flex-wrap gap-2">
                {GOAL_IDEAS.map((idea) => (
                  <span key={idea} className="rounded-full border px-3 py-1 font-mono text-xs text-grey-500">
                    {idea}
                  </span>
                ))}
              </p>
              <div>
                <NewGoalButton courses={courses} decks={decks} label="Set a goal" />
              </div>
            </div>
          )}
        </Section>

        {/* ------------------------------------------------ courses */}
        <Section
          id="courses-title"
          title="Courses"
          label={courses.length ? `${courses.length} ${courses.length === 1 ? "subject" : "subjects"}` : "Your subjects"}
          action={courses.length ? <NewCourseButton variant="secondary" /> : null}
        >
          {courses.length ? (
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="courses">
              {courses.map((c) => (
                <CourseCard key={c.id} course={c} active={c.id === active} />
              ))}
            </ul>
          ) : (
            <div className="box flex flex-wrap items-center justify-between gap-4 p-6">
              <p className="max-w-lg text-[15px] text-grey-500">
                <span className="text-grey-900">Make a course for each subject.</span> Its card shows its notes and how far you are with its
                goals, and picking it shows only its notes.
              </p>
              <NewCourseButton variant="secondary" label="New course" />
            </div>
          )}
        </Section>

        {/* ------------------------------------------------ learn: courses to buy */}
        <LearnStrip userId={data.user.id} />

        {/* ------------------------------------------------ notes */}
        <div id="notes" className="scroll-mt-6">
          <Section id="notes-title" title="Notes" label="Most recent first">
            <NotesGallery
              notes={drawings.map((d) => ({ ...d, updatedAt: d.updatedAt.toISOString() }))}
              courses={courses}
              active={active}
              workspaces={teams.filter((w) => canEditInWorkspace(w.role)).map(({ id, name }) => ({ id, name }))}
            />
          </Section>
        </div>

        {/* ------------------------------------------------ tests, focus */}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px_300px]">
          <section aria-labelledby="tests-title" className="box grid content-start gap-3 p-6">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="tests-title" className="headline text-2xl">
                Recent tests
              </h2>
              <span className="eyebrow">Score · time</span>
            </div>
            {tests.length ? (
              <ul className="grid divide-y border-t" data-testid="recent-tests">
                {tests.map((t) => (
                  <li key={t.id}>
                    <Link
                      href={t.goalId ? `/goals/${t.goalId}` : t.drawingId ? `/drawings/${t.drawingId}` : "/goals"}
                      className="flex items-center gap-3 py-2.5 outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="min-w-0 flex-1 truncate text-[15px]">{t.title}</span>
                      <span className={cn("shrink-0 font-mono text-xs tabular-nums", scoreTone(t))}>
                        {fmt(t.score)}/{t.total}
                      </span>
                      {t.seconds !== null ? (
                        <span
                          className="flex w-14 shrink-0 items-center justify-end gap-1 font-mono text-[11px] text-grey-500 tabular-nums"
                          title={t.timeLimit ? "Timed test" : "Time taken"}
                        >
                          {t.timeLimit ? <Timer className="size-3" aria-label="Timed" /> : null}
                          {mins(t.seconds)}
                        </span>
                      ) : (
                        <span className="w-14 shrink-0" />
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[15px] leading-relaxed text-grey-500">
                Tests you take show up here: from a goal&apos;s step, or from a frame on the canvas (select it and choose Test me). You can give
                them a time limit.
              </p>
            )}
          </section>
          <div className="box p-6">
            <ClockCard />
          </div>
          <Pomodoro />
        </div>

        {/* ------------------------------------------------ shared, teams */}
        {shared.length ? (
          <Section id="shared-title" title="Shared with you" label={`${shared.length}`}>
            <ul className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 xl:grid-cols-3">
              {shared.map((d, i) => (
                <DrawingCard
                  key={d.id}
                  index={i}
                  id={d.id}
                  title={d.title}
                  thumbnail={d.thumbnail}
                  accent="bg-cyan"
                  menu={<DrawingMenu id={d.id} title={d.title} kind="shared" />}
                  detail={<>Shared by {d.ownerName ?? "someone"}</>}
                  chip={
                    d.role === "viewer" ? (
                      <>
                        <Eye className="size-3.5" /> View only
                      </>
                    ) : null
                  }
                />
              ))}
            </ul>
          </Section>
        ) : null}

        <Section
          id="teams-title"
          title="Workspaces"
          label="Classes and study groups"
          action={
            <Link href="/workspaces" className={buttonClasses({ size: "sm", variant: "secondary" })}>
              {teams.length ? "All workspaces" : "Start one"}
            </Link>
          }
        >
          {teams.length ? (
            <ul className="-mt-5 grid divide-y" data-testid="gallery-workspaces">
              {teams.map((w) => (
                <li key={w.id}>
                  <Link
                    href={`/workspaces/${w.id}`}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-3.5 outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring sm:grid-cols-[260px_minmax(0,1fr)_auto]"
                  >
                    <span className="headline truncate text-[22px]">{w.name}</span>
                    <span className="hidden truncate text-[15px] text-grey-500 sm:block">
                      {w.members} {w.members === 1 ? "person" : "people"}
                    </span>
                    <span className="font-mono text-xs text-grey-500 tabular-nums">
                      {w.drawings} {w.drawings === 1 ? "drawing" : "drawings"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex max-w-prose items-start gap-2 text-[15px] text-grey-500">
              <UsersRound className="mt-0.5 size-4 shrink-0" aria-hidden />A workspace is a place for a class, a study group or a team: invite
              people once, and everyone in it can open its drawings.
            </p>
          )}
        </Section>
      </div>
    </div>
  );
}
