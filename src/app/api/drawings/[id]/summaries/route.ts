import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { aiSummaries } from "@/db/schema";
import { AiError } from "@/lib/ai/chat";
import { summariseTopic } from "@/lib/ai/study";
import { limiters } from "@/lib/auth/rate-limit";
import { withAiAllowance } from "@/lib/billing/ai-quota";
import { summaryResultSchema, summarySettingsSchema } from "@/lib/study/ai-study";
import { firstIssue, materialSchema, studyAccess } from "@/lib/study/route-access";

/**
 * The AI's summary of a topic framed on a drawing, with flashcards.
 *
 *   GET   ?frame=<id>  the latest summary of that frame, or null
 *   POST  { frameId, image, text, settings } -> { summary }: asks the AI
 *         (one AI use) and keeps the result.
 *
 * Members who can see the drawing; each person's summaries are their own.
 */

/** How many summaries of one frame are kept per person. */
const KEEP = 5;

const postSchema = materialSchema.extend({ settings: summarySettingsSchema });

type Stored = { id: string; frameId: string; settings: unknown; result: unknown; createdAt: string };
const toJson = (row: typeof aiSummaries.$inferSelect): Stored => ({
  id: row.id,
  frameId: row.frameId,
  settings: row.settings,
  result: summaryResultSchema.safeParse(row.result).data ?? null,
  createdAt: row.createdAt.toISOString(),
});

export async function GET(request: Request, ctx: RouteContext<"/api/drawings/[id]/summaries">) {
  const { id } = await ctx.params;
  const a = await studyAccess(id, "AI summaries");
  if (a.error) return a.error;
  const frame = new URL(request.url).searchParams.get("frame");
  if (!frame || frame.length > 64) return Response.json({ error: "Say which frame." }, { status: 400 });
  const [row] = await db
    .select()
    .from(aiSummaries)
    .where(and(eq(aiSummaries.drawingId, id), eq(aiSummaries.userId, a.user.id), eq(aiSummaries.frameId, frame)))
    .orderBy(desc(aiSummaries.createdAt))
    .limit(1);
  return Response.json({ summary: row ? toJson(row) : null });
}

export async function POST(request: Request, ctx: RouteContext<"/api/drawings/[id]/summaries">) {
  const { id } = await ctx.params;
  const a = await studyAccess(id, "AI summaries");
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
  const { frameId, image, text, settings } = parsed.data;

  return withAiAllowance(user.id, async () => {
    let result;
    try {
      result = await summariseTopic({ image, text }, settings);
    } catch (err) {
      if (err instanceof AiError) return Response.json({ error: err.message }, { status: err.status });
      console.error("[summaries]", err);
      return Response.json({ error: "The summary failed unexpectedly. Try again." }, { status: 500 });
    }
    const [row] = await db.insert(aiSummaries).values({ drawingId: id, userId: user.id, frameId, settings, result }).returning();
    // Keep the latest few per frame.
    const old = await db
      .select({ id: aiSummaries.id })
      .from(aiSummaries)
      .where(and(eq(aiSummaries.drawingId, id), eq(aiSummaries.userId, user.id), eq(aiSummaries.frameId, frameId)))
      .orderBy(desc(aiSummaries.createdAt))
      .offset(KEEP);
    for (const o of old) await db.delete(aiSummaries).where(eq(aiSummaries.id, o.id));
    return Response.json({ summary: toJson(row) });
  });
}
