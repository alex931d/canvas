import {
  HANDIN_MAX_BYTES,
  recordSubmission,
  saveHandinFile,
} from "@/lib/lms/connections";
import { lmsRoute } from "@/lib/lms/route";
import { siteOrigin } from "@/lib/site-url";

/**
 * POST (form): file (a PDF), drawingId, to. Keeps the PDF behind a private
 * link (/handin/<code>) to hand in where a link is taken: Google Classroom's
 * share window, or anywhere else.
 */
export async function POST(request: Request) {
  return lmsRoute(async (userId) => {
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || file.type !== "application/pdf")
      return Response.json({ error: "Send the PDF." }, { status: 400 });
    if (file.size > HANDIN_MAX_BYTES)
      return Response.json(
        { error: "That PDF is over 25 MB." },
        { status: 413 },
      );
    const raw = String(form?.get("drawingId") ?? "");
    const drawingId = /^[0-9a-f-]{36}$/.test(raw) ? raw : null;
    const id = await saveHandinFile(
      userId,
      drawingId,
      file.name,
      new Uint8Array(await file.arrayBuffer()),
    );
    const url = `${await siteOrigin()}/handin/${id}`;
    if (String(form?.get("to")) === "classroom") {
      await recordSubmission({
        userId,
        drawingId,
        provider: "classroom",
        courseName: "Google Classroom",
        assignmentName: file.name.replace(/\.pdf$/i, ""),
        url,
      });
    }
    return Response.json({ id, url });
  });
}
