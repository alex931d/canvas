import { getCurrentSession } from "@/lib/auth/session";
import { submissionsOf } from "@/lib/lms/connections";

/** GET: what you've handed in from this board. */
export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/drawings/[id]/handins">,
) {
  const { user } = await getCurrentSession();
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return Response.json({ handins: [] });
  return Response.json({ handins: await submissionsOf(user.id, id) });
}
