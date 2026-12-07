import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/kit";
import { HeaderAccount } from "@/components/landing/header-account";
import {
  INNER,
  linkFocus,
  OUTER,
  SiteFooter,
  SiteHeader,
} from "@/components/landing/site-chrome";
import { CoverBanner } from "@/components/space/page-header";
import { coverUrl, type CoverName } from "@/lib/space/shared";
import { cn } from "@/lib/utils";

/**
 * The frame for the public tools and guides (/tools, /guides): the site's
 * header and footer, a trail back to the list, and a white card for the page.
 * These pages are for search engines and links from teachers' resource lists,
 * so each one works on its own and ends by pointing into the editor.
 */
export function ReferenceShell({
  trail,
  title,
  intro,
  children,
  cover = "forest",
  icon = "📘",
}: {
  trail?: { href: string; label: string }[];
  title: string;
  intro: React.ReactNode;
  children: React.ReactNode;
  /** The pixel-art cover across the top of the page, and the emoji under it. */
  cover?: CoverName;
  icon?: string;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader
        account={
          <Suspense fallback={<span className="h-11 w-24" />}>
            <HeaderAccount />
          </Suspense>
        }
      />
      <main className={cn(OUTER, "flex-1")}>
        <div className="mx-auto max-w-[1392px] overflow-hidden rounded-xl bg-white pb-10 sm:pb-14 xl:pb-16">
          <CoverBanner src={coverUrl(cover)} className="h-[120px] sm:h-[160px] lg:h-[180px]" />
          <div className={cn(INNER, "max-w-[960px]")}>
            <div
              aria-hidden
              className="relative z-10 -mt-10 mb-6 grid size-20 place-items-center rounded-2xl bg-white text-[44px] leading-none shadow-float"
            >
              {icon}
            </div>
            {trail && trail.length > 0 ? (
              <nav
                aria-label="Breadcrumb"
                className="mb-5 text-sm text-grey-500"
              >
                <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {trail.map((t) => (
                    <li key={t.href} className="flex items-center gap-2">
                      <Link
                        href={t.href}
                        className={cn(
                          linkFocus,
                          "underline-offset-4 hover:text-grey-900 hover:underline",
                        )}
                      >
                        {t.label}
                      </Link>
                      <span aria-hidden>/</span>
                    </li>
                  ))}
                </ol>
              </nav>
            ) : null}
            <h1 className="font-mono text-[32px] leading-[1.1] font-semibold tracking-tight text-balance sm:text-[44px]">
              {title}
            </h1>
            <div className="mt-5 max-w-[62ch] border-l-[3px] border-grey-900 pl-4 text-lg leading-relaxed text-pretty text-grey-900/80">
              {intro}
            </div>
            <div className="mt-10">{children}</div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

/** A titled section of a reference page. */
export function RefSection({
  id,
  title,
  wide = false,
  children,
}: {
  id: string;
  title: string;
  /** Full width, for grids and tables; otherwise kept to a readable line length. */
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-title`} className="mt-14 first:mt-0">
      <h2
        id={`${id}-title`}
        className="font-mono text-xl leading-snug font-semibold tracking-tight sm:text-2xl"
      >
        {title}
      </h2>
      <div
        className={cn(
          "mt-4 space-y-4",
          !wide && "max-w-[68ch]",
          " leading-relaxed text-pretty [&_li]:pl-1 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5",
        )}
      >
        {children}
      </div>
    </section>
  );
}

/** Questions and answers, as a definition list. */
export function Faq({ items }: { items: { q: string; a: React.ReactNode }[] }) {
  return (
    <dl className="space-y-6">
      {items.map((item) => (
        <div key={item.q}>
          <dt className="font-bold">{item.q}</dt>
          <dd className="mt-1.5 text-grey-900/80">{item.a}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Where every reference page ends: the same thing, on an infinite canvas. */
export function CanvasCta({ children }: { children: React.ReactNode }) {
  return (
    <aside
      aria-labelledby="cta-title"
      className="mt-16 flex flex-col gap-5 rounded-xl bg-green px-6 py-8 text-white sm:flex-row sm:items-center sm:justify-between sm:px-10"
    >
      <div className="max-w-[52ch]">
        <h2 id="cta-title" className="text-2xl font-bold tracking-[-0.02em]">
          Work it out on a canvas
        </h2>
        <p className="mt-2 leading-relaxed text-white/85">{children}</p>
      </div>
      <Button asChild size="lg" variant="light" className="shrink-0">
        <Link href="/local/new">Start drawing, free</Link>
      </Button>
    </aside>
  );
}

export const refLink = cn(
  linkFocus,
  "font-semibold text-green underline underline-offset-4 hover:text-grey-900",
);
