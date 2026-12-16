import { limiters } from "@/lib/auth/rate-limit";
import { getCurrentSession } from "@/lib/auth/session";
import { getMembership } from "@/lib/billing/membership";
import { copyBoard, publicBoard } from "@/lib/boards/published";

/*
 * Copy a public board into your own:
 *   GET   the snapshot (for a copy kept in the browser, on the free plan)
 *   POST  a copy in your account (members), pictures included
 */

export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/public/boards/[id]/copy">,
) {
  const board = await publicBoard((await ctx.params).id);
  if (!board) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({
    title: board.title,
    data: {
      version: 2,
      background: board.snapshot.background,
      elements: board.snapshot.elements,
    },
  });
}

export async function POST(
  _req: Request,
  ctx: RouteContext<"/api/public/boards/[id]/copy">,
) {
  const { user } = await getCurrentSession();
  if (!user)
    return Response.json({ error: "Sign in to copy it." }, { status: 401 });
  if (!(await getMembership(user.id)).isMember)
    return Response.json(
      { error: "Copies go in this browser on the free plan." },
      { status: 402 },
    );
  const limit = await limiters.copiesByUser.consume(user.id);
  if (!limit.ok)
    return Response.json(
      {
        error: `Too many copies in a row. Try again in ${limit.retryAfter} seconds.`,
      },
      { status: 429 },
    );
  const board = await publicBoard((await ctx.params).id);
  if (!board) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ id: await copyBoard(user.id, board) });
}
