import "server-only";

/*
 * The small pages a launch shows inside the learning platform's frame. They
 * stand alone (no app shell, no scripts but the auto-submit for a deep
 * link), so they work in an iframe with Studiables' cookies blocked.
 */

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function ltiPage(title: string, body: string, status = 200): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · Studiables</title>
<style>
  :root { color-scheme: light; }
  body { margin: 0; font: 16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; color: #201f24; background: #f6f4ee; }
  main { max-width: 560px; margin: 0 auto; padding: 28px 20px; }
  .brand { font-weight: 700; color: #277c78; margin: 0 0 16px; }
  h1 { font-size: 24px; line-height: 1.2; margin: 0 0 8px; }
  p { margin: 0 0 14px; color: #3d3c42; }
  .muted { color: #6b6a72; font-size: 14px; }
  .button { display: inline-flex; align-items: center; gap: 8px; border: 0; border-radius: 10px; padding: 11px 18px; font: inherit; font-weight: 700; background: #201f24; color: #fff; text-decoration: none; cursor: pointer; }
  .button.secondary { background: #fff; color: #201f24; box-shadow: inset 0 0 0 1px #d9d5cb; }
  .row { display: flex; flex-wrap: wrap; gap: 10px; margin: 18px 0; }
  .card { background: #fff; border-radius: 14px; padding: 18px; box-shadow: 0 1px 2px rgba(0,0,0,.06); }
  label.choice { display: flex; gap: 10px; align-items: center; padding: 10px 12px; border-radius: 10px; cursor: pointer; }
  label.choice:hover { background: #f1efe8; }
  .list { display: grid; gap: 2px; max-height: 320px; overflow: auto; margin: 8px 0 16px; }
  h2 { font-size: 15px; margin: 16px 0 4px; }
  input[type=text] { width: 100%; box-sizing: border-box; font: inherit; padding: 9px 12px; border-radius: 10px; border: 1px solid #d9d5cb; }
  .error { color: #b13a2b; }
  :focus-visible { outline: 3px solid rgba(39,124,120,.45); outline-offset: 2px; }
</style></head><body><main><p class="brand">Studiables</p>${body}</main></body></html>`;
  return new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

export const errorPage = (message: string, status = 400) =>
  ltiPage(
    "Couldn't open Studiables",
    `<h1>Couldn't open Studiables</h1><p class="error" data-testid="lti-error">${esc(message)}</p>`,
    status,
  );

/** A page that posts `fields` to `action` straight away (how a deep link goes back to the platform). */
export function autoPost(action: string, fields: Record<string, string>): Response {
  const inputs = Object.entries(fields)
    .map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`)
    .join("");
  return ltiPage(
    "Adding it to your course",
    `<form method="post" action="${esc(action)}" id="back">${inputs}<p>Adding it to your course…</p><noscript><button class="button">Continue</button></noscript></form><script>document.getElementById("back").submit()</script>`,
  );
}
