import { z } from "zod";
import { db } from "@/db";
import { aiTests } from "@/db/schema";
import { AiError } from "@/lib/ai/chat";
import { planTest } from "@/lib/ai/study";
import { limiters } from "@/lib/auth/rate-limit";
import { withAiAllowance } from "@/lib/billing/ai-quota";
import { testSettingsSchema } from "@/lib/study/ai-study";
import { firstIssue, materialSchema, studyAccess } from "@/lib/study/route-access";
import { ownedStep, stepInfoOf } from "@/lib/study/goal-steps";
import { stateOf, type Progress } from "@/lib/study/tests";

/**
 * Start an AI test on a topic framed on a drawing.
 *
 *   POST { frameId, image, text, settings, cards? } -> { state }
 *
 * The AI plans the questions (one AI use); answering them goes through
 * /api/tests/[id]. Members who can see the drawing.
 */

const postSchema = materialSchema.extend({
  settings: testSettingsSchema,
  /** Flashcards from this topic's summary, to test on too. */
  cards: z
    .array(z.object({ front: z.string().max(1000), back: z.string().max(1000) }))
    .max(30)
    .optional(),
  /** A goal step this test counts towards. */
  goalStepId: z.uuid().optional(),
});

export async function POST(request: Request, ctx: RouteContext<"/api/drawings/[id]/tests">) {
  const { id } = await ctx.params;
  const a = await studyAccess(id, "AI tests");
  if (a.error) return a.error;
  const user = a.user;

  const limit = await limiters.aiToolsByUser.consume(user.id);
  if (!limit.ok) {
    return Response.json(
      { error: `That's a lot of AI at once. Try again in ${limit.retryAfter} seconds.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }
  const parsed = postSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: firstIssue(parsed.error) }, { status: 400 });
  const { frameId, image, text, settings, cards, goalStepId } = parsed.data;
  const step = goalStepId ? await ownedStep(goalStepId, user.id) : null;
  if (goalStepId && !step) return Response.json({ error: "That goal step isn't yours." }, { status: 404 });

  return withAiAllowance(user.id, async () => {
    let plan;
    try {
      plan = await planTest({ image, text, cards }, settings);
    } catch (err) {
      if (err instanceof AiError) return Response.json({ error: err.message }, { status: err.status });
      console.error("[tests]", err);
      return Response.json({ error: "Starting the test failed unexpectedly. Try again." }, { status: 500 });
    }
    const progress: Progress = { intro: plan.intro, index: 0, followUp: null, hinted: false, results: [], wrapUp: null };
    const [row] = await db
      .insert(aiTests)
      .values({
        drawingId: id,
        userId: user.id,
        frameId,
        goalStepId: step?.id ?? null,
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
