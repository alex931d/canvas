import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import { Skeleton } from "@/components/kit";
import { CourseTile } from "@/components/learn/course-card";
import { LearnShell } from "@/components/learn/shell";
import { CoverBanner, PageTitle } from "@/components/space/page-header";
import { HeaderUserMenu } from "@/components/user-menu";
import { requireUser } from "@/lib/auth/session";
import { COURSES } from "@/lib/learn/catalog";
import { lessonsDone, ownedCourseIds } from "@/lib/learn/data";
import { COURSE_PRICE } from "@/lib/learn/types";
import { coverUrl } from "@/lib/space/shared";

export const metadata: Metadata = { title: "Learn" };

async function Catalog() {
  await io();
  const user = await requireUser();
  const [owned, done] = await Promise.all([
    ownedCourseIds(user.id),
    lessonsDone(user.id),
  ]);
  const mine = COURSES.filter((c) => owned.has(c.id));
  const rest = COURSES.filter((c) => !owned.has(c.id));
  return (
    <>
      <div className="mx-auto w-full max-w-[1100px] px-4 md:px-10">
        <PageTitle
          icon="🎓"
          title="Learn"
          titleTestId="learn-title"
          quote={`Full courses, lesson by lesson: reading, worked examples, graphs and physics labs to play with, and practice that checks itself, with an AI tutor beside you. ${COURSE_PRICE} each, bought once. The first lesson of every course is free.`}
          actions={<HeaderUserMenu user={user} className="md:hidden" />}
        />
      </div>
      <div className="mx-auto mt-10 grid w-full max-w-[1100px] gap-10 px-4 pb-28 md:px-10 md:pb-12">
        {mine.length ? (
          <section aria-labelledby="mine" className="grid gap-4">
            <h2 id="mine" className="headline text-[30px]">
              Your courses
            </h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {mine.map((c) => (
                <CourseTile
                  key={c.id}
                  course={c}
                  owned
                  done={done.get(c.id) ?? 0}
                />
              ))}
            </ul>
          </section>
        ) : null}
        {rest.length ? (
          <section aria-labelledby="all" className="grid gap-4">
            <h2 id="all" className="headline text-[30px]">
              {mine.length ? "More courses" : "Courses"}
            </h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {rest.map((c) => (
                <CourseTile key={c.id} course={c} owned={false} done={0} />
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </>
  );
}

export default function LearnPage() {
  return (
    <LearnShell>
      <div className="mx-auto w-full max-w-[1100px] px-4 pt-6 md:px-10 md:pt-8">
        <CoverBanner
          src={coverUrl("ocean")}
          className="h-[130px] rounded-xl border sm:h-[170px]"
        />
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
        <Catalog />
      </Suspense>
    </LearnShell>
  );
}
