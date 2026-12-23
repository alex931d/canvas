import { z } from "zod";
import { AiError } from "@/lib/ai/chat";
import { transcribeChunk } from "@/lib/ai/lecture";
import { limiters } from "@/lib/auth/rate-limit";
import { getCurrentSession } from "@/lib/auth/session";
import { withAiAllowance } from "@/lib/billing/ai-quota";
import { membershipRequiredResponse } from "@/lib/billing/membership";

/**
 * POST multipart { file: a WAV piece of a lecture (a few minutes), offset: where it
 * starts in seconds } -> { segments: [{ start, end, text }] } with lecture times.
 * Each piece spends one AI call of the allowance.
 */

/** Five minutes of 16 kHz 16-bit mono is 9.6 MB. */
const MAX_PIECE_BYTES = 12 * 1024 * 1024;
const offsetSchema = z.coerce
  .number()
  .finite()
  .min(0)
  .max(4 * 3600);

export async function POST(request: Request) {
  const { user } = await getCurrentSession();
  if (!user) return Response.json({ error: "Sign in to turn a lecture into a board." }, { status: 401 });
  const notMember = await membershipRequiredResponse(user.id, "Lecture to board");
  if (notMember) return notMember;
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_PIECE_BYTES + 64 * 1024) return Response.json({ error: "That piece of the recording is too big." }, { status: 413 });
  const limit = await limiters.lectureByUser.consume(user.id);
  if (!limit.ok) {
    return Response.json(
      { error: `You've transcribed a lot just now. Try again in ${limit.retryAfter} seconds.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Expected the recording as form data." }, { status: 400 });
  }
  const file = form.get("file");
  const offset = offsetSchema.safeParse(form.get("offset"));
  if (!(file instanceof Blob) || !offset.success)
    return Response.json({ error: "Missing the recording or where it starts." }, { status: 400 });
  if (file.size > MAX_PIECE_BYTES) return Response.json({ error: "That piece of the recording is too big." }, { status: 413 });
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const isWav = String.fromCharCode(...head.slice(0, 4)) === "RIFF" && String.fromCharCode(...head.slice(8, 12)) === "WAVE";
  if (!isWav) return Response.json({ error: "Expected a WAV piece of the recording." }, { status: 415 });

  return withAiAllowance(user.id, async () => {
    try {
      return Response.json({ segments: await transcribeChunk(new Blob([await file.arrayBuffer()], { type: "audio/wav" }), offset.data) });
    } catch (err) {
      if (err instanceof AiError) return Response.json({ error: err.message }, { status: err.status });
      console.error("[lecture/transcribe]", err);
      return Response.json({ error: "Transcribing failed unexpectedly." }, { status: 500 });
    }
  });
}
