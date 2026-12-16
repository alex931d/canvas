import { disconnect } from "@/lib/lms/connections";
import { lmsRoute } from "@/lib/lms/route";

/** DELETE: forget a connection (its token goes too). */
export async function DELETE(
  _req: Request,
  ctx: RouteContext<"/api/lms/connections/[id]">,
) {
  const { id } = await ctx.params;
  return lmsRoute(async (userId) =>
    Response.json({
      removed: /^[0-9a-f-]{36}$/.test(id) && (await disconnect(userId, id)),
    }),
  );
}
