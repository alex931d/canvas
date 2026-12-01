import { z } from "zod";
import { describeElement, ItemError, patchElements, patchSchema } from "@/lib/api/items";
import { apiAuth, apiDrawing, apiError, apiJson, applyApiOps, readJson } from "@/lib/api/http";

/**
 * PATCH: change elements that are there (move them, or set their fields).
 * DELETE: remove elements by id. Both are saved like any other change.
 */

export async function PATCH(request: Request, ctx: RouteContext<"/api/v1/drawings/[id]/elements">) {
  const user = await apiAuth(request);
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const body = await readJson(request, patchSchema);
  if (body instanceof Response) return body;
  const drawing = await apiDrawing(user, id, "edit");
  if (drawing instanceof Response) return drawing;

  let result: Awaited<ReturnType<typeof patchElements>>;
  try {
    result = await patchElements(drawing.elements, body.changes);
  } catch (err) {
    if (err instanceof ItemError) return apiError(422, err.message, { index: err.index });
    throw err;
  }
  if (result.elements.length === 0) return apiError(404, "None of those elements are on this drawing.", { missing: result.missing });
  const version = await applyApiOps(
    user,
    id,
    result.elements.map((el) => ({ t: "set" as const, el })),
  );
  if (version instanceof Response) return version;
  return apiJson({ updated: result.elements.map(describeElement), missing: result.missing, version });
}

const deleteSchema = z.object({ ids: z.array(z.string().min(1).max(64)).min(1).max(5000) });

export async function DELETE(request: Request, ctx: RouteContext<"/api/v1/drawings/[id]/elements">) {
  const user = await apiAuth(request);
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const body = await readJson(request, deleteSchema);
  if (body instanceof Response) return body;
  const drawing = await apiDrawing(user, id, "edit");
  if (drawing instanceof Response) return drawing;

  const present = new Set(drawing.elements.map((e) => e.id));
  const ids = [...new Set(body.ids)];
  const deleted = ids.filter((x) => present.has(x));
  const missing = ids.filter((x) => !present.has(x));
  if (deleted.length === 0) return apiError(404, "None of those elements are on this drawing.", { missing });
  const version = await applyApiOps(
    user,
    id,
    deleted.map((x) => ({ t: "del" as const, id: x })),
  );
  if (version instanceof Response) return version;
  return apiJson({ deleted, missing, version });
}
