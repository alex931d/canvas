import { toolJwks } from "@/lib/lti/keys";

/** GET: this tool's public keys (JWKS), for platforms to check what Studiables signs. */
export async function GET() {
  return Response.json(await toolJwks(), { headers: { "Cache-Control": "public, max-age=3600" } });
}
