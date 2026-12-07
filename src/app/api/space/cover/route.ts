import { eq } from "drizzle-orm";
import { db } from "@/db";
import { studySpaces } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth/session";
import { membershipRequiredResponse } from "@/lib/billing/membership";

/**
 * Your own cover picture for the study space.
 *
 *   GET   the picture (only to you)
 *   POST  multipart "file": a JPEG, PNG or WebP up to 2 MB (the editor
 *         shrinks it to 1600 px wide first). It becomes the cover.
 */

const MAX_BYTES = 2 * 1024 * 1024;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function GET() {
  const { user } = await getCurrentSession();
  if (!user) return new Response("Not found", { status: 404 });
  const [row] = await db
    .select({ bytes: studySpaces.coverImage, mime: studySpaces.coverMime })
    .from(studySpaces)
    .where(eq(studySpaces.userId, user.id));
  if (!row?.bytes || !row.mime) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(row.bytes), {
    headers: { "Content-Type": row.mime, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}

export async function POST(request: Request) {
  const { user } = await getCurrentSession();
  if (!user) return Response.json({ error: "Sign in to change your cover." }, { status: 401 });
  const notMember = await membershipRequiredResponse(user.id, "Study spaces");
  if (notMember) return notMember;
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Choose a picture." }, { status: 400 });
  if (!TYPES.has(file.type)) return Response.json({ error: "Use a JPEG, PNG or WebP picture." }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: "That picture is over 2 MB." }, { status: 413 });
  const bytes = Buffer.from(await file.arrayBuffer());
  // Check the bytes really are that kind of picture.
  const magic = bytes.subarray(0, 12);
  const ok =
    (file.type === "image/jpeg" && magic[0] === 0xff && magic[1] === 0xd8) ||
    (file.type === "image/png" && magic.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) ||
    (file.type === "image/webp" && magic.subarray(0, 4).toString() === "RIFF" && magic.subarray(8, 12).toString() === "WEBP");
  if (!ok) return Response.json({ error: "That file isn't a picture." }, { status: 400 });
  const now = new Date();
  await db
    .insert(studySpaces)
    .values({ userId: user.id, cover: "upload", coverImage: bytes, coverMime: file.type, updatedAt: now })
    .onConflictDoUpdate({ target: studySpaces.userId, set: { cover: "upload", coverImage: bytes, coverMime: file.type, updatedAt: now } });
  return Response.json({ ok: true, version: now.getTime() });
}
