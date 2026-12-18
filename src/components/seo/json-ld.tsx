/**
 * Structured data for search engines (schema.org JSON-LD). `<` is escaped so
 * text in the data can't close the script tag.
 */
export function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

/** The site's own address for structured data: APP_URL in production, relative otherwise. */
export const siteUrl = (path = "/") => `${(process.env.APP_URL ?? "").trim().replace(/\/+$/, "")}${path}`;

export const ORGANIZATION = {
  "@type": "Organization",
  "@id": siteUrl("/#organization"),
  name: "Studiables",
  url: siteUrl("/"),
  logo: siteUrl("/icons/icon-512.png"),
};
