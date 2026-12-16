import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { drawingSessions, users, type DrawingSession } from "@/db/schema";
import { limiters } from "@/lib/auth/rate-limit";
import { notify, type SessionWire } from "@/lib/collab/notify";
import { authorizeDrawing } from "@/lib/collab/route-auth";
import { applySession, type SessionState } from "@/lib/collab/session";

/**
 * The study-together timer on a drawing, for everyone who can open it.
 *
 *   GET   the timer, or null when there's none
 *   POST  { action: "start", focusMinutes, breakMinutes } | { action: "pause" | "resume" | "skip" | "stop" }
 *
 * Everyone on the drawing gets the change live (`session` events on /events).
 */

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start"),
    focusMinutes: z.number().int().min(1).max(180),
    breakMinutes: z.number().int().min(1).max(60),
  }),
  z.object({ action: z.enum(["pause", "resume", "skip", "stop"]) }),
]);

const toState = (r: DrawingSession): SessionState => ({
  focusMinutes: r.focusMinutes,
  breakMinutes: r.breakMinutes,
  round: r.round,
  phase: r.phase,
  endsAt: r.endsAt?.getTime() ?? null,
  pausedLeft: r.pausedLeft,
  startedBy: r.startedBy,
});

async function wire(state: SessionState | null): Promise<SessionWire | null> {
  if (!state) return null;
  const [who] = state.startedBy
    ? await db
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, state.startedBy))
    : [];
  return { ...state, startedByName: who?.name ?? null };
}

async function current(id: string): Promise<SessionState | null> {
  const [row] = await db
    .select()
    .from(drawingSessions)
    .where(eq(drawingSessions.drawingId, id));
  return row ? toState(row) : null;
}

export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/drawings/[id]/session">,
) {
  const { id } = await ctx.params;
  const auth = await authorizeDrawing(id, "view");
  if (auth instanceof Response) return auth;
  return Response.json({
    session: await wire(await current(id)),
    now: Date.now(),
  });
}

export async function POST(
  request: Request,
  ctx: RouteContext<"/api/drawings/[id]/session">,
) {
  const { id } = await ctx.params;
  // Studying together doesn't change the drawing: view-only people can run the timer too.
  const auth = await authorizeDrawing(id, "view");
  if (auth instanceof Response) return auth;
  const { user } = auth;
  const limit = await limiters.sessionsByUser.consume(user.id);
  if (!limit.ok)
    return Response.json(
      { error: `Too many in a row. Try again in ${limit.retryAfter} seconds.` },
      { status: 429 },
    );
  const parsed = actionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json({ error: "Bad request" }, { status: 400 });

  const next = applySession(
    await current(id),
    parsed.data,
    Date.now(),
    user.id,
  );
  if (!next)
    await db.delete(drawingSessions).where(eq(drawingSessions.drawingId, id));
  else {
    const values = {
      startedBy: next.startedBy,
      focusMinutes: next.focusMinutes,
      breakMinutes: next.breakMinutes,
      round: next.round,
      phase: next.phase,
      endsAt: next.endsAt === null ? null : new Date(next.endsAt),
      pausedLeft: next.pausedLeft,
      updatedAt: new Date(),
    };
    await db
      .insert(drawingSessions)
      .values({ drawingId: id, ...values })
      .onConflictDoUpdate({ target: drawingSessions.drawingId, set: values });
  }
  const session = await wire(next);
  await notify({ t: "session", d: id, s: session });
  return Response.json({ session, now: Date.now() });
}
