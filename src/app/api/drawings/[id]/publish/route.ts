import { z } from "zod";
import { limiters } from "@/lib/auth/rate-limit";
import { getCurrentSession } from "@/lib/auth/session";
import { getMembership } from "@/lib/billing/membership";
import {
  publicationOf,
  publishBoard,
  unpublishBoard,
} from "@/lib/boards/published";

/*
 * A board's public page, for its owner:
 *   GET     whether it's published, and how
 *   POST    publish it, or update what's published (a fresh snapshot)
 *   DELETE  take it down
 */

const idSchema = z.uuid();
const body = z.object({
  kind: z.enum(["board", "mindmap", "frame"]),
  elementId: z.string().min(1).max(64).nullish(),
  title: z.string().trim().min(1, "Give it a title.").max(120),
  description: z.string().trim().max(400).default(""),
  subject: z.string().trim().max(40).default(""),
  listed: z.boolean(),
  showAuthor: z.boolean(),
  // A small picture (data URL), drawn in the browser; at most ~300 KB.
  thumbnail: z
    .string()
    .max(400_000)
    .regex(/^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/)
    .nullable(),
});

const view = (b: Awaited<ReturnType<typeof publicationOf>>) =>
  b && {
    id: b.id,
    kind: b.kind,
    elementId: b.elementId,
    title: b.title,
    description: b.description,
    subject: b.subject,
    listed: b.listed,
    showAuthor: b.showAuthor,
    views: b.views,
    hidden: b.hiddenAt ? (b.hiddenReason ?? "Hidden") : null,
    updatedAt: b.updatedAt.toISOString(),
  };

async function owner(ctx: RouteContext<"/api/drawings/[id]/publish">) {
  const { user } = await getCurrentSession();
  const id = (await ctx.params).id;
  return { user, id: idSchema.safeParse(id).success ? id : null };
}

export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/drawings/[id]/publish">,
) {
  const { user, id } = await owner(ctx);
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (!id) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ published: view(await publicationOf(user.id, id)) });
}

export async function POST(
  request: Request,
  ctx: RouteContext<"/api/drawings/[id]/publish">,
) {
  const { user, id } = await owner(ctx);
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (!id) return Response.json({ error: "Not found" }, { status: 404 });
  if (!(await getMembership(user.id)).isMember)
    return Response.json(
      { error: "Publishing boards is part of the membership." },
      { status: 402 },
    );
  const limit = await limiters.publishByUser.consume(user.id);
  if (!limit.ok)
    return Response.json(
      { error: `Too many in a row. Try again in ${limit.retryAfter} seconds.` },
      { status: 429 },
    );
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Bad request" },
      { status: 400 },
    );
  const result = await publishBoard(user.id, id, parsed.data);
  if (!result.ok)
    return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ published: view(result.board) });
}

export async function DELETE(
  _req: Request,
  ctx: RouteContext<"/api/drawings/[id]/publish">,
) {
  const { user, id } = await owner(ctx);
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (!id) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ removed: await unpublishBoard(user.id, id) });
}
