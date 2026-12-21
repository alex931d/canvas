import "server-only";

import { forAudience } from "@/lib/canvas/layers";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { z } from "zod";
import { db } from "@/db";
import { drawings } from "@/db/schema";
import { limiters } from "@/lib/auth/rate-limit";
import { normalizeDrawing, type CanvasElement } from "@/lib/canvas/schema";
import { canEdit, getRole, type Role } from "@/lib/collab/access";
import { CommitError, commitBatches } from "@/lib/collab/commit";
import type { DocOp } from "@/lib/collab/ops";
import { siteOrigin } from "@/lib/site-url";
import { apiUserFrom, type ApiUser } from "./tokens";

/**
 * Shared by the REST API's routes (src/app/api/v1): token checks, rate
 * limits, reading JSON, finding a drawing the token's owner may use, and
 * saving changes the same way the editor does, so they show up live.
 */

export const MAX_BODY_BYTES = 2 * 1024 * 1024;

export function apiJson(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}
export const apiError = (status: number, error: string, extra: Record<string, unknown> = {}) => apiJson({ error, ...extra }, status);

/** The token's owner, within the rate limit, or the response to send instead. */
export async function apiAuth(request: Request): Promise<ApiUser | Response> {
  const user = await apiUserFrom(request);
  if (user instanceof Response) return user;
  const limit = await limiters.apiByUser.consume(user.id);
  if (!limit.ok) {
    return apiJson({ error: "Too many requests. Wait a moment and try again." }, 429, { "Retry-After": String(limit.retryAfter) });
  }
  return user;
}

/** The request's JSON, checked against the schema, or a 400/413/422 explaining what's wrong. */
export async function readJson<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T> | Response> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return apiError(413, "That request is too large (2 MB at most).");
  let raw: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return apiError(413, "That request is too large (2 MB at most).");
    raw = JSON.parse(text);
  } catch {
    return apiError(400, "Send JSON, with Content-Type: application/json.");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".") || "body"}: ${i.message}`);
    return apiError(422, `That request doesn't fit: ${issues.join("; ")}`, { issues });
  }
  return parsed.data;
}

export type ApiDrawing = { id: string; title: string; version: number; role: Role; background: string; elements: CanvasElement[]; url: string };

/**
 * A drawing the token's owner can see (or edit, if asked), with its current
 * elements. Drawings they can't see are "not found", as in the editor.
 */
export async function apiDrawing(user: ApiUser, id: string, need: "view" | "edit"): Promise<ApiDrawing | Response> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return apiError(404, "Drawing not found.");
  const role = await getRole(id, user.id);
  if (!role) return apiError(404, "Drawing not found.");
  if (need === "edit" && !canEdit(role)) return apiError(403, "You can view this drawing but not change it.");
  const [row] = await db
    .select({ title: drawings.title, data: drawings.data, version: drawings.version, answersHidden: drawings.answersHidden })
    .from(drawings)
    .where(eq(drawings.id, id));
  if (!row) return apiError(404, "Drawing not found.");
  const data = normalizeDrawing(row.data);
  // Viewers don't get teacher notes, or answers kept from them.
  const elements = forAudience(data.elements, { canEdit: canEdit(role), answersHidden: row.answersHidden });
  return { id, title: row.title, version: row.version, role, background: data.background, elements, url: await drawingUrl(id) };
}

export async function drawingUrl(id: string) {
  return `${await siteOrigin()}/drawings/${id}`;
}

/** Saves ops as one change, through the editor's own path; returns the new version, or the error response. */
export async function applyApiOps(user: ApiUser, drawingId: string, ops: DocOp[]): Promise<number | Response> {
  try {
    const result = await commitBatches({
      drawingId,
      userId: user.id,
      // Each token is its own "tab": open editors show its changes like anyone else's.
      clientId: `api_${user.tokenId}`,
      batches: [{ id: randomUUID(), ops }],
    });
    return result.version;
  } catch (err) {
    if (err instanceof CommitError) return apiError(err.status, err.message);
    console.error("[api] save failed", err);
    return apiError(500, "Couldn't save the change. Try again.");
  }
}
