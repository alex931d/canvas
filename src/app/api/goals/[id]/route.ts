import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { courses, goals } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth/session";
import { membershipRequiredResponse } from "@/lib/billing/membership";

/**
 * One goal.
 *
 *   PATCH   { title?, why?, targetDate?, status?, courseId? }
 *   DELETE  removes it and its steps (tests taken on it stay).
 */

const patchSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  why: z.string().trim().max(500).nullable().optional(),
  targetDate: z.iso.date().nullable().optional(),
  status: z.enum(["active", "done", "archived"]).optional(),
  courseId: z.uuid().nullable().optional(),
});

async function owned(ctx: RouteContext<"/api/goals/[id]">) {
  const { id } = await ctx.params;
  const { user } = await getCurrentSession();
  if (!user) return { error: Response.json({ error: "Sign in first." }, { status: 401 }) } as const;
  const notMember = await membershipRequiredResponse(user.id, "Goals");
  if (notMember) return { error: notMember } as const;
  if (!z.uuid().safeParse(id).success) return { error: Response.json({ error: "Goal not found." }, { status: 404 }) } as const;
  const [g] = await db.select({ id: goals.id }).from(goals).where(and(eq(goals.id, id), eq(goals.userId, user.id)));
  if (!g) return { error: Response.json({ error: "Goal not found." }, { status: 404 }) } as const;
  return { user, id } as const;
}

export async function PATCH(request: Request, ctx: RouteContext<"/api/goals/[id]">) {
  const o = await owned(ctx);
  if (o.error) return o.error;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid body" }, { status: 400 });
  if (parsed.data.courseId) {
    const [c] = await db.select({ id: courses.id }).from(courses).where(and(eq(courses.id, parsed.data.courseId), eq(courses.userId, o.user.id)));
    if (!c) return Response.json({ error: "Course not found." }, { status: 404 });
  }
  await db.update(goals).set({ ...parsed.data, updatedAt: new Date() }).where(eq(goals.id, o.id));
  return Response.json({ ok: true });
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/goals/[id]">) {
  const o = await owned(ctx);
  if (o.error) return o.error;
  await db.delete(goals).where(eq(goals.id, o.id));
  return Response.json({ ok: true });
}
