import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { siteOrigin } from "@/lib/site-url";

/** Search engines may read the public pages; drawings, accounts and the API stay out. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection();
  const origin = await siteOrigin();
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/drawings/", "/local/", "/settings", "/admin", "/join/", "/workspaces", "/study", "/stats/"],
    },
    sitemap: `${origin}/sitemap.xml`,
  };
}
