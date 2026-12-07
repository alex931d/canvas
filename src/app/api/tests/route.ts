import { z } from "zod";
import { db } from "@/db";
import { aiTests } from "@/db/schema";
import { AiError } from "@/lib/ai/chat";
import { planTest } from "@/lib/ai/study";
import { getCurrentSession } from "@/lib/auth/session";
import { limiters } from "@/lib/auth/rate-limit";
import { membershipRequiredResponse } from "@/lib/billing/membership";
import { withAiAllowance } from "@/lib/billing/ai-quota";
import { testSettingsSchema } from "@/lib/study/ai-study";
import { ownedStep, stepInfoOf } from "@/lib/study/goal-steps";
import { stateOf, type Progress } from "@/lib/study/tests";

/**
 * Start an AI test on a step of one of your goals ("Test me" on the goal
 * tracker): no frame, just what the step is about.
 *
 *   POST { goalStepId, settings } -> { state }
 *
 * One AI use; answering goes through /api/tests/[id]. Members only.
 */

const bodySchema = z.object({ goalStepId: z.uuid(), settings: testSettingsSchema });

export async function POST(request: Request) {
  const { user } = await getCurrentSession();
  if (!user) return Response.json({ error: "Sign in to take a test." }, { status: 401 });
  const notMember = await membershipRequiredResponse(user.id, "AI tests");
  if (notMember) return notMember;
  const limit = await limiters.aiToolsByUser.consume(user.id);
  if (!limit.ok) {
    return Response.json(
      { error: `That's a lot of AI at once. Try again in ${limit.retryAfter} seconds.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid body" }, { status: 400 });
  const { goalStepId, settings } = parsed.data;
  const step = await ownedStep(goalStepId, user.id);
  if (!step) return Response.json({ error: "Goal step not found." }, { status: 404 });

  return withAiAllowance(user.id, async () => {
    let plan;
    try {
      const text = [`Goal: ${step.goalTitle}`, step.goalWhy ? `Why: ${step.goalWhy}` : "", `This step: ${step.title}`, step.detail ? `What it covers: ${step.detail}` : ""]
        .filter(Boolean)
        .join("\n");
      plan = await planTest({ text }, settings);
    } catch (err) {
      if (err instanceof AiError) return Response.json({ error: err.message }, { status: err.status });
      console.error("[tests]", err);
      return Response.json({ error: "Starting the test failed unexpectedly. Try again." }, { status: 500 });
    }
    const progress: Progress = { intro: plan.intro, index: 0, followUp: null, hinted: false, results: [], wrapUp: null };
    const [row] = await db
      .insert(aiTests)
      .values({
        userId: user.id,
        goalStepId: step.id,
        timeLimit: settings.minutes ? settings.minutes * 60 : null,
        title: plan.title,
        settings,
        questions: plan.questions,
        progress,
      })
      .returning();
    return Response.json({ state: stateOf(row, undefined, undefined, stepInfoOf(step)) }, { status: 201 });
  });
}
