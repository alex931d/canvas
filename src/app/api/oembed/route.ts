import { NextResponse } from "next/server";
import { publicBoard } from "@/lib/boards/published";
import { boardIdFromUrl, embedHtml } from "@/lib/boards/embed";
import { siteOrigin } from "@/lib/site-url";

/**
 * oEmbed (https://oembed.com) for published boards: GET
 * ?url=<a board's link>[&maxwidth=&maxheight=] -> a "rich" embed whose html
 * is an iframe of /embed/<id>. Notion (through Iframely), WordPress and
 * others look this up when a board's link is pasted. JSON only.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  if ((params.get("format") ?? "json") !== "json") {
    return NextResponse.json({ error: "Only JSON is offered." }, { status: 501 });
  }
  const origin = await siteOrigin();
  const id = boardIdFromUrl(params.get("url") ?? "", origin);
  const board = id ? await publicBoard(id) : null;
  if (!board) return NextResponse.json({ error: "That isn't a published board." }, { status: 404 });
  const maxW = Number(params.get("maxwidth")) || 800;
  const maxH = Number(params.get("maxheight")) || 0;
  const width = Math.min(800, maxW);
  const height = maxH ? Math.min(maxH, Math.round(width * 0.625)) : Math.round(width * 0.625);
  return NextResponse.json(
    {
      version: "1.0",
      type: "rich",
      provider_name: "Studiables",
      provider_url: origin,
      title: board.title,
      ...(board.author ? { author_name: board.author } : {}),
      html: embedHtml(origin, board.id, board.title, width, height),
      width,
      height,
      ...(board.thumbnail
        ? { thumbnail_url: `${origin}/api/public/boards/${board.id}/thumbnail`, thumbnail_width: 480, thumbnail_height: 300 }
        : {}),
      cache_age: 3600,
    },
    { headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=300" } },
  );
}
