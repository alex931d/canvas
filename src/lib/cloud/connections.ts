import "server-only";

import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { cloudBackups, cloudConnections, type CloudConnection } from "@/db/schema";
import { decrypt, encrypt } from "@/lib/auth/secret-box";
import {
  CloudError,
  PROVIDER_NAMES,
  accountName,
  ensureDriveFolder,
  refresh,
  upload,
  type CloudProvider,
  type GrantedTokens,
} from "./providers";

/*
 * Connected cloud storage and board backups (src/lib/cloud/providers.ts
 * talks to the services). Tokens are stored encrypted; a backup replaces
 * the same PDF and .canvas.json each time.
 */

const seal = (s: string) => encrypt(new TextEncoder().encode(s));
const open = (b: Buffer | null) => {
  if (!b) return null;
  const plain = decrypt(b);
  return plain ? new TextDecoder().decode(plain) : null;
};

export async function connectionsOf(userId: string) {
  const rows = await db
    .select({ id: cloudConnections.id, provider: cloudConnections.provider, accountName: cloudConnections.accountName })
    .from(cloudConnections)
    .where(eq(cloudConnections.userId, userId));
  return rows;
}

async function connection(userId: string, provider: CloudProvider): Promise<CloudConnection | null> {
  const [row] = await db
    .select()
    .from(cloudConnections)
    .where(and(eq(cloudConnections.userId, userId), eq(cloudConnections.provider, provider)));
  return row ?? null;
}

/** Keep a new connection (or replace the old one, keeping its backups' links). */
export async function saveConnection(userId: string, provider: CloudProvider, tokens: GrantedTokens) {
  if (!tokens.refreshToken) throw new CloudError(`${PROVIDER_NAMES[provider]} didn't let Studiables keep access. Try connecting again.`);
  const name = await accountName(provider, tokens.accessToken).catch(() => "");
  const values = {
    accountName: name,
    refreshToken: seal(tokens.refreshToken),
    accessToken: seal(tokens.accessToken),
    accessExpiresAt: tokens.expiresAt,
  };
  await db
    .insert(cloudConnections)
    .values({ userId, provider, ...values })
    .onConflictDoUpdate({ target: [cloudConnections.userId, cloudConnections.provider], set: values });
  return name;
}

export async function disconnect(userId: string, provider: CloudProvider) {
  await db.delete(cloudConnections).where(and(eq(cloudConnections.userId, userId), eq(cloudConnections.provider, provider)));
}

/** A working access token, refreshed when it's (nearly) out of date. */
async function accessToken(conn: CloudConnection, origin: string): Promise<string> {
  const current = open(conn.accessToken);
  if (current && conn.accessExpiresAt && conn.accessExpiresAt.getTime() > Date.now() + 60_000) return current;
  const refreshToken = open(conn.refreshToken);
  if (!refreshToken) throw new CloudError(`${PROVIDER_NAMES[conn.provider]} needs you to connect again.`, true);
  const t = await refresh(conn.provider, origin, refreshToken);
  await db
    .update(cloudConnections)
    .set({
      accessToken: seal(t.accessToken),
      accessExpiresAt: t.expiresAt,
      ...(t.refreshToken ? { refreshToken: seal(t.refreshToken) } : {}),
    })
    .where(eq(cloudConnections.id, conn.id));
  return t.accessToken;
}

export type BackupStatus = {
  provider: CloudProvider;
  accountName: string;
  auto: boolean;
  backedUpAt: string | null;
  version: number | null;
  webUrl: string | null;
  error: string | null;
};

/** This board's backups, one per connected service. */
export async function backupsOf(userId: string, drawingId: string): Promise<BackupStatus[]> {
  const rows = await db
    .select({ conn: cloudConnections, backup: cloudBackups })
    .from(cloudConnections)
    .leftJoin(cloudBackups, and(eq(cloudBackups.connectionId, cloudConnections.id), eq(cloudBackups.drawingId, drawingId)))
    .where(eq(cloudConnections.userId, userId));
  return rows.map(({ conn, backup }) => ({
    provider: conn.provider,
    accountName: conn.accountName,
    auto: backup?.auto ?? false,
    backedUpAt: backup?.backedUpAt?.toISOString() ?? null,
    version: backup?.version ?? null,
    webUrl: backup?.webUrl ?? null,
    error: backup?.error ?? null,
  }));
}

