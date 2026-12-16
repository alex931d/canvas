import { clientOf } from "@/lib/lms/connections";
import { lmsRoute } from "@/lib/lms/route";

/** GET: the courses you're a student in on that platform. */
export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/lms/connections/[id]/courses">,
) {
  const { id } = await ctx.params;
  return lmsRoute(async (userId) => {
    const { client } = await clientOf(userId, id);
    return Response.json({ courses: await client.courses() });
  });
}
