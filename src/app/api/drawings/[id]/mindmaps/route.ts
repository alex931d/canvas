import { z } from "zod";
import { AiError } from "@/lib/ai/chat";
import { writeMindmap } from "@/lib/ai/mindmap";
import { limiters } from "@/lib/auth/rate-limit";
import { withAiAllowance } from "@/lib/billing/ai-quota";
import { MINDMAP_SOURCE_MAX } from "@/lib/canvas/schema";
import { firstIssue, IMAGE_DATA_URL, studyAccess } from "@/lib/study/route-access";

/**
 * The AI writing a mind map in Orbit (one AI use):
 *
 *   POST { image, text, request? }  a map of a framed topic (a picture of the frame)
 *   POST { code, request }          the editor's map changed as asked
 *   POST { request }                a map of a topic described in words
 *     -> { title, code }
 *
 * Members who can see the drawing. Nothing is kept here: the editor puts
 * the code on the canvas.
 */

const postSchema = z
  .object({
    image: z.string().max(3_000_000, "That frame's picture is too large. Make the frame smaller.").regex(IMAGE_DATA_URL, "Expected an image data URL").optional(),
    text: z.string().max(4000).default(""),
    request: z.string().trim().max(500, "Keep what you ask for under 500 characters.").optional(),
    code: z.string().max(MINDMAP_SOURCE_MAX).optional(),
  })
  .refine((b) => b.image || b.request || b.code !== undefined, "Say what the mind map is about.");

export async function POST(request: Request, ctx: RouteContext<"/api/drawings/[id]/mindmaps">) {
  const { id } = await ctx.params;
  const a = await studyAccess(id, "AI mind maps");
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

  return withAiAllowance(user.id, async () => {
    try {
      return Response.json(await writeMindmap(parsed.data));
    } catch (err) {
      if (err instanceof AiError) return Response.json({ error: err.message }, { status: err.status });
      console.error("[mindmaps]", err);
      return Response.json({ error: "The mind map failed unexpectedly. Try again." }, { status: 500 });
    }
  });
}
