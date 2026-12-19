// A pretend LTI 1.3 platform (a learning platform like Canvas or Moodle) for the e2e tests.
//
//   GET  /jwks                 its public keys
//   GET  /start?...            a "course page" that starts a launch: posts the OIDC login to the tool.
//                              kind=resource|deep, sub, name, email, role=instructor|learner, link, client, deployment
//   GET  /auth                 the authorisation endpoint: signs an id_token and form-posts it to the tool
//   POST /deep-return          where the tool posts a deep-linking response (checked against the tool's JWKS)
//   GET  /_last                the last deep-linking response's content items
import http from "node:http";
import { createPublicKey, createSign, createVerify, generateKeyPairSync, randomUUID } from "node:crypto";

const PORT = Number(process.env.MOCK_LTI_PORT ?? 4047);
const TOOL = process.env.TOOL_URL ?? "http://localhost:3000";
const ISS = `http://localhost:${PORT}`;
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const KID = "mock-lti-key";
const jwk = { ...publicKey.export({ format: "jwk" }), kid: KID, alg: "RS256", use: "sig" };
let last = null;

const b64 = (v) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");
function sign(claims) {
  const head = b64({ alg: "RS256", typ: "JWT", kid: KID });
  const body = b64(claims);
  const s = createSign("RSA-SHA256").update(`${head}.${body}`).sign(privateKey).toString("base64url");
  return `${head}.${body}.${s}`;
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const autoPost = (action, fields) =>
  `<!doctype html><html><body><form id="f" method="post" action="${esc(action)}">${Object.entries(fields)
    .map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`)
    .join("")}<button>Go</button></form><script>document.getElementById("f").submit()</script></body></html>`;
const readBody = (req) =>
  new Promise((r) => {
    let d = "";
    req.on("data", (c) => (d += c));
    req.on("end", () => r(d));
  });

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, ISS);
    const send = (status, body, type = "application/json") => {
      res.writeHead(status, { "Content-Type": type });
      res.end(typeof body === "string" ? body : JSON.stringify(body));
    };
    if (url.pathname === "/jwks") return send(200, { keys: [jwk] });
    if (url.pathname === "/_last") return send(200, last ?? {});
    if (url.pathname === "/start") {
      const q = Object.fromEntries(url.searchParams);
      return send(
        200,
        autoPost(`${TOOL}/api/lti/login`, {
          iss: ISS,
          login_hint: b64(q),
          lti_message_hint: q.kind ?? "resource",
          target_link_uri: `${TOOL}/api/lti/launch`,
          client_id: q.client ?? "mock-client",
          lti_deployment_id: q.deployment ?? "dep-1",
        }),
        "text/html",
      );
    }
    if (url.pathname === "/auth") {
      const p = url.searchParams;
      const q = JSON.parse(Buffer.from(p.get("login_hint") ?? "", "base64url").toString() || "{}");
      const now = Math.floor(Date.now() / 1000);
      const deep = q.kind === "deep";
      const claims = {
        iss: ISS,
        aud: p.get("client_id"),
        sub: q.sub ?? "student-1",
        name: q.name ?? "Sam Student",
        email: q.email,
        iat: now,
        exp: now + 300,
        nonce: q.badNonce ? "wrong" : p.get("nonce"),
        "https://purl.imsglobal.org/spec/lti/claim/version": "1.3.0",
        "https://purl.imsglobal.org/spec/lti/claim/deployment_id": q.deployment ?? "dep-1",
        "https://purl.imsglobal.org/spec/lti/claim/message_type": deep ? "LtiDeepLinkingRequest" : "LtiResourceLinkRequest",
        "https://purl.imsglobal.org/spec/lti/claim/roles": [
          q.role === "instructor"
            ? "http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor"
            : "http://purl.imsglobal.org/vocab/lis/v2/membership#Learner",
        ],
        "https://purl.imsglobal.org/spec/lti/claim/context": { id: "course-1", title: "Chemistry 101" },
        ...(deep
          ? {
              "https://purl.imsglobal.org/spec/lti-dl/claim/deep_linking_settings": {
                deep_link_return_url: `${ISS}/deep-return`,
                accept_types: ["ltiResourceLink"],
                data: "dl-data",
              },
            }
          : {
              "https://purl.imsglobal.org/spec/lti/claim/resource_link": { id: randomUUID() },
              "https://purl.imsglobal.org/spec/lti/claim/custom": q.link ? { link: q.link } : {},
            }),
      };
      // A broken signature: change a character in the middle (the last one can be only padding bits).
      const signed = sign(claims);
      const at = signed.lastIndexOf(".") + 20;
      const token = q.badSignature ? signed.slice(0, at) + (signed[at] === "A" ? "B" : "A") + signed.slice(at + 1) : signed;
      return send(200, autoPost(p.get("redirect_uri"), { id_token: token, state: p.get("state") }), "text/html");
    }
    if (url.pathname === "/deep-return" && req.method === "POST") {
      const jwt = new URLSearchParams(await readBody(req)).get("JWT") ?? "";
      const [h, b, s] = jwt.split(".");
      const header = JSON.parse(Buffer.from(h, "base64url").toString());
      const keys = (await (await fetch(`${TOOL}/api/lti/jwks`)).json()).keys;
      const key = keys.find((k) => k.kid === header.kid);
      const ok =
        !!key &&
        createVerify("RSA-SHA256")
          .update(`${h}.${b}`)
          .verify(createPublicKey({ key, format: "jwk" }), Buffer.from(s, "base64url"));
      const claims = JSON.parse(Buffer.from(b, "base64url").toString());
      last = { verified: ok, claims };
      return send(200, `<!doctype html><p data-testid="returned">${ok ? "Added" : "Bad signature"}</p>`, "text/html");
    }
    send(404, { error: "not found" });
  })
  .listen(PORT, () => console.log(`mock lti on ${PORT}`));
