import "server-only";

import { cookies } from "next/headers";
import { secureCookies } from "@/lib/auth/constants";
import type { CloudProvider } from "./providers";

/**
 * What connecting cloud storage remembers for the way back, in one
 * short-lived cookie only the /api/cloud routes see: the state (checked
 * against what comes back), the PKCE verifier, the provider and the page to
 * return to.
 */
export type CloudFlow = { state: string; verifier: string; provider: CloudProvider; back: string };

const COOKIE = "cloud_oauth";
const PATH = "/api/cloud";

export async function rememberFlow(flow: CloudFlow) {
  (await cookies()).set(COOKIE, Buffer.from(JSON.stringify(flow)).toString("base64url"), {
    httpOnly: true,
    secure: secureCookies(),
    sameSite: "lax",
    path: PATH,
    maxAge: 10 * 60,
  });
}

export async function takeFlow(): Promise<CloudFlow | null> {
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  jar.set(COOKIE, "", { httpOnly: true, secure: secureCookies(), sameSite: "lax", path: PATH, maxAge: 0 });
  if (!raw) return null;
  try {
    const flow = JSON.parse(Buffer.from(raw, "base64url").toString()) as CloudFlow;
    return typeof flow.state === "string" && typeof flow.verifier === "string" ? flow : null;
  } catch {
    return null;
  }
}
