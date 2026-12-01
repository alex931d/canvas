import { addItemsSchema, ItemError, itemsToElements } from "@/lib/api/items";
import { apiAuth, apiDrawing, apiError, apiJson, applyApiOps, readJson } from "@/lib/api/http";

/**
 * Puts items on a drawing (see src/lib/api/items.ts for what an item can
 * be and how they're laid out). They're saved like any other change, so
 * anyone with the drawing open sees them appear.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/v1/drawings/[id]/items">) {
  const user = await apiAuth(request);
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const body = await readJson(request, addItemsSchema);
  if (body instanceof Response) return body;
  const drawing = await apiDrawing(user, id, "edit");
  if (drawing instanceof Response) return drawing;

  let built: Awaited<ReturnType<typeof itemsToElements>>;
  try {
    built = await itemsToElements(drawing.elements, body);
  } catch (err) {
    if (err instanceof ItemError) return apiError(422, err.message, { index: err.index });
    throw err;
  }
  const version = await applyApiOps(
    user,
    id,
    built.elements.map((el) => ({ t: "add" as const, el })),
  );
  if (version instanceof Response) return version;
  return apiJson({ added: built.placed, group: built.group, version, url: drawing.url }, 201);
}
