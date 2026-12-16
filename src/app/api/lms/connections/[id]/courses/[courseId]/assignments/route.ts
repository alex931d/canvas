import { clientOf } from "@/lib/lms/connections";
import { lmsRoute } from "@/lib/lms/route";

/** GET: a course's assignments, with whether each takes a file and whether you've handed it in. */
export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/lms/connections/[id]/courses/[courseId]/assignments">,
) {
  const { id, courseId } = await ctx.params;
  return lmsRoute(async (userId) => {
    if (!/^[\w-]{1,40}$/.test(courseId))
      return Response.json({ error: "Not found" }, { status: 404 });
    const { client } = await clientOf(userId, id);
    return Response.json({ assignments: await client.assignments(courseId) });
  });
}
