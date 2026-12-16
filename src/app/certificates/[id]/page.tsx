import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { buttonClasses, Skeleton } from "@/components/kit";
import { HeaderAccount } from "@/components/landing/header-account";
import {
  INNER,
  SiteFooter,
  SiteHeader,
} from "@/components/landing/site-chrome";
import { CertificateControls } from "@/components/learn/certificate-controls";
import { getCurrentSession } from "@/lib/auth/session";
import { courseById, courseSize } from "@/lib/learn/catalog";
import { certificateById } from "@/lib/learn/certificates";
import { siteOrigin } from "@/lib/site-url";

/*
 * A course certificate: anyone with the link can see it while its owner
 * shares it; the owner always can, with the controls to share it, change
 * the name on it, and print it. Also the page of how the course went:
 * every chapter test's score.
 */

/** The certificate if this person may see it, and whether it's theirs. */
async function visible(id: string) {
  const cert = await certificateById(id);
  if (!cert) return null;
  const { user } = await getCurrentSession();
  const mine = user?.id === cert.userId;
  if (!cert.shared && !mine) return null;
  const course = courseById(cert.courseId);
  return course ? { cert, course, mine } : null;
}

export async function generateMetadata({
  params,
}: PageProps<"/certificates/[id]">): Promise<Metadata> {
  await io();
  const v = await visible((await params).id);
  if (!v) return { title: "Certificate", robots: { index: false } };
  const title = `${v.cert.name} finished ${v.course.title}`;
  return {
    title,
    description: `A certificate for finishing ${v.course.title}: ${courseSize(v.course)}, every chapter test passed.`,
    // People's names: shared by link, not for search engines.
    robots: { index: false, follow: true },
    openGraph: { title, type: "website" },
  };
}

const dateText = (d: Date) =>
  d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

async function Certificate({ params }: PageProps<"/certificates/[id]">) {
  await io();
  const id = (await params).id;
  const v = await visible(id);
  if (!v) notFound();
  const { cert, course, mine } = v;
  const tests = course.lessons
    .filter((l) => l.test)
    .map((l) => ({
      id: l.id,
      title: course.units?.find((u) => u.id === l.unit)?.title ?? l.title,
      score: cert.scores[l.id],
    }));
  const scored = tests.filter((t) => t.score && t.score.total > 0);
  const average = scored.length
    ? Math.round(
        (scored.reduce((sum, t) => sum + t.score.right / t.score.total, 0) /
          scored.length) *
          100,
      )
    : null;
  const link = `${await siteOrigin()}/certificates/${cert.id}`;

  return (
    <div className={`${INNER} grid gap-8 pb-16`}>
      {mine ? (
        <CertificateControls
          id={cert.id}
          name={cert.name}
          shared={cert.shared}
          link={link}
        />
      ) : null}

      <article
        className="certificate relative mx-auto grid w-full max-w-[860px] gap-6 rounded-2xl border bg-[#fffdf7] px-6 py-12 text-center shadow-float sm:px-16 sm:py-16"
        style={{
          boxShadow: "inset 0 0 0 10px #fffdf7, inset 0 0 0 12px #d8cfb8",
        }}
        data-testid="certificate"
      >
        <p className="text-sm font-bold tracking-wide text-grey-500">
          Certificate of completion
        </p>
        <p className="text-5xl" aria-hidden>
          {course.icon}
        </p>
        <div className="grid gap-2">
          <p className="text-grey-500">This is to say that</p>
          <h1
            className="headline text-[40px] leading-tight sm:text-[56px]"
            data-testid="certificate-name"
          >
            {cert.name}
          </h1>
          <p className="text-grey-500">finished the course</p>
          <p
            className="font-serif text-2xl italic sm:text-3xl"
            data-testid="certificate-course"
          >
            {course.title}
          </p>
        </div>
        <p className="mx-auto max-w-xl text-[15px] text-grey-500">
          {courseSize(course)}, with every chapter test passed
          {average !== null ? (
            <>, averaging {average}% across the tests</>
          ) : null}
          .
        </p>
        <div className="mx-auto grid w-full max-w-md grid-cols-2 gap-4 border-t border-[#e6dfcc] pt-5 text-sm">
          <div>
            <p className="font-semibold">{dateText(cert.issuedAt)}</p>
            <p className="text-grey-500">Finished</p>
          </div>
          <div>
            <p
              className="font-mono font-semibold"
              data-testid="certificate-code"
            >
              {cert.id.slice(0, 4)}-{cert.id.slice(4, 8)}-{cert.id.slice(8, 12)}
              -{cert.id.slice(12)}
            </p>
            <p className="text-grey-500">Certificate number</p>
          </div>
        </div>
        <p className="text-xs break-all text-grey-500">Check it at {link}</p>
      </article>

      {tests.length ? (
        <section
          aria-labelledby="tests"
          className="certificate-extra mx-auto grid w-full max-w-[860px] gap-3"
        >
          <h2 id="tests" className="headline text-[28px]">
            How the chapter tests went
          </h2>
          <ol className="grid gap-2" data-testid="certificate-tests">
            {tests.map((t, i) => {
              const pct = t.score?.total
                ? Math.round((t.score.right / t.score.total) * 100)
                : null;
              return (
                <li
                  key={t.id}
                  className="box grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3"
                >
                  <span className="font-bold text-grey-500">{i + 1}</span>
                  <span className="font-semibold">{t.title}</span>
                  <span className="text-sm tabular-nums">
                    {t.score
                      ? `${t.score.right} of ${t.score.total}`
                      : "Passed"}
                    {pct !== null ? (
                      <span className="ml-2 text-grey-500">{pct}%</span>
                    ) : null}
                  </span>
                  <span
                    className="col-span-3 h-1.5 overflow-hidden rounded-full bg-muted"
                    aria-hidden
                  >
                    <span
                      className="block h-full rounded-full bg-green"
                      style={{ width: `${pct ?? 100}%` }}
                    />
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}

      <section className="certificate-extra box mx-auto grid w-full max-w-[860px] gap-3 px-6 py-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div>
          <p className="font-semibold">
            {course.icon} {course.title}
          </p>
          <p className="text-sm text-grey-500">{course.blurb}</p>
        </div>
        <Link
          href={`/courses/${course.id}`}
          className={buttonClasses({})}
          data-testid="certificate-course-link"
        >
          {mine ? "See the course" : "Take this course"} <ArrowRight />
        </Link>
      </section>
    </div>
  );
}

export default function Page(props: PageProps<"/certificates/[id]">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="certificate-extra">
        <SiteHeader
          current="courses"
          account={
            <Suspense fallback={<span className="h-11 w-24" />}>
              <HeaderAccount />
            </Suspense>
          }
        />
      </div>
      <main className="flex-1 pt-8">
        <Suspense
          fallback={
            <div className={INNER}>
              <Skeleton className="mx-auto h-[520px] max-w-[860px] rounded-2xl" />
            </div>
          }
        >
          <Certificate {...props} />
        </Suspense>
      </main>
      <div className="certificate-extra">
        <SiteFooter />
      </div>
    </div>
  );
}
