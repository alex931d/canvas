import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/kit";
import { LessonPlayer } from "@/components/learn/lesson-player";
import { LearnShell } from "@/components/learn/shell";
import { requireUser } from "@/lib/auth/session";
import { isPreview, lessonOf } from "@/lib/learn/catalog";
import { courseProgress, ownsCourse } from "@/lib/learn/data";

export async function generateMetadata({
  params,
}: PageProps<"/learn/[course]/[lesson]">): Promise<Metadata> {
  const { course, lesson } = await params;
  const found = lessonOf(course, lesson);
  return {
    title: found ? `${found.lesson.title} · ${found.course.title}` : "Lesson",
  };
}

async function LessonPage({ params }: PageProps<"/learn/[course]/[lesson]">) {
  await io();
  const user = await requireUser();
  const p = await params;
  const found = lessonOf(p.course, p.lesson);
  if (!found) notFound();
  const { course, lesson, index } = found;
  const owned = await ownsCourse(user.id, course.id);
  const preview = !owned && isPreview(course, lesson.id);
  if (!owned && !preview) redirect(`/learn/${course.id}`);
  const progress = (await courseProgress(user.id, course.id)).get(
    lesson.id,
  ) ?? { step: 0, answers: {}, done: false };
  const next = course.lessons[index + 1];
  return (
    <div className="mx-auto w-full max-w-[860px] px-4 pt-6 pb-28 md:px-10 md:pt-10 md:pb-12">
      <Link
        href={`/learn/${course.id}`}
        className="flex w-fit items-center gap-1.5 text-sm font-bold text-grey-500 hover:text-grey-900"
      >
        <ArrowLeft className="size-4" aria-hidden /> {course.title}
      </Link>
      <h1
        className="headline mt-3 text-[38px] leading-tight sm:text-[48px]"
        data-testid="lesson-title"
      >
        {lesson.title}
      </h1>
      <p className="mt-2 mb-8 font-serif text-lg text-grey-500 italic">
        {lesson.goal}
      </p>
      <LessonPlayer
        course={{ id: course.id, title: course.title }}
        lesson={lesson}
        position={{ index, total: course.lessons.length }}
        next={
          next && (owned || isPreview(course, next.id))
            ? { id: next.id, title: next.title }
            : null
        }
        initial={progress}
        preview={preview}
      />
    </div>
  );
}

export default function Page(props: PageProps<"/learn/[course]/[lesson]">) {
  return (
    <LearnShell>
      <Suspense
        fallback={
          <div className="mx-auto w-full max-w-[860px] px-4 pt-10 md:px-10">
            <Skeleton className="h-12 w-80" />
            <Skeleton className="mt-8 h-96 rounded-xl bg-card" />
          </div>
        }
      >
        <LessonPage {...props} />
      </Suspense>
    </LearnShell>
  );
}
