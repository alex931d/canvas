import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FileText, PenLine, Shapes, Sigma, Type } from "lucide-react";
import { StaffSidebarLink } from "@/components/admin/staff-sidebar-link";
import { AppSidebar } from "@/components/app-sidebar";
import { MainNavLinks } from "@/components/main-nav";
import { Skeleton } from "@/components/kit";
import { HeaderUserSlot } from "@/components/header-user-slot";
import { HeaderUserMenu, SidebarUserMenu } from "@/components/user-menu";
import { SearchBox } from "@/components/search/search-box";
import { requireMember } from "@/lib/billing/membership";
import { searchBoards, type SearchHit } from "@/lib/search/search";

export const metadata: Metadata = { title: "Search" };

async function SidebarUser() {
  const user = await requireMember();
  return <SidebarUserMenu user={user} />;
}
async function HeaderUser() {
  const user = await requireMember();
  return <HeaderUserMenu user={user} className="md:hidden" />;
}

/** Search every board you can open: typed words and maths, and handwriting and diagrams read in the background. */
export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <AppSidebar
        footer={
          <Suspense fallback={<div className="mx-4 h-14" />}>
            <SidebarUser />
          </Suspense>
        }
      >
        <MainNavLinks active="search" />
        <Suspense fallback={null}>
          <StaffSidebarLink />
        </Suspense>
      </AppSidebar>
      <main className="min-w-0 flex-1 px-4 pt-6 pb-28 md:px-10 md:py-8">
        <div className="mx-auto w-full max-w-[880px]">
          <header className="mb-6 flex items-center justify-between gap-4">
            <h1 className="headline text-[40px] leading-[1.05] sm:text-[48px]">Search</h1>
            <Suspense fallback={<HeaderUserSlot />}>
              <HeaderUser />
            </Suspense>
          </header>
          <Suspense fallback={<Skeleton className="h-14 w-full rounded-2xl bg-card" />}>
            <Results searchParams={searchParams} />
          </Suspense>
        </div>
      </main>
    </div>
  );
}

const KINDS: Record<SearchHit["kind"], { label: string; Icon: typeof Type }> = {
  title: { label: "Title", Icon: FileText },
  text: { label: "Typed", Icon: Type },
  math: { label: "Maths", Icon: Sigma },
  ink: { label: "Handwriting", Icon: PenLine },
  diagram: { label: "Diagram", Icon: Shapes },
};
const when = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

async function Results({ searchParams }: { searchParams: PageProps<"/search">["searchParams"] }) {
  const user = await requireMember();
  const q = String((await searchParams).q ?? "").slice(0, 100);
  const results = q.trim().length >= 2 ? await searchBoards(user.id, q) : [];
  return (
    <>
      <SearchBox initial={q} />
      <div className="mt-8" aria-live="polite" data-testid="search-results">
        {q.trim().length < 2 ? (
          <div className="rounded-2xl bg-card px-6 py-10 text-center text-muted-foreground">
            <p>Find anything on your boards: typed notes, equations, and handwriting and diagrams too.</p>
            <p className="mt-2 text-sm">New handwriting can be found a minute or so after you stop writing. Press / to search from here.</p>
          </div>
        ) : results.length === 0 ? (
          <p className="rounded-2xl bg-card px-6 py-10 text-center text-muted-foreground" data-testid="search-empty">
            Nothing found for “{q}”. Try fewer or shorter words.
          </p>
        ) : (
          <ul className="grid gap-3">
            {results.map((r) => (
              <li key={r.drawingId} className="rounded-2xl bg-card p-4 sm:p-5" data-testid="search-result">
                <div className="flex items-center gap-4">
                  {r.thumbnail ? (
                    // A data URL from the database: next/image adds nothing.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={r.thumbnail}
                      alt=""
                      className="hidden size-14 shrink-0 rounded-lg bg-white object-cover ring-1 ring-black/5 sm:block"
                    />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <Link href={`/drawings/${r.drawingId}`} className="block truncate text-lg font-bold underline-offset-4 hover:underline">
                      {r.title}
                    </Link>
                    <p className="text-xs text-muted-foreground">Changed {when.format(r.updatedAt)}</p>
                  </div>
                </div>
                <ul className="mt-3 grid gap-1.5">
                  {r.hits.map((h, i) => {
                    const { label, Icon } = KINDS[h.kind];
                    const href = h.box
                      ? `/drawings/${r.drawingId}?find=${[h.box.x, h.box.y, h.box.w, h.box.h].map((n) => Math.round(n)).join(",")}`
                      : `/drawings/${r.drawingId}`;
                    return (
                      <li key={i}>
                        <Link
                          href={href}
                          className="flex items-start gap-3 rounded-xl px-3 py-2 hover:bg-beige-100"
                          data-testid="search-hit"
                          data-kind={h.kind}
                        >
                          <span className="mt-0.5 flex w-28 shrink-0 items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                            <Icon className="size-3.5" /> {label}
                          </span>
                          <span className="min-w-0 flex-1 text-sm break-words">
                            {h.at >= 0 ? (
                              <>
                                {h.text.slice(0, h.at)}
                                <mark className="rounded bg-[#f5c542]/60 px-0.5 text-inherit">{h.text.slice(h.at, h.at + h.length)}</mark>
                                {h.text.slice(h.at + h.length)}
                              </>
                            ) : (
                              h.text
                            )}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
