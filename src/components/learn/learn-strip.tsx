import Link from "next/link";
import { COURSES } from "@/lib/learn/catalog";
import { lessonsDone, ownedCourseIds } from "@/lib/learn/data";
import { COURSE_PRICE } from "@/lib/learn/types";
import { CourseTile } from "./course-card";

/** Courses on the dashboard and the home page: yours first, then the rest to buy. */
export async function LearnStrip({
  userId,
  limit = 4,
}: {
  userId: string;
  limit?: number;
}) {
  const [owned, done] = await Promise.all([
    ownedCourseIds(userId),
    lessonsDone(userId),
  ]);
  const sorted = [...COURSES].sort(
    (a, b) => Number(owned.has(b.id)) - Number(owned.has(a.id)),
  );
  return (
    <section
      aria-labelledby="learn-strip-title"
      className="grid gap-5"
      data-testid="learn-strip"
    >
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b pb-3">
        <div className="flex items-baseline gap-3">
          <h2
            id="learn-strip-title"
            className="headline text-[30px] leading-none sm:text-[34px]"
          >
            Learn
          </h2>
          <span className="eyebrow">
            Courses · {COURSE_PRICE} each, yours to keep
          </span>
        </div>
        <Link
          href="/learn"
          className="text-sm font-bold text-grey-500 hover:text-grey-900"
          data-testid="learn-strip-all"
        >
          All {COURSES.length} courses
        </Link>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {sorted.slice(0, limit).map((c) => (
          <CourseTile
            key={c.id}
            course={c}
            owned={owned.has(c.id)}
            done={done.get(c.id) ?? 0}
          />
        ))}
      </ul>
    </section>
  );
}
