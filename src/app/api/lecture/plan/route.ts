import { z } from "zod";
import { AiError } from "@/lib/ai/chat";
import { planLecture } from "@/lib/ai/lecture";
import { limiters } from "@/lib/auth/rate-limit";
import { getCurrentSession } from "@/lib/auth/session";
import { withAiAllowance } from "@/lib/billing/ai-quota";
import { membershipRequiredResponse } from "@/lib/billing/membership";

/**
 * POST { segments: [{ start, end, text }], hint? } -> { plan } (src/lib/lecture/layout.ts):
 * topics, equations, key words and flashcards for the board. One AI call.
 */

const bodySchema = z.object({
  segments: z
    .array(
      z.object({
        start: z
          .number()
          .finite()
          .min(0)
          .max(4 * 3600),
        end: z
          .number()
          .finite()
          .min(0)
          .max(4 * 3600),
        text: z.string().max(4000),
      }),
    )
    .min(1, "Nothing was heard in that recording.")
    .max(8000),
  hint: z.string().max(200).optional(),
});

export async function POST(request: Request) {
  const { user } = await getCurrentSession();
  if (!user) return Response.json({ error: "Sign in to turn a lecture into a board." }, { status: 401 });
  const notMember = await membershipRequiredResponse(user.id, "Lecture to board");
  if (notMember) return notMember;
  const limit = await limiters.lectureByUser.consume(user.id);
  if (!limit.ok) {
    return Response.json(
      { error: `You've used the AI a lot just now. Try again in ${limit.retryAfter} seconds.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid body" }, { status: 400 });

  return withAiAllowance(user.id, async () => {
    try {
      return Response.json({ plan: await planLecture(parsed.data.segments, parsed.data.hint) });
    } catch (err) {
      if (err instanceof AiError) return Response.json({ error: err.message }, { status: err.status });
      console.error("[lecture/plan]", err);
      return Response.json({ error: "Making notes from the lecture failed unexpectedly." }, { status: 500 });
    }
  });
}
