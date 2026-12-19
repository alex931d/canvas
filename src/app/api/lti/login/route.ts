import { errorPage } from "@/lib/lti/page";
import { LtiError, startLogin, type LoginRequest } from "@/lib/lti/launch";
import { siteOrigin } from "@/lib/site-url";

/**
 * LTI 1.3 step 1, the OIDC login a platform starts (GET or a form POST):
 * off to the platform's authorisation endpoint with a fresh state and nonce.
 */
async function login(params: URLSearchParams) {
  const req = Object.fromEntries(params) as unknown as LoginRequest;
  try {
    const url = await startLogin(req, `${await siteOrigin()}/api/lti/launch`);
    return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof LtiError) return errorPage(err.message);
    console.error("[lti] login", err);
    return errorPage("Something went wrong starting Studiables. Try again.", 500);
  }
}

export async function GET(request: Request) {
  return login(new URL(request.url).searchParams);
}

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const params = new URLSearchParams();
  for (const [k, v] of form?.entries() ?? []) if (typeof v === "string") params.set(k, v);
  return login(params);
}
