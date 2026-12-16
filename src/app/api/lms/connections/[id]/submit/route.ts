import {
  clientOf,
  HANDIN_MAX_BYTES,
  recordSubmission,
} from "@/lib/lms/connections";
import { lmsRoute } from "@/lib/lms/route";

/**
 * POST (form): file (a PDF), courseId, assignmentId, courseName,
 * assignmentName, comment, drawingId. Hands the file in to the assignment.
 */
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/lms/connections/[id]/submit">,
) {
  const { id } = await ctx.params;
  return lmsRoute(async (userId) => {
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    const str = (k: string) => String(form?.get(k) ?? "").slice(0, 300);
    if (!(file instanceof File) || file.type !== "application/pdf")
      return Response.json({ error: "Send the PDF." }, { status: 400 });
    if (file.size > HANDIN_MAX_BYTES)
      return Response.json(
        { error: "That PDF is over 25 MB." },
        { status: 413 },
      );
    const courseId = str("courseId");
    const assignmentId = str("assignmentId");
    if (!/^[\w-]{1,40}$/.test(courseId) || !/^[\w-]{1,40}$/.test(assignmentId))
      return Response.json({ error: "Choose an assignment." }, { status: 400 });
    const { client, connection } = await clientOf(userId, id);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const name =
      file.name.replace(/[^\w .()-]+/g, "-").slice(0, 120) || "work.pdf";
    const url = await client.submit(
      courseId,
      assignmentId,
      { name, type: "application/pdf", bytes },
      str("comment").slice(0, 1000),
    );
    const drawingId = str("drawingId");
    await recordSubmission({
      userId,
      drawingId: /^[0-9a-f-]{36}$/.test(drawingId) ? drawingId : null,
      provider: connection.provider,
      courseName: str("courseName") || "Course",
      assignmentName: str("assignmentName") || "Assignment",
      url,
    });
    return Response.json({ ok: true, url });
  });
}
