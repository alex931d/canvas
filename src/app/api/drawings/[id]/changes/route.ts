import { z } from "zod";
import { limiters } from "@/lib/auth/rate-limit";
import { CommitError, commitBatches } from "@/lib/collab/commit";
import { batchSchema } from "@/lib/collab/ops";
import { authorizeDrawing, clientIdSchema } from "@/lib/collab/route-auth";

/**
 * Apply batches of changes from one browser tab (see src/lib/collab/ops.ts
 * and src/lib/collab/commit.ts, which saves them).
 */

const MAX_BODY_BYTES = 24 * 1024 * 1024;
const bodySchema = z.object({
  clientId: clientIdSchema,
  batches: z.array(batchSchema).min(1).max(200),
});

export async function POST(request: Request, ctx: RouteContext<"/api/drawings/[id]/changes">) {
  const { id } = await ctx.params;
  const auth = await authorizeDrawing(id, "edit");
  if (auth instanceof Response) return auth;
  const { user } = auth;

  const limit = await limiters.changesByUser.consume(user.id);
  if (!limit.ok) {
    return Response.json(
      { error: "Too many changes at once. Retrying shortly." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY_BYTES) return Response.json({ error: "That change is too large to send." }, { status: 413 });
  let body: z.infer<typeof bodySchema>;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES)
      return Response.json({ error: "That change is too large to send." }, { status: 413 });
    const parsed = bodySchema.safeParse(JSON.parse(text));
    if (!parsed.success) {
      console.warn("[changes] rejected:", parsed.error.issues.slice(0, 3));
      return Response.json({ error: "Invalid changes." }, { status: 422 });
    }
    body = parsed.data;
  } catch {
    return Response.json({ error: "Expected JSON." }, { status: 400 });
  }

  try {
    const result = await commitBatches({
      drawingId: id,
      userId: user.id,
      clientId: body.clientId,
      batches: body.batches,
    });
    return Response.json({ versions: result.versions, version: result.version });
  } catch (err) {
    if (err instanceof CommitError) return Response.json({ error: err.message }, { status: err.status });
    console.error("[changes] failed", err);
    return Response.json({ error: "Couldn't save the change." }, { status: 500 });
  }
}
