import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { drawings } from "@/db/schema";
import { limiters } from "@/lib/auth/rate-limit";
import { backUp, backupsOf, setAuto } from "@/lib/cloud/connections";
import { CloudError, isProvider } from "@/lib/cloud/providers";
import { authorizeDrawing } from "@/lib/collab/route-auth";
import { siteOrigin } from "@/lib/site-url";

/**
 * A board's backups to Google Drive and OneDrive.
 *
 *   GET    how each connected service's backup stands
 *   POST   multipart { provider, pdf, json }: back it up now (the browser
 *          makes the PDF and the .canvas.json; this puts them there)
 *   PATCH  { provider, auto }: back up by itself as the board changes
 *
 * Anyone who can open the board can keep a copy in their own storage.
 */

const MAX_FILE = 24 * 1024 * 1024;

export async function GET(_request: Request, ctx: RouteContext<"/api/drawings/[id]/cloud-backup">) {
  const { id } = await ctx.params;
  const auth = await authorizeDrawing(id, "view");
  if (auth instanceof Response) return auth;
  return Response.json({ backups: await backupsOf(auth.user.id, id) });
}

export async function PATCH(request: Request, ctx: RouteContext<"/api/drawings/[id]/cloud-backup">) {
  const { id } = await ctx.params;
  const auth = await authorizeDrawing(id, "view");
  if (auth instanceof Response) return auth;
  const parsed = z.object({ provider: z.string(), auto: z.boolean() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success || !isProvider(parsed.data.provider)) return Response.json({ error: "Invalid change." }, { status: 400 });
  try {
    await setAuto(auth.user.id, id, parsed.data.provider, parsed.data.auto);
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 409 });
  }
  return Response.json({ backups: await backupsOf(auth.user.id, id) });
}

export async function POST(request: Request, ctx: RouteContext<"/api/drawings/[id]/cloud-backup">) {
  const { id } = await ctx.params;
  const auth = await authorizeDrawing(id, "view");
  if (auth instanceof Response) return auth;
  if (!(await limiters.cloudByUser.consume(auth.user.id)).ok) {
    return Response.json({ error: "That's a lot of backups at once. Wait a minute." }, { status: 429 });
  }
  const form = await request.formData().catch(() => null);
  const provider = form?.get("provider");
  const pdf = form?.get("pdf");
  const json = form?.get("json");
  // The PDF is left out for an empty board.
  if (!isProvider(provider) || (pdf !== null && pdf !== undefined && !(pdf instanceof File)) || !(json instanceof File)) {
    return Response.json({ error: "Send the provider and the backup (and the PDF, if the board has anything on it)." }, { status: 400 });
  }
  if ((pdf instanceof File && pdf.size > MAX_FILE) || json.size > MAX_FILE) {
    return Response.json({ error: "This board is too big to back up this way. Download a backup instead." }, { status: 413 });
  }
  const [row] = await db.select({ title: drawings.title, version: drawings.version }).from(drawings).where(eq(drawings.id, id));
  if (!row) return Response.json({ error: "That board was deleted." }, { status: 404 });
  try {
    const status = await backUp({
      userId: auth.user.id,
      drawingId: id,
      provider,
      title: row.title,
      version: row.version,
      pdf: pdf instanceof File ? new Uint8Array(await pdf.arrayBuffer()) : null,
      json: new Uint8Array(await json.arrayBuffer()),
      origin: await siteOrigin(),
    });
    return Response.json({ backup: status });
  } catch (err) {
    const e = err instanceof CloudError ? err : new CloudError("Backing up failed.");
    return Response.json({ error: e.message, reconnect: e.reconnect }, { status: e.reconnect ? 401 : 502 });
  }
}
