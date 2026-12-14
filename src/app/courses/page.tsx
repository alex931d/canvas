import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/kit";
import { HeaderAccount } from "@/components/landing/header-account";
import {
  INNER,
  SiteFooter,
  SiteHeader,
} from "@/components/landing/site-chrome";
import { CourseTile } from "@/components/learn/course-card";
import { LESSON_PARTS } from "@/components/learn/public";
import { COURSES } from "@/lib/learn/catalog";
import { COURSE_PRICE } from "@/lib/learn/types";
import { cn } from "@/lib/utils";

/**
 * The courses, for everyone (no account needed to look): what's on offer,
 * how a lesson works, and what it costs. Each course has its own page with
 * the full outline (/courses/[course]).
 */

export const metadata: Metadata = {
  title: "Courses",
  description: `Pre-calculus, Calculus I–III, Physics I, Linear Algebra and Circuits, taught lesson by lesson with reading, worked examples, interactive graphs and physics labs, practice that checks itself and an AI tutor. ${COURSE_PRICE} each, bought once. No membership needed; the first lesson of every course is free.`,
};

const QUESTIONS = [
  {
    q: "Do I need a membership?",
    a: `No. Courses are bought one at a time with a free account: ${COURSE_PRICE} each, once. The membership is separate and is about your drawings and the canvas tools.`,
  },
  {
    q: "Is it a subscription?",
    a: `No. You pay ${COURSE_PRICE} once, by card on Stripe's checkout page, and the course is yours to keep, every lesson and every update to it.`,
  },
  {
    q: "What can I try for free?",
    a: "The first lesson of every course, all of it: the reading, examples, graphs or labs, practice and the AI tutor. Make an account and open it.",
  },
  {
    q: "Will the AI just tell me the answer?",
    a: "Not unless you ask to see the solution. Its hints point you at the next step, it marks written answers with feedback, and it answers questions about the lesson you're in. It sits out the chapter tests.",
  },
  {
    q: "Where should I start?",
    a: "If algebra and functions feel shaky, Pre-calculus. If you're comfortable with them, Calculus I. Physics I and Circuits go well alongside the calculus courses; Linear Algebra needs only algebra.",
  },
] as const;

export default function CoursesPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader
        current="courses"
        account={
          <Suspense fallback={<span className="h-11 w-24" />}>
            <HeaderAccount />
          </Suspense>
        }
      />

      <main className="flex-1">
        <section aria-labelledby="courses-title" className="pt-14 sm:pt-20">
          <div className={INNER}>
            <h1
              id="courses-title"
              className="headline max-w-4xl text-[48px] leading-[1.02] text-balance sm:text-[68px]"
              data-testid="courses-title"
            >
              Math and physics, one lesson at a time
            </h1>
            <p className="mt-4 max-w-3xl font-serif text-xl leading-snug text-grey-500 italic sm:text-2xl">
              Full courses that teach the way a patient tutor would: plenty to
              read, examples worked line by line, graphs and experiments you can
              play with, and practice that tells you straight away how you did.{" "}
              {COURSE_PRICE} a course, bought once. No membership needed.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild size="xl">
                <Link href="/courses/precalc" data-testid="courses-start">
                  Start with Pre-calculus
                </Link>
              </Button>
              <span className="text-sm text-grey-500">
                The first lesson of every course is free.
              </span>
            </div>
          </div>
        </section>

        <section aria-labelledby="all-courses" className="pt-16">
          <div className={INNER}>
            <h2 id="all-courses" className="headline text-[34px]">
              {COURSES.length} courses
            </h2>
            <ul
              className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
              data-testid="courses-grid"
            >
              {COURSES.map((c) => (
                <CourseTile
                  key={c.id}
                  course={c}
                  owned={false}
                  done={0}
                  href={`/courses/${c.id}`}
                />
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="how" className="pt-20">
          <div className={INNER}>
            <h2 id="how" className="headline text-[34px]">
              How a lesson works
            </h2>
            <ol className="mt-5 grid gap-4 md:grid-cols-5">
              {LESSON_PARTS.map((p, i) => (
                <li key={p.title} className="box grid content-start gap-2 p-5">
                  <span className="grid size-8 place-items-center rounded-full border text-sm font-semibold">
                    {i + 1}
                  </span>
                  <span className="headline text-[22px] leading-tight">
                    {p.title}
                  </span>
                  <span className="text-sm leading-relaxed text-grey-500">
                    {p.text}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="price" className="pt-20">
          <div className={cn(INNER, "grid gap-6 md:grid-cols-[1fr_1.2fr]")}>
            <div className="box grid content-start gap-3 p-6 sm:p-8">
              <h2 id="price" className="headline text-[34px] leading-tight">
                {COURSE_PRICE} a course
              </h2>
              <p className="text-grey-500">
                Paid once, kept for good. Just a free account, no membership.
                Buy only the courses you need, when you need them.
              </p>
              <ul className="mt-2 grid gap-2 text-[15px]">
                <li>Every lesson, example and practice question</li>
                <li>The interactive graphs and physics labs</li>
                <li>The AI tutor in every lesson</li>
                <li>Your progress saved on every device</li>
              </ul>
            </div>
            <div className="grid content-start gap-4">
              <h2 className="headline text-[34px]">Questions</h2>
              <dl className="grid gap-4">
                {QUESTIONS.map((x) => (
                  <div key={x.q} className="grid gap-1">
                    <dt className="font-semibold">{x.q}</dt>
                    <dd className="leading-relaxed text-grey-500">{x.a}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
