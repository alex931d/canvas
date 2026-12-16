import { z } from "zod";
import { getCurrentSession } from "@/lib/auth/session";
import { lessonOf, passedTest } from "@/lib/learn/catalog";
import { issueIfComplete } from "@/lib/learn/certificates";
import { canOpenLesson, saveProgress } from "@/lib/learn/data";

/**
 * POST { course, lesson, step, answers, done } saves how far someone is
 * through a lesson (the furthest step only grows; answers merge). When
 * that finishes the course, the certificate is issued, and its id returned.
 */
const body = z.object({
  course: z.string().max(40),
  lesson: z.string().max(80),
  step: z.number().int().min(0).max(40),
  answers: z
    .record(z.string().regex(/^\d+\.\d+$/), z.boolean())
    .refine((a) => Object.keys(a).length <= 60),
  done: z.boolean(),
});

export async function POST(request: Request) {
  const { user } = await getCurrentSession();
  if (!user)
    return Response.json(
      { error: "Sign in to save your progress." },
      { status: 401 },
    );
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json({ error: "Bad request" }, { status: 400 });
  const b = parsed.data;
  const found = lessonOf(b.course, b.lesson);
  if (!found)
    return Response.json({ error: "There's no such lesson." }, { status: 404 });
  if (!(await canOpenLesson(user.id, b.course, b.lesson)))
    return Response.json(
      { error: "Buy the course to keep your progress." },
      { status: 402 },
    );
  const done = b.done && (!found.lesson.test || passedTest(found.lesson, b.answers));
  await saveProgress(user.id, b.course, b.lesson, {
    step: Math.min(b.step, found.lesson.steps.length - 1),
    answers: b.answers,
    // A chapter test is done only once passed.
    done,
  });
  const certificate = done ? await issueIfComplete(user.id, b.course) : null;
  return Response.json({ ok: true, certificate: certificate?.id ?? null });
}
