/**
 * Embedding a published board in another page (Notion, a blog, a school
 * site): an iframe of /embed/<id>, and oEmbed (/api/oembed) so sites that
 * look it up get the same iframe from the board's ordinary link.
 */

/** A published board's id, from its link (…/boards/<id> or …/embed/<id>), or null. */
export function boardIdFromUrl(url: string, origin: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.origin !== new URL(origin).origin) return null;
  const m = /^\/(?:boards|embed)\/([a-z0-9]{6,20})\/?$/.exec(u.pathname);
  return m ? m[1] : null;
}

/** The iframe that shows a board, sized as asked (within sensible bounds). */
export function embedHtml(origin: string, id: string, title: string, width = 800, height = 500): string {
  const w = Math.round(Math.min(2000, Math.max(240, width)));
  const h = Math.round(Math.min(2000, Math.max(200, height)));
  const t = title.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  return `<iframe src="${origin}/embed/${id}" width="${w}" height="${h}" style="border:0;border-radius:12px" title="${t}" loading="lazy" allowfullscreen></iframe>`;
}
