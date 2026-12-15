import { Check, Lock } from "lucide-react";
import Link from "next/link";
import { courseSize } from "@/lib/learn/catalog";
import type { Course } from "@/lib/learn/types";
import { COURSE_PRICE } from "@/lib/learn/types";
import { coverUrl } from "@/lib/space/shared";

/** A course in the catalog: its cover, what it covers, and the price or how far you are. */
export function CourseTile({
  course,
  owned,
  done,
  href = `/learn/${course.id}`,
}: {
  course: Course;
  owned: boolean;
  done: number;
  /** Where it opens (the public pages link to the course's own page there). */
  href?: string;
}) {
  const total = course.lessons.length;
  return (
    <li
      className="box group overflow-hidden"
      data-testid={`learn-course-${course.id}`}
    >
      <Link href={href} className="grid h-full">
        <div className="relative h-24 overflow-hidden border-b">
          {/* eslint-disable-next-line @next/next/no-img-element -- pixel-art cover, scaled crisply */}
          <img
            src={coverUrl(course.cover, true)}
            alt=""
            className="pixelated size-full object-cover transition-transform group-hover:scale-105 dark:brightness-[0.82]"
            draggable={false}
            loading="lazy"
            decoding="async"
          />
          <span
            aria-hidden
            className="absolute bottom-2 left-3 grid size-10 place-items-center rounded-lg border bg-card text-2xl"
          >
            {course.icon}
          </span>
        </div>
        <div className="grid content-start gap-2 px-4 pt-3 pb-4">
          <h3 className="text-lg font-bold">{course.title}</h3>
          <p className="text-sm leading-snug text-grey-500">{course.blurb}</p>
          <div className="mt-1 flex items-center justify-between gap-2 text-sm">
            <span className="text-grey-500">{courseSize(course)}</span>
            {owned ? (
              done >= total ? (
                <span className="flex items-center gap-1 font-semibold text-green">
                  <Check className="size-4" /> Finished
                </span>
              ) : (
                <span
                  className="font-semibold"
                  data-testid={`learn-course-${course.id}-progress`}
                >
                  {done} of {total} done
                </span>
              )
            ) : (
              <span className="flex items-center gap-1 font-semibold">
                <Lock className="size-3.5 text-grey-500" /> {COURSE_PRICE}
              </span>
            )}
          </div>
          {owned ? (
            <div
              className="h-1.5 overflow-hidden rounded-full bg-muted"
              aria-hidden
            >
              <div
                className="h-full rounded-full bg-green"
                style={{ width: `${(done / total) * 100}%` }}
              />
            </div>
          ) : null}
        </div>
      </Link>
    </li>
  );
}
