import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { drawingComments } from "@/db/schema";
import { limiters } from "@/lib/auth/rate-limit";
import { canEdit } from "@/lib/collab/access";
import { notify } from "@/lib/collab/notify";
import { authorizeDrawing } from "@/lib/collab/route-auth";
import { COMMENT_MAX } from "@/lib/comments/shared";

/**
 * One pinned comment.
 *
 *   PATCH  { resolved }   resolve or reopen a pin's thread: its writer, or
 *                         anyone who can edit the drawing
 *          { body }       change your own words
 *          { x, y }       move a pin: its writer, or an editor
 *   DELETE                your own comment, or any if you can edit the
 *                         drawing; deleting a pin deletes its replies
 */

const coord = z.number().finite().min(-1e7).max(1e7);
const patchSchema = z.union([
  z.object({ resolved: z.boolean() }),
  z.object({
    body: z
      .string()
      .trim()
      .min(1, "Write something first.")
      .max(COMMENT_MAX, `Keep it under ${COMMENT_MAX} characters.`),
  }),
  z.object({ x: coord, y: coord }),
]);

async function load(drawingId: string, commentId: string) {
  if (!z.uuid().safeParse(commentId).success) return null;
  const [row] = await db
    .select()
    .from(drawingComments)
    .where(
      and(
        eq(drawingComments.id, commentId),
        eq(drawingComments.drawingId, drawingId),
      ),
    );
  return row ?? null;
}

const gone = () =>
  Response.json({ error: "That comment was deleted." }, { status: 404 });
const notYours = () =>
  Response.json(
    { error: "Only its writer or an editor can do that." },
    { status: 403 },
  );

export async function PATCH(
  request: Request,
  ctx: RouteContext<"/api/drawings/[id]/comments/[commentId]">,
) {
  const { id, commentId } = await ctx.params;
  const auth = await authorizeDrawing(id, "view");
  if (auth instanceof Response) return auth;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid change." },
      { status: 400 },
    );
  if (!(await limiters.commentsByUser.consume(auth.user.id)).ok) {
    return Response.json(
      { error: "You're commenting very fast. Wait a moment." },
      { status: 429 },
    );
  }
  const row = await load(id, commentId);
  if (!row) return gone();
  const mine = row.userId === auth.user.id;
  const data = parsed.data;
  let set: Partial<typeof drawingComments.$inferInsert>;
  if ("resolved" in data) {
    if (row.parentId)
      return Response.json(
        { error: "Resolve the thread, not a reply." },
        { status: 400 },
      );
    if (!mine && !canEdit(auth.role)) return notYours();
    set = data.resolved
      ? { resolvedAt: new Date(), resolvedBy: auth.user.id }
      : { resolvedAt: null, resolvedBy: null };
  } else if ("body" in data) {
    if (!mine)
      return Response.json(
        { error: "You can only change your own comments." },
        { status: 403 },
      );
    set = { body: data.body, editedAt: new Date() };
  } else {
    if (row.parentId)
      return Response.json(
        { error: "Only a pin has a place." },
        { status: 400 },
      );
    if (!mine && !canEdit(auth.role)) return notYours();
    set = { x: data.x, y: data.y };
  }
  await db
    .update(drawingComments)
    .set(set)
    .where(eq(drawingComments.id, commentId));
  await notify({ t: "comments", d: id });
  return Response.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  ctx: RouteContext<"/api/drawings/[id]/comments/[commentId]">,
) {
  const { id, commentId } = await ctx.params;
  const auth = await authorizeDrawing(id, "view");
  if (auth instanceof Response) return auth;
  const row = await load(id, commentId);
  if (!row) return gone();
  if (row.userId !== auth.user.id && !canEdit(auth.role)) return notYours();
  await db.delete(drawingComments).where(eq(drawingComments.id, commentId));
  await notify({ t: "comments", d: id });
  return Response.json({ ok: true });
}
