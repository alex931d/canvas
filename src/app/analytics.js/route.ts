import { connection } from "next/server";

/**
 * Starts the analytics tracker (Umami, see deploy/compose.yml) on every page.
 * The website ID is read when the site runs, not when it's built, so one
 * image works for any server: with no UMAMI_WEBSITE_ID this is an empty script.
 *
 * The tracker is served from /stats/ on this site, so it's first-party. Before
 * a visit is sent, ids in the address (drawings, invites, reset links) become
 * ":id", and search and hash are left out, so nothing private reaches it.
 */
export async function GET() {
  await connection(); // read the setting when asked, never at build time
  const id = process.env.UMAMI_WEBSITE_ID?.trim() ?? "";
  const body = /^[0-9a-f-]{36}$/i.test(id) ? tracker(id) : "";
  return new Response(body, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}

function tracker(websiteId: string): string {
  return `(function () {
  window.__studiablesBeforeSend = function (type, payload) {
    if (payload && typeof payload.url === "string") {
      payload.url = payload.url.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ":id").replace(/\\/[A-Za-z0-9_-]{20,}(?=\\/|$)/g, "/:id");
    }
    if (payload && typeof payload.referrer === "string") {
      payload.referrer = payload.referrer.replace(/[?#].*$/, "");
    }
    return payload;
  };
  var s = document.createElement("script");
  s.defer = true;
  s.src = "/stats/s.js";
  s.setAttribute("data-website-id", ${JSON.stringify(websiteId)});
  s.setAttribute("data-exclude-search", "true");
  s.setAttribute("data-exclude-hash", "true");
  s.setAttribute("data-before-send", "__studiablesBeforeSend");
  document.head.appendChild(s);
})();
`;
}
