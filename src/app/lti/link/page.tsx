import type { Metadata } from "next";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/components/kit";
import { getCurrentSession } from "@/lib/auth/session";
import { db } from "@/db";
import { ltiPlatforms, ltiTickets } from "@/db/schema";
import { and, eq, gt, isNull } from "drizzle-orm";

export const metadata: Metadata = { title: "Link your account", robots: { index: false } };

/*
 * Linking a Studiables account to a learning platform: opened from a
 * launch (src/app/api/lti/launch). Signed in, it asks once to confirm which
 * account; the link is made by /api/lti/link.
 */
async function Link({ searchParams }: PageProps<"/lti/link">) {
  await io();
  const q = await searchParams;
  if (q.done) {
    return (
      <Shell title="Your account is linked" testid="lti-linked">
        <p>Go back to your course and open Studiables again: it&apos;ll take you straight to your boards from now on.</p>
      </Shell>
    );
  }
  if (q.expired) {
    return (
      <Shell title="That link has expired" testid="lti-expired">
        <p>Open Studiables again from your course to get a fresh one.</p>
      </Shell>
    );
  }
  const t = typeof q.t === "string" ? q.t : "";
  const { user } = await getCurrentSession();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/lti/link?t=${t}`)}`);
  const [ticket] = await db
    .select({ payload: ltiTickets.payload, platform: ltiPlatforms.name })
    .from(ltiTickets)
    .innerJoin(ltiPlatforms, eq(ltiPlatforms.id, ltiTickets.platformId))
    .where(and(eq(ltiTickets.id, t), eq(ltiTickets.kind, "link"), isNull(ltiTickets.usedAt), gt(ltiTickets.expiresAt, new Date())));
  if (!ticket) redirect("/lti/link?expired=1");
  return (
    <Shell title={`Link to ${ticket.platform}`} testid="lti-link-page">
      <p>
        You&apos;re signed in to Studiables as <strong>{user.email}</strong>. Link it to {ticket.payload.name} on {ticket.platform}, so
        Studiables opens your boards from your course?
      </p>
      <form method="post" action="/api/lti/link" className="mt-6 flex flex-wrap gap-3">
        <input type="hidden" name="t" value={t} />
        <Button type="submit" data-testid="lti-link-confirm">
          Link this account
        </Button>
        <Button variant="secondary" type="submit" name="switch" value="1">
          Use another account
        </Button>
      </form>
    </Shell>
  );
}

function Shell({ title, children, testid }: { title: string; children: React.ReactNode; testid: string }) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-lg content-center gap-3 px-5 py-12" data-testid={testid}>
      <p className="font-bold text-green">Studiables</p>
      <h1 className="headline text-[34px] leading-tight">{title}</h1>
      <div className="grid gap-3 text-grey-700">{children}</div>
    </main>
  );
}

export default function Page(props: PageProps<"/lti/link">) {
  return (
    <Suspense fallback={<main className="min-h-dvh" />}>
      <Link {...props} />
    </Suspense>
  );
}
