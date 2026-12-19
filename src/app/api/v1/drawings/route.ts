import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { drawingMembers, drawings, users } from "@/db/schema";
import { apiAuth, apiError, apiJson, drawingUrl, readJson } from "@/lib/api/http";
import { emptyDrawing, normalizeDrawing, titleSchema } from "@/lib/canvas/schema";
import { templateById } from "@/lib/canvas/templates";
import { siteOrigin } from "@/lib/site-url";

/**
 * GET: the drawings in the token owner's account and the ones shared with
 * them, most recently changed first. POST: a new drawing in their account,
 * blank or from a template (GET /api/v1/templates lists them).
 */

export async function GET(request: Request) {
  const user = await apiAuth(request);
  if (user instanceof Response) return user;
  const [own, shared] = await Promise.all([
    db
      .select({ id: drawings.id, title: drawings.title, updatedAt: drawings.updatedAt })
      .from(drawings)
      .where(eq(drawings.userId, user.id))
      .orderBy(desc(drawings.updatedAt))
      .limit(200),
    db
      .select({ id: drawings.id, title: drawings.title, updatedAt: drawings.updatedAt, role: drawingMembers.role, owner: users.name })
      .from(drawingMembers)
      .innerJoin(drawings, eq(drawings.id, drawingMembers.drawingId))
      .leftJoin(users, eq(users.id, drawings.userId))
      .where(eq(drawingMembers.userId, user.id))
      .orderBy(desc(drawings.updatedAt))
      .limit(200),
  ]);
  const origin = await siteOrigin();
  return apiJson({
    drawings: [
      ...own.map((d) => ({ id: d.id, title: d.title, updatedAt: d.updatedAt.toISOString(), role: "owner", url: `${origin}/drawings/${d.id}` })),
      ...shared.map((d) => ({
        id: d.id,
        title: d.title,
        updatedAt: d.updatedAt.toISOString(),
        role: d.role,
        sharedBy: d.owner,
        url: `${origin}/drawings/${d.id}`,
      })),
    ],
  });
}

const createSchema = z.object({ title: titleSchema.optional(), template: z.string().max(40).optional() });

export async function POST(request: Request) {
  const user = await apiAuth(request);
  if (user instanceof Response) return user;
  const body = await readJson(request, createSchema);
  if (body instanceof Response) return body;
  const template = body.template ? templateById(body.template) : null;
  if (body.template && !template) return apiError(400, "There's no template with that id. GET /api/v1/templates lists them.");
  const title = body.title ?? (template && template.id !== "blank" ? template.title : "Untitled");
  const data = template ? normalizeDrawing(template.build()) : emptyDrawing();
  const [row] = await db.insert(drawings).values({ title, data, userId: user.id }).returning({ id: drawings.id });
  return apiJson({ id: row.id, title, url: await drawingUrl(row.id) }, 201);
}
