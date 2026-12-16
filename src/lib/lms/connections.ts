import "server-only";

import { randomBytes } from "node:crypto";
import { and, count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { handinFiles, lmsConnections, lmsSubmissions } from "@/db/schema";
import { canEncrypt, decrypt, encrypt } from "@/lib/auth/secret-box";
import { LmsError, schoolAddress } from "./address";
import { CanvasClient } from "./canvas";
import { MoodleClient } from "./moodle";
import type { LmsClient, LmsProvider } from "./types";

/*
 * Someone's school platforms, and what they've handed in: Canvas and Moodle
 * by their own tokens (kept encrypted), and PDFs handed in by link.
 */

export type ConnectionView = {
  id: string;
  provider: LmsProvider;
  baseUrl: string;
  accountName: string;
};

const client = (
  provider: LmsProvider,
  base: string,
  token: string,
): LmsClient =>
  provider === "canvas"
    ? new CanvasClient(base, token)
    : new MoodleClient(base, token);

export async function connectionsOf(userId: string): Promise<ConnectionView[]> {
  return db
    .select({
      id: lmsConnections.id,
      provider: lmsConnections.provider,
      baseUrl: lmsConnections.baseUrl,
      accountName: lmsConnections.accountName,
    })
    .from(lmsConnections)
    .where(eq(lmsConnections.userId, userId))
    .orderBy(desc(lmsConnections.createdAt));
}

/** Check the token works, then keep it (encrypted). */
export async function connect(
  userId: string,
  provider: LmsProvider,
  rawBase: string,
  token: string,
): Promise<ConnectionView> {
  if (!canEncrypt())
    throw new LmsError(
      "Connecting a school platform isn't set up on this server yet.",
      503,
    );
  const base = await schoolAddress(rawBase);
  if (!base.ok) throw new LmsError(base.error, 400);
  const name = await client(provider, base.url, token).whoAmI();
  const sealed = encrypt(new TextEncoder().encode(token));
  const [row] = await db
    .insert(lmsConnections)
    .values({
      userId,
      provider,
      baseUrl: base.url,
      accountName: name.slice(0, 120),
      token: sealed,
    })
    .onConflictDoUpdate({
      target: [
        lmsConnections.userId,
        lmsConnections.provider,
        lmsConnections.baseUrl,
      ],
      set: { token: sealed, accountName: name.slice(0, 120) },
    })
    .returning({
      id: lmsConnections.id,
      provider: lmsConnections.provider,
      baseUrl: lmsConnections.baseUrl,
      accountName: lmsConnections.accountName,
    });
  return row;
}

export async function disconnect(userId: string, id: string) {
  const rows = await db
    .delete(lmsConnections)
    .where(and(eq(lmsConnections.id, id), eq(lmsConnections.userId, userId)))
    .returning({ id: lmsConnections.id });
  return rows.length > 0;
}

/** A client for one of this person's connections. */
export async function clientOf(
  userId: string,
  id: string,
): Promise<{ client: LmsClient; connection: ConnectionView }> {
  const [row] = await db
    .select()
    .from(lmsConnections)
    .where(and(eq(lmsConnections.id, id), eq(lmsConnections.userId, userId)));
  if (!row) throw new LmsError("That connection isn't there any more.", 404);
  const token = decrypt(row.token);
  if (!token)
    throw new LmsError(
      "The saved token can't be read on this server. Connect again.",
      409,
    );
  // Checked again: an address that was public when saved may not be now.
  const base = await schoolAddress(row.baseUrl);
  if (!base.ok) throw new LmsError(base.error, 400);
  return {
    client: client(row.provider, base.url, new TextDecoder().decode(token)),
    connection: {
      id: row.id,
      provider: row.provider,
      baseUrl: row.baseUrl,
      accountName: row.accountName,
    },
  };
}

export async function recordSubmission(r: {
  userId: string;
  drawingId: string | null;
  provider: string;
  courseName: string;
  assignmentName: string;
  url: string;
}) {
  await db.insert(lmsSubmissions).values(r);
}

/** What this person has handed in from a board, newest first. */
export async function submissionsOf(userId: string, drawingId: string) {
  return db
    .select({
      provider: lmsSubmissions.provider,
      courseName: lmsSubmissions.courseName,
      assignmentName: lmsSubmissions.assignmentName,
      url: lmsSubmissions.url,
      createdAt: lmsSubmissions.createdAt,
    })
    .from(lmsSubmissions)
    .where(
      and(
        eq(lmsSubmissions.userId, userId),
        eq(lmsSubmissions.drawingId, drawingId),
      ),
    )
    .orderBy(desc(lmsSubmissions.createdAt))
    .limit(20);
}

// ------------------------------------------------------------ hand-in links

export const HANDIN_MAX_BYTES = 25 * 1024 * 1024;
const HANDIN_MAX_FILES = 300;

/** Keep a PDF to hand in by link. Returns its code. */
export async function saveHandinFile(
  userId: string,
  drawingId: string | null,
  name: string,
  bytes: Uint8Array,
) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(handinFiles)
    .where(eq(handinFiles.userId, userId));
  if (n >= HANDIN_MAX_FILES)
    throw new LmsError(
      "You've kept a lot of hand-in links. Delete some old ones first.",
      409,
    );
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
  const id = Array.from(
    randomBytes(20),
    (b) => alphabet[b % alphabet.length],
  ).join("");
  await db.insert(handinFiles).values({
    id,
    userId,
    drawingId,
    name: name.slice(0, 160),
    bytes: Buffer.from(bytes),
    byteSize: bytes.byteLength,
  });
  return id;
}

export async function handinFile(id: string) {
  if (!/^[a-z0-9]{20}$/.test(id)) return null;
  const [row] = await db
    .select({ name: handinFiles.name, bytes: handinFiles.bytes })
    .from(handinFiles)
    .where(eq(handinFiles.id, id));
  return row ?? null;
}

export async function deleteHandinFile(userId: string, id: string) {
  const rows = await db
    .delete(handinFiles)
    .where(and(eq(handinFiles.id, id), eq(handinFiles.userId, userId)))
    .returning({ id: handinFiles.id });
  return rows.length > 0;
}
