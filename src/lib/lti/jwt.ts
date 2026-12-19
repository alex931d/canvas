import { createPublicKey, createSign, createVerify, type JsonWebKey, type KeyObject } from "node:crypto";

/*
 * Just the JWT LTI 1.3 needs: RS256 (RSASSA-PKCS1-v1_5 with SHA-256),
 * signing with this tool's key and checking the platform's.
 */

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

export type JwtHeader = { alg: string; kid?: string; typ?: string };
export type JwtClaims = Record<string, unknown>;

/** Header and claims, unchecked. Null when it isn't a JWT. */
export function decodeJwt(token: string): { header: JwtHeader; claims: JwtClaims; signed: string; signature: Buffer } | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(Buffer.from(parts[0], "base64url").toString()) as JwtHeader;
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString()) as JwtClaims;
    if (!header || typeof header !== "object" || !claims || typeof claims !== "object") return null;
    return { header, claims, signed: `${parts[0]}.${parts[1]}`, signature: Buffer.from(parts[2], "base64url") };
  } catch {
    return null;
  }
}

export function signJwt(claims: JwtClaims, privateKeyPem: string, kid: string): string {
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT", kid }));
  const body = b64url(JSON.stringify(claims));
  const signer = createSign("RSA-SHA256");
  signer.update(`${head}.${body}`);
  return `${head}.${body}.${b64url(signer.sign(privateKeyPem))}`;
}

/** Whether `token` was signed by `key` with RS256. */
export function verifyRs256(token: string, key: KeyObject | JsonWebKey): boolean {
  const jwt = decodeJwt(token);
  if (!jwt || jwt.header.alg !== "RS256") return false;
  const k =
    "type" in key && typeof (key as KeyObject).export === "function"
      ? (key as KeyObject)
      : createPublicKey({ key: key as JsonWebKey, format: "jwk" });
  const v = createVerify("RSA-SHA256");
  v.update(jwt.signed);
  return v.verify(k, jwt.signature);
}
