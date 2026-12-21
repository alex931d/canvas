import "server-only";

import { forAudience, viewer } from "@/lib/canvas/layers";
import { randomBytes } from "node:crypto";
import { and, eq, inArray, isNull, lt } from "drizzle-orm";
import { db } from "@/db";
import { assets, drawingMembers, drawings, ltiCopies, ltiIdentities, ltiLinks, ltiStates, ltiTickets, type LtiPlatform } from "@/db/schema";
import { assetIdsOf, normalizeDrawing, type CanvasElement } from "@/lib/canvas/schema";
import { decodeJwt, signJwt, verifyRs256 } from "./jwt";
import { toolKey } from "./keys";
import { platformFor, platformKey, rememberDeployment } from "./platforms";

/*
 * LTI 1.3 for Studiables as a tool (https://www.imsglobal.org/spec/lti/v1p3):
 *
 * 1. The platform starts an OpenID Connect login at /api/lti/login. We note
 *    a state and a nonce (in the database: launches run in an iframe, where
 *    cookies are often blocked) and send the browser to the platform.
 * 2. The platform posts a signed id_token to /api/lti/launch. We check the
 *    signature against its published keys, who it's from and for, its age,
 *    the nonce (once) and the deployment.
 * 3. A deep-linking launch lets a teacher pick a board to put in the course;
 *    a resource launch opens that board: the teacher's own, or a copy for
 *    each student that the teacher can see.
 *
 * Studiables accounts are linked to platform users once, in a tab of their
 * own (where Studiables' sign-in works), using a one-time ticket.
 */

export const LTI = {
  messageType: "https://purl.imsglobal.org/spec/lti/claim/message_type",
  version: "https://purl.imsglobal.org/spec/lti/claim/version",
  deploymentId: "https://purl.imsglobal.org/spec/lti/claim/deployment_id",
  roles: "https://purl.imsglobal.org/spec/lti/claim/roles",
  context: "https://purl.imsglobal.org/spec/lti/claim/context",
  custom: "https://purl.imsglobal.org/spec/lti/claim/custom",
  resourceLink: "https://purl.imsglobal.org/spec/lti/claim/resource_link",
  deepLinking: "https://purl.imsglobal.org/spec/lti-dl/claim/deep_linking_settings",
  dlItems: "https://purl.imsglobal.org/spec/lti-dl/claim/content_items",
  dlData: "https://purl.imsglobal.org/spec/lti-dl/claim/data",
} as const;

export class LtiError extends Error {}

const STATE_MS = 10 * 60_000;
const TICKET_MS = 10 * 60_000;
const token = (n = 24) => randomBytes(n).toString("base64url");

// ------------------------------------------------------------ login

export type LoginRequest = {
  iss: string;
  login_hint: string;
  target_link_uri: string;
  client_id?: string;
  lti_message_hint?: string;
  lti_deployment_id?: string;
};

/** Step 1: where to send the browser (the platform's authorisation endpoint). */
export async function startLogin(req: LoginRequest, launchUrl: string): Promise<string> {
  if (!req.iss || !req.login_hint) throw new LtiError("The platform didn't send what a login needs.");
  const platform = await platformFor(req.iss, req.client_id || null);
  if (!platform)
    throw new LtiError("This platform isn't registered with Studiables. A teacher or admin can add it in Studiables (Settings, LTI).");
  const state = token();
  const nonce = token();
  // Old ones out as new ones come in.
  await db.delete(ltiStates).where(lt(ltiStates.createdAt, new Date(Date.now() - STATE_MS)));
  await db.insert(ltiStates).values({ state, nonce, platformId: platform.id });
  const url = new URL(platform.authLoginUrl);
  const p = url.searchParams;
  p.set("scope", "openid");
  p.set("response_type", "id_token");
  p.set("response_mode", "form_post");
  p.set("prompt", "none");
  p.set("client_id", platform.clientId);
  p.set("redirect_uri", launchUrl);
  p.set("login_hint", req.login_hint);
  p.set("state", state);
  p.set("nonce", nonce);
  if (req.lti_message_hint) p.set("lti_message_hint", req.lti_message_hint);
  return url.toString();
}

