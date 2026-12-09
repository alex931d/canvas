import { and, desc, eq, lt } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { drawingMessages, users } from "@/db/schema";
import { limiters } from "@/lib/auth/rate-limit";
import { notify } from "@/lib/collab/notify";
import { authorizeDrawing } from "@/lib/collab/route-auth";
import { MESSAGE_MAX, toMessage } from "@/lib/collab/chat";

/**
 * The chat beside a drawing, for everyone who can open it (view-only
 * people too: talking about a drawing doesn't change it).
 *
 *   GET   ?before=<ISO time>   the 50 messages before then (newest last)
 *   POST  { body, at? }        post one; everyone on the drawing gets it live
 *
 * New messages reach open drawings through the live stream (`message`
 * events on /events).
 */

const PAGE = 50;

const postSchema = z.object({
  body: z.string().trim().min(1, "Write something first.").max(MESSAGE_MAX, `Keep it under ${MESSAGE_MAX} characters.`),
  at: z
    .object({ x: z.number().finite().min(-1e7).max(1e7), y: z.number().finite().min(-1e7).max(1e7), z: z.number().finite().min(0.01).max(100) })
    .nullable()
    .optional(),
});

const columns = {
  id: drawingMessages.id,
  userId: drawingMessages.userId,
  name: users.name,
  avatar: users.avatarUpdatedAt,
  body: drawingMessages.body,
  at: drawingMessages.at,
  createdAt: drawingMessages.createdAt,
};

export async function GET(request: Request, ctx: RouteContext<"/api/drawings/[id]/messages">) {
  const { id } = await ctx.params;
  const auth = await authorizeDrawing(id, "view");
  if (auth instanceof Response) return auth;
  const before = new URL(request.url).searchParams.get("before");
  const beforeDate = before ? new Date(before) : null;
  if (beforeDate && Number.isNaN(beforeDate.getTime())) return Response.json({ error: "Invalid time." }, { status: 400 });
  const rows = await db
    .select(columns)
    .from(drawingMessages)
    .leftJoin(users, eq(users.id, drawingMessages.userId))
    .where(beforeDate ? and(eq(drawingMessages.drawingId, id), lt(drawingMessages.createdAt, beforeDate)) : eq(drawingMessages.drawingId, id))
    .orderBy(desc(drawingMessages.createdAt))
    .limit(PAGE + 1);
  const more = rows.length > PAGE;
  return Response.json({ messages: rows.slice(0, PAGE).reverse().map(toMessage), more });
}

export async function POST(request: Request, ctx: RouteContext<"/api/drawings/[id]/messages">) {
  const { id } = await ctx.params;
  const auth = await authorizeDrawing(id, "view");
  if (auth instanceof Response) return auth;
  const { user } = auth;
  const parsed = postSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid message." }, { status: 400 });
  if (!(await limiters.messagesByUser.consume(user.id)).ok) {
    return Response.json({ error: "You're sending messages very fast. Wait a moment." }, { status: 429 });
  }
  const [row] = await db
    .insert(drawingMessages)
    .values({ drawingId: id, userId: user.id, body: parsed.data.body, at: parsed.data.at ?? null })
    .returning({ id: drawingMessages.id, createdAt: drawingMessages.createdAt });
  const [me] = await db.select({ avatar: users.avatarUpdatedAt }).from(users).where(eq(users.id, user.id));
  const message = toMessage({ id: row.id, userId: user.id, name: user.name, avatar: me?.avatar ?? null, body: parsed.data.body, at: parsed.data.at ?? null, createdAt: row.createdAt });
  await notify({ t: "message", d: id, m: message });
  return Response.json({ message }, { status: 201 });
}
