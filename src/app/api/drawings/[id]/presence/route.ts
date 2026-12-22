import { z } from "zod";
import { getRecentSessionUser } from "@/lib/auth/session";
import { limiters } from "@/lib/auth/rate-limit";
import { getMembership } from "@/lib/billing/membership";
import { getRole } from "@/lib/collab/access";
import { notify } from "@/lib/collab/notify";
import { elementSchema } from "@/lib/canvas/schema";
import { MAX_PIECE_COORDS } from "@/lib/collab/peer-drafts";
import { clientIdSchema } from "@/lib/collab/route-auth";

/**
 * Where someone's cursor is, what they have selected and what they're
 * drawing right now, passed straight on to the others looking at the
 * drawing. Nothing is stored. Browsers only
 * send these while someone else has the drawing open, but then many times a
 * second, so the sign-in and access checks are remembered for 10 s and the
 * rate limit is counted in this server's memory: a cursor update normally
 * touches neither the database nor Redis, only the realtime bus.
 */

const coord = z.number().finite().min(-1e7).max(1e7);
const DRAFT_TYPES = new Set(["stroke", "eraser", "line", "rect", "ellipse", "graph", "frame"]);
/** A piece of a stroke or shape in progress (src/lib/collab/peer-drafts.ts): small, and only things drawn by dragging. */
const draftSchema = z
  .object({ from: z.number().int().min(0).max(40_000), el: elementSchema })
  .refine((d) => DRAFT_TYPES.has(d.el.type), "Not something drawn by dragging")
  .refine((d) => !("points" in d.el) || (d.el.points?.length ?? 0) <= MAX_PIECE_COORDS, "Too many points in one piece");
const bodySchema = z.object({
  clientId: clientIdSchema,
  cursor: z.object({ x: coord, y: coord }).nullable(),
  selection: z.array(z.string().min(1).max(64)).max(50),
  draft: draftSchema.nullable().optional(),
  laser: z.boolean().optional(),
  spot: z.object({ x: coord, y: coord, r: z.number().finite().positive().max(1e6) }).nullable().optional(),
  hello: z.boolean().optional(),
});

const ACCESS_TTL_MS = 10_000;
const g = globalThis as unknown as { canvasPresenceAccess?: Map<string, { ok: boolean; at: number }> };
const accessCache = (g.canvasPresenceAccess ??= new Map());

async function mayView(drawingId: string, userId: string): Promise<boolean> {
  const key = `${drawingId}:${userId}`;
  const hit = accessCache.get(key);
  if (hit && Date.now() - hit.at < ACCESS_TTL_MS) return hit.ok;
  const ok =
    z.uuid().safeParse(drawingId).success &&
    (await getMembership(userId)).isMember &&
    (await getRole(drawingId, userId)) !== null;
  if (accessCache.size > 5000) accessCache.clear();
  accessCache.set(key, { ok, at: Date.now() });
  return ok;
}

export async function POST(request: Request, ctx: RouteContext<"/api/drawings/[id]/presence">) {
  const user = await getRecentSessionUser(ACCESS_TTL_MS);
  if (!user) return new Response(null, { status: 401 });
  const { id } = await ctx.params;
  if (!(await mayView(id, user.id))) return new Response(null, { status: 404 });
  if (!(await limiters.presenceByUser.consume(user.id)).ok) return new Response(null, { status: 429 });

  let body: z.infer<typeof bodySchema>;
  try {
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) return new Response(null, { status: 422 });
    body = parsed.data;
  } catch {
    return new Response(null, { status: 400 });
  }

  await notify({
    t: "presence",
    d: id,
    c: body.clientId,
    u: user.id,
    n: user.name.slice(0, 60),
    a: user.avatarUrl,
    cur: body.cursor,
    sel: body.selection,
    ...(body.draft !== undefined ? { dr: body.draft } : {}),
    ...(body.laser ? { lz: true } : {}),
    ...(body.spot ? { sp: body.spot } : {}),
    ...(body.hello ? { hello: true } : {}),
  });
  return new Response(null, { status: 204 });
}
