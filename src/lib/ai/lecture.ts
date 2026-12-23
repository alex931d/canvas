import "server-only";

import { z } from "zod";
import { envValue } from "@/lib/env-value";
import { lecturePlanSchema, transcriptText, type LecturePlan, type Segment } from "@/lib/lecture/layout";
import { AiError, aiConfig, askAi, parseJsonReply } from "./chat";

/*
 * Lecture to board on the server: a few minutes of a lecture's sound
 * transcribed with times (speech-to-text), and the whole transcript turned
 * into a plan for the board (topics, equations, key words, flashcards).
 *
 * Transcription uses the provider's OpenAI-style /audio/transcriptions
 * endpoint (Groq's and OpenAI's Whisper models). Set its own provider with
 *   AI_TRANSCRIBE_BASE_URL, AI_TRANSCRIBE_API_KEY, AI_TRANSCRIBE_MODEL
 * (each falls back to the AI_ one). A provider without that endpoint (like
 * Gemini's) is asked through chat with the sound attached instead.
 */

export function transcribeConfig() {
  const ai = aiConfig();
  const baseUrl = (envValue("AI_TRANSCRIBE_BASE_URL") || ai.baseUrl).replace(/\/+$/, "");
  const apiKey = envValue("AI_TRANSCRIBE_API_KEY") || ai.apiKey;
  const model = envValue("AI_TRANSCRIBE_MODEL") || (/openai\.com/.test(baseUrl) ? "whisper-1" : "whisper-large-v3-turbo");
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\//.test(baseUrl + "/");
  return { baseUrl, apiKey, model, isLocal };
}

const segmentsSchema = z.array(z.object({ start: z.number().finite().min(0), end: z.number().finite().min(0), text: z.string() }));

/** A chunk's words with their times, shifted by where the chunk starts in the lecture. */
export async function transcribeChunk(wav: Blob, offset: number): Promise<Segment[]> {
  const c = transcribeConfig();
  if (!c.apiKey && !c.isLocal) {
    throw new AiError(
      "Transcribing isn't set up yet. Add an AI_API_KEY (or AI_TRANSCRIBE_API_KEY) to .env.local and restart the server.",
      503,
    );
  }
  const form = new FormData();
  form.set("file", wav, "lecture.wav");
  form.set("model", c.model);
  form.set("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "segment");
  let res: Response;
  try {
    res = await fetch(`${c.baseUrl}/audio/transcriptions`, {
      method: "POST",
      headers: c.apiKey ? { Authorization: `Bearer ${c.apiKey}` } : {},
      body: form,
      signal: AbortSignal.timeout(120_000),
    });
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "TimeoutError";
    throw new AiError(
      timedOut ? "Transcribing took too long. Try a shorter recording." : `Couldn't reach the transcriber at ${c.baseUrl}.`,
      504,
    );
  }
  if (res.status === 404 || res.status === 405) return transcribeByChat(wav, offset);
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    console.warn(`[transcriber] provider returned ${res.status}: ${detail}`);
    if (res.status === 401 || res.status === 403)
      throw new AiError("The transcription provider rejected the API key. Check AI_TRANSCRIBE_API_KEY (or AI_API_KEY).", 502);
    if (res.status === 429) throw new AiError("The transcriber has had a lot of requests. Wait a minute and try again.", 429);
    if (res.status === 413) throw new AiError("That piece of the recording was too big for the transcriber.", 413);
    if (res.status === 400 && /model/i.test(detail)) return transcribeByChat(wav, offset);
    throw new AiError(`The transcriber returned an error (${res.status}).`, 502);
  }
  const json = (await res.json().catch(() => null)) as { text?: string; segments?: unknown } | null;
  const parsed = segmentsSchema.safeParse(json?.segments);
  const segments = parsed.success ? parsed.data : json?.text ? [{ start: 0, end: 0, text: json.text }] : [];
  return shift(segments, offset);
}

