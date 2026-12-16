import { ArrowLeft, Award, PlayCircle } from "lucide-react";
import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { buttonClasses, Skeleton } from "@/components/kit";
import { BuyButton } from "@/components/learn/buy-button";
import { LessonList } from "@/components/learn/lesson-list";
import { TrackGoalButton } from "@/components/learn/track-goal-button";
import { LearnShell } from "@/components/learn/shell";
import { CoverBanner, PageTitle } from "@/components/space/page-header";
import { requireUser } from "@/lib/auth/session";
import { getMembership } from "@/lib/billing/membership";
import { confirmCheckout } from "@/lib/learn/billing";
import { courseById, courseSize } from "@/lib/learn/catalog";
import { issueIfComplete } from "@/lib/learn/certificates";
import { courseProgress, ownsCourse } from "@/lib/learn/data";
import { COURSE_PRICE } from "@/lib/learn/types";
import { coverUrl } from "@/lib/space/shared";

export async function generateMetadata({
  params,
}: PageProps<"/learn/[course]">): Promise<Metadata> {
  const course = courseById((await params).course);
  return { title: course ? course.title : "Course" };
}

async function CoursePage({
  params,
  searchParams,
}: PageProps<"/learn/[course]">) {
  await io();
  const user = await requireUser();
  const course = courseById((await params).course);
  if (!course) notFound();
  const sp = await searchParams;
  // Back from Stripe: record the purchase straight away (the webhook does too).
  let justBought = false;
  if (sp.checkout === "success" && typeof sp.session_id === "string") {
    try {
      justBought =
        (await confirmCheckout(sp.session_id, user.id)) === course.id;
    } catch (err) {
      console.error("[learn] couldn't confirm checkout:", err);
    }
  }
  const [owned, progress, membership] = await Promise.all([
    ownsCourse(user.id, course.id),
    courseProgress(user.id, course.id),
    getMembership(user.id),
  ]);
  const doneCount = course.lessons.filter(
    (l) => progress.get(l.id)?.done,
  ).length;
  const nextLesson =
    course.lessons.find((l) => !progress.get(l.id)?.done) ?? course.lessons[0];
  // Finished: the certificate (issued now if it somehow wasn't yet).
  const certificate =
    owned && doneCount === course.lessons.length
      ? await issueIfComplete(user.id, course.id)
      : null;
  return (
    <>
      <div className="mx-auto w-full max-w-[1000px] px-4 pt-6 md:px-10 md:pt-8">
        <CoverBanner
          src={coverUrl(course.cover)}
          className="h-[130px] rounded-xl border sm:h-[170px]"
        />
      </div>
      <div className="mx-auto w-full max-w-[1000px] px-4 pb-28 md:px-10 md:pb-12">
        <PageTitle
          icon={course.icon}
          title={course.title}
          titleTestId="course-title"
          quote={course.blurb}
          actions={
            <Link
              href="/learn"
              className="flex items-center gap-1.5 text-sm font-bold text-grey-500 hover:text-grey-900"
            >
              <ArrowLeft className="size-4" aria-hidden /> All courses
            </Link>
          }
        />

        {justBought ? (
          <p
            className="mt-6 rounded-lg border border-green bg-muted px-4 py-3 font-medium"
            role="status"
            data-testid="course-bought"
          >
            Thank you! {course.title} is yours. Start with lesson 1, or pick up
            where you like.
          </p>
        ) : sp.checkout === "canceled" ? (
          <p className="mt-6 rounded-lg border px-4 py-3" role="status">
            No payment was taken. The first lesson is still free to try.
          </p>
        ) : null}

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
          <section
            aria-labelledby="lessons"
            className="grid content-start gap-3"
          >
            <h2 id="lessons" className="headline text-[28px]">
              {courseSize(course)}
            </h2>
            <LessonList
              course={course}
              progress={progress}
              hrefFor={(l, i) =>
                owned || i === 0 ? `/learn/${course.id}/${l.id}` : null
              }
              freeLabel={owned ? undefined : "Free"}
            />
          </section>

          <aside className="grid content-start gap-4">
            <div
              className="box grid gap-3 px-5 py-5"
              data-testid="course-buy-box"
            >
              {certificate ? (
                <Link
                  href={`/certificates/${certificate.id}`}
                  className="flex items-center gap-3 rounded-lg border border-green bg-muted px-4 py-3"
                  data-testid="course-certificate"
                >
                  <Award className="size-7 shrink-0 text-green" aria-hidden />
                  <span className="grid">
                    <span className="font-semibold">You finished this course</span>
                    <span className="text-sm text-grey-500">
                      See your certificate
                      {certificate.shared ? " (shared)" : ""}
                    </span>
                  </span>
                </Link>
              ) : null}
              {owned ? (
                <>
                  <p
                    className="text-sm text-grey-500"
                    data-testid="course-progress"
                  >
                    {doneCount} of {course.lessons.length} done
                  </p>
                  <div
                    className="h-2 overflow-hidden rounded-full bg-muted"
                    aria-hidden
                  >
                    <div
                      className="h-full rounded-full bg-green"
                      style={{
                        width: `${(doneCount / course.lessons.length) * 100}%`,
                      }}
                    />
                  </div>
                  <Link
                    href={`/learn/${course.id}/${nextLesson.id}`}
                    className={buttonClasses({ size: "lg" })}
                    data-testid="course-continue"
                  >
                    <PlayCircle /> {doneCount ? "Continue" : "Start"}:{" "}
                    {nextLesson.title}
                  </Link>
                  {membership.isMember && course.track ? (
                    <TrackGoalButton
                      track={course.track}
                      title={course.title}
                    />
                  ) : null}
                </>
              ) : (
                <>
                  <p className="text-3xl font-bold">{COURSE_PRICE}</p>
                  <p className="text-sm text-grey-500">
                    Once, not a subscription, and no membership needed: just
                    your account. Every lesson, the labs and graphs, and the AI
                    tutor in each lesson, for good.
                  </p>
                  <BuyButton course={course.id} />
                  <Link
                    href={`/learn/${course.id}/${course.lessons[0].id}`}
                    className={buttonClasses({ variant: "secondary" })}
                    data-testid="course-try"
                  >
                    Try lesson 1 free
                  </Link>
                </>
              )}
            </div>
            <div className="box grid gap-2 px-5 py-4 text-sm">
              <p className="font-semibold">Who it&rsquo;s for</p>
              <p className="text-grey-500">{course.level}</p>
              {course.follows ? (
                <p className="text-grey-500" data-testid="course-follows">
                  {course.follows}
                </p>
              ) : null}
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}

export default function Page(props: PageProps<"/learn/[course]">) {
  return (
    <LearnShell>
      <Suspense
        fallback={
          <div className="mx-auto w-full max-w-[1000px] px-4 pt-8 md:px-10">
            <Skeleton className="h-[170px] rounded-xl" />
            <Skeleton className="mt-10 h-64 rounded-xl bg-card" />
          </div>
        }
      >
        <CoursePage {...props} />
      </Suspense>
    </LearnShell>
  );
}
