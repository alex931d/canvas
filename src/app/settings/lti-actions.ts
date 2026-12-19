"use server";

import { and, count, eq } from "drizzle-orm";
import { db } from "@/db";
import { ltiPlatforms } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth/session";
import { checkAddress, platformInput, platformsOf } from "@/lib/lti/platforms";

/*
 * Settings › School platforms: registering a learning platform (Canvas,
 * Moodle, Blackboard, Brightspace…) for LTI 1.3, so its courses can open
 * Studiables. See src/lib/lti.
 */

export type PlatformSummary = { id: string; name: string; issuer: string; clientId: string; deployments: number };
export type PlatformResult = { ok: true; platforms: PlatformSummary[] } | { ok: false; error: string };

const MAX_PLATFORMS = 10;
const summary = (rows: Awaited<ReturnType<typeof platformsOf>>): PlatformSummary[] =>
  rows.map((p) => ({ id: p.id, name: p.name, issuer: p.issuer, clientId: p.clientId, deployments: p.deploymentIds.length }));

async function signedIn() {
  const { user } = await getCurrentSession();
  return user?.emailVerified ? user : null;
}

export async function addPlatform(raw: unknown): Promise<PlatformResult> {
  const user = await signedIn();
  if (!user) return { ok: false, error: "Your session ended. Log in again." };
  const parsed = platformInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the details." };
  const input = parsed.data;
  for (const address of [input.authLoginUrl, input.keysetUrl]) {
    const problem = await checkAddress(address);
    if (problem) return { ok: false, error: problem };
  }
  const [{ n }] = await db.select({ n: count() }).from(ltiPlatforms).where(eq(ltiPlatforms.ownerId, user.id));
  if (n >= MAX_PLATFORMS) return { ok: false, error: `You can register up to ${MAX_PLATFORMS} platforms.` };
  const taken = await db
    .select({ id: ltiPlatforms.id })
    .from(ltiPlatforms)
    .where(and(eq(ltiPlatforms.issuer, input.issuer), eq(ltiPlatforms.clientId, input.clientId)));
  if (taken.length) return { ok: false, error: "That platform and client id are already registered." };
  await db.insert(ltiPlatforms).values({ ...input, ownerId: user.id });
  return { ok: true, platforms: summary(await platformsOf(user.id)) };
}

export async function removePlatform(id: string): Promise<PlatformResult> {
  const user = await signedIn();
  if (!user) return { ok: false, error: "Your session ended. Log in again." };
  await db.delete(ltiPlatforms).where(and(eq(ltiPlatforms.id, String(id)), eq(ltiPlatforms.ownerId, user.id)));
  return { ok: true, platforms: summary(await platformsOf(user.id)) };
}

export async function listPlatforms(): Promise<PlatformSummary[]> {
  const user = await signedIn();
  return user ? summary(await platformsOf(user.id)) : [];
}
