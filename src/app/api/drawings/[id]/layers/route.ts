import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { drawings } from "@/db/schema";
import { authorizeDrawing } from "@/lib/collab/route-auth";
import { notify } from "@/lib/collab/notify";

/**
 * PATCH { answersHidden }: keep the answers layer from viewers (or give it
 * back). The owner's choice. Viewers on the board now reload it, so they
 * lose (or get) the answers at once (src/lib/collab/hub.ts).
 */
const bodySchema = z.object({ answersHidden: z.boolean() });

export async function PATCH(request: Request, ctx: RouteContext<"/api/drawings/[id]/layers">) {
  const { id } = await ctx.params;
  const auth = await authorizeDrawing(id, "edit");
  if (auth instanceof Response) return auth;
  if (auth.role !== "owner") return Response.json({ error: "Only the board's owner can hide its answers." }, { status: 403 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Say whether to hide the answers." }, { status: 400 });
  await db.update(drawings).set({ answersHidden: parsed.data.answersHidden }).where(eq(drawings.id, id));
  await notify({ t: "layers", d: id, answersHidden: parsed.data.answersHidden }).catch(() => {});
  return Response.json({ answersHidden: parsed.data.answersHidden });
}
