import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { drawingSnapshots, users } from "@/db/schema";
import { authorizeDrawing } from "@/lib/collab/route-auth";

/**
 * Version history of a drawing: the copies kept before each stretch of work
 * (see snapshotBefore in src/lib/collab/commit.ts), newest first, without
 * their scenes (GET ./<snapshotId> for one). Anyone who can open the
 * drawing can look back; putting a copy back is an ordinary change, so it
 * needs editing.
 */
export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/drawings/[id]/history">,
) {
  const { id } = await ctx.params;
  const auth = await authorizeDrawing(id, "view");
  if (auth instanceof Response) return auth;
  const rows = await db
    .select({
      id: drawingSnapshots.id,
      version: drawingSnapshots.version,
      count: drawingSnapshots.count,
      createdAt: drawingSnapshots.createdAt,
      by: users.name,
    })
    .from(drawingSnapshots)
    .leftJoin(users, eq(users.id, drawingSnapshots.userId))
    .where(eq(drawingSnapshots.drawingId, id))
    .orderBy(desc(drawingSnapshots.createdAt));
  return Response.json({
    snapshots: rows.map((r) => ({
      id: r.id,
      version: r.version,
      count: r.count,
      at: r.createdAt.toISOString(),
      by: r.by,
    })),
  });
}
