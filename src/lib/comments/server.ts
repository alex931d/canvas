import "server-only";

import { alias } from "drizzle-orm/pg-core";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { drawingComments, users } from "@/db/schema";
import { avatarUrl } from "@/lib/profile/avatar";
import type { PinComment } from "./shared";

const resolver = alias(users, "resolver");

/** Every comment on a drawing, oldest first. */
export async function commentsOf(drawingId: string): Promise<PinComment[]> {
  const rows = await db
    .select({
      c: drawingComments,
      name: users.name,
      avatar: users.avatarUpdatedAt,
      resolverName: resolver.name,
    })
    .from(drawingComments)
    .leftJoin(users, eq(users.id, drawingComments.userId))
    .leftJoin(resolver, eq(resolver.id, drawingComments.resolvedBy))
    .where(eq(drawingComments.drawingId, drawingId))
    .orderBy(asc(drawingComments.createdAt));
  return rows.map(({ c, name, avatar, resolverName }) => ({
    id: c.id,
    parentId: c.parentId,
    u: c.userId,
    n: name ?? "Someone",
    a: c.userId ? avatarUrl(c.userId, avatar) : null,
    body: c.body,
    x: c.x,
    y: c.y,
    resolvedAt: c.resolvedAt?.toISOString() ?? null,
    resolvedBy: c.resolvedAt ? (resolverName ?? "Someone") : null,
    ts: c.createdAt.toISOString(),
    edited: c.editedAt != null,
  }));
}
