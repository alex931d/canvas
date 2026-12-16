import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { listedBoardIds } from "@/lib/boards/published";
import { ELEMENTS } from "@/lib/chem/elements";
import { COURSES } from "@/lib/learn/catalog";
import { elementHref, GUIDES, TOOLS } from "@/lib/reference/catalog";
import { siteOrigin } from "@/lib/site-url";

/** The public pages, for search engines. The address comes from APP_URL when the site runs. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const origin = await siteOrigin();
  const pages: { path: string; priority: number }[] = [
    { path: "/welcome", priority: 1 },
    { path: "/pricing", priority: 0.8 },
    { path: "/assistants", priority: 0.8 },
    { path: "/courses", priority: 0.9 },
    ...COURSES.map((c) => ({ path: `/courses/${c.id}`, priority: 0.8 })),
    { path: "/tools", priority: 0.9 },
    ...TOOLS.map((t) => ({ path: t.href, priority: 0.9 })),
    ...GUIDES.map((g) => ({ path: g.href, priority: 0.8 })),
    ...ELEMENTS.map((el) => ({ path: elementHref(el), priority: 0.5 })),
    { path: "/boards", priority: 0.8 },
    { path: "/terms", priority: 0.2 },
  ];
  // Study guides people chose to list (link-only ones stay out).
  const boards = await listedBoardIds().catch(() => []);
  return [
    ...pages.map((p) => ({ url: `${origin}${p.path}`, priority: p.priority })),
    ...boards.map((b) => ({ url: `${origin}/boards/${b.id}`, priority: 0.6, lastModified: b.updatedAt })),
  ];
}
