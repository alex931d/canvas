import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { and, count, desc, eq, isNull, lt, or } from "drizzle-orm";
import { db } from "@/db";
import { apiTokens, users } from "@/db/schema";
import { getMembership } from "@/lib/billing/membership";

/**
 * Personal API tokens: how the REST API (/api/v1) and the MCP server know
 * whose canvas they're drawing on.
 *
 * A token is "stb_" and 32 random base64url characters (192 bits). Only its
 * SHA-256 hash is stored, so a database leak gives nobody a working token,
 * and it's shown to its owner once. Tokens act as their owner, on drawings
 * they can edit, and only while they're a member (drawings in the account
 * are part of the membership). Revoking deletes the row.
 */

export const TOKEN_PREFIX = "stb_";
/** Most tokens one person can have at once. */
export const MAX_TOKENS = 10;
const TOKEN_PATTERN = /^stb_[A-Za-z0-9_-]{32}$/;
/** last_used_at is written at most this often per token. */
const TOUCH_EVERY_MS = 5 * 60 * 1000;

export type ApiTokenSummary = {
  id: string;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
};

export type ApiUser = { id: string; name: string; tokenId: string };

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export function tokenNameProblem(name: string): string | null {
  if (!name) return "Give the token a name, like “desktop assistants”.";
  if (name.length > 60) return "Keep the name to 60 characters.";
  return null;
}

/** Makes a token. Returns it (the only time it's ever available) and its summary. */
export async function createApiToken(userId: string, name: string): Promise<{ token: string; summary: ApiTokenSummary } | { error: string }> {
  const [{ n }] = await db.select({ n: count() }).from(apiTokens).where(eq(apiTokens.userId, userId));
  if (n >= MAX_TOKENS) return { error: `You can have ${MAX_TOKENS} tokens at once. Revoke one you don't use to make another.` };
  const token = TOKEN_PREFIX + randomBytes(24).toString("base64url");
  const [row] = await db
    .insert(apiTokens)
    .values({ userId, name, tokenHash: hash(token), prefix: token.slice(0, 10) })
    .returning();
  return { token, summary: summarize(row) };
}

export async function listApiTokens(userId: string): Promise<ApiTokenSummary[]> {
  const rows = await db.select().from(apiTokens).where(eq(apiTokens.userId, userId)).orderBy(desc(apiTokens.createdAt));
  return rows.map(summarize);
}

/** Deletes one of this person's tokens. False if there was no such token. */
export async function revokeApiToken(userId: string, id: string): Promise<boolean> {
  const gone = await db
    .delete(apiTokens)
    .where(and(eq(apiTokens.id, id), eq(apiTokens.userId, userId)))
    .returning({ id: apiTokens.id });
  return gone.length > 0;
}

function summarize(row: typeof apiTokens.$inferSelect): ApiTokenSummary {
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
  };
}

const json = (status: number, error: string) => Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

/**
 * The token's owner, from an `Authorization: Bearer stb_…` header, or the
 * response to send instead: 401 without a valid token, 402 without a
 * membership. Cookies are ignored here on purpose: the API is for programs,
 * and a bearer token can't be sent by another site the way a cookie can.
 */
export async function apiUserFrom(request: Request): Promise<ApiUser | Response> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.match(/^Bearer\s+(\S+)$/i)?.[1] ?? "";
  if (!TOKEN_PATTERN.test(token)) {
    return json(401, "Send your API token as “Authorization: Bearer stb_…”. Make one in Settings, under API and AI assistant.");
  }
  const [row] = await db
    .select({ tokenId: apiTokens.id, lastUsedAt: apiTokens.lastUsedAt, id: users.id, name: users.name })
    .from(apiTokens)
    .innerJoin(users, eq(users.id, apiTokens.userId))
    .where(eq(apiTokens.tokenHash, hash(token)));
  if (!row) return json(401, "That API token isn't valid. It may have been revoked: make a new one in Settings.");
  if (!(await getMembership(row.id)).isMember) {
    return json(402, "The API draws on drawings in your account, which come with the membership. Renew it to keep using this token.");
  }
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > TOUCH_EVERY_MS) {
    const stale = new Date(Date.now() - TOUCH_EVERY_MS);
    await db
      .update(apiTokens)
      .set({ lastUsedAt: new Date() })
      .where(and(eq(apiTokens.id, row.tokenId), or(isNull(apiTokens.lastUsedAt), lt(apiTokens.lastUsedAt, stale))));
  }
  return { id: row.id, name: row.name, tokenId: row.tokenId };
}
