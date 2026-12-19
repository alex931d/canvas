import "server-only";

import { CodeChallengeMethod, OAuth2Client, type OAuth2Tokens } from "arctic";

/*
 * Cloud storage for board backups: Google Drive and OneDrive. Each is OAuth
 * 2.0 with PKCE for a refresh token, then uploads that replace the same two
 * files each time.
 *
 * Google Drive uses the sign-in client (GOOGLE_CLIENT_ID/SECRET) with the
 * drive.file scope: it sees only files Studiables made. Its callback,
 * <APP_URL>/api/cloud/google-drive/callback, must be an authorised redirect
 * URI, and the Drive API enabled, in the Google Cloud project.
 *
 * OneDrive needs MICROSOFT_CLIENT_ID and MICROSOFT_CLIENT_SECRET (an app
 * registration in Microsoft Entra, any account type, with the redirect URI
 * <APP_URL>/api/cloud/onedrive/callback). It uses the app's own folder
 * (Files.ReadWrite.AppFolder): Apps/Studiables in the person's OneDrive.
 *
 * Every address can be pointed elsewhere for tests (e2e/mock-cloud.mjs).
 */

export const PROVIDERS = ["google-drive", "onedrive"] as const;
export type CloudProvider = (typeof PROVIDERS)[number];
export const isProvider = (v: unknown): v is CloudProvider => typeof v === "string" && (PROVIDERS as readonly string[]).includes(v);

export const PROVIDER_NAMES: Record<CloudProvider, string> = { "google-drive": "Google Drive", onedrive: "OneDrive" };

export class CloudError extends Error {
  constructor(
    message: string,
    /** The connection no longer works (revoked or expired): connect again. */
    readonly reconnect = false,
  ) {
    super(message);
  }
}

type Config = {
  clientId: string;
  clientSecret: string;
  authUrl: string;
  tokenUrl: string;
  /** Where its API is (Drive: www.googleapis.com; Graph: graph.microsoft.com/v1.0). */
  api: string;
  scopes: string[];
};

const env = (k: string) => process.env[k]?.trim() || undefined;

function config(p: CloudProvider): Config | null {
  if (p === "google-drive") {
    const clientId = env("GOOGLE_CLIENT_ID");
    const clientSecret = env("GOOGLE_CLIENT_SECRET");
    if (!clientId || !clientSecret) return null;
    return {
      clientId,
      clientSecret,
      authUrl: env("GOOGLE_DRIVE_AUTH_URL") ?? "https://accounts.google.com/o/oauth2/v2/auth",
      tokenUrl: env("GOOGLE_DRIVE_TOKEN_URL") ?? "https://oauth2.googleapis.com/token",
      api: env("GOOGLE_DRIVE_API_URL") ?? "https://www.googleapis.com",
      scopes: ["openid", "email", "https://www.googleapis.com/auth/drive.file"],
    };
  }
  const clientId = env("MICROSOFT_CLIENT_ID");
  const clientSecret = env("MICROSOFT_CLIENT_SECRET");
  if (!clientId || !clientSecret) return null;
  return {
    clientId,
    clientSecret,
    authUrl: env("MICROSOFT_AUTH_URL") ?? "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
    tokenUrl: env("MICROSOFT_TOKEN_URL") ?? "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    api: env("MICROSOFT_GRAPH_URL") ?? "https://graph.microsoft.com/v1.0",
    scopes: ["offline_access", "User.Read", "Files.ReadWrite.AppFolder"],
  };
}

/** Whether this provider is set up on this server. */
export const providerEnabled = (p: CloudProvider) => config(p) !== null;

export const callbackPath = (p: CloudProvider) => `/api/cloud/${p}/callback`;

function client(p: CloudProvider, origin: string) {
  const c = config(p);
  if (!c) throw new CloudError(`${PROVIDER_NAMES[p]} isn't set up on this server.`);
  return { c, oauth: new OAuth2Client(c.clientId, c.clientSecret, origin + callbackPath(p)) };
}

