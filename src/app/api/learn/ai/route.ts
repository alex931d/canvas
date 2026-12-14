import { z } from "zod";
import { AiError } from "@/lib/ai/chat";
import {
  askAboutLesson,
  lessonHint,
  markLessonAnswer,
  morePractice,
} from "@/lib/ai/learn";
import { limiters } from "@/lib/auth/rate-limit";
import { getCurrentSession } from "@/lib/auth/session";
import { lessonOf } from "@/lib/learn/catalog";
import { canOpenLesson } from "@/lib/learn/data";

/**
 * The AI inside a Learn lesson (see src/lib/ai/learn.ts). For people who own
 * the course, and for anyone on a course's free first lesson; rate limited.
 *
 *   POST { course, lesson, action: "hint", step, question, attempt? }   -> { text }
 *   POST { course, lesson, action: "mark", step, question, answer }     -> { correct, feedback }
 *   POST { course, lesson, action: "mark-extra", prompt, model, answer } -> the same, for an AI-made question
 *   POST { course, lesson, action: "ask", question, history }           -> { text }
 *   POST { course, lesson, action: "practice", avoid }                  -> { questions }
 */

const base = { course: z.string().max(40), lesson: z.string().max(80) };
const ref = {
  step: z.number().int().min(0).max(40),
  question: z.number().int().min(0).max(20),
};
const body = z.discriminatedUnion("action", [
  z.object({
    ...base,
    action: z.literal("hint"),
    ...ref,
    attempt: z.string().max(2000).optional(),
  }),
  z.object({
    ...base,
    action: z.literal("mark"),
    ...ref,
    answer: z.string().trim().min(1, "Write an answer first.").max(4000),
  }),
  z.object({
    ...base,
    action: z.literal("mark-extra"),
    prompt: z.string().max(1000),
    model: z.string().max(1500),
    answer: z.string().trim().min(1, "Write an answer first.").max(4000),
  }),
  z.object({
    ...base,
    action: z.literal("ask"),
    question: z.string().trim().min(1, "Type a question.").max(2000),
    history: z
      .array(
        z.object({
          role: z.enum(["user", "assistant"]),
          content: z.string().max(6000),
        }),
      )
      .max(12),
  }),
  z.object({
    ...base,
    action: z.literal("practice"),
    avoid: z.array(z.string().max(1000)).max(15),
  }),
]);

export async function POST(request: Request) {
  const { user } = await getCurrentSession();
  if (!user)
    return Response.json({ error: "Sign in to use the AI." }, { status: 401 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Bad request" },
      { status: 400 },
    );
  const b = parsed.data;
  const found = lessonOf(b.course, b.lesson);
  if (!found)
    return Response.json({ error: "There's no such lesson." }, { status: 404 });
  if (!(await canOpenLesson(user.id, b.course, b.lesson)))
    return Response.json(
      { error: "Buy the course to use the AI in this lesson." },
      { status: 402 },
    );
  const limit = await limiters.learnAiByUser.consume(user.id);
  if (!limit.ok)
    return Response.json(
      {
        error: `You're asking quickly! Wait ${limit.retryAfter} seconds and try again.`,
      },
      { status: 429 },
    );

  const { course, lesson } = found;
  // A chapter test is on your own: the AI only marks written answers.
  if (lesson.test && b.action !== "mark")
    return Response.json(
      { error: "The AI tutor sits out chapter tests. You've got this." },
      { status: 403 },
    );
  /** Hints are for practice; marking also covers the questions of a quiz. */
  const questionAt = (step: number, i: number, forMarking = false) => {
    const s = lesson.steps[step];
    if (s?.kind === "practice") return s.questions[i];
    if (forMarking && s?.kind === "quiz") return s.questions[i];
    return undefined;
  };
  try {
    if (b.action === "hint") {
      const q = questionAt(b.step, b.question);
      if (!q)
        return Response.json(
          { error: "There's no such question." },
          { status: 404 },
        );
      return Response.json({
        text: await lessonHint(course, lesson, {
          prompt: q.prompt,
          solution: q.solution,
          attempt: b.attempt,
        }),
      });
    }
    if (b.action === "mark") {
      const q = questionAt(b.step, b.question, true);
      if (!q)
        return Response.json(
          { error: "There's no such question." },
          { status: 404 },
        );
      const model = q.answer.type === "written" ? q.answer.model : q.solution;
      return Response.json(
        await markLessonAnswer(course, lesson, {
          prompt: q.prompt,
          model,
          answer: b.answer,
        }),
      );
    }
    if (b.action === "mark-extra")
      return Response.json(
        await markLessonAnswer(course, lesson, {
          prompt: b.prompt,
          model: b.model,
          answer: b.answer,
        }),
      );
    if (b.action === "ask")
      return Response.json({
        text: await askAboutLesson(course, lesson, b.history, b.question),
      });
    return Response.json({
      questions: await morePractice(course, lesson, b.avoid),
    });
  } catch (err) {
    if (err instanceof AiError)
      return Response.json({ error: err.message }, { status: err.status });
    console.error("[learn] AI failed:", err);
    return Response.json(
      { error: "The AI's answer didn't make sense. Try again." },
      { status: 502 },
    );
  }
}
