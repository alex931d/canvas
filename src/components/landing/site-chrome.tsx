import Link from "next/link";
import { BrandName } from "@/components/brand";
import { SeasonalHeaderDecor } from "@/components/seasonal/site-decor";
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
export const INNER = "mx-auto w-full max-w-[1392px] px-5 sm:px-12 xl:px-16";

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

const navLink = cn(
  linkFocus,
  "px-2 py-2 text-sm font-bold whitespace-nowrap underline-offset-4 hover:underline sm:px-3",
);

/** Log in, and the drawings in this browser (no account needed), for visitors who aren't signed in. */
export function SignedOutLinks() {
  return (
    <>
      <Link href="/login" className={navLink}>
        Log in
      </Link>
      <Button asChild size="lg" className="px-4 sm:px-5">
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
    <Button asChild size="lg" className="px-4 sm:px-5">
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
  current?: "pricing";
  account: React.ReactNode;
}) {
  return (
    <header className={cn(OUTER, "relative")}>
      <div
        className={cn(INNER, "flex h-20 items-center justify-between gap-4")}
      >
        <span className="flex items-center gap-2">
          <Wordmark className="text-xl sm:text-[28px]" shortOnPhones />
          <SeasonalHeaderDecor />
        </span>
        <nav aria-label="Site" className="flex items-center gap-1 sm:gap-3">
          <ThemePicker size="sm" className="mr-1 max-sm:hidden" />
          <Link
            href="/tools"
            className={cn(navLink, "hidden lg:block")}
          >
            Free tools
          </Link>
          <Link
            href="/pricing"
            aria-current={current === "pricing" ? "page" : undefined}
            // Phones have no room for it next to the account buttons; the pages link to pricing in their text.
            className={cn(
              navLink,
              "hidden aria-[current=page]:underline sm:block",
            )}
          >
            Pricing
          </Link>
          {account}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className={OUTER}>
      {/* Extra room underneath for the seasonal "Hide decorations" button, which sits in the corner. */}
      <div
        className={cn(
          INNER,
          "flex flex-wrap items-center justify-between gap-x-8 gap-y-4 pt-10 pb-20 text-sm text-grey-500",
        )}
      >
        <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Wordmark className="text-xl text-grey-900" />
          <span className="font-mono text-xs tracking-wide">An infinite canvas for notes, math and goals.</span>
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
              "font-normal text-grey-500 hover:text-grey-900",
            )}
          >
            Free tools
          </Link>
          <Link
            href="/assistant"
            className={cn(
              navLink,
              "font-normal text-grey-500 hover:text-grey-900",
            )}
          >
            AI assistant
          </Link>
          <Link
            href="/pricing"
            className={cn(
              navLink,
              "font-normal text-grey-500 hover:text-grey-900",
            )}
          >
            Pricing
          </Link>
          <Link
            href="/terms"
            className={cn(
              navLink,
              "font-normal text-grey-500 hover:text-grey-900",
            )}
          >
            Terms of service
          </Link>
        </nav>
      </div>
    </footer>
  );
}