/** Where to send the browser to allow Studiables to save there. */
export function authorizationUrl(p: CloudProvider, origin: string, state: string, verifier: string): URL {
  const { c, oauth } = client(p, origin);
  const url = oauth.createAuthorizationURLWithPKCE(c.authUrl, state, CodeChallengeMethod.S256, verifier, c.scopes);
  if (p === "google-drive") {
    // A refresh token every time, so backups keep working.
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("prompt", "consent select_account");
    url.searchParams.set("include_granted_scopes", "true");
  } else {
    url.searchParams.set("prompt", "select_account");
  }
  return url;
}

export type GrantedTokens = { accessToken: string; refreshToken: string | null; expiresAt: Date };

function granted(t: OAuth2Tokens): GrantedTokens {
  let expiresAt: Date;
  try {
    expiresAt = t.accessTokenExpiresAt();
  } catch {
    expiresAt = new Date(Date.now() + 50 * 60 * 1000);
  }
  return { accessToken: t.accessToken(), refreshToken: t.hasRefreshToken() ? t.refreshToken() : null, expiresAt };
}

/** The code from the callback, for tokens. */
export async function exchangeCode(p: CloudProvider, origin: string, code: string, verifier: string): Promise<GrantedTokens> {
  const { c, oauth } = client(p, origin);
  return granted(await oauth.validateAuthorizationCode(c.tokenUrl, code, verifier));
}

/** A fresh access token. A refresh token that no longer works means connecting again. */
export async function refresh(p: CloudProvider, origin: string, refreshToken: string): Promise<GrantedTokens> {
  const { c, oauth } = client(p, origin);
  try {
    return granted(await oauth.refreshAccessToken(c.tokenUrl, refreshToken, p === "onedrive" ? c.scopes : []));
  } catch (err) {
    const msg = String((err as Error)?.message ?? err);
    if (/invalid_grant|unauthorized_client|interaction_required/.test(msg)) {
      throw new CloudError(`${PROVIDER_NAMES[p]} needs you to connect again.`, true);
    }
    throw new CloudError(`Couldn't reach ${PROVIDER_NAMES[p]}. Try again in a moment.`);
  }
}

async function call(p: CloudProvider, token: string, url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(60_000),
  }).catch(() => null);
  if (!res) throw new CloudError(`Couldn't reach ${PROVIDER_NAMES[p]}. Try again in a moment.`);
  if (res.status === 401) throw new CloudError(`${PROVIDER_NAMES[p]} needs you to connect again.`, true);
  if (res.status === 403 && p === "google-drive") {
    const body = await res
      .clone()
      .json()
      .catch(() => null);
    const reason = body?.error?.errors?.[0]?.reason ?? body?.error?.status;
    if (/storageQuotaExceeded/i.test(String(reason))) throw new CloudError("Your Google Drive is full.");
  }
  if (res.status === 507) throw new CloudError("Your OneDrive is full.");
  return res;
}

/** Who the connection is signed in as (an email), to show. */
export async function accountName(p: CloudProvider, token: string): Promise<string> {
  const c = config(p)!;
  if (p === "google-drive") {
    const res = await call(p, token, `${c.api}/drive/v3/about?fields=user(emailAddress,displayName)`);
    const j = await res.json().catch(() => null);
    return String(j?.user?.emailAddress ?? j?.user?.displayName ?? "");
  }
  const res = await call(p, token, `${c.api}/me?$select=mail,userPrincipalName,displayName`);
  const j = await res.json().catch(() => null);
  return String(j?.mail ?? j?.userPrincipalName ?? j?.displayName ?? "");
}

export type Uploaded = { id: string; webUrl: string | null };

/** A Drive folder for the backups ("Studiables"), made once. */
export async function ensureDriveFolder(token: string, known: string | null): Promise<string> {
  const c = config("google-drive")!;
  if (known) {
    const res = await call("google-drive", token, `${c.api}/drive/v3/files/${encodeURIComponent(known)}?fields=id,trashed`);
    const j = res.ok ? await res.json().catch(() => null) : null;
    if (j?.id && !j.trashed) return known;
  }
  const res = await call("google-drive", token, `${c.api}/drive/v3/files?fields=id`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Studiables", mimeType: "application/vnd.google-apps.folder" }),
  });
  const j = await res.json().catch(() => null);
  if (!res.ok || !j?.id) throw new CloudError("Couldn't make a Studiables folder in your Google Drive.");
  return String(j.id);
}

