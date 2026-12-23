import { z } from "zod";
import { AiError } from "@/lib/ai/chat";
import { readDiagram } from "@/lib/ai/simulate";
import { limiters } from "@/lib/auth/rate-limit";
import { getCurrentSession } from "@/lib/auth/session";
import { withAiAllowance } from "@/lib/billing/ai-quota";
import { membershipRequiredResponse } from "@/lib/billing/membership";

/**
 * POST { image } -> { model } (a circuit or force diagram, src/lib/sim/model.ts)
 * or { model: null } when the sketch is neither. Spends the AI allowance like
 * Sketch to simulation: members only, rate limited with the other AI tools.
 */

const bodySchema = z.object({
  image: z
    .string()
    .max(8_000_000, "Selection image too large")
    .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/, "Expected an image data URL"),
});

export async function POST(request: Request) {
  const { user } = await getCurrentSession();
  if (!user) return Response.json({ error: "Sign in to simulate a diagram." }, { status: 401 });
  const notMember = await membershipRequiredResponse(user.id, "Sketch to simulation");
  if (notMember) return notMember;
  const limit = await limiters.simulateByUser.consume(user.id);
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
      return Response.json({ model: await readDiagram(parsed.data.image) });
    } catch (err) {
      if (err instanceof AiError) return Response.json({ error: err.message }, { status: err.status });
      console.error("[simulate]", err);
      return Response.json({ error: "Reading the diagram failed unexpectedly." }, { status: 500 });
    }
  });
}