// ------------------------------------------------------------ launch

export type Launch = {
  platform: LtiPlatform;
  kind: "resource" | "deep-link";
  sub: string;
  name: string;
  email: string | null;
  instructor: boolean;
  deploymentId: string;
  context: string | null;
  /** The board link (lti_links.id) a resource launch is for, from its custom parameters. */
  linkId: string | null;
  deepLink: { returnUrl: string; data: string | null } | null;
};

const INSTRUCTOR = /#(Instructor|Administrator|TeachingAssistant|ContentDeveloper|Mentor)$|^Instructor$|^Administrator$/;

/** Step 2: check a launch through and through. Throws an LtiError a person can act on. */
export async function verifyLaunch(idToken: string, state: string): Promise<Launch> {
  const [saved] = await db.delete(ltiStates).where(eq(ltiStates.state, state)).returning();
  if (!saved || saved.createdAt.getTime() < Date.now() - STATE_MS)
    throw new LtiError("This launch took too long or was already used. Open it again from your course.");
  const jwt = decodeJwt(idToken);
  if (!jwt) throw new LtiError("The platform sent something that isn't a launch.");
  const c = jwt.claims;
  const aud = Array.isArray(c.aud) ? (c.aud as string[]) : [String(c.aud)];
  const platform = await platformFor(String(c.iss), aud.length === 1 ? aud[0] : String(c.azp ?? ""));
  if (!platform || platform.id !== saved.platformId) throw new LtiError("This launch is from a platform that isn't registered here.");
  if (!aud.includes(platform.clientId)) throw new LtiError("This launch is for another tool.");
  const key = await platformKey(platform, jwt.header.kid);
  const verified =
    (key && verifyRs256(idToken, key)) || (await platformKey(platform, jwt.header.kid, true).then((k) => !!k && verifyRs256(idToken, k)));
  if (!verified) throw new LtiError("The launch's signature doesn't check out. Check the platform's keyset URL in Studiables.");
  const now = Date.now() / 1000;
  if (typeof c.exp !== "number" || c.exp < now - 30) throw new LtiError("This launch has expired. Open it again from your course.");
  if (typeof c.iat === "number" && c.iat > now + 60) throw new LtiError("This launch is dated in the future.");
  if (c.nonce !== saved.nonce) throw new LtiError("This launch doesn't match its login.");
  if (c[LTI.version] !== "1.3.0") throw new LtiError("Only LTI 1.3 launches are supported.");
  const deploymentId = String(c[LTI.deploymentId] ?? "");
  if (!deploymentId) throw new LtiError("The launch didn't say which deployment it's from.");
  if (platform.deploymentIds.length && !platform.deploymentIds.includes(deploymentId)) {
    throw new LtiError("This deployment of Studiables isn't registered. Add its deployment id in Studiables.");
  }
  await rememberDeployment(platform, deploymentId);
  const type = c[LTI.messageType];
  if (type !== "LtiResourceLinkRequest" && type !== "LtiDeepLinkingRequest") throw new LtiError("Studiables can't do that kind of launch.");
  if (typeof c.sub !== "string" || !c.sub)
    throw new LtiError("The launch didn't say who you are. Studiables needs your platform to share it.");
  const roles = Array.isArray(c[LTI.roles]) ? (c[LTI.roles] as string[]) : [];
  const custom = (c[LTI.custom] ?? {}) as Record<string, unknown>;
  const dl = (c[LTI.deepLinking] ?? null) as Record<string, unknown> | null;
  if (type === "LtiDeepLinkingRequest" && typeof dl?.deep_link_return_url !== "string")
    throw new LtiError("The platform didn't say where to send the choice back.");
  const name = [c.name, [c.given_name, c.family_name].filter(Boolean).join(" ")].find((v) => typeof v === "string" && v.trim()) as
    string | undefined;
  return {
    platform,
    kind: type === "LtiDeepLinkingRequest" ? "deep-link" : "resource",
    sub: c.sub,
    name: (name ?? "").trim().slice(0, 80) || "Student",
    email: typeof c.email === "string" ? c.email.toLowerCase() : null,
    instructor: roles.some((r) => INSTRUCTOR.test(r)),
    deploymentId,
    context:
      typeof (c[LTI.context] as { title?: unknown })?.title === "string"
        ? String((c[LTI.context] as { title: string }).title).slice(0, 120)
        : null,
    linkId: typeof custom.link === "string" ? custom.link : null,
    deepLink: dl ? { returnUrl: String(dl.deep_link_return_url), data: typeof dl.data === "string" ? dl.data : null } : null,
  };
}