/** Back up by itself as the board changes, or not. */
export async function setAuto(userId: string, drawingId: string, provider: CloudProvider, auto: boolean) {
  const conn = await connection(userId, provider);
  if (!conn) throw new CloudError(`Connect ${PROVIDER_NAMES[provider]} first.`);
  await db
    .insert(cloudBackups)
    .values({ drawingId, connectionId: conn.id, auto })
    .onConflictDoUpdate({ target: [cloudBackups.drawingId, cloudBackups.connectionId], set: { auto } });
}

/** A file name a cloud drive takes: no slashes or control characters, not too long. */
export function cloudName(title: string, drawingId: string, ext: string) {
  const clean =
    title
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80) || "Board";
  return `${clean} (${drawingId.slice(0, 8)}).${ext}`;
}

/**
 * Back a board up: its PDF and its .canvas.json, replacing the last ones.
 * What happened (or what went wrong) is kept for the board's backup panel.
 */
export async function backUp(opts: {
  userId: string;
  drawingId: string;
  provider: CloudProvider;
  title: string;
  version: number;
  /** A PDF of the board (null for an empty board: then only the backup file goes). */
  pdf: Uint8Array | null;
  json: Uint8Array;
  origin: string;
}): Promise<BackupStatus> {
  const conn = await connection(opts.userId, opts.provider);
  if (!conn) throw new CloudError(`Connect ${PROVIDER_NAMES[opts.provider]} first.`);
  const [prev] = await db
    .select()
    .from(cloudBackups)
    .where(and(eq(cloudBackups.drawingId, opts.drawingId), eq(cloudBackups.connectionId, conn.id)));
  try {
    const token = await accessToken(conn, opts.origin);
    let folder: string | null = null;
    if (opts.provider === "google-drive") {
      folder = await ensureDriveFolder(token, conn.folderId);
      if (folder !== conn.folderId) await db.update(cloudConnections).set({ folderId: folder }).where(eq(cloudConnections.id, conn.id));
    }
    const pdf = opts.pdf
      ? await upload(
          opts.provider,
          token,
          { name: cloudName(opts.title, opts.drawingId, "pdf"), type: "application/pdf", bytes: opts.pdf },
          prev?.pdfFileId ?? null,
          folder,
        )
      : null;
    const json = await upload(
      opts.provider,
      token,
      { name: cloudName(opts.title, opts.drawingId, "canvas.json"), type: "application/json", bytes: opts.json },
      prev?.jsonFileId ?? null,
      folder,
    );
    const set = {
      pdfFileId: pdf?.id ?? prev?.pdfFileId ?? null,
      jsonFileId: json.id,
      webUrl: pdf?.webUrl ?? json.webUrl,
      version: opts.version,
      backedUpAt: new Date(),
      error: null,
    };
    await db
      .insert(cloudBackups)
      .values({ drawingId: opts.drawingId, connectionId: conn.id, ...set })
      .onConflictDoUpdate({ target: [cloudBackups.drawingId, cloudBackups.connectionId], set });
  } catch (err) {
    const message = err instanceof CloudError ? err.message : `Backing up to ${PROVIDER_NAMES[opts.provider]} failed.`;
    if (!(err instanceof CloudError)) console.error("[cloud] backup", err);
    await db
      .insert(cloudBackups)
      .values({ drawingId: opts.drawingId, connectionId: conn.id, error: message })
      .onConflictDoUpdate({ target: [cloudBackups.drawingId, cloudBackups.connectionId], set: { error: message } });
    throw err instanceof CloudError ? err : new CloudError(message);
  }
  return (await backupsOf(opts.userId, opts.drawingId)).find((b) => b.provider === opts.provider)!;
}
