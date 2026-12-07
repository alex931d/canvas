import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { goals, goalSteps } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth/session";
import { membershipRequiredResponse } from "@/lib/billing/membership";

/**
 * A goal step, ticked off (or back) by hand.
 *
 *   PATCH { status: "todo" | "learning" | "mastered" }
 */

export async function PATCH(request: Request, ctx: RouteContext<"/api/goals/[id]/steps/[stepId]">) {
  const { id, stepId } = await ctx.params;
  const { user } = await getCurrentSession();
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  const notMember = await membershipRequiredResponse(user.id, "Goals");
  if (notMember) return notMember;
  const parsed = z.object({ status: z.enum(["todo", "learning", "mastered"]) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success || !z.uuid().safeParse(id).success || !z.uuid().safeParse(stepId).success) {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const done = await db
    .update(goalSteps)
    .set({ status: parsed.data.status, masteredAt: parsed.data.status === "mastered" ? sql`coalesce(${goalSteps.masteredAt}, now())` : null })
    .where(
      and(
        eq(goalSteps.id, stepId),
        eq(goalSteps.goalId, id),
        sql`exists (select 1 from ${goals} where ${goals.id} = ${goalSteps.goalId} and ${goals.userId} = ${user.id})`,
      ),
    )
    .returning({ id: goalSteps.id });
  if (!done.length) return Response.json({ error: "Step not found." }, { status: 404 });
  await db.update(goals).set({ updatedAt: new Date() }).where(eq(goals.id, id));
  return Response.json({ ok: true });
}
