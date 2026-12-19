// A stand-in for Google Drive and OneDrive, for the e2e tests: OAuth 2.0
// with PKCE (approved straight away, as a fixed account), refresh tokens,
// and just enough of the Drive and Microsoft Graph APIs to back a board up.
//
//   node e2e/mock-cloud.mjs     # http://localhost:4046
//
// Start the app with (see README, Tests):
//   GOOGLE_DRIVE_AUTH_URL=http://localhost:4046/google/auth
//   GOOGLE_DRIVE_TOKEN_URL=http://localhost:4046/google/token
//   GOOGLE_DRIVE_API_URL=http://localhost:4046/google
//   MICROSOFT_CLIENT_ID=mock-ms-client MICROSOFT_CLIENT_SECRET=mock-ms-secret
//   MICROSOFT_AUTH_URL=http://localhost:4046/ms/authorize
//   MICROSOFT_TOKEN_URL=http://localhost:4046/ms/token
//   MICROSOFT_GRAPH_URL=http://localhost:4046/graph
//
// Access tokens last 30 seconds, so the app refreshes them every time.
// GET /_files lists what was uploaded; POST /_revoke makes every refresh
// token stop working (as when someone removes the app's access).
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";

const PORT = Number(process.env.MOCK_CLOUD_PORT ?? 4046);
const CLIENTS = {
  google: { id: "mock-client.apps.googleusercontent.com", secret: "mock-google-secret", account: "drive.tester@example.com" },
  ms: { id: "mock-ms-client", secret: "mock-ms-secret", account: "onedrive.tester@example.com" },
};

const codes = new Map(); // code -> { who, redirectUri, challenge }
const refreshTokens = new Map(); // token -> who
const accessTokens = new Map(); // token -> { who, until }
/** id -> { who, name, type, bytes, parents, trashed, folder } */
const files = new Map();
const sessions = new Map(); // upload id -> { name, total, chunks: Buffer[] }
const stats = { refreshed: 0, uploads: 0 };

const b64url = (b) => Buffer.from(b).toString("base64url");
const token = () => b64url(randomBytes(24));
const send = (res, status, data, headers = {}) => {
  res.writeHead(status, { "Content-Type": "application/json", ...headers });
  res.end(data === undefined ? "" : JSON.stringify(data));
};
async function raw(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks);
}
function bearer(req) {
  const t = (req.headers.authorization ?? "").replace(/^Bearer /, "");
  const a = accessTokens.get(t);
  return a && a.until > Date.now() ? a.who : null;
}

function authorize(res, who, url) {
  const p = url.searchParams;
  const c = CLIENTS[who];
  if (p.get("client_id") !== c.id || p.get("code_challenge_method") !== "S256" || !p.get("code_challenge") || !p.get("state")) {
    res.writeHead(400, { "Content-Type": "text/plain" });
    return res.end("invalid_request");
  }
  const code = token();
  codes.set(code, { who, redirectUri: p.get("redirect_uri"), challenge: p.get("code_challenge") });
  const back = new URL(p.get("redirect_uri"));
  back.searchParams.set("code", code);
  back.searchParams.set("state", p.get("state"));
  res.writeHead(302, { Location: back.toString() });
  res.end();
}

async function tokenEndpoint(req, res, who) {
  const f = new URLSearchParams((await raw(req)).toString());
  const auth = req.headers.authorization ?? "";
  const [id, secret] = auth.startsWith("Basic ")
    ? Buffer.from(auth.slice(6), "base64").toString().split(":").map(decodeURIComponent)
    : [f.get("client_id"), f.get("client_secret")];
  const c = CLIENTS[who];
  if (id !== c.id || secret !== c.secret) return send(res, 401, { error: "invalid_client" });
  let owner = null;
  if (f.get("grant_type") === "authorization_code") {
    const e = codes.get(f.get("code"));
    codes.delete(f.get("code"));
    if (!e || e.who !== who || e.redirectUri !== f.get("redirect_uri")) return send(res, 400, { error: "invalid_grant" });
    const challenge = b64url(
      createHash("sha256")
        .update(f.get("code_verifier") ?? "")
        .digest(),
    );
    if (challenge !== e.challenge) return send(res, 400, { error: "invalid_grant", error_description: "PKCE" });
    owner = who;
  } else if (f.get("grant_type") === "refresh_token") {
    owner = refreshTokens.get(f.get("refresh_token")) ?? null;
    if (owner !== who) return send(res, 400, { error: "invalid_grant" });
    stats.refreshed++;
  } else return send(res, 400, { error: "unsupported_grant_type" });
  const access = token();
  accessTokens.set(access, { who, until: Date.now() + 30_000 });
  const out = { access_token: access, token_type: "Bearer", expires_in: 30, scope: f.get("scope") ?? "" };
  if (f.get("grant_type") === "authorization_code") {
    const r = token();
    refreshTokens.set(r, who);
    out.refresh_token = r;
  }
  return send(res, 200, out);
}

