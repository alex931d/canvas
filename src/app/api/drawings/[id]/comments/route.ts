import { and, count, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { drawingComments } from "@/db/schema";
import { limiters } from "@/lib/auth/rate-limit";
import { notify } from "@/lib/collab/notify";
import { authorizeDrawing } from "@/lib/collab/route-auth";
import { commentsOf } from "@/lib/comments/server";
import { COMMENT_MAX } from "@/lib/comments/shared";

/**
 * Comments pinned to places on a drawing, for everyone who can open it
 * (view-only people too: commenting doesn't change the drawing).
 *
 *   GET   every comment, oldest first
 *   POST  { body, x, y }        a new pin there
 *         { body, parentId }    a reply to a pin
 *
 * Everyone on the drawing is told live (`comments` on /events) and reads
 * them again.
 */

/** The most pins one drawing can have. */
const MAX_PINS = 500;

const coord = z.number().finite().min(-1e7).max(1e7);
const postSchema = z.union([
  z.object({
    body: z
      .string()
      .trim()
      .min(1, "Write something first.")
      .max(COMMENT_MAX, `Keep it under ${COMMENT_MAX} characters.`),
    x: coord,
    y: coord,
  }),
  z.object({
    body: z
      .string()
      .trim()
      .min(1, "Write something first.")
      .max(COMMENT_MAX, `Keep it under ${COMMENT_MAX} characters.`),
    parentId: z.uuid(),
  }),
]);

export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/drawings/[id]/comments">,
) {
  const { id } = await ctx.params;
  const auth = await authorizeDrawing(id, "view");
  if (auth instanceof Response) return auth;
  return Response.json({ comments: await commentsOf(id) });
}

export async function POST(
  request: Request,
  ctx: RouteContext<"/api/drawings/[id]/comments">,
) {
  const { id } = await ctx.params;
  const auth = await authorizeDrawing(id, "view");
  if (auth instanceof Response) return auth;
  const parsed = postSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid comment." },
      { status: 400 },
    );
  if (!(await limiters.commentsByUser.consume(auth.user.id)).ok) {
    return Response.json(
      { error: "You're commenting very fast. Wait a moment." },
      { status: 429 },
    );
  }
  const data = parsed.data;
  if ("parentId" in data) {
    const [pin] = await db
      .select({ id: drawingComments.id })
      .from(drawingComments)
      .where(
        and(
          eq(drawingComments.id, data.parentId),
          eq(drawingComments.drawingId, id),
          isNull(drawingComments.parentId),
        ),
      );
    if (!pin)
      return Response.json(
        { error: "That comment was deleted." },
        { status: 404 },
      );
  } else {
    const [{ n }] = await db
      .select({ n: count() })
      .from(drawingComments)
      .where(
        and(
          eq(drawingComments.drawingId, id),
          isNull(drawingComments.parentId),
        ),
      );
    if (n >= MAX_PINS)
      return Response.json(
        {
          error: `This drawing has ${MAX_PINS} comments. Delete some to add more.`,
        },
        { status: 413 },
      );
  }
  const [row] = await db
    .insert(drawingComments)
    .values(
      "parentId" in data
        ? {
            drawingId: id,
            userId: auth.user.id,
            body: data.body,
            parentId: data.parentId,
          }
        : {
            drawingId: id,
            userId: auth.user.id,
            body: data.body,
            x: data.x,
            y: data.y,
          },
    )
    .returning({ id: drawingComments.id });
  await notify({ t: "comments", d: id });
  return Response.json({ id: row.id }, { status: 201 });
}
