// Unit checks for embeds (finding a board in a link, the iframe code) and
// LTI's JSON Web Tokens (signing and checking RS256, rejecting tampering).
//   npx tsx e2e/test-integrations-unit.ts
import { generateKeyPairSync } from "node:crypto";
import { boardIdFromUrl, embedHtml } from "../src/lib/boards/embed";
import { decodeJwt, signJwt, verifyRs256 } from "../src/lib/lti/jwt";

let passed = 0;
let failed = 0;
function check(label: string, cond: boolean, extra = "") {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL  ${label}${extra ? `  (${extra})` : ""}`);
  }
}

const O = "https://studiables.com";
check("a board link gives its id", boardIdFromUrl(`${O}/boards/abc123`, O) === "abc123");
check("an embed link does too", boardIdFromUrl(`${O}/embed/abc123?x=1`, O) === "abc123");
check("another site's link doesn't", boardIdFromUrl("https://evil.example/boards/abc123", O) === null);
check("other pages don't", boardIdFromUrl(`${O}/drawings/abc123`, O) === null && boardIdFromUrl("not a url", O) === null);
const html = embedHtml(O, "abc123", `Cells & "organelles" <b>`, 640, 400);
check(
  "the embed code is an iframe of the embed page",
  html.startsWith("<iframe") && html.includes(`src="${O}/embed/abc123"`) && /width="640"/.test(html) && /height="400"/.test(html),
  html,
);
check(
  "the title is escaped in the embed code",
  !html.includes("<b>") && html.includes("&amp;") && !/title="[^"]*"organelles/.test(html),
  html,
);

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const jwk = publicKey.export({ format: "jwk" });
const token = signJwt({ iss: "a", aud: "b", n: 1 }, pem, "k1");
const decoded = decodeJwt(token);
check(
  "a signed token decodes to its header and claims",
  decoded?.header.alg === "RS256" && decoded.header.kid === "k1" && decoded.claims.aud === "b",
);
check("and checks out with the public key", verifyRs256(token, jwk) && verifyRs256(token, publicKey));
const [h, b, s] = token.split(".");
const forged = `${h}.${Buffer.from(JSON.stringify({ iss: "a", aud: "b", n: 2 })).toString("base64url")}.${s}`;
check("changed claims don't check out", !verifyRs256(forged, jwk));
const other = generateKeyPairSync("rsa", { modulusLength: 2048 }).publicKey;
check("nor does another key", !verifyRs256(token, other));
const none = `${Buffer.from(JSON.stringify({ alg: "none" })).toString("base64url")}.${b}.`;
check("an unsigned (alg none) token is refused", !verifyRs256(none, jwk));
check("junk isn't a token", decodeJwt("junk") === null && decodeJwt("a.b") === null);

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
