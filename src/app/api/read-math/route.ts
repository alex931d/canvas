import { z } from "zod";
import { AiError } from "@/lib/ai/chat";
import { readMath } from "@/lib/ai/read-math";
import { limiters } from "@/lib/auth/rate-limit";
import { getCurrentSession } from "@/lib/auth/session";
import { withAiAllowance } from "@/lib/billing/ai-quota";
import { membershipRequiredResponse } from "@/lib/billing/membership";

/**
 * POST { image, lines } -> { lines: [{ line, typed, latex }] }: handwriting
 * typed up, line by line (src/lib/ai/read-math.ts). Like Check math, it
 * spends the AI allowance: members only, and rate limited with math checks.
 */

const bodySchema = z.object({
  image: z
    .string()
    .max(8_000_000, "Selection image too large")
    .regex(
      /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/,
      "Expected an image data URL",
    ),
  lines: z.number().int().min(1).max(60),
});

export async function POST(request: Request) {
  const { user } = await getCurrentSession();
  if (!user)
    return Response.json(
      { error: "Sign in to type up handwriting." },
      { status: 401 },
    );
  const notMember = await membershipRequiredResponse(
    user.id,
    "Typing up handwriting",
  );
  if (notMember) return notMember;
  const limit = await limiters.mathByUser.consume(user.id);
  if (!limit.ok) {
    return Response.json(
      {
        error: `You've used the AI a lot just now. Try again in ${limit.retryAfter} seconds.`,
      },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid body" },
      { status: 400 },
    );

  return withAiAllowance(user.id, async () => {
    try {
      return Response.json(
        await readMath(parsed.data.image, parsed.data.lines),
      );
    } catch (err) {
      if (err instanceof AiError)
        return Response.json({ error: err.message }, { status: err.status });
      console.error("[read-math]", err);
      return Response.json(
        { error: "Reading the handwriting failed unexpectedly." },
        { status: 500 },
      );
    }
  });
}
