import { and, asc, desc, eq, isNotNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { aiTests, goals, goalSteps } from "@/db/schema";
import { AiError } from "@/lib/ai/chat";
import { checkIn } from "@/lib/ai/goals";
import { getCurrentSession } from "@/lib/auth/session";
import { limiters } from "@/lib/auth/rate-limit";
import { membershipRequiredResponse } from "@/lib/billing/membership";
import { withAiAllowance } from "@/lib/billing/ai-quota";

/**
 * Ask the tutor how a goal is going: it reads the steps' progress and the
 * recent tests on them, and writes a note with what to do next (one AI use).
 *
 *   POST -> { note, next } (next: the step id to work on, or null)
 */

export async function POST(_request: Request, ctx: RouteContext<"/api/goals/[id]/check-in">) {
  const { id } = await ctx.params;
  const { user } = await getCurrentSession();
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  const notMember = await membershipRequiredResponse(user.id, "Goals");
  if (notMember) return notMember;
  if (!z.uuid().safeParse(id).success) return Response.json({ error: "Goal not found." }, { status: 404 });
  const [goal] = await db.select().from(goals).where(and(eq(goals.id, id), eq(goals.userId, user.id)));
  if (!goal) return Response.json({ error: "Goal not found." }, { status: 404 });
  const limit = await limiters.aiToolsByUser.consume(user.id);
  if (!limit.ok) {
    return Response.json(
      { error: `That's a lot of AI at once. Try again in ${limit.retryAfter} seconds.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }
  const steps = await db.select().from(goalSteps).where(eq(goalSteps.goalId, id)).orderBy(asc(goalSteps.position));
  const tests = await db
    .select({ title: aiTests.title, progress: aiTests.progress, questions: aiTests.questions, finishedAt: aiTests.finishedAt })
    .from(aiTests)
    .innerJoin(goalSteps, eq(goalSteps.id, aiTests.goalStepId))
    .where(and(eq(goalSteps.goalId, id), eq(aiTests.userId, user.id), isNotNull(aiTests.finishedAt)))
    .orderBy(desc(aiTests.finishedAt))
    .limit(8);

  return withAiAllowance(user.id, async () => {
    let result;
    try {
      result = await checkIn({
        title: goal.title,
        why: goal.why,
        targetDate: goal.targetDate,
        today: new Date().toISOString().slice(0, 10),
        steps: steps.map((s) => ({ title: s.title, status: s.status, bestScore: s.bestScore, tests: s.tests })),
        tests: tests.map((t) => {
          const results = ((t.progress ?? {}) as { results?: { points: number }[] }).results ?? [];
          return {
            title: t.title,
            score: results.reduce((n, r) => n + (r.points ?? 0), 0),
            total: Array.isArray(t.questions) ? t.questions.length : 0,
            when: t.finishedAt!.toISOString().slice(0, 10),
          };
        }),
      });
    } catch (err) {
      if (err instanceof AiError) return Response.json({ error: err.message }, { status: err.status });
      console.error("[goals] check-in", err);
      return Response.json({ error: "The check-in failed unexpectedly. Try again." }, { status: 500 });
    }
    await db.update(goals).set({ tutorNote: result.note, updatedAt: new Date() }).where(eq(goals.id, id));
    const next = result.next !== null ? (steps[result.next]?.id ?? null) : null;
    return Response.json({ note: result.note, next });
  });
}
