import Link from "next/link";
import { Button } from "@/components/kit";
import { getCurrentSession } from "@/lib/auth/session";
import { ownedCourseIds } from "@/lib/learn/data";
import type { Course } from "@/lib/learn/types";
import { COURSE_PRICE } from "@/lib/learn/types";
import { BuyButton } from "./buy-button";

/*
 * The public course pages' buttons: what to do next depends on who's looking.
 * Visitors make an account first and land back on the course (sign-up keeps
 * ?next through confirming the email); anyone signed in can buy straight away.
 * No membership is needed for courses, only an account.
 */

const signup = (next: string) => `/signup?next=${encodeURIComponent(next)}`;
const login = (next: string) => `/login?next=${encodeURIComponent(next)}`;

export async function CourseActions({ course }: { course: Course }) {
  const first = `/learn/${course.id}/${course.lessons[0].id}`;
  const page = `/learn/${course.id}`;
  const { user } = await getCurrentSession();
  if (!user)
    return (
      <div className="grid gap-3" data-testid="course-actions-visitor">
        <div className="flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link href={signup(first)} data-testid="public-try">
              Try lesson 1 free
            </Link>
          </Button>
          <Button asChild size="lg" variant="secondary">
            <Link href={signup(page)} data-testid="public-buy">
              Buy for {COURSE_PRICE}
            </Link>
          </Button>
        </div>
        <p className="text-sm text-grey-500">
          You&rsquo;ll make a free account first: no membership needed. Already
          have one?{" "}
          <Link href={login(page)} className="underline underline-offset-4">
            Log in
          </Link>
          .
        </p>
      </div>
    );
  if (!user.emailVerified)
    return (
      <Button asChild size="lg">
        <Link href={`/verify-email?next=${encodeURIComponent(page)}`}>
          Confirm your email to start
        </Link>
      </Button>
    );
  const owned = (await ownedCourseIds(user.id)).has(course.id);
  if (owned)
    return (
      <Button asChild size="lg">
        <Link href={page} data-testid="public-continue">
          Go to your course
        </Link>
      </Button>
    );
  return (
    <div
      className="flex flex-wrap items-start gap-3"
      data-testid="course-actions-user"
    >
      <BuyButton course={course.id} />
      <Button asChild size="lg" variant="secondary">
        <Link href={first} data-testid="public-try">
          Try lesson 1 free
        </Link>
      </Button>
    </div>
  );
}

/** The parts of a lesson, in the order you meet them. */
export const LESSON_PARTS = [
  {
    title: "Read",
    text: "Each lesson opens with a few pages of explanation, written to be read slowly, with the why as well as the how.",
  },
  {
    title: "Worked examples",
    text: "Problems solved one line at a time. Guess the next line before you reveal it.",
  },
  {
    title: "Try it",
    text: "Graphs with sliders, 3D surfaces and physics experiments you run yourself, set up for the lesson.",
  },
  {
    title: "Practice",
    text: "Questions that check your answer straight away, with an AI hint that nudges without giving it away, and as much extra practice as you want.",
  },
  {
    title: "Quiz and test",
    text: "In Pre-calculus, a short quiz closes every lesson and a scored test closes every chapter. No hints there: it's how you know it's stuck.",
  },
] as const;
