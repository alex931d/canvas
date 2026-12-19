import "server-only";

import { createPublicKey, type JsonWebKey, type KeyObject } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { ltiPlatforms, type LtiPlatform } from "@/db/schema";
import { lmsFetch, schoolAddress } from "@/lib/lms/address";

/*
 * Learning platforms registered for LTI 1.3, and their public keys. Every
 * address is typed by a person and called by the server, so each is checked
 * to be a public https address (LMS_ALLOW_PRIVATE=1 lets tests use localhost).
 */

const url = z
  .string()
  .trim()
  .max(500)
  .refine((v) => {
    try {
      return ["https:", "http:"].includes(new URL(v).protocol);
    } catch {
      return false;
    }
  }, "That isn't a web address.");

export const platformInput = z.object({
  name: z.string().trim().min(1, "Name it, like “Our Canvas”.").max(80),
  issuer: url,
  clientId: z.string().trim().min(1, "Paste the client id the platform gave you.").max(200),
  authLoginUrl: url,
  keysetUrl: url,
  deploymentIds: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
});
export type PlatformInput = z.infer<typeof platformInput>;

/** An address the server may call: public, and https (http only for tests). */
export async function checkAddress(raw: string): Promise<string | null> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return "That isn't a web address.";
  }
  const checked = await schoolAddress(u.origin);
  return checked.ok ? null : checked.error;
}

export async function platformsOf(userId: string) {
  return db.select().from(ltiPlatforms).where(eq(ltiPlatforms.ownerId, userId)).orderBy(ltiPlatforms.createdAt);
}

export async function platformById(id: string): Promise<LtiPlatform | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await db.select().from(ltiPlatforms).where(eq(ltiPlatforms.id, id));
  return row ?? null;
}

/** The platform a login or launch comes from: by issuer, and client id when it says one. */
export async function platformFor(issuer: string, clientId: string | null): Promise<LtiPlatform | null> {
  const rows = await db
    .select()
    .from(ltiPlatforms)
    .where(clientId ? and(eq(ltiPlatforms.issuer, issuer), eq(ltiPlatforms.clientId, clientId)) : eq(ltiPlatforms.issuer, issuer));
  // Without a client id it has to be the only registration for that issuer.
  return rows.length === 1 ? rows[0] : null;
}

/** Keep a newly seen deployment, when the registration didn't list any. */
export async function rememberDeployment(p: LtiPlatform, deploymentId: string) {
  if (p.deploymentIds.length) return;
  await db
    .update(ltiPlatforms)
    .set({ deploymentIds: [deploymentId] })
    .where(eq(ltiPlatforms.id, p.id));
}

const keysets = new Map<string, { at: number; keys: (JsonWebKey & { kid?: string })[] }>();

/**
 * The platform's signing key for `kid` (its JWKS, cached for ten minutes;
 * fetched again for a kid it doesn't know). `fresh` fetches again anyway,
 * for a signature the cached key didn't verify (a platform that rotated its
 * keys), at most once a minute, so forged launches can't make us hammer it.
 */
export async function platformKey(p: LtiPlatform, kid: string | undefined, fresh = false): Promise<KeyObject | null> {
  const pick = (keys: (JsonWebKey & { kid?: string })[]) => {
    const k = kid ? keys.find((x) => x.kid === kid) : keys.length === 1 ? keys[0] : undefined;
    return k ? createPublicKey({ key: k, format: "jwk" }) : null;
  };
  const cached = keysets.get(p.keysetUrl);
  if (fresh && cached && Date.now() - cached.at < 60_000) return null;
  if (!fresh && cached && Date.now() - cached.at < 10 * 60_000) {
    const k = pick(cached.keys);
    if (k) return k;
  }
  if (await checkAddress(p.keysetUrl)) return null;
  const res = await lmsFetch(p.keysetUrl, { headers: { Accept: "application/json" } }, 10_000).catch(() => null);
  const j = res?.ok ? await res.json().catch(() => null) : null;
  const keys = Array.isArray(j?.keys) ? (j.keys as (JsonWebKey & { kid?: string })[]).filter((k) => k.kty === "RSA") : [];
  keysets.set(p.keysetUrl, { at: Date.now(), keys });
  return pick(keys);
}