/** For a provider without a speech-to-text endpoint: a model that listens, asked for the words with times. */
async function transcribeByChat(wav: Blob, offset: number): Promise<Segment[]> {
  const data = Buffer.from(await wav.arrayBuffer()).toString("base64");
  const reply = await askAi({
    name: "transcriber",
    system: `You transcribe a few minutes of a lecture word for word, for a student's notes on Studiables.
Reply with JSON only: {"segments": [{"start": 0.0, "end": 4.2, "text": "what was said"}, …]}
start and end are seconds from the beginning of this clip. Split at sentences, a few seconds each. Leave out silence and noise; write maths as it's said.`,
    user: [
      { type: "text", text: "Transcribe this clip." },
      { type: "input_audio", input_audio: { data, format: "wav" } },
    ],
    tooLong: "Transcribing took too long. Try a shorter recording.",
  });
  let raw: unknown;
  try {
    raw = parseJsonReply(reply);
  } catch {
    throw new AiError("The transcription couldn't be read. Try again.", 502);
  }
  const parsed = z.object({ segments: segmentsSchema }).safeParse(raw);
  if (!parsed.success) throw new AiError("The transcription didn't come back in the right shape. Try again.", 502);
  return shift(parsed.data.segments, offset);
}

function shift(segments: Segment[], offset: number): Segment[] {
  const r = (v: number) => Math.round(v * 100) / 100;
  return segments
    .map((s) => ({ start: r(s.start + offset), end: r(Math.max(s.start, s.end) + offset), text: s.text.trim() }))
    .filter((s) => s.text.length > 0);
}

const PLAN_SYSTEM = `You turn a lecture's transcript into study notes on a whiteboard, for a student on Studiables. Each line of the transcript starts with its time in the recording, [m:ss] or [h:mm:ss].

Reply with JSON only:
{"title": "the lecture's topic in a few words",
 "summary": "two or three sentences: what the lecture covers",
 "topics": [{"title": "a topic, a few words", "start": 312,
             "points": ["the main points, each one short sentence"],
             "equations": [{"latex": "v = f\\\\lambda", "note": "what it is, a few words", "at": 330}],
             "terms": [{"term": "a key word", "meaning": "what it means, one short sentence", "at": 40}]}],
 "cards": [{"front": "a question to test the student", "back": "its answer, short", "at": 20}]}

- topics: the lecture's sections in order, 3 to 10 of them; start is the second the topic begins (from the times in the transcript).
- points: 2 to 6 per topic, the things worth writing down, in plain words. No filler like "the lecturer says".
- equations: only ones actually given or derived, in LaTeX. terms: words the lecture defines.
- cards: 6 to 16 flashcards on the most important ideas.
- at / start: seconds, taken from the transcript's times.
Only use what's in the transcript.`;

/** The board's plan from a transcript. */
export async function planLecture(segments: readonly Segment[], hint = ""): Promise<LecturePlan> {
  const text = transcriptText(segments);
  if (!text.trim()) throw new AiError("Nothing could be heard in that recording.", 422);
  const reply = await askAi({
    name: "lecture planner",
    system: PLAN_SYSTEM,
    user: `${hint.trim() ? `The student says it's about: ${hint.trim().slice(0, 200)}\n\n` : ""}Transcript:\n${text}`,
    tooLong: "Making notes from the lecture took too long. Try a shorter recording.",
  });
  let raw: unknown;
  try {
    raw = parseJsonReply(reply);
  } catch {
    throw new AiError("The notes couldn't be read. Try again.", 502);
  }
  const parsed = lecturePlanSchema.safeParse(raw);
  if (!parsed.success) throw new AiError("The notes didn't come back in the right shape. Try again.", 502);
  const end = segments.length ? segments[segments.length - 1].end : 0;
  const clampT = (t: number) => Math.max(0, Math.min(t, end || t));
  const plan = parsed.data;
  return {
    ...plan,
    topics: plan.topics.map((t) => ({
      ...t,
      start: clampT(t.start),
      equations: t.equations.map((e) => ({ ...e, at: clampT(e.at) })),
      terms: t.terms.map((k) => ({ ...k, at: clampT(k.at) })),
    })),
    cards: plan.cards.map((c) => ({ ...c, at: clampT(c.at) })),
  };
}
