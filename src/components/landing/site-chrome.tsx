import Link from "next/link";
import { BrandName } from "@/components/brand";
import { Button } from "@/components/kit";
import { ThemePicker } from "@/components/theme-picker";
import { cn } from "@/lib/utils";

/** The public pages' frame (landing, pricing and terms): header, footer and shared spacing. */

/** The dotted paper of the canvas, for "board" panels. */
export const DOT_GRID = {
  backgroundImage: "radial-gradient(circle, var(--dot, #d8d1ca) 1.1px, transparent 1.3px)",
  backgroundSize: "24px 24px",
};

/** The boards' outer and inner padding, so every section shares its left edge. */
export const OUTER = "px-3 sm:px-6";
export const INNER = "mx-auto w-full max-w-[1200px] px-5 sm:px-10";

export const linkFocus =
  "rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

export function Wordmark({
  className,
  shortOnPhones,
}: {
  className?: string;
  shortOnPhones?: boolean;
}) {
  return (
    <Link
      href="/"
      aria-label="studiables.com home"
      className={cn("inline-flex", linkFocus, className)}
    >
      <BrandName shortOnPhones={shortOnPhones} />
    </Link>
  );
}

/** The top bar's links: small monospace capitals, quiet until hovered or current. */
const navLink = cn(
  linkFocus,
  "px-2 py-2 font-mono text-xs tracking-[0.12em] whitespace-nowrap text-grey-500 uppercase hover:text-grey-900 aria-[current=page]:text-grey-900 sm:px-2.5",
);

/** Log in, and the drawings in this browser (no account needed), for visitors who aren't signed in. */
export function SignedOutLinks() {
  return (
    <>
      <Button asChild size="sm" variant="secondary" className="tracking-[0.1em] uppercase">
        <Link href="/login">Log in</Link>
      </Button>
      <Button asChild size="sm" className="tracking-[0.1em] uppercase">
        <Link href="/local">
          Open<span className="max-sm:hidden"> Studiables</span>
        </Link>
      </Button>
    </>
  );
}

/** For signed-in visitors: straight back into the app. */
export function SignedInLinks() {
  return (
    <Button asChild size="sm" className="tracking-[0.1em] uppercase">
      <Link href="/">
        Open<span className="max-sm:hidden"> Studiables</span>
      </Link>
    </Button>
  );
}

export function SiteHeader({
  current,
  account,
}: {
  current?: "pricing" | "courses" | "boards";
  account: React.ReactNode;
}) {
  return (
    <header className="relative border-b">
      <div
        className={cn(INNER, "flex h-16 items-center justify-between gap-4")}
      >
        <span className="flex items-center gap-2">
          <Wordmark className="text-[22px]" shortOnPhones />
        </span>
        <nav aria-label="Site" className="flex items-center gap-1 sm:gap-2">
          <Link
            href="/tools"
            className={cn(navLink, "hidden lg:block")}
          >
            Free tools
          </Link>
          <Link
            href="/courses"
            aria-current={current === "courses" ? "page" : undefined}
            className={cn(navLink, "hidden sm:block")}
          >
            Courses
          </Link>
          <Link
            href="/boards"
            aria-current={current === "boards" ? "page" : undefined}
            className={cn(navLink, "hidden md:block")}
          >
            Study guides
          </Link>
          <Link
            href="/pricing"
            aria-current={current === "pricing" ? "page" : undefined}
            // Phones have no room for it next to the account buttons; the pages link to pricing in their text.
            className={cn(
              navLink,
              "hidden sm:block",
            )}
          >
            Pricing
          </Link>
          <span className="mx-1 flex items-center gap-2">{account}</span>
          <ThemePicker size="sm" className="max-sm:hidden" />
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-10 border-t">
      <div
        className={cn(
          INNER,
          "flex flex-wrap items-center justify-between gap-x-8 gap-y-4 pt-10 pb-20 text-sm text-grey-500",
        )}
      >
        <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Wordmark className="text-[22px] text-grey-900" />
          <span className="font-serif text-base italic">An infinite canvas for notes, math and goals.</span>
          <ThemePicker size="sm" className="sm:hidden" />
        </span>
        <nav
          aria-label="About Studiables"
          className="-mx-2 flex flex-wrap gap-1 sm:-mx-3"
        >
          <Link
            href="/tools"
            className={cn(
              navLink,
              "",
            )}
          >
            Free tools
          </Link>
          <Link href="/boards" className={navLink}>
            Study guides
          </Link>
          <Link href="/courses" className={navLink}>
            Courses
          </Link>
          <Link
            href="/assistants"
            className={cn(
              navLink,
              "",
            )}
          >
            AI assistants
          </Link>
          <Link
            href="/pricing"
            className={cn(
              navLink,
              "",
            )}
          >
            Pricing
          </Link>
          <Link
            href="/terms"
            className={cn(
              navLink,
              "",
            )}
          >
            Terms of service
          </Link>
        </nav>
      </div>
    </footer>
  );
}
