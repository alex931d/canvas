import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { saveConnection } from "@/lib/cloud/connections";
import { takeFlow } from "@/lib/cloud/flow";
import { CloudError, exchangeCode, isProvider } from "@/lib/cloud/providers";
import { siteOrigin } from "@/lib/site-url";

/**
 * GET: back from Google or Microsoft. Checks the state, trades the code for
 * tokens, keeps them (encrypted) and returns to the page it started from
 * with ?cloud=<provider>, or ?cloud-error=<why>.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/cloud/[provider]/callback">) {
  const { provider } = await ctx.params;
  const params = request.nextUrl.searchParams;
  const flow = await takeFlow();
  const back = flow?.back ?? "/settings";
  const to = (q: string) => `${back}${back.includes("?") ? "&" : "?"}${q}`;
  if (!isProvider(provider) || !flow || flow.provider !== provider || params.get("state") !== flow.state)
    redirect(to("cloud-error=expired"));
  if (params.get("error")) redirect(to("cloud-error=denied"));
  const code = params.get("code");
  if (!code) redirect(to("cloud-error=denied"));
  const { user } = await getCurrentSession();
  if (!user) redirect(`/login?next=${encodeURIComponent(back)}`);
  let failed: string | null = null;
  try {
    const tokens = await exchangeCode(provider, await siteOrigin(), code, flow.verifier);
    await saveConnection(user.id, provider, tokens);
  } catch (err) {
    failed = err instanceof CloudError ? "no-refresh" : "failed";
    if (!(err instanceof CloudError)) console.error("[cloud] connect", err);
  }
  redirect(to(failed ? `cloud-error=${failed}` : `cloud=${provider}`));
}
