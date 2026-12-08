import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Skeleton } from "@/components/kit";
import { GoalDetail } from "@/components/space/goal-detail";
import { CoverBanner, PageTitle } from "@/components/space/page-header";
import { SpaceShell } from "@/components/space/shell";
import { requireMember } from "@/lib/billing/membership";
import { listCourses, listGoals } from "@/lib/space/data";
import { coverUrl } from "@/lib/space/shared";
import { io } from "next/cache";

export const metadata: Metadata = { title: "Goal" };

const SOURCE_LINE: Record<string, string> = {
  homework: "Planned from a photo of your homework.",
  flashcards: "Planned from your flashcards.",
  text: "",
};

async function Goal({ params, searchParams }: PageProps<"/goals/[id]">) {
  await io();
  const user = await requireMember();
  const { id } = await params;
  const test = (await searchParams).test;
  if (!z.uuid().safeParse(id).success) notFound();
  const [goals, courses] = await Promise.all([listGoals(user.id), listCourses(user.id)]);
  const goal = goals.find((g) => g.id === id);
  if (!goal) notFound();
  const course = courses.find((c) => c.id === goal.courseId);
  return (
    <>
<div className="mx-auto w-full max-w-[1100px] px-4 pt-6 md:px-10 md:pt-8">
        <CoverBanner src={coverUrl(course?.cover ?? "forest")} className="h-[130px] rounded-xl border sm:h-[170px]" />
      </div>
      <div className="mx-auto w-full max-w-[1100px] px-4 pb-28 md:px-10 md:pb-12">
        <PageTitle
          icon={course?.icon ?? "🎯"}
          title={<span data-testid="goal-title">{goal.title}</span>}
          quote={[goal.why, SOURCE_LINE[goal.source]].filter(Boolean).join(" ") || null}
          actions={
            <Link href="/goals" className="flex items-center gap-1.5 text-sm font-bold text-grey-500 hover:text-grey-900">
              <ArrowLeft className="size-4" aria-hidden /> All goals
            </Link>
          }
        />
        <div className="mt-10">
          <GoalDetail
            goal={goal}
            courses={courses.map(({ id: cid, name, icon }) => ({ id: cid, name, icon }))}
            openTestFor={typeof test === "string" ? test : null}
          />
        </div>
      </div>
    </>
  );
}

export default function GoalPage(props: PageProps<"/goals/[id]">) {
  return (
    <SpaceShell active="goals">
      <Suspense
        fallback={
          <>
            <Skeleton className="h-[160px] rounded-none sm:h-[210px] lg:h-[240px]" />
            <div className="mx-auto w-full max-w-[1100px] px-4 md:px-10">
              <Skeleton className="-mt-11 size-[84px] rounded-2xl bg-card sm:-mt-12 sm:size-24" />
              <Skeleton className="mt-4 h-10 w-80 max-w-full" />
              <Skeleton className="mt-10 h-72 rounded-xl bg-card" />
            </div>
          </>
        }
      >
        <Goal {...props} />
      </Suspense>
    </SpaceShell>
  );
}
