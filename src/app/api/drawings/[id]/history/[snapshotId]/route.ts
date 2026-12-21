import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { drawingSnapshots, drawings } from "@/db/schema";
import { normalizeDrawing } from "@/lib/canvas/schema";
import { authorizeDrawing } from "@/lib/collab/route-auth";
import { canEdit } from "@/lib/collab/access";
import { forAudience } from "@/lib/canvas/layers";

/** One kept copy of a drawing, with its scene. */
export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/drawings/[id]/history/[snapshotId]">,
) {
  const { id, snapshotId } = await ctx.params;
  const auth = await authorizeDrawing(id, "view");
  if (auth instanceof Response) return auth;
  if (!z.uuid().safeParse(snapshotId).success)
    return Response.json({ error: "That version is gone." }, { status: 404 });
  const [row] = await db
    .select({
      data: drawingSnapshots.data,
      version: drawingSnapshots.version,
      at: drawingSnapshots.createdAt,
    })
    .from(drawingSnapshots)
    .where(
      and(
        eq(drawingSnapshots.id, snapshotId),
        eq(drawingSnapshots.drawingId, id),
      ),
    );
  if (!row)
    return Response.json({ error: "That version is gone." }, { status: 404 });
  const data = normalizeDrawing(row.data);
  // Viewers see old versions without the layers kept from them (src/lib/canvas/layers.ts).
  if (!canEdit(auth.role)) {
    const [d] = await db.select({ h: drawings.answersHidden }).from(drawings).where(eq(drawings.id, id));
    data.elements = forAudience(data.elements, { canEdit: false, answersHidden: d?.h ?? false });
  }
  return Response.json(
    {
      snapshot: {
        id: snapshotId,
        version: row.version,
        at: row.at.toISOString(),
        data,
      },
    },
    { headers: { "Cache-Control": "private, max-age=3600" } },
  );
}
