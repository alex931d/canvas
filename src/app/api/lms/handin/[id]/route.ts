import { deleteHandinFile } from "@/lib/lms/connections";
import { lmsRoute } from "@/lib/lms/route";

/** DELETE: stop sharing a handed-in PDF (its link stops working). */
export async function DELETE(
  _req: Request,
  ctx: RouteContext<"/api/lms/handin/[id]">,
) {
  const { id } = await ctx.params;
  return lmsRoute(async (userId) =>
    Response.json({ removed: await deleteHandinFile(userId, id) }),
  );
}