/**
 * Put a file there: replacing `existing` when it's still there, otherwise
 * a new one. Google Drive files go in `folder`; OneDrive's go in the app's
 * folder, by name.
 */
export async function upload(
  p: CloudProvider,
  token: string,
  file: { name: string; type: string; bytes: Uint8Array },
  existing: string | null,
  folder: string | null,
): Promise<Uploaded> {
  const c = config(p)!;
  if (p === "google-drive") {
    if (existing) {
      const res = await call(
        p,
        token,
        `${c.api}/upload/drive/v3/files/${encodeURIComponent(existing)}?uploadType=media&fields=id,webViewLink,trashed`,
        {
          method: "PATCH",
          headers: { "Content-Type": file.type },
          body: file.bytes as BodyInit,
        },
      );
      const j = res.ok ? await res.json().catch(() => null) : null;
      if (j?.id && !j.trashed) return { id: String(j.id), webUrl: j.webViewLink ?? null };
      // Deleted or trashed there: a new one.
    }
    const boundary = `studiables${crypto.randomUUID().replace(/-/g, "")}`;
    const meta = JSON.stringify({ name: file.name, parents: folder ? [folder] : undefined });
    const head = new TextEncoder().encode(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${file.type}\r\n\r\n`,
    );
    const tail = new TextEncoder().encode(`\r\n--${boundary}--`);
    const body = new Uint8Array(head.length + file.bytes.length + tail.length);
    body.set(head, 0);
    body.set(file.bytes, head.length);
    body.set(tail, head.length + file.bytes.length);
    const res = await call(p, token, `${c.api}/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink`, {
      method: "POST",
      headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
      body: body as BodyInit,
    });
    const j = await res.json().catch(() => null);
    if (!res.ok || !j?.id) throw new CloudError(`Google Drive didn't take ${file.name} (${res.status}).`);
    return { id: String(j.id), webUrl: j.webViewLink ?? null };
  }

  // OneDrive: by name in the app's folder (which replaces a file of the same name).
  const path = `${c.api}/me/drive/special/approot:/${encodeURIComponent(file.name)}`;
  const SIMPLE = 4 * 1024 * 1024;
  if (file.bytes.length <= SIMPLE) {
    const res = await call(p, token, `${path}:/content`, {
      method: "PUT",
      headers: { "Content-Type": file.type },
      body: file.bytes as BodyInit,
    });
    const j = await res.json().catch(() => null);
    if (!res.ok || !j?.id) throw new CloudError(`OneDrive didn't take ${file.name} (${res.status}).`);
    return { id: String(j.id), webUrl: j.webUrl ?? null };
  }
  // Larger: an upload session, in chunks (multiples of 320 KiB).
  const session = await call(p, token, `${path}:/createUploadSession`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ item: { "@microsoft.graph.conflictBehavior": "replace" } }),
  });
  const s = await session.json().catch(() => null);
  if (!session.ok || !s?.uploadUrl) throw new CloudError(`OneDrive didn't take ${file.name} (${session.status}).`);
  const CHUNK = 320 * 1024 * 20;
  let last: Response | null = null;
  for (let from = 0; from < file.bytes.length; from += CHUNK) {
    const to = Math.min(file.bytes.length, from + CHUNK);
    // The upload address carries its own authorisation: no token.
    last = await fetch(s.uploadUrl, {
      method: "PUT",
      headers: { "Content-Range": `bytes ${from}-${to - 1}/${file.bytes.length}` },
      body: file.bytes.subarray(from, to) as BodyInit,
      signal: AbortSignal.timeout(60_000),
    }).catch(() => null);
    if (!last || (last.status !== 202 && !last.ok)) throw new CloudError(`OneDrive didn't take ${file.name}.`);
  }
  const j = await last!.json().catch(() => null);
  if (!j?.id) throw new CloudError(`OneDrive didn't take ${file.name}.`);
  return { id: String(j.id), webUrl: j.webUrl ?? null };
}
