import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { drawingMembers, drawings, ltiCopies, ltiPlatforms, users } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth/session";
import { linkById } from "@/lib/lti/launch";

export const metadata: Metadata = { title: "Students' boards", robots: { index: false } };

const when = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

/*
 * For the teacher who added a board to a course (or a teacher who can edit
 * it): every student's copy, newest work first.
 */
async function ClassBoards({ params }: PageProps<"/lti/class/[linkId]">) {
  await io();
  const { linkId } = await params;
  const { user } = await getCurrentSession();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/lti/class/${linkId}`)}`);
  const link = await linkById(linkId);
  if (!link) notFound();
  if (link.createdBy !== user.id) {
    const [member] = await db
      .select({ role: drawingMembers.role })
      .from(drawingMembers)
      .where(and(eq(drawingMembers.drawingId, link.drawingId), eq(drawingMembers.userId, user.id)));
    if (member?.role !== "editor") notFound();
  }
  const [platform] = await db.select({ name: ltiPlatforms.name }).from(ltiPlatforms).where(eq(ltiPlatforms.id, link.platformId));
  const rows = await db
    .select({ drawingId: ltiCopies.drawingId, name: users.name, startedAt: ltiCopies.createdAt, updatedAt: drawings.updatedAt })
    .from(ltiCopies)
    .innerJoin(users, eq(users.id, ltiCopies.userId))
    .innerJoin(drawings, eq(drawings.id, ltiCopies.drawingId))
    .where(eq(ltiCopies.linkId, link.id))
    .orderBy(desc(drawings.updatedAt));

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-10" data-testid="lti-class-page">
      <p className="font-bold text-green">Studiables</p>
      <h1 className="headline mt-2 text-[36px] leading-tight">{link.title}</h1>
      <p className="mt-1 text-muted-foreground">
        {link.contextTitle ? `${link.contextTitle} on ` : ""}
        {platform?.name ?? "your learning platform"}. {rows.length === 1 ? "1 student has" : `${rows.length} students have`} opened it.
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Link href={`/drawings/${link.drawingId}`} className="rounded-md bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">
          Open the original
        </Link>
      </div>
      {rows.length ? (
        <ul className="mt-8 divide-y rounded-xl bg-card" data-testid="lti-class-list">
          {rows.map((r) => (
            <li key={r.drawingId} className="flex items-center justify-between gap-4 px-5 py-3">
              <div className="min-w-0">
                <p className="truncate font-bold">{r.name}</p>
                <p className="text-sm text-muted-foreground">Last changed {when.format(r.updatedAt)}</p>
              </div>
              <Link href={`/drawings/${r.drawingId}`} className="shrink-0 text-sm font-bold text-green underline-offset-4 hover:underline">
                Open
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-8 rounded-xl bg-card px-5 py-8 text-center text-muted-foreground" data-testid="lti-class-empty">
          No student has opened it yet. Each one gets their own copy the first time they do.
        </p>
      )}
    </main>
  );
}

export default function Page(props: PageProps<"/lti/class/[linkId]">) {
  return (
    <Suspense fallback={<main className="min-h-dvh" />}>
      <ClassBoards {...props} />
    </Suspense>
  );
}
