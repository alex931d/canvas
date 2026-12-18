import { connection } from "next/server";
import { COURSES, courseSize } from "@/lib/learn/catalog";
import { COURSE_PRICE } from "@/lib/learn/types";
import { MEMBERSHIP } from "@/lib/billing/plan";
import { GUIDES, TOOLS } from "@/lib/reference/catalog";
import { siteOrigin } from "@/lib/site-url";

/** /llms.txt (llmstxt.org): a short map of the public site for AI assistants. */
export async function GET() {
  await connection();
  const origin = await siteOrigin();
  const link = (title: string, path: string, about: string) => `- [${title}](${origin}${path}): ${about}`;
  const text = [
    "# Studiables",
    "",
    `> An infinite canvas for notes, math and chemistry that works in the browser with no account. The membership (${MEMBERSHIP.price} ${MEMBERSHIP.per}) keeps drawings in an account and adds AI math checks, science tools, flashcards and drawing live with classmates.`,
    "",
    "Studiables is spelled with an i, and is not the same product as Studyable.",
    "",
    "## Free tools (no account)",
    ...TOOLS.map((t) => link(t.title, t.href, t.blurb)),
    link("All tools", "/tools", "every free calculator and reference page"),
    "",
    "## Guides",
    ...GUIDES.map((g) => link(g.title, g.href, g.blurb)),
    "",
    "## Courses",
    ...COURSES.map((c) => link(c.title, `/courses/${c.id}`, `${c.blurb} ${courseSize(c)}, ${COURSE_PRICE} once.`)),
    "",
    "## More",
    link("Home", "/", "what Studiables is, the canvas tools, free plan and membership"),
    link("Pricing", "/pricing", "free plan and membership compared"),
    link("Study guides", "/boards", "boards people published, free to open and copy"),
    link("AI assistants and API", "/assistants", "connect an assistant through the MCP server, or use the REST API"),
    "",
  ].join("\n");
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
