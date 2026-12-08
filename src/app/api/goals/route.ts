import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { courses, drawings, flashcards, goals, goalSteps } from "@/db/schema";
import { AiError } from "@/lib/ai/chat";
import { planGoal, type GoalMaterial } from "@/lib/ai/goals";
import { getCurrentSession } from "@/lib/auth/session";
import { limiters } from "@/lib/auth/rate-limit";
import { membershipRequiredResponse } from "@/lib/billing/membership";
import { MINDMAP_SOURCE_MAX } from "@/lib/canvas/schema";
import { mindmapOutline } from "@/lib/mindmap/outline";
import { withAiAllowance } from "@/lib/billing/ai-quota";
import { IMAGE_DATA_URL } from "@/lib/study/route-access";
import { trackById } from "@/lib/study/tracks";

/**
 * Your learning goals, planned by the AI tutor.
 *
 *   GET   -> { goals: [{ id, title, steps: [{ id, title, status }] }] } (active ones)
 *   POST  { title, why?, level?, targetDate?, courseId?, source } -> { id }
 *         source: { kind: "text" } | { kind: "homework", image, text?, drawingId? }
 *               | { kind: "flashcards", deck } | { kind: "mindmap", code, drawingId? }
 *               | { kind: "track", track } (a ready-made course: no AI)
 *         The tutor splits it into steps (one AI use), except for a track.
 *
 * Members only.
 */

const MAX_ACTIVE = 30;

const bodySchema = z.object({
  title: z.string().trim().min(2, "Say what you want to learn.").max(200),
  why: z.string().trim().max(500).optional(),
  level: z.string().trim().max(300).optional(),
  targetDate: z.iso.date().optional(),
  courseId: z.uuid().nullable().optional(),
  source: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("text") }),
    z.object({
      kind: z.literal("homework"),
      image: z.string().max(3_000_000, "That picture is too large.").regex(IMAGE_DATA_URL, "Expected an image"),
      text: z.string().max(4000).optional(),
      drawingId: z.uuid().optional(),
    }),
    z.object({ kind: z.literal("flashcards"), deck: z.string().trim().min(1).max(200) }),
    z.object({ kind: z.literal("mindmap"), code: z.string().min(1).max(MINDMAP_SOURCE_MAX), drawingId: z.uuid().optional() }),
    z.object({ kind: z.literal("track"), track: z.string().max(40) }),
  ]),
});

async function session() {
  const { user } = await getCurrentSession();
  if (!user) return { error: Response.json({ error: "Sign in to set goals." }, { status: 401 }) } as const;
  const notMember = await membershipRequiredResponse(user.id, "Goals");
  if (notMember) return { error: notMember } as const;
  return { user } as const;
}

export async function GET() {
  const s = await session();
  if (s.error) return s.error;
  const rows = await db
    .select({ id: goals.id, title: goals.title })
    .from(goals)
    .where(and(eq(goals.userId, s.user.id), eq(goals.status, "active")))
    .orderBy(desc(goals.updatedAt));
  const steps = rows.length
    ? await db
        .select({ id: goalSteps.id, goalId: goalSteps.goalId, title: goalSteps.title, status: goalSteps.status })
        .from(goalSteps)
        .where(
          inArray(
            goalSteps.goalId,
            rows.map((r) => r.id),
          ),
        )
        .orderBy(asc(goalSteps.position))
    : [];
  return Response.json({
    goals: rows.map((g) => ({ ...g, steps: steps.filter((st) => st.goalId === g.id).map((st) => ({ id: st.id, title: st.title, status: st.status })) })),
  });
}

export async function POST(request: Request) {
  const s = await session();
  if (s.error) return s.error;
  const user = s.user;
  const limit = await limiters.aiToolsByUser.consume(user.id);
  if (!limit.ok) {
    return Response.json(
      { error: `That's a lot of AI at once. Try again in ${limit.retryAfter} seconds.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid body" }, { status: 400 });
  const b = parsed.data;

  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(goals)
    .where(and(eq(goals.userId, user.id), eq(goals.status, "active")));
  if (n >= MAX_ACTIVE) return Response.json({ error: `You can have up to ${MAX_ACTIVE} goals going at once. Finish or archive one first.` }, { status: 409 });
  if (b.courseId) {
    const [c] = await db.select({ id: courses.id }).from(courses).where(and(eq(courses.id, b.courseId), eq(courses.userId, user.id)));
    if (!c) return Response.json({ error: "Course not found." }, { status: 404 });
  }
  if (b.source.kind === "track") {
    const track = trackById(b.source.track);
    if (!track) return Response.json({ error: "There's no such course track." }, { status: 404 });
    const source = b.source.kind;
    const id = await db.transaction(async (tx) => {
      const [g] = await tx
        .insert(goals)
        .values({
          userId: user.id,
          title: b.title || track.title,
          why: b.why || null,
          targetDate: b.targetDate ?? null,
          courseId: b.courseId ?? null,
          source,
          tutorNote: track.note,
        })
        .returning({ id: goals.id });
      await tx.insert(goalSteps).values(track.steps.map((st, i) => ({ goalId: g.id, position: i, title: st.title, detail: st.detail })));
      return g.id;
    });
    return Response.json({ id }, { status: 201 });
  }
  let drawingId: string | null = null;
  if ((b.source.kind === "homework" || b.source.kind === "mindmap") && b.source.drawingId) {
    const [d] = await db.select({ id: drawings.id }).from(drawings).where(and(eq(drawings.id, b.source.drawingId), eq(drawings.userId, user.id)));
    drawingId = d?.id ?? null;
  }
  let material: GoalMaterial = { kind: "text" };
  if (b.source.kind === "homework") material = { kind: "homework", image: b.source.image, text: b.source.text };
  if (b.source.kind === "mindmap") {
    const map = mindmapOutline(b.source.code);
    if (!map) return Response.json({ error: "Fix the mistake in the mind map's code first." }, { status: 400 });
    material = { kind: "mindmap", ...map };
  }
  if (b.source.kind === "flashcards") {
    const cards = await db
      .select({ front: flashcards.front, back: flashcards.back })
      .from(flashcards)
      .where(and(eq(flashcards.userId, user.id), eq(flashcards.deck, b.source.deck)))
      .limit(80);
    const usable = cards.filter((c) => c.front.trim() || c.back.trim());
    if (!usable.length) return Response.json({ error: "That deck has no cards with words on them." }, { status: 400 });
    material = { kind: "flashcards", deck: b.source.deck, cards: usable };
  }

  return withAiAllowance(user.id, async () => {
    let plan;
    try {
      plan = await planGoal({ title: b.title, why: b.why ?? null, targetDate: b.targetDate ?? null, level: b.level ?? null, material });
    } catch (err) {
      if (err instanceof AiError) return Response.json({ error: err.message }, { status: err.status });
      console.error("[goals]", err);
      return Response.json({ error: "Planning the goal failed unexpectedly. Try again." }, { status: 500 });
    }
    const id = await db.transaction(async (tx) => {
      const [g] = await tx
        .insert(goals)
        .values({
          userId: user.id,
          title: plan.title,
          why: b.why || null,
          targetDate: b.targetDate ?? null,
          courseId: b.courseId ?? null,
          source: b.source.kind,
          drawingId,
          tutorNote: plan.note,
        })
        .returning({ id: goals.id });
      await tx.insert(goalSteps).values(plan.steps.map((st, i) => ({ goalId: g.id, position: i, title: st.title, detail: st.detail })));
      return g.id;
    });
    return Response.json({ id }, { status: 201 });
  });
}
