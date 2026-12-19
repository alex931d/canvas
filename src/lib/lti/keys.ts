import "server-only";

import { generateKeyPairSync, randomBytes } from "node:crypto";
import { desc, sql } from "drizzle-orm";
import { db } from "@/db";
import { ltiKeys } from "@/db/schema";
import { decrypt, encrypt } from "@/lib/auth/secret-box";

/**
 * This tool's RSA key: made the first time it's needed, its private half
 * encrypted with ENCRYPTION_KEY. Platforms read the public half from
 * /api/lti/jwks to check what the tool signs (deep-linking responses).
 */
export async function toolKey(): Promise<{ kid: string; privateKeyPem: string }> {
  const read = async (tx: Pick<typeof db, "select"> = db) => {
    const [row] = await tx.select().from(ltiKeys).orderBy(desc(ltiKeys.createdAt)).limit(1);
    const plain = row ? decrypt(row.privateKey) : null;
    return row && plain ? { kid: row.kid, privateKeyPem: new TextDecoder().decode(plain) } : null;
  };
  const found = await read();
  if (found) return found;
  // The first requests can arrive together: one makes the key, under a lock; the rest use it.
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('studiables_lti_key'))`);
    const made = await read(tx);
    if (made) return made;
    const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const kid = randomBytes(12).toString("base64url");
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    const jwk = publicKey.export({ format: "jwk" }) as Record<string, string>;
    await tx
      .insert(ltiKeys)
      .values({ kid, privateKey: encrypt(new TextEncoder().encode(pem)), publicJwk: { ...jwk, kid, alg: "RS256", use: "sig" } });
    return { kid, privateKeyPem: pem };
  });
}

/** The public keys, as a JWKS. */
export async function toolJwks() {
  await toolKey();
  const rows = await db.select({ jwk: ltiKeys.publicJwk }).from(ltiKeys).orderBy(desc(ltiKeys.createdAt));
  return { keys: rows.map((r) => r.jwk) };
}
