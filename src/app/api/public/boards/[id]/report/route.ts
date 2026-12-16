import { z } from "zod";
import { clientIp } from "@/lib/auth/account";
import { limiters } from "@/lib/auth/rate-limit";
import { getCurrentSession } from "@/lib/auth/session";
import {
  publicBoard,
  REPORT_REASONS,
  reportBoard,
} from "@/lib/boards/published";

/** POST { reason, details }: report a public board. Anyone may; each person counts once. */
const body = z.object({
  reason: z.enum(REPORT_REASONS),
  details: z.string().trim().max(1000).default(""),
});

export async function POST(
  request: Request,
  ctx: RouteContext<"/api/public/boards/[id]/report">,
) {
  const ip = await clientIp();
  const limit = await limiters.reportsByIp.consume(ip);
  if (!limit.ok)
    return Response.json(
      {
        error: `Too many reports in a row. Try again in ${limit.retryAfter} seconds.`,
      },
      { status: 429 },
    );
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json({ error: "Choose a reason." }, { status: 400 });
  const board = await publicBoard((await ctx.params).id);
  if (!board) return Response.json({ error: "Not found" }, { status: 404 });
  const { user } = await getCurrentSession();
  if (user?.id === board.userId)
    return Response.json(
      { error: "That's your own board: unpublish it instead." },
      { status: 400 },
    );
  await reportBoard(
    board.id,
    user ? `user:${user.id}` : `ip:${ip}`,
    parsed.data.reason,
    parsed.data.details,
  );
  return Response.json({ ok: true });
}