// ------------------------------------------------------------ accounts

export async function userFor(platformId: string, sub: string): Promise<string | null> {
  const [row] = await db
    .select({ userId: ltiIdentities.userId })
    .from(ltiIdentities)
    .where(and(eq(ltiIdentities.platformId, platformId), eq(ltiIdentities.sub, sub)));
  return row?.userId ?? null;
}

export async function linkIdentity(platformId: string, sub: string, userId: string) {
  await db
    .insert(ltiIdentities)
    .values({ platformId, sub, userId })
    .onConflictDoUpdate({ target: [ltiIdentities.platformId, ltiIdentities.sub], set: { userId } });
}

/** A one-time ticket from this launch to a page in its own tab. */
export async function makeTicket(kind: "link" | "open" | "pick", l: Launch): Promise<string> {
  const id = token(32);
  await db.delete(ltiTickets).where(lt(ltiTickets.expiresAt, new Date(Date.now() - 24 * 3600_000)));
  await db.insert(ltiTickets).values({
    id,
    kind,
    platformId: l.platform.id,
    sub: l.sub,
    payload: {
      name: l.name,
      email: l.email,
      linkId: l.linkId,
      instructor: l.instructor,
      context: l.context,
      deploymentId: l.deploymentId,
      deepLink: l.deepLink,
    },
    expiresAt: new Date(Date.now() + TICKET_MS),
  });
  return id;
}

/** A ticket, used up (null when it's unknown, used or out of date). */
export async function takeTicket(id: string) {
  if (!/^[A-Za-z0-9_-]{20,60}$/.test(id)) return null;
  const [row] = await db
    .update(ltiTickets)
    .set({ usedAt: new Date() })
    .where(and(eq(ltiTickets.id, id), isNull(ltiTickets.usedAt)))
    .returning();
  return row && row.expiresAt.getTime() > Date.now() ? row : null;
}

// ------------------------------------------------------------ boards

/** A copy of a board for someone: its elements, and its pictures copied under new ids. */
export async function copyDrawing(userId: string, sourceId: string, title: string): Promise<string> {
  const [src] = await db.select({ data: drawings.data, answersHidden: drawings.answersHidden }).from(drawings).where(eq(drawings.id, sourceId));
  if (!src) throw new LtiError("The board this was made from has been deleted. Ask your teacher.");
  const board = normalizeDrawing(src.data);
  // A student's copy is what a viewer would see: no teacher notes, and no answers if they're hidden.
  const data = { ...board, elements: forAudience(board.elements, viewer(src.answersHidden)) };
  const ids = [...assetIdsOf(data.elements)];
  const renamed = new Map(ids.map((id) => [id, crypto.randomUUID()]));
  const elements = data.elements.map((e) =>
    "assetId" in e && renamed.has(e.assetId as string) ? ({ ...e, assetId: renamed.get(e.assetId as string)! } as CanvasElement) : e,
  );
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(drawings)
      .values({ userId, title: title.slice(0, 120), data: { ...data, elements } })
      .returning({ id: drawings.id });
    if (ids.length) {
      const originals = await tx
        .select()
        .from(assets)
        .where(and(inArray(assets.id, ids), eq(assets.drawingId, sourceId)));
      if (originals.length) {
        await tx.insert(assets).values(originals.map((a) => ({ ...a, id: renamed.get(a.id)!, drawingId: row.id, createdAt: new Date() })));
      }
    }
    return row.id;
  });
}

