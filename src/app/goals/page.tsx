import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/kit";
import { GoalCard, NewGoalButton } from "@/components/space/goals";
import { CoverBanner, PageTitle, SpaceHeading } from "@/components/space/page-header";
import { SpaceShell } from "@/components/space/shell";
import { HeaderUserMenu } from "@/components/user-menu";
import { requireMember } from "@/lib/billing/membership";
import { listCourses, listGoals } from "@/lib/space/data";
import { coverUrl } from "@/lib/space/shared";
import { db } from "@/db";
import { flashcards } from "@/db/schema";
import { desc, eq, sql } from "drizzle-orm";
import { io } from "next/cache";

export const metadata: Metadata = { title: "Goals" };

async function Goals() {
  await io();
  const user = await requireMember();
  const [goals, courses, decks] = await Promise.all([
    listGoals(user.id),
    listCourses(user.id),
    db
      .select({ deck: flashcards.deck, cards: sql<number>`count(*)::int` })
      .from(flashcards)
      .where(eq(flashcards.userId, user.id))
      .groupBy(flashcards.deck)
      .orderBy(desc(sql`max(${flashcards.createdAt})`))
      .limit(50),
  ]);
  const groups = [
    { id: "active", title: "Working On", goals: goals.filter((g) => g.status === "active") },
    { id: "done", title: "Done", goals: goals.filter((g) => g.status === "done") },
    { id: "archived", title: "Archived", goals: goals.filter((g) => g.status === "archived") },
  ];
  return (
    <>
      <div className="mx-auto w-full max-w-[1100px] px-4 md:px-10">
        <PageTitle
          icon="🎯"
          title="Goals"
          quote="Set a goal, learn it step by step, and let the tests show you when you've got it."
          actions={
            <>
              <NewGoalButton courses={courses} decks={decks} />
              <HeaderUserMenu user={user} className="md:hidden" />
            </>
          }
        />
      </div>
      <div className="mx-auto mt-10 grid w-full max-w-[1100px] gap-10 px-4 pb-28 md:px-10 md:pb-12">
        {goals.length === 0 ? (
          <div className="box px-6 py-8" data-testid="goals-empty">
            <p className="headline text-[26px]">No goals yet</p>
            <p className="mt-1 max-w-xl text-[15px] text-grey-500">
              Tell the AI tutor what you want to learn: it makes a short path of steps. Take a test on each step, and a score of 80% or more marks it mastered.
            </p>
            <NewGoalButton courses={courses} decks={decks} className="mt-4" label="Set your first goal" />
          </div>
        ) : null}
        {groups
          .filter((g) => g.goals.length)
          .map((group) => (
            <section key={group.id} aria-labelledby={`goals-${group.id}`}>
              <SpaceHeading id={`goals-${group.id}`}>{group.title}</SpaceHeading>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid={`goals-${group.id}`}>
                {group.goals.map((g) => (
                  <GoalCard key={g.id} goal={g} course={courses.find((c) => c.id === g.courseId)} />
                ))}
              </ul>
            </section>
          ))}
      </div>
    </>
  );
}

export default function GoalsPage() {
  return (
    <SpaceShell active="goals">
<div className="mx-auto w-full max-w-[1100px] px-4 pt-6 md:px-10 md:pt-8">
        <CoverBanner src={coverUrl("lavender")} className="h-[130px] rounded-xl border sm:h-[170px]" />
      </div>
      <Suspense
        fallback={
          <div className="mx-auto w-full max-w-[1100px] px-4 md:px-10">
            <Skeleton className="-mt-11 size-[84px] rounded-2xl bg-card sm:-mt-12 sm:size-24" />
            <Skeleton className="mt-4 h-10 w-60" />
            <Skeleton className="mt-10 h-48 rounded-xl bg-card" />
          </div>
        }
      >
        <Goals />
      </Suspense>
    </SpaceShell>
  );
}
