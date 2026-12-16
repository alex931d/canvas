import { connection } from "next/server";
import { boardThumbnail } from "@/lib/boards/published";

/** A public board's picture: for the gallery's cards and for link previews. */
export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/public/boards/[id]/thumbnail">,
) {
  await connection();
  const pic = await boardThumbnail((await ctx.params).id);
  if (!pic) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(pic.bytes), {
    headers: {
      "Content-Type": pic.type,
      "Cache-Control": "public, max-age=600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
