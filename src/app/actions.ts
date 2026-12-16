"use server";

import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { courses, drawings, workspaceMembers } from "@/db/schema";
import { getCurrentSession, requireUser } from "@/lib/auth/session";
import { getMembership } from "@/lib/billing/membership";
import { emptyDrawing, normalizeDrawing, presentationSchema, titleSchema } from "@/lib/canvas/schema";
import { templateById } from "@/lib/canvas/templates";
import { canEdit, getRole } from "@/lib/collab/access";
import { notify } from "@/lib/collab/notify";
import { canEditInWorkspace } from "@/lib/workspaces/roles";

/*
 * Server Actions are public HTTP endpoints: each one checks the session and
 * the user's role on the drawing itself (src/lib/collab/access.ts). Inputs
 * are validated, never trusted. Drawing content is saved through
 * /api/drawings/[id]/changes, not here.
 */

const idSchema = z.uuid();

export type SaveResult =
  { ok: true; updatedAt: string } | { ok: false; error: string; signedOut?: boolean; membershipEnded?: boolean };

const SIGNED_OUT: SaveResult = {
  ok: false,
  signedOut: true,
  error: "You've been signed out. Your changes are kept in this browser; sign in again to sync them.",
};

const MEMBERSHIP_ENDED: SaveResult = {
  ok: false,
  membershipEnded: true,
  error: "Your membership has ended. Your changes are kept in this browser; renew to sync them.",
};

/**
 * A new drawing, yours; with a `workspace` field, in that team workspace (if
 * you can edit there). Without a membership it's made in the browser instead
 * (the free plan), so New Drawing works for everyone.
 */
export async function createDrawing(form?: FormData) {
  const user = await requireUser();
  const workspace = form?.get("workspace");
  if (!(await getMembership(user.id)).isMember) {
    redirect(typeof workspace === "string" && workspace ? "/pricing" : "/local/new");
  }
  let workspaceId: string | null = null;
  if (typeof workspace === "string" && workspace) {
    const parsed = idSchema.safeParse(workspace);
    const [member] = parsed.success
      ? await db
          .select({ role: workspaceMembers.role })
          .from(workspaceMembers)
          .where(and(eq(workspaceMembers.workspaceId, parsed.data), eq(workspaceMembers.userId, user.id)))
      : [];
    if (!member || !canEditInWorkspace(member.role)) redirect(parsed.success ? `/workspaces/${parsed.data}` : "/workspaces");
    workspaceId = parsed.data!;
  }
  // Filed under one of your courses, when made from a course on the dashboard.
  let courseId: string | null = null;
  const course = form?.get("course");
  if (!workspaceId && typeof course === "string" && idSchema.safeParse(course).success) {
    const [c] = await db.select({ id: courses.id }).from(courses).where(and(eq(courses.id, course), eq(courses.userId, user.id)));
    courseId = c?.id ?? null;
  }
  // Laid out from a template, if one was chosen (src/lib/canvas/templates.ts).
  const template = templateById(String(form?.get("template") ?? ""));
  const fromTemplate = template && template.id !== "blank" ? template : null;
  const [row] = await db
    .insert(drawings)
    .values({
      title: fromTemplate?.title ?? "Untitled",
      data: fromTemplate ? normalizeDrawing(fromTemplate.build()) : emptyDrawing(),
      userId: user.id,
      workspaceId,
      courseId,
    })
    .returning({ id: drawings.id });

  redirect(`/drawings/${row.id}`);
}

/** Owners and editors can rename; everyone looking at it sees the new title. */
export async function renameDrawing(id: string, title: string): Promise<SaveResult> {
  const { user } = await getCurrentSession();
  if (!user) return SIGNED_OUT;
  if (!(await getMembership(user.id)).isMember) return MEMBERSHIP_ENDED;

  const parsedId = idSchema.safeParse(id);
  const parsedTitle = titleSchema.safeParse(title);
  if (!parsedId.success) return { ok: false, error: "Invalid drawing id" };
  if (!parsedTitle.success) return { ok: false, error: "Title must be 1–120 characters" };

  const role = await getRole(parsedId.data, user.id);
  if (!role) return { ok: false, error: "Drawing not found" };
  if (!canEdit(role)) return { ok: false, error: "You can view this drawing but not rename it." };

  const [row] = await db
    .update(drawings)
    .set({ title: parsedTitle.data })
    .where(eq(drawings.id, parsedId.data))
    .returning({ updatedAt: drawings.updatedAt });

  if (!row) return { ok: false, error: "Drawing not found" };
  await notify({ t: "meta", d: parsedId.data, title: parsedTitle.data });
  return { ok: true, updatedAt: row.updatedAt.toISOString() };
}

/** Owners and editors pick how the frames are presented; everyone looking at it gets the change. */
export async function savePresentation(id: string, presentation: unknown): Promise<SaveResult> {
  const { user } = await getCurrentSession();
  if (!user) return SIGNED_OUT;
  if (!(await getMembership(user.id)).isMember) return MEMBERSHIP_ENDED;

  const parsedId = idSchema.safeParse(id);
  const parsed = presentationSchema.safeParse(presentation);
  if (!parsedId.success) return { ok: false, error: "Invalid drawing id" };
  if (!parsed.success) return { ok: false, error: "That isn't a presentation style." };

  const role = await getRole(parsedId.data, user.id);
  if (!role) return { ok: false, error: "Drawing not found" };
  if (!canEdit(role)) return { ok: false, error: "You can view this drawing but not change how it's presented." };

  const [row] = await db
    .update(drawings)
    .set({ presentation: parsed.data })
    .where(eq(drawings.id, parsedId.data))
    .returning({ updatedAt: drawings.updatedAt });

  if (!row) return { ok: false, error: "Drawing not found" };
  await notify({ t: "meta", d: parsedId.data, presentation: parsed.data });
  return { ok: true, updatedAt: row.updatedAt.toISOString() };
}

export async function deleteDrawing(id: string) {
  const user = await requireUser();
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return;

  // Images, members and history go with it (their drawing_id cascades).
  const deleted = await db
    .delete(drawings)
    .where(and(eq(drawings.id, parsedId.data), eq(drawings.userId, user.id)))
    .returning({ id: drawings.id });
  if (deleted.length) await notify({ t: "deleted", d: parsedId.data });
  refresh();
}
