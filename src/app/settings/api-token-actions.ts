"use server";

import { z } from "zod";
import { createApiToken, listApiTokens, revokeApiToken, tokenNameProblem, type ApiTokenSummary } from "@/lib/api/tokens";
import { limiters } from "@/lib/auth/rate-limit";
import { getCurrentSession, type SessionUser } from "@/lib/auth/session";
import { getMembership } from "@/lib/billing/membership";

/*
 * Settings › API and AI assistant: making and revoking personal API tokens
 * (src/lib/api/tokens.ts). Members only, like the drawings they reach.
 */

export type TokenResult = { ok: true; token?: string; tokens: ApiTokenSummary[] } | { ok: false; error: string };

const SIGNED_OUT = "Your session ended. Log in again to manage API tokens.";
const MEMBERS_ONLY = "API tokens come with the membership.";

async function member(): Promise<{ user: SessionUser } | { error: string }> {
  const { user } = await getCurrentSession();
  if (!user || !user.emailVerified) return { error: SIGNED_OUT };
  if (!(await getMembership(user.id)).isMember) return { error: MEMBERS_ONLY };
  return { user };
}

export async function makeApiToken(rawName: string): Promise<TokenResult> {
  const who = await member();
  if ("error" in who) return { ok: false, error: who.error };
  const name = String(rawName ?? "").trim();
  const problem = tokenNameProblem(name);
  if (problem) return { ok: false, error: problem };
  if (!(await limiters.apiTokensByUser.consume(who.user.id)).ok) {
    return { ok: false, error: "That's a lot of tokens at once. Wait a little and try again." };
  }
  const made = await createApiToken(who.user.id, name);
  if ("error" in made) return { ok: false, error: made.error };
  return { ok: true, token: made.token, tokens: await listApiTokens(who.user.id) };
}

export async function removeApiToken(id: string): Promise<TokenResult> {
  const who = await member();
  if ("error" in who) return { ok: false, error: who.error };
  if (!z.uuid().safeParse(id).success || !(await revokeApiToken(who.user.id, id))) {
    return { ok: false, error: "That token was already revoked." };
  }
  return { ok: true, tokens: await listApiTokens(who.user.id) };
}
