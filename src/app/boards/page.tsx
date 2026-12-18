import { Search } from "lucide-react";
import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { BoardCard } from "@/components/boards/board-card";
import { Input, Skeleton } from "@/components/kit";
import { HeaderAccount } from "@/components/landing/header-account";
import {
  INNER,
  SiteFooter,
  SiteHeader,
} from "@/components/landing/site-chrome";
import { galleryBoards, gallerySubjects, hasListedBoards } from "@/lib/boards/published";
import { cn } from "@/lib/utils";

/*
 * Study guides people have published: boards, mind maps and frames, newest
 * or most viewed, searched by words and filtered by subject.
 */

/**
 * Indexed only once there are guides to show, and only the plain gallery:
 * an empty page, a search or a later page would just be thin copies of it.
 */
export async function generateMetadata({ searchParams }: PageProps<"/boards">): Promise<Metadata> {
  await io();
  const sp = await searchParams;
  const filtered = Boolean(sp.q || sp.subject || sp.sort || (sp.page && sp.page !== "1"));
  const listed = !filtered && (await hasListedBoards().catch(() => false));
  return {
    title: "Study guides",
    description:
      "Free study guides, mind maps and notes made on Studiables: open one, look around, and copy it into your own boards.",
    alternates: { canonical: "/boards" },
    ...(!listed ? { robots: { index: false, follow: true } } : {}),
  };
}

const chip =
  "rounded-full border px-3 py-1.5 text-sm font-semibold hover:border-grey-900";

async function Gallery({ searchParams }: PageProps<"/boards">) {
  await io();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const subject = typeof sp.subject === "string" ? sp.subject : "";
  const sort = sp.sort === "popular" ? "popular" : "new";
  const page = Math.max(1, Number(sp.page) || 1);
  const [{ cards, total, pages }, subjects] = await Promise.all([
    galleryBoards({ q, subject, sort, page }),
    gallerySubjects(),
  ]);
  const href = (change: Record<string, string | number | null>) => {
    const p = new URLSearchParams();
    const next = { q, subject, sort, page: 1, ...change };
    for (const [k, v] of Object.entries(next))
      if (v && !(k === "sort" && v === "new") && !(k === "page" && v === 1))
        p.set(k, String(v));
    const s = p.toString();
    return s ? `/boards?${s}` : "/boards";
  };

  return (
    <div className="grid gap-6">
      <form
        action="/boards"
        className="flex flex-wrap items-center gap-2"
        role="search"
      >
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Search study guides</span>
          <Search
            className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-grey-500"
            aria-hidden
          />
          <Input
            name="q"
            defaultValue={q}
            placeholder="Search: photosynthesis, derivatives, the French Revolution…"
            className="pl-11"
            data-testid="boards-search"
          />
        </label>
        {subject ? (
          <input type="hidden" name="subject" value={subject} />
        ) : null}
        {sort === "popular" ? (
          <input type="hidden" name="sort" value="popular" />
        ) : null}
      </form>

      <div
        className="flex flex-wrap items-center gap-2"
        data-testid="boards-filters"
      >
        <Link
          href={href({ sort: "new" })}
          className={cn(
            chip,
            sort === "new" && "border-grey-900 bg-grey-900 text-white",
          )}
          aria-current={sort === "new" ? "true" : undefined}
        >
          Newest
        </Link>
        <Link
          href={href({ sort: "popular" })}
          className={cn(
            chip,
            sort === "popular" && "border-grey-900 bg-grey-900 text-white",
          )}
          aria-current={sort === "popular" ? "true" : undefined}
        >
          Most viewed
        </Link>
        {subjects.length ? (
          <span className="mx-1 h-6 w-px bg-border" aria-hidden />
        ) : null}
        {subjects.map((s) => {
          const on = s.toLowerCase() === subject.toLowerCase();
          return (
            <Link
              key={s}
              href={href({ subject: on ? null : s })}
              className={cn(chip, on && "border-grey-900 bg-muted")}
              aria-current={on ? "true" : undefined}
            >
              {s}
            </Link>
          );
        })}
      </div>

      {cards.length ? (
        <>
          <p className="text-sm text-grey-500" data-testid="boards-count">
            {total === 1 ? "1 study guide" : `${total} study guides`}
            {q ? ` for “${q}”` : ""}
            {subject ? ` in ${subject}` : ""}
          </p>
          <ul
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            data-testid="boards-list"
          >
            {cards.map((c) => (
              <li key={c.id}>
                <BoardCard card={c} />
              </li>
            ))}
          </ul>
          {pages > 1 ? (
            <nav
              aria-label="Pages"
              className="flex items-center justify-center gap-3 text-sm"
            >
              {page > 1 ? (
                <Link href={href({ page: page - 1 })} className={chip}>
                  Newer
                </Link>
              ) : null}
              <span className="text-grey-500">
                Page {page} of {pages}
              </span>
              {page < pages ? (
                <Link href={href({ page: page + 1 })} className={chip}>
                  More
                </Link>
              ) : null}
            </nav>
          ) : null}
        </>
      ) : (
        <div
          className="box grid gap-2 px-6 py-10 text-center"
          data-testid="boards-empty"
        >
          <p className="font-semibold">
            {q || subject
              ? "Nothing matches that yet."
              : "No study guides yet."}
          </p>
          <p className="text-sm text-grey-500">
            Made a good board? Open it and choose{" "}
            <strong>Publish to the web</strong> from the Share button. It shows
            up here.
          </p>
        </div>
      )}
    </div>
  );
}

export default function BoardsPage(props: PageProps<"/boards">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader
        current="boards"
        account={
          <Suspense fallback={<span className="h-11 w-24" />}>
            <HeaderAccount />
          </Suspense>
        }
      />
      <main className="flex-1 pt-10">
        <div className={cn(INNER, "grid gap-8")}>
          <header className="grid gap-2">
            <h1 className="headline text-[44px] leading-[1.04] sm:text-[56px]">
              Study guides
            </h1>
            <p className="max-w-2xl font-serif text-xl leading-snug text-grey-500 italic">
              Notes, mind maps and worked examples people have made and shared.
              Look around, then copy one into your own boards.
            </p>
          </header>
          <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
            <Gallery {...props} />
          </Suspense>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