function driveFile(id) {
  const f = files.get(id);
  return f && { id, name: f.name, trashed: !!f.trashed, webViewLink: `https://drive.example.com/file/d/${id}/view` };
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const path = url.pathname;
  try {
    // ------------------------------------------------ test hooks
    if (path === "/_files")
      return send(res, 200, {
        files: [...files.entries()].map(([id, f]) => ({
          id,
          who: f.who,
          name: f.name,
          type: f.type,
          size: f.bytes?.length ?? 0,
          parents: f.parents ?? [],
          folder: !!f.folder,
          text: f.type === "application/json" ? f.bytes.toString().slice(0, 200) : undefined,
        })),
        stats,
      });
    if (path === "/_revoke" && req.method === "POST") {
      refreshTokens.clear();
      accessTokens.clear();
      return send(res, 200, { ok: true });
    }
    if (path === "/_reset" && req.method === "POST") {
      files.clear();
      return send(res, 200, { ok: true });
    }

    // ------------------------------------------------ Google
    if (path === "/google/auth") return authorize(res, "google", url);
    if (path === "/google/token" && req.method === "POST") return tokenEndpoint(req, res, "google");
    if (path.startsWith("/google/")) {
      const who = bearer(req);
      if (who !== "google") return send(res, 401, { error: { code: 401, message: "Invalid Credentials" } });
      const api = path.slice("/google".length);
      if (api === "/drive/v3/about") return send(res, 200, { user: { emailAddress: CLIENTS.google.account, displayName: "Drive Tester" } });
      if (api === "/drive/v3/files" && req.method === "POST") {
        const meta = JSON.parse((await raw(req)).toString() || "{}");
        const id = `fld_${token().slice(0, 10)}`;
        files.set(id, { who, name: meta.name, type: meta.mimeType, folder: true, bytes: Buffer.alloc(0) });
        return send(res, 200, { id });
      }
      let m = /^\/drive\/v3\/files\/([^/]+)$/.exec(api);
      if (m && req.method === "GET") {
        const f = driveFile(decodeURIComponent(m[1]));
        return f ? send(res, 200, f) : send(res, 404, { error: { code: 404 } });
      }
      if (api === "/upload/drive/v3/files" && req.method === "POST" && url.searchParams.get("uploadType") === "multipart") {
        const boundary = /boundary=([^;]+)/.exec(req.headers["content-type"] ?? "")?.[1];
        const body = await raw(req);
        const parts = body.toString("latin1").split(`--${boundary}`);
        const meta = JSON.parse(parts[1].split("\r\n\r\n")[1]);
        const [head, ...rest] = parts[2].split("\r\n\r\n");
        const type = /Content-Type: ([^\r\n]+)/i.exec(head)?.[1];
        const content = Buffer.from(rest.join("\r\n\r\n").replace(/\r\n$/, ""), "latin1");
        const id = `file_${token().slice(0, 12)}`;
        files.set(id, { who, name: meta.name, type, bytes: content, parents: meta.parents });
        stats.uploads++;
        return send(res, 200, driveFile(id));
      }
      m = /^\/upload\/drive\/v3\/files\/([^/]+)$/.exec(api);
      if (m && req.method === "PATCH") {
        const id = decodeURIComponent(m[1]);
        const f = files.get(id);
        if (!f) return send(res, 404, { error: { code: 404 } });
        f.bytes = await raw(req);
        f.type = req.headers["content-type"];
        stats.uploads++;
        return send(res, 200, driveFile(id));
      }
      return send(res, 404, { error: { code: 404, message: `mock: no ${req.method} ${api}` } });
    }

    // ------------------------------------------------ Microsoft
    if (path === "/ms/authorize") return authorize(res, "ms", url);
    if (path === "/ms/token" && req.method === "POST") return tokenEndpoint(req, res, "ms");
    if (path.startsWith("/upload-session/") && req.method === "PUT") {
      const s = sessions.get(path.split("/")[2]);
      if (!s) return send(res, 404, {});
      const range = /bytes (\d+)-(\d+)\/(\d+)/.exec(req.headers["content-range"] ?? "");
      s.chunks.push(await raw(req));
      if (Number(range[2]) + 1 < Number(range[3])) return send(res, 202, { nextExpectedRanges: [`${Number(range[2]) + 1}-`] });
      const id = s.id;
      files.set(id, { who: "ms", name: s.name, type: "application/octet-stream", bytes: Buffer.concat(s.chunks) });
      stats.uploads++;
      return send(res, 201, { id, name: s.name, webUrl: `https://onedrive.example.com/${id}` });
    }
    if (path.startsWith("/graph/")) {
      const who = bearer(req);
      if (who !== "ms") return send(res, 401, { error: { code: "InvalidAuthenticationToken" } });
      const api = path.slice("/graph".length);
      if (api === "/me") return send(res, 200, { mail: CLIENTS.ms.account, displayName: "OneDrive Tester" });
      const m = /^\/me\/drive\/special\/approot:\/(.+):\/(content|createUploadSession)$/.exec(api);
      if (m) {
        const name = decodeURIComponent(m[1]);
        // Same name, same item: replacing keeps its id.
        const existing = [...files.entries()].find(([, f]) => f.who === "ms" && f.name === name)?.[0];
        const id = existing ?? `item_${token().slice(0, 12)}`;
        if (m[2] === "content" && req.method === "PUT") {
          files.set(id, { who: "ms", name, type: req.headers["content-type"], bytes: await raw(req) });
          stats.uploads++;
          return send(res, existing ? 200 : 201, { id, name, webUrl: `https://onedrive.example.com/${id}` });
        }
        if (m[2] === "createUploadSession" && req.method === "POST") {
          await raw(req);
          const sid = token().slice(0, 12);
          sessions.set(sid, { id, name, chunks: [] });
          return send(res, 200, { uploadUrl: `http://localhost:${PORT}/upload-session/${sid}` });
        }
      }
      return send(res, 404, { error: { code: "itemNotFound", message: `mock: no ${req.method} ${api}` } });
    }
    send(res, 404, { error: "not found" });
  } catch (err) {
    console.error(err);
    send(res, 500, { error: String(err) });
  }
}).listen(PORT, () => console.log(`mock cloud on http://localhost:${PORT}`));
