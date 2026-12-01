import { describeElement } from "@/lib/api/items";
import { apiAuth, apiDrawing, apiJson } from "@/lib/api/http";
import { contentBounds } from "@/lib/canvas/geometry";

/**
 * A drawing: its title, link, and everything on it, described plainly
 * (type, position, size and what it says). `?raw=1` adds the elements in the
 * canvas's own format (src/lib/canvas/schema.ts), for exact edits.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/v1/drawings/[id]">) {
  const user = await apiAuth(request);
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const drawing = await apiDrawing(user, id, "view");
  if (drawing instanceof Response) return drawing;
  const visible = drawing.elements.filter((e) => e.type !== "eraser");
  const bounds = contentBounds(visible);
  const raw = new URL(request.url).searchParams.get("raw") === "1";
  return apiJson({
    id: drawing.id,
    title: drawing.title,
    url: drawing.url,
    role: drawing.role,
    version: drawing.version,
    background: drawing.background,
    bounds: bounds && { x: Math.round(bounds.x), y: Math.round(bounds.y), w: Math.round(bounds.w), h: Math.round(bounds.h) },
    count: visible.length,
    elements: visible.map(describeElement),
    ...(raw ? { raw: drawing.elements } : {}),
  });
}
