import { connection } from "next/server";
import { handinFile } from "@/lib/lms/connections";

/** A handed-in PDF, for whoever has its link (a teacher, through Classroom). Never indexed. */
export async function GET(_req: Request, ctx: RouteContext<"/handin/[id]">) {
  await connection();
  const file = await handinFile((await ctx.params).id);
  if (!file)
    return new Response("This hand-in link isn't there any more.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${file.name.replace(/["\\\r\n]/g, "")}"`,
      "Cache-Control": "private, max-age=3600",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
