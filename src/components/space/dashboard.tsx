import {
  Eye,
  GalleryVerticalEnd,
  GraduationCap,
  Timer,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { NewDrawingButton } from "@/components/gallery/new-drawing-button";
import { DrawingCard } from "@/components/gallery/drawing-card";
import { DrawingMenu } from "@/components/gallery/drawing-menu";
import { PendingBrowserDrawings } from "@/components/gallery/browser-gallery";
import { MoveBrowserProfile } from "@/components/settings/move-browser-profile";
import { listSharedWithMe } from "@/lib/drawings";
import { dashboardData, type TestSummary } from "@/lib/space/data";
import { cn } from "@/lib/utils";
import { listWorkspaces } from "@/lib/workspaces/data";
import { canEditInWorkspace } from "@/lib/workspaces/roles";
import { CourseCard, CourseList, NewCourseButton } from "./courses";
import { GoalCard, NewGoalButton } from "./goals";
import { NotesGallery } from "./notes";
import { SpaceHeading } from "./page-header";
import { SpaceHeader } from "./space-header";
import { ClockCard, Pomodoro, WeekStrip } from "./widgets";

/*
 * The dashboard, in the study-space style: a cover and title, this week's
 * strip, then a side column (clock, quick actions, courses, a Pomodoro
 * timer) beside the main one (courses, the goal tracker, recent tests,
 * flashcards, notes, shared drawings and workspaces).
 */

const GOAL_IDEAS = [
  "Learn pre-calculus",
  "Get on top of my chemistry homework",
  "Know my biology flashcards",
];

function scoreTone(t: TestSummary) {
  const share = t.total ? t.score / t.total : 0;
  return share >= 0.8
    ? "bg-green text-white"
    : share >= 0.5
      ? "bg-gold/30 text-grey-900"
      : "bg-red/15 text-red";
}

const fmt = (n: number) =>
  Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, "");
const mins = (s: number) =>
  s < 60
    ? `${s}s`
    : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;

