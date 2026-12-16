import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { Button, Skeleton } from "@/components/kit";
import { HeaderAccount } from "@/components/landing/header-account";
import {
  INNER,
  SiteFooter,
  SiteHeader,
} from "@/components/landing/site-chrome";
import { byToken } from "@/lib/digest/weekly";
import { setWeeklyFromLink } from "./actions";

/*
 * Where the "Turn it off" link in the weekly summary email goes. It asks
 * before doing anything (mail scanners open every link in an email), and
 * once it's off, offers to turn it back on. A mail app's own Unsubscribe
 * button skips this page (src/app/api/unsubscribe/[token]/route.ts).
 */

export const metadata: Metadata = {
  title: "Weekly summary email",
  robots: { index: false },
};

/** "m…@example.com": enough to recognise the account without showing the address. */
const hint = (email: string) => {
  const [name, domain] = email.split("@");
  return domain ? `${name.slice(0, 1)}…@${domain}` : "your account";
};

async function Choice({ params }: PageProps<"/unsubscribe/[token]">) {
  await io();
  const { token } = await params;
  const found = await byToken(token);
  if (!found) {
    return (
      <div className="grid gap-3" data-testid="unsubscribe-invalid">
        <h1 className="headline text-[36px] leading-tight">
          That link doesn&apos;t work
        </h1>
        <p className="text-grey-500">
          It may have been copied only in part. You can turn the weekly summary
          off in{" "}
          <Link href="/settings#emails" className="font-semibold underline">
            Settings
          </Link>{" "}
          too.
        </p>
      </div>
    );
  }
  const off = setWeeklyFromLink.bind(null, token, false);
  const on = setWeeklyFromLink.bind(null, token, true);
  return found.on ? (
    <form action={off} className="grid gap-4" data-testid="unsubscribe-ask">
      <h1 className="headline text-[36px] leading-tight">
        Stop the weekly summary?
      </h1>
      <p className="text-grey-500">
        On Sundays after a week you&apos;ve studied, we email{" "}
        {hint(found.email)} what you did: your streak, cards, tests and course
        progress. Nothing else changes.
      </p>
      <div>
        <Button type="submit" data-testid="unsubscribe-confirm">
          Stop the weekly email
        </Button>
      </div>
    </form>
  ) : (
    <form action={on} className="grid gap-4" data-testid="unsubscribe-done">
      <h1 className="headline text-[36px] leading-tight">
        The weekly summary is off
      </h1>
      <p className="text-grey-500">
        We won&apos;t send {hint(found.email)} the weekly summary any more.
        Emails about your account, like sign-in codes, still come.
      </p>
      <div>
        <Button type="submit" variant="light" data-testid="unsubscribe-undo">
          Turn it back on
        </Button>
      </div>
    </form>
  );
}

export default function Page(props: PageProps<"/unsubscribe/[token]">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader
        account={
          <Suspense fallback={<span className="h-11 w-24" />}>
            <HeaderAccount />
          </Suspense>
        }
      />
      <main className="flex-1 py-16">
        <div className={`${INNER} max-w-[560px]`}>
          <div className="rounded-2xl border bg-card p-8">
            <Suspense fallback={<Skeleton className="h-44 w-full" />}>
              <Choice {...props} />
            </Suspense>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
