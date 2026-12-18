import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/kit";
import { HeaderAccount } from "@/components/landing/header-account";
import {
  INNER,
  SiteFooter,
  SiteHeader,
} from "@/components/landing/site-chrome";
import { LessonList } from "@/components/learn/lesson-list";
import { CourseActions, LESSON_PARTS } from "@/components/learn/public";
import { CoverBanner } from "@/components/space/page-header";
import { COURSES, courseById, courseSize } from "@/lib/learn/catalog";
import { COURSE_PRICE } from "@/lib/learn/types";
import { coverUrl } from "@/lib/space/shared";
import { JsonLd, ORGANIZATION, siteUrl } from "@/components/seo/json-ld";

/** A course's public page: what it covers, lesson by lesson, and how to start. */

export function generateStaticParams() {
  return COURSES.map((c) => ({ course: c.id }));
}

export async function generateMetadata({
  params,
}: PageProps<"/courses/[course]">): Promise<Metadata> {
  const course = courseById((await params).course);
  if (!course) return { title: "Course" };
  return {
    title: `${course.title} course`,
    description: `${course.blurb} ${courseSize(course)}, ${COURSE_PRICE} once, no membership needed. The first lesson is free.`,
    alternates: { canonical: `/courses/${course.id}` },
  };
}

export default async function PublicCoursePage({
  params,
}: PageProps<"/courses/[course]">) {
  const course = courseById((await params).course);
  if (!course) notFound();
  const labs = course.lessons.some((l) =>
    l.steps.some((s) => s.kind === "lab"),
  );
  const graphs = course.lessons.some((l) =>
    l.steps.some((s) => s.kind === "graph"),
  );
  const quizzes = course.lessons.filter(
    (l) => !l.test && l.steps.some((s) => s.kind === "quiz"),
  ).length;
  const tests = course.lessons.filter((l) => l.test).length;
  const features = [
    courseSize(course),
    graphs ? "Interactive graphs you can drag and slide" : null,
    labs ? "Physics labs set up for the lessons" : null,
    quizzes ? "A quiz to close every lesson" : null,
    tests ? `${tests} scored chapter tests` : null,
    "Practice that checks itself, with AI hints",
    "Ask the AI tutor about any lesson",
  ].filter(Boolean) as string[];

  return (
    <div className="flex min-h-dvh flex-col">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Course",
          name: course.title,
          description: course.blurb,
          url: siteUrl(`/courses/${course.id}`),
          provider: ORGANIZATION,
          inLanguage: "en",
          isAccessibleForFree: false,
          offers: { "@type": "Offer", category: "Paid", price: COURSE_PRICE.replace(/[^\d.]/g, ""), priceCurrency: "USD" },
          hasCourseInstance: { "@type": "CourseInstance", courseMode: "Online" },
        }}
      />
      <SiteHeader
        current="courses"
        account={
          <Suspense fallback={<span className="h-11 w-24" />}>
            <HeaderAccount />
          </Suspense>
        }
      />
      <main className="flex-1 pt-8">
        <div className={INNER}>
          <Link
            href="/courses"
            className="flex w-fit items-center gap-1.5 text-sm font-bold text-grey-500 hover:text-grey-900"
          >
            <ArrowLeft className="size-4" aria-hidden /> All courses
          </Link>
          <CoverBanner
            src={coverUrl(course.cover)}
            className="mt-4 h-[140px] rounded-xl border sm:h-[190px]"
          />
          <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="grid content-start gap-4">
              <h1
                className="headline text-[44px] leading-[1.04] sm:text-[58px]"
                data-testid="public-course-title"
              >
                <span aria-hidden className="mr-3">
                  {course.icon}
                </span>
                {course.title}
              </h1>
              <p className="max-w-2xl font-serif text-xl leading-snug text-grey-500 italic">
                {course.blurb}
              </p>
              <Suspense
                fallback={<Skeleton className="h-12 w-72 rounded-full" />}
              >
                <CourseActions course={course} />
              </Suspense>

              <section aria-labelledby="outline" className="mt-8 grid gap-4">
                <h2 id="outline" className="headline text-[32px]">
                  What&rsquo;s in it
                </h2>
                <LessonList
                  course={course}
                  progress={null}
                  hrefFor={() => null}
                  locks={false}
                />
              </section>
            </div>

            <aside className="grid content-start gap-4 lg:sticky lg:top-6">
              <div
                className="box grid gap-3 p-6"
                data-testid="public-course-box"
              >
                <p className="flex items-baseline gap-2">
                  <span className="headline text-[44px] leading-none">
                    {COURSE_PRICE}
                  </span>
                  <span className="text-grey-500">once</span>
                </p>
                <p className="text-sm text-grey-500">
                  No subscription and no membership: just a free account.
                </p>
                <ul className="mt-1 grid gap-1.5 text-[15px]">
                  {features.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </div>
              <div className="box grid gap-2 p-6 text-sm">
                <p className="font-semibold">Who it&rsquo;s for</p>
                <p className="text-grey-500">{course.level}</p>
                {course.follows ? (
                  <p className="text-grey-500">{course.follows}</p>
                ) : null}
              </div>
              <div className="box grid gap-2 p-6 text-sm">
                <p className="font-semibold">How a lesson works</p>
                <ul className="grid gap-1.5 text-grey-500">
                  {LESSON_PARTS.filter(
                    (p) => p.title !== "Quiz and test" || quizzes || tests,
                  ).map((p) => (
                    <li key={p.title}>
                      <span className="font-semibold text-grey-900">
                        {p.title}.
                      </span>{" "}
                      {p.text}
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