export async function Dashboard({ course }: { course: string | null }) {
  const [data, shared, teams] = await Promise.all([
    dashboardData(),
    listSharedWithMe(),
    listWorkspaces(),
  ]);
  const { space, courses, goals, tests, cards, drawings, week, decks } = data;
  const active = course && courses.some((c) => c.id === course) ? course : null;
  const activeGoals = goals.filter((g) => g.status === "active");
  const nextStep = activeGoals.flatMap((g) =>
    g.steps
      .filter((s) => s.status !== "mastered")
      .map((s) => ({ goal: g, step: s })),
  )[0];

  return (
    <div className="pb-28 md:pb-12" data-testid="dashboard">
      <PendingBrowserDrawings />
      <MoveBrowserProfile userId={data.user.id} />
      <SpaceHeader
        space={space}
        version={space.version}
        actions={<NewDrawingButton courseId={active} />}
      />

      <div className="mx-auto w-full max-w-[1200px] px-4 md:px-10">
        <section aria-label="This week" className="mt-8">
          <WeekStrip week={week} />
        </section>

        <div className="mt-10 grid gap-10 lg:grid-cols-[272px_minmax(0,1fr)]">
          {/* ---------------------------------------------------------- side column */}
          <aside className="order-2 grid content-start gap-8 lg:order-1" aria-label="At a glance">
            <ClockCard />

            <section aria-labelledby="quick-title">
              <SpaceHeading id="quick-title">quick actions</SpaceHeading>
              <ul className="grid gap-1.5 text-sm font-bold">
                <li>
                  <NewGoalButton
                    courses={courses}
                    decks={decks}
                    defaultCourse={active}
                    variant="secondary"
                    className="w-full justify-start"
                    label="New goal"
                  />
                </li>
                <li>
                  <Link
                    href="/study"
                    className="flex items-center gap-2 rounded-lg bg-card px-3 py-2 ring-1 ring-black/5 outline-none hover:ring-grey-900/20 focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <GalleryVerticalEnd className="size-4" aria-hidden /> Study
                    flashcards
                    {cards.due ? (
                      <span className="ml-auto rounded-full bg-red px-2 text-xs text-white">
                        {cards.due} due
                      </span>
                    ) : null}
                  </Link>
                </li>
                <li>
                  <Link
                    href={
                      nextStep
                        ? `/goals/${nextStep.goal.id}?test=${nextStep.step.id}`
                        : "/goals"
                    }
                    className="flex items-center gap-2 rounded-lg bg-card px-3 py-2 ring-1 ring-black/5 outline-none hover:ring-grey-900/20 focus-visible:ring-2 focus-visible:ring-ring"
                    data-testid="quick-test"
                  >
                    <GraduationCap className="size-4 shrink-0" aria-hidden />
                    <span className="truncate">
                      {nextStep
                        ? `Test me: ${nextStep.step.title}`
                        : "Take a test"}
                    </span>
                  </Link>
                </li>
              </ul>
            </section>

            <section aria-labelledby="my-courses-title">
              <SpaceHeading
                id="my-courses-title"
                action={<NewCourseButton label="Add" />}
              >
                my courses
              </SpaceHeading>
              {courses.length ? (
                <CourseList courses={courses} active={active} />
              ) : (
                <p className="text-sm text-grey-500">
                  Add the subjects you take, and file your notes and goals under
                  them.
                </p>
              )}
            </section>

            <Pomodoro />
          </aside>

          {/* ---------------------------------------------------------- main column */}
          <div className="order-1 grid min-w-0 content-start gap-10 lg:order-2">
            <section aria-labelledby="courses-title">
              <SpaceHeading
                id="courses-title"
                action={courses.length ? <NewCourseButton /> : null}
              >
                courses
              </SpaceHeading>
              {courses.length ? (
                <ul
                  className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4"
                  data-testid="courses"
                >
                  {courses.map((c) => (
                    <CourseCard key={c.id} course={c} />
                  ))}
                </ul>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-pastel-sky px-5 py-5">
                  <p className="max-w-md text-sm">
                    <span className="font-bold">
                      Make a course for each subject.
                    </span>{" "}
                    Its card shows its notes and how far you are with its goals.
                  </p>
                  <NewCourseButton variant="secondary" label="New course" />
                </div>
              )}
            </section>

            <section aria-labelledby="goals-title">
              <SpaceHeading
                id="goals-title"
                action={
                  <div className="flex items-center gap-2">
                    {goals.length ? (
                      <Link
                        href="/goals"
                        className="text-sm font-bold text-green underline-offset-4 hover:underline"
                      >
                        All goals
                      </Link>
                    ) : null}
                    <NewGoalButton
                      courses={courses}
                      decks={decks}
                      defaultCourse={active}
                      variant="ghost"
                    />
                  </div>
                }
              >
                goal tracker
              </SpaceHeading>
              {goals.length ? (
                <ul className="grid gap-3 sm:grid-cols-2" data-testid="goals">
                  {goals.slice(0, 6).map((g) => (
                    <GoalCard
                      key={g.id}
                      goal={g}
                      course={courses.find((c) => c.id === g.courseId)}
                    />
                  ))}
                </ul>
              ) : (
                <div
                  className="rounded-xl bg-pastel-lavender px-5 py-6"
                  data-testid="goals-empty"
                >
                  <p className="font-bold">What do you want to learn?</p>
                  <p className="mt-1 max-w-xl text-sm text-grey-900/75">
                    Set a goal and the AI tutor splits it into steps. Take a
                    short test on each step: score 80% and it&apos;s mastered.
                    Start from a description, a photo of your homework, or a
                    flashcard deck.
                  </p>
                  <p className="mt-3 flex flex-wrap gap-2 font-mono text-xs">
                    {GOAL_IDEAS.map((idea) => (
                      <span
                        key={idea}
                        className="rounded-full bg-white/70 px-3 py-1 dark:bg-white"
                      >
                        {idea}
                      </span>
                    ))}
                  </p>
                  <NewGoalButton
                    courses={courses}
                    decks={decks}
                    className="mt-4"
                    label="Set a goal"
                  />
                </div>
              )}
            </section>

            <div className="grid gap-10 md:grid-cols-[minmax(0,1fr)_260px]">
              <section aria-labelledby="tests-title">
                <SpaceHeading id="tests-title">recent tests</SpaceHeading>
                {tests.length ? (
                  <ul className="grid gap-1" data-testid="recent-tests">
                    {tests.map((t) => (
                      <li key={t.id}>
                        <Link
                          href={
                            t.goalId
                              ? `/goals/${t.goalId}`
                              : t.drawingId
                                ? `/drawings/${t.drawingId}`
                                : "/goals"
                          }
                          className="flex items-center gap-3 rounded-lg px-2 py-2 outline-none hover:bg-beige-100 focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span
                            className={cn(
                              "w-[68px] shrink-0 rounded-full px-2 py-0.5 text-center font-mono text-xs font-semibold tabular-nums",
                              scoreTone(t),
                            )}
                          >
                            {fmt(t.score)}/{t.total}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-sm font-bold">
                            {t.title}
                          </span>
                          {t.seconds !== null ? (
                            <span
                              className="flex shrink-0 items-center gap-1 font-mono text-[11px] text-grey-500"
                              title={t.timeLimit ? "Timed test" : "Time taken"}
                            >
                              {t.timeLimit ? (
                                <Timer className="size-3" aria-label="Timed" />
                              ) : null}
                              {mins(t.seconds)}
                            </span>
                          ) : null}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-grey-500">
                    Tests you take show up here: from a goal&apos;s step, or
                    from a frame on the canvas (select it and choose Test me).
                    You can give them a time limit.
                  </p>
                )}
              </section>

              <section aria-labelledby="cards-title">
                <SpaceHeading id="cards-title">flashcards</SpaceHeading>
                <Link
                  href="/study"
                  className="grid gap-1 rounded-xl bg-pastel-peach px-5 py-4 outline-none hover:brightness-[0.98] focus-visible:ring-2 focus-visible:ring-ring"
                  data-testid="cards-due"
                >
                  <span
                    className="font-mono text-4xl leading-none font-semibold tabular-nums"
                    data-testid="due-count"
                  >
                    {cards.due}
                  </span>
                  <span className="text-sm">
                    {cards.due === 1 ? "card due" : "cards due"}
                  </span>
                  <span className="mt-2 text-sm font-bold underline underline-offset-4">
                    {cards.total === 0
                      ? "How flashcards work"
                      : cards.due
                        ? "Study now"
                        : "All caught up"}
                  </span>
                </Link>
              </section>
            </div>

            <section
              aria-labelledby="notes-title"
              id="notes"
              className="scroll-mt-6"
            >
              <SpaceHeading
                id="notes-title"
                action={
                  <span className="font-mono text-xs text-grey-500">
                    most recent first
                  </span>
                }
              >
                notes
              </SpaceHeading>
              <NotesGallery
                notes={drawings.map((d) => ({
                  ...d,
                  updatedAt: d.updatedAt.toISOString(),
                }))}
                courses={courses}
                active={active}
                workspaces={teams.filter((w) => canEditInWorkspace(w.role)).map(({ id, name }) => ({ id, name }))}
              />
            </section>

            {shared.length ? (
              <section aria-labelledby="shared-title">
                <SpaceHeading id="shared-title">shared with you</SpaceHeading>
                <ul className="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
                  {shared.map((d, i) => (
                    <DrawingCard
                      key={d.id}
                      index={i}
                      id={d.id}
                      title={d.title}
                      thumbnail={d.thumbnail}
                      accent="bg-cyan"
                      menu={
                        <DrawingMenu id={d.id} title={d.title} kind="shared" />
                      }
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
              </section>
            ) : null}

            <section aria-labelledby="teams-title">
              <SpaceHeading
                id="teams-title"
                action={
                  <Link
                    href="/workspaces"
                    className="text-sm font-bold text-green underline-offset-4 hover:underline"
                  >
                    {teams.length ? "All workspaces" : "Start one"}
                  </Link>
                }
              >
                team workspaces
              </SpaceHeading>
              {teams.length ? (
                <ul
                  className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3"
                  data-testid="gallery-workspaces"
                >
                  {teams.map((w) => (
                    <li key={w.id}>
                      <Link
                        href={`/workspaces/${w.id}`}
                        className="flex items-center gap-3 rounded-lg bg-card px-4 py-3 ring-1 ring-black/5 outline-none hover:ring-green/50 focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span
                          className="grid size-9 shrink-0 place-items-center rounded-lg bg-pastel-mint font-mono font-semibold"
                          aria-hidden
                        >
                          {w.name.trim().charAt(0).toUpperCase() || "W"}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-bold">
                            {w.name}
                          </span>
                          <span className="block text-xs text-grey-500">
                            {w.drawings}{" "}
                            {w.drawings === 1 ? "drawing" : "drawings"},{" "}
                            {w.members} {w.members === 1 ? "person" : "people"}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="flex max-w-prose items-start gap-2 text-sm text-grey-500">
                  <UsersRound className="mt-0.5 size-4 shrink-0" aria-hidden />A
                  workspace is a place for a class, a study group or a team:
                  invite people once, and everyone in it can open its drawings.
                </p>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
