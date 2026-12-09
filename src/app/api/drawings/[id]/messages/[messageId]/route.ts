import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { drawingMessages } from "@/db/schema";
import { notify } from "@/lib/collab/notify";
import { authorizeDrawing } from "@/lib/collab/route-auth";

/** DELETE: take back a chat message: your own, or any on a drawing you own. */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/drawings/[id]/messages/[messageId]">) {
  const { id, messageId } = await ctx.params;
  const auth = await authorizeDrawing(id, "view");
  if (auth instanceof Response) return auth;
  if (!z.uuid().safeParse(messageId).success) return Response.json({ error: "Message not found." }, { status: 404 });
  const [msg] = await db
    .select({ userId: drawingMessages.userId })
    .from(drawingMessages)
    .where(and(eq(drawingMessages.id, messageId), eq(drawingMessages.drawingId, id)));
  if (!msg) return Response.json({ error: "Message not found." }, { status: 404 });
  if (msg.userId !== auth.user.id && auth.role !== "owner") return Response.json({ error: "Only who wrote it, or the drawing's owner, can delete it." }, { status: 403 });
  await db.delete(drawingMessages).where(eq(drawingMessages.id, messageId));
  await notify({ t: "unmessage", d: id, id: messageId });
  return new Response(null, { status: 204 });
}
