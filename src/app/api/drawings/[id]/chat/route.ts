import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { AiError } from "@/lib/ai/chat";
import { tutorReply, type TutorTurn } from "@/lib/ai/tutor";
import { limiters } from "@/lib/auth/rate-limit";
import { getCurrentSession } from "@/lib/auth/session";
import { withAiAllowance } from "@/lib/billing/ai-quota";
import { membershipRequiredResponse } from "@/lib/billing/membership";
import { getRole } from "@/lib/collab/access";
import { db } from "@/db";
import { aiChatMessages } from "@/db/schema";

/**
 * The AI chat beside a drawing. Each person has their own conversation per
 * drawing, kept here so it's there next time.
 *
 *   GET     the conversation, oldest first
 *   POST    { message, image? } -> { question, answer }: asks the AI. Members
 *           only; one AI use from the monthly allowance; rate limited.
 *   DELETE  clears the conversation
 *
 * Anyone who can see the drawing can chat about it (viewers too).
 */

/** How many earlier messages the AI is given, besides the new question. */
const CONTEXT_MESSAGES = 12;
/** How many messages a conversation keeps; older ones are dropped. */
const KEEP_MESSAGES = 200;

const IMAGE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

const postSchema = z.object({
  message: z.string().trim().min(1, "Type a question.").max(4000, "That question is too long (4,000 characters at most)."),
  image: z.string().max(3_000_000, "That picture is too large. Loop around less.").regex(IMAGE, "Expected an image data URL").nullish(),
});

type Message = { id: string; role: "user" | "assistant"; content: string; image: string | null; createdAt: string };

const toMessage = (row: typeof aiChatMessages.$inferSelect): Message => ({
  id: row.id,
  role: row.role === "assistant" ? "assistant" : "user",
  content: row.content,
  image: row.image,
  createdAt: row.createdAt.toISOString(),
});

async function access(drawingId: string) {
  const { user } = await getCurrentSession();
  if (!user) return { error: Response.json({ error: "Sign in to use the AI chat." }, { status: 401 }) };
  if (!z.string().uuid().safeParse(drawingId).success || !(await getRole(drawingId, user.id))) {
    return { error: Response.json({ error: "Drawing not found." }, { status: 404 }) };
  }
  return { user };
}

export async function GET(_request: Request, ctx: RouteContext<"/api/drawings/[id]/chat">) {
  const { id } = await ctx.params;
  const a = await access(id);
  if (a.error) return a.error;
  const rows = await db
    .select()
    .from(aiChatMessages)
    .where(and(eq(aiChatMessages.drawingId, id), eq(aiChatMessages.userId, a.user.id)))
    .orderBy(asc(aiChatMessages.createdAt))
    .limit(KEEP_MESSAGES);
  return Response.json({ messages: rows.map(toMessage) });
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/drawings/[id]/chat">) {
  const { id } = await ctx.params;
  const a = await access(id);
  if (a.error) return a.error;
  await db.delete(aiChatMessages).where(and(eq(aiChatMessages.drawingId, id), eq(aiChatMessages.userId, a.user.id)));
  return Response.json({ ok: true });
}

export async function POST(request: Request, ctx: RouteContext<"/api/drawings/[id]/chat">) {
  const { id } = await ctx.params;
  const a = await access(id);
  if (a.error) return a.error;
  const user = a.user;
  const notMember = await membershipRequiredResponse(user.id, "AI chats");
  if (notMember) return notMember;

  const limit = await limiters.aiChatByUser.consume(user.id);
  if (!limit.ok) {
    return Response.json(
      { error: `You've asked a lot just now. Try again in ${limit.retryAfter} seconds.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  const parsed = postSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid body" }, { status: 400 });
  }
  const { message, image = null } = parsed.data;

  // The latest messages, oldest first. Earlier pictures aren't sent again.
  const recent = await db
    .select()
    .from(aiChatMessages)
    .where(and(eq(aiChatMessages.drawingId, id), eq(aiChatMessages.userId, user.id)))
    .orderBy(desc(aiChatMessages.createdAt))
    .limit(CONTEXT_MESSAGES);
  const history: TutorTurn[] = recent.reverse().map((row) => ({
    role: row.role === "assistant" ? "assistant" : "user",
    content: row.image ? `[I showed you a picture of part of my canvas.]\n${row.content}` : row.content,
  }));

  return withAiAllowance(user.id, async () => {
    let answer: string;
    try {
      answer = await tutorReply({ history, question: message, image });
    } catch (err) {
      if (err instanceof AiError) return Response.json({ error: err.message }, { status: err.status });
      console.error("[ai-chat]", err);
      return Response.json({ error: "The AI chat failed unexpectedly. Try again." }, { status: 500 });
    }
    const now = Date.now();
    const [q, ans] = await db
      .insert(aiChatMessages)
      .values([
        { drawingId: id, userId: user.id, role: "user", content: message, image, createdAt: new Date(now) },
        { drawingId: id, userId: user.id, role: "assistant", content: answer, createdAt: new Date(now + 1) },
      ])
      .returning();
    return Response.json({ question: toMessage(q), answer: toMessage(ans) });
  });
}
