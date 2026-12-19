import { generateCodeVerifier, generateState } from "arctic";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { safeNext } from "@/lib/auth/next-path";
import { getCurrentSession } from "@/lib/auth/session";
import { rememberFlow } from "@/lib/cloud/flow";
import { authorizationUrl, isProvider, providerEnabled } from "@/lib/cloud/providers";
import { siteOrigin } from "@/lib/site-url";

/** GET ?back=<path>: off to Google or Microsoft to allow Studiables to save backups there. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/cloud/[provider]/connect">) {
  const { provider } = await ctx.params;
  const back = safeNext(request.nextUrl.searchParams.get("back"));
  if (!isProvider(provider)) redirect(back);
  const { user } = await getCurrentSession();
  if (!user) redirect(`/login?next=${encodeURIComponent(back)}`);
  const sep = back.includes("?") ? "&" : "?";
  if (!providerEnabled(provider)) redirect(`${back}${sep}cloud-error=off`);
  const state = generateState();
  const verifier = generateCodeVerifier();
  const url = authorizationUrl(provider, await siteOrigin(), state, verifier);
  await rememberFlow({ state, verifier, provider, back });
  redirect(url.toString());
}
