import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { assets, drawings, goalSteps, goals } from "@/db/schema";
import { AiError } from "@/lib/ai/chat";
import { boardText, suggestCards, type CardMaterial } from "@/lib/ai/cards";
import { getCurrentSession } from "@/lib/auth/session";
import { limiters } from "@/lib/auth/rate-limit";
import { withAiAllowance } from "@/lib/billing/ai-quota";
import { membershipRequiredResponse } from "@/lib/billing/membership";
import { getRole } from "@/lib/collab/access";

/**
 * POST { drawingId } or { goalStepId }, count? -> { deck, cards: [{ front, back }] }:
 * flashcards the AI suggests (one AI use). Nothing is saved: the Study tab
 * shows them to accept, edit or skip, then makes the chosen ones.
 */

const bodySchema = z.union([
  z.object({ drawingId: z.uuid(), count: z.number().int().min(3).max(30).default(12) }),
  z.object({ goalStepId: z.uuid(), count: z.number().int().min(3).max(30).default(8) }),
]);
const MAX_PAGE_BYTES = 1_500_000;

export async function POST(request: Request) {
  const { user } = await getCurrentSession();
  if (!user) return Response.json({ error: "Sign in to make flashcards." }, { status: 401 });
  const notMember = await membershipRequiredResponse(user.id, "AI flashcards");
  if (notMember) return notMember;
  const limit = await limiters.aiToolsByUser.consume(user.id);
  if (!limit.ok) return Response.json({ error: `That's a lot of AI at once. Try again in ${limit.retryAfter} seconds.` }, { status: 429 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Choose a board or a goal step." }, { status: 400 });

  let material: CardMaterial;
  let deck: string;
  if ("drawingId" in parsed.data) {
    const id = parsed.data.drawingId;
    if (!(await getRole(id, user.id))) return Response.json({ error: "Board not found." }, { status: 404 });
    const [d] = await db.select({ title: drawings.title, data: drawings.data }).from(drawings).where(eq(drawings.id, id));
    if (!d) return Response.json({ error: "Board not found." }, { status: 404 });
    const elements = ((d.data as { elements?: unknown[] })?.elements ?? []) as { type?: string; locked?: boolean; assetId?: string }[];
    // Pages of an imported PDF: the AI reads the first three as pictures.
    const pageIds = elements
      .filter((e) => e.type === "image" && e.locked && e.assetId)
      .map((e) => e.assetId!)
      .slice(0, 3);
    const pics = pageIds.length
      ? await db
          .select({ id: assets.id, mime: assets.mimeType, bytes: assets.bytes })
          .from(assets)
          .where(and(eq(assets.drawingId, id), inArray(assets.id, pageIds)))
      : [];
    const pages = pageIds
      .map((pid) => pics.find((p) => p.id === pid))
      .filter((p): p is NonNullable<typeof p> => !!p && p.bytes.length <= MAX_PAGE_BYTES)
      .map((p) => `data:${p.mime};base64,${Buffer.from(p.bytes).toString("base64")}`);
    const text = boardText(elements);
    if (!text.trim() && !pages.length) {
      return Response.json(
        {
          error:
            "This board is handwriting only, which the Study tab can't read. Open it, frame a topic and choose Study to make cards from your writing.",
          code: "handwriting",
        },
        { status: 422 },
      );
    }
    material = { title: d.title, text, pages };
    deck = d.title;
  } else {
    const [step] = await db
      .select({ title: goalSteps.title, detail: goalSteps.detail, goal: goals.title })
      .from(goalSteps)
      .innerJoin(goals, eq(goals.id, goalSteps.goalId))
      .where(and(eq(goalSteps.id, parsed.data.goalStepId), eq(goals.userId, user.id)));
    if (!step) return Response.json({ error: "Goal step not found." }, { status: 404 });
    material = {
      title: `${step.goal}: ${step.title}`,
      text: `Goal: ${step.goal}\nStep: ${step.title}\n${step.detail}`,
      pages: [],
      goal: true,
    };
    deck = step.goal;
  }

  return withAiAllowance(user.id, async () => {
    try {
      const cards = await suggestCards(material, parsed.data.count);
      return Response.json({ deck, cards });
    } catch (err) {
      if (err instanceof AiError) return Response.json({ error: err.message }, { status: err.status });
      console.error("[study-suggest]", err);
      return Response.json({ error: "Making cards failed unexpectedly. Try again." }, { status: 500 });
    }
  });
}
