import { getCurrentSession } from "@/lib/auth/session";
import { disconnect } from "@/lib/cloud/connections";
import { isProvider } from "@/lib/cloud/providers";

/** DELETE: forget a connection (its tokens and backup records; the files stay where they are). */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/cloud/[provider]">) {
  const { provider } = await ctx.params;
  if (!isProvider(provider)) return Response.json({ error: "Unknown service." }, { status: 404 });
  const { user } = await getCurrentSession();
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  await disconnect(user.id, provider);
  return Response.json({ ok: true });
}
