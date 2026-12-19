import { getCurrentSession } from "@/lib/auth/session";
import { connectionsOf } from "@/lib/cloud/connections";
import { PROVIDERS, PROVIDER_NAMES, providerEnabled } from "@/lib/cloud/providers";

/** GET: the cloud storage services, whether each is set up here, and which you've connected (as whom). */
export async function GET() {
  const { user } = await getCurrentSession();
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  const mine = await connectionsOf(user.id);
  return Response.json({
    providers: PROVIDERS.map((id) => ({
      id,
      name: PROVIDER_NAMES[id],
      enabled: providerEnabled(id),
      account: mine.find((c) => c.provider === id)?.accountName ?? null,
      connected: mine.some((c) => c.provider === id),
    })),
  });
}
