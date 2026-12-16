import { and, eq, sql } from "drizzle-orm";
import { connection } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { assets } from "@/db/schema";
import { publicBoard, showsAsset } from "@/lib/boards/published";
import { parseRange } from "@/lib/http/range";

/**
 * A picture or video on a public board, for anyone: only files that board's
 * snapshot shows, and only while it's published. Range requests are served
 * a piece at a time, like the private route (src/app/api/assets/[id]).
 */

const HEADERS = {
  "Accept-Ranges": "bytes",
  "Cache-Control": "public, max-age=3600",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(
  request: Request,
  ctx: RouteContext<"/api/public/boards/[id]/assets/[assetId]">,
) {
  await connection();
  const { id, assetId } = await ctx.params;
  if (!z.uuid().safeParse(assetId).success)
    return new Response("Not found", { status: 404 });
  const board = await publicBoard(id);
  if (!board || !showsAsset(board, assetId))
    return new Response("Not found", { status: 404 });
  const mine = and(
    eq(assets.id, assetId),
    eq(assets.drawingId, board.drawingId),
  );

  const [meta] = await db
    .select({ mimeType: assets.mimeType, byteSize: assets.byteSize })
    .from(assets)
    .where(mine);
  if (!meta) return new Response("Not found", { status: 404 });
  const rangeHeader = request.headers.get("range");
  const range = rangeHeader ? parseRange(rangeHeader, meta.byteSize) : null;
  if (range === "invalid")
    return new Response(null, {
      status: 416,
      headers: { ...HEADERS, "Content-Range": `bytes */${meta.byteSize}` },
    });
  if (range) {
    const length = range.end - range.start + 1;
    const [row] = await db
      .select({
        chunk: sql<Buffer>`substring(${assets.bytes} from ${range.start + 1}::int for ${length}::int)`,
      })
      .from(assets)
      .where(mine);
    return new Response(new Uint8Array(row.chunk), {
      status: 206,
      headers: {
        ...HEADERS,
        "Content-Type": meta.mimeType,
        "Content-Length": String(row.chunk.byteLength),
        "Content-Range": `bytes ${range.start}-${range.start + row.chunk.byteLength - 1}/${meta.byteSize}`,
      },
    });
  }
  const [row] = await db
    .select({ bytes: assets.bytes })
    .from(assets)
    .where(mine);
  return new Response(new Uint8Array(row.bytes), {
    headers: {
      ...HEADERS,
      "Content-Type": meta.mimeType,
      "Content-Length": String(row.bytes.byteLength),
    },
  });
}
