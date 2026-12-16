import { z } from "zod";
import { getCurrentSession } from "@/lib/auth/session";
import { updateCertificate } from "@/lib/learn/certificates";

/** PATCH { shared?, name? }: the owner shares a certificate (or stops), or changes the name on it. */
const body = z.object({
  shared: z.boolean().optional(),
  name: z.string().trim().min(1).max(80).optional(),
});

export async function PATCH(
  request: Request,
  ctx: RouteContext<"/api/learn/certificates/[id]">,
) {
  const { user } = await getCurrentSession();
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json(
      { error: "The name needs 1 to 80 characters." },
      { status: 400 },
    );
  const row = await updateCertificate(
    user.id,
    (await ctx.params).id,
    parsed.data,
  );
  if (!row)
    return Response.json(
      { error: "There's no such certificate of yours." },
      { status: 404 },
    );
  return Response.json({ shared: row.shared, name: row.name });
}
