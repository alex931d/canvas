import { apiAuth, apiJson } from "@/lib/api/http";
import { TEMPLATES } from "@/lib/canvas/templates";

/** GET: the ready-made boards a new drawing can start from (POST /api/v1/drawings with `template`). */
export async function GET(request: Request) {
  const user = await apiAuth(request);
  if (user instanceof Response) return user;
  return apiJson({ templates: TEMPLATES.map((t) => ({ id: t.id, title: t.title, blurb: t.blurb })) });
}