/** A board put into a course by a teacher (deep linking). */
export async function createLink(platformId: string, drawingId: string, title: string, userId: string, context: string | null) {
  const [row] = await db
    .insert(ltiLinks)
    .values({ platformId, drawingId, title: title.slice(0, 120), createdBy: userId, contextTitle: context })
    .returning();
  return row;
}

export async function linkById(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await db.select().from(ltiLinks).where(eq(ltiLinks.id, id));
  return row ?? null;
}

/**
 * The board to open for a launch of `linkId`: the teacher who added it gets
 * the original; other teachers can edit it too; each student gets their own
 * copy (made the first time), which the teacher who added it can see and
 * comment on.
 */
export async function boardForLaunch(
  linkId: string,
  platformId: string,
  userId: string,
  instructor: boolean,
  name: string,
  context: string | null,
): Promise<string> {
  const link = await linkById(linkId);
  if (!link || link.platformId !== platformId)
    throw new LtiError("This board isn't in Studiables any more. Ask your teacher to add it again.");
  if (context && !link.contextTitle) await db.update(ltiLinks).set({ contextTitle: context }).where(eq(ltiLinks.id, link.id));
  if (userId === link.createdBy) return link.drawingId;
  if (instructor) {
    await db.insert(drawingMembers).values({ drawingId: link.drawingId, userId, role: "editor" }).onConflictDoNothing();
    return link.drawingId;
  }
  const [mine] = await db
    .select({ drawingId: ltiCopies.drawingId })
    .from(ltiCopies)
    .where(and(eq(ltiCopies.linkId, link.id), eq(ltiCopies.userId, userId)));
  if (mine) {
    const [still] = await db.select({ id: drawings.id }).from(drawings).where(eq(drawings.id, mine.drawingId));
    if (still) return mine.drawingId;
    await db.delete(ltiCopies).where(and(eq(ltiCopies.linkId, link.id), eq(ltiCopies.userId, userId)));
  }
  const copy = await copyDrawing(userId, link.drawingId, `${link.title} (${name})`);
  await db.insert(ltiCopies).values({ linkId: link.id, userId, drawingId: copy }).onConflictDoNothing();
  // The teacher sees it (and can comment), without changing it.
  await db.insert(drawingMembers).values({ drawingId: copy, userId: link.createdBy, role: "viewer" }).onConflictDoNothing();
  return copy;
}

// ------------------------------------------------------------ deep linking

/** The signed response that puts `items` into the course, as the platform expects. */
export async function deepLinkResponse(
  l: { platform: LtiPlatform; deploymentId: string; deepLink: { returnUrl: string; data: string | null } | null },
  items: { title: string; linkId: string }[],
  launchUrl: string,
): Promise<string> {
  const { kid, privateKeyPem } = await toolKey();
  const now = Math.floor(Date.now() / 1000);
  return signJwt(
    {
      iss: l.platform.clientId,
      aud: l.platform.issuer,
      iat: now,
      exp: now + 600,
      nonce: token(16),
      [LTI.messageType]: "LtiDeepLinkingResponse",
      [LTI.version]: "1.3.0",
      [LTI.deploymentId]: l.deploymentId,
      ...(l.deepLink?.data ? { [LTI.dlData]: l.deepLink.data } : {}),
      [LTI.dlItems]: items.map((i) => ({ type: "ltiResourceLink", title: i.title, url: launchUrl, custom: { link: i.linkId } })),
    },
    privateKeyPem,
    kid,
  );
}
