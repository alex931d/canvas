import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { aiTests } from "@/db/schema";
import { AiError } from "@/lib/ai/chat";
import { markAnswer, wrapUpTest } from "@/lib/ai/study";
import { getCurrentSession } from "@/lib/auth/session";
import { limiters } from "@/lib/auth/rate-limit";
import { membershipRequiredResponse } from "@/lib/billing/membership";
import { points, sameText, type TestFeedback, type Verdict } from "@/lib/study/ai-study";
import { cheer, maxAiTurns, miss, plainWrapUp, progressOf, questionsOf, stateOf, type Progress, type TestRow } from "@/lib/study/tests";

/**
 * One AI test, taken one question at a time.
 *
 *   GET   -> { state }
 *   POST  { action: "answer", answer?, choice? } | { action: "hint" } | { action: "skip" }
 *         -> { feedback, state }
 *
 * Multiple-choice answers are marked here; written ones by the AI, which
 * may ask one follow-up about a half-right answer. Marking is part of the
 * test (its start was the AI use), but rate limited and capped per test.
 */

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("answer"), answer: z.string().max(2000).optional(), choice: z.number().int().min(0).max(5).optional() }),
  z.object({ action: z.literal("hint") }),
  z.object({ action: z.literal("skip") }),
]);

async function load(testId: string) {
  const { user } = await getCurrentSession();
  if (!user) return { error: Response.json({ error: "Sign in to take a test." }, { status: 401 }) } as const;
  if (!z.uuid().safeParse(testId).success) return { error: Response.json({ error: "Test not found." }, { status: 404 }) } as const;
  const [row] = await db.select().from(aiTests).where(and(eq(aiTests.id, testId), eq(aiTests.userId, user.id)));
  if (!row) return { error: Response.json({ error: "Test not found." }, { status: 404 }) } as const;
  return { user, row } as const;
}

export async function GET(_request: Request, ctx: RouteContext<"/api/tests/[id]">) {
  const { id } = await ctx.params;
  const l = await load(id);
  if (l.error) return l.error;
  return Response.json({ state: stateOf(l.row) });
}

async function save(row: TestRow, progress: Progress, extraTurns: number, finished: boolean) {
  const [next] = await db
    .update(aiTests)
    .set({
      progress,
      aiTurns: sql`${aiTests.aiTurns} + ${extraTurns}`,
      ...(finished ? { finishedAt: new Date() } : {}),
    })
    .where(eq(aiTests.id, row.id))
    .returning();
  return next;
}

export async function POST(request: Request, ctx: RouteContext<"/api/tests/[id]">) {
  const { id } = await ctx.params;
  const l = await load(id);
  if (l.error) return l.error;
  const { user, row } = l;
  const notMember = await membershipRequiredResponse(user.id, "AI tests");
  if (notMember) return notMember;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid body" }, { status: 400 });
  const body = parsed.data;

  const questions = questionsOf(row);
  const p = progressOf(row);
  const q = questions[p.index];
  if (!q) return Response.json({ error: "This test is finished." }, { status: 409 });

  if (body.action === "hint") {
    const progress = { ...p, hinted: true };
    const next = await save(row, progress, 0, false);
    const feedback: TestFeedback = { verdict: "hint", text: q.hint || "Read the question again slowly: what is it really asking?", answer: null };
    return Response.json({ feedback, state: stateOf(next, questions, progress) });
  }

  const limit = await limiters.aiTestTurnsByUser.consume(user.id);
  if (!limit.ok) {
    return Response.json(
      { error: `Slow down a little: try again in ${limit.retryAfter} seconds.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  let turns = 0;
  let verdict: Verdict;
  let text: string;
  let answerGiven = "";
  let score: number;

  if (body.action === "skip") {
    verdict = "skipped";
    score = 0;
    text = `Skipped. ${q.explain}`.trim();
  } else if (q.kind === "choice" && !p.followUp) {
    const chosen = body.choice !== undefined ? q.choices?.[body.choice] : undefined;
    if (chosen === undefined) return Response.json({ error: "Pick one of the options." }, { status: 400 });
    answerGiven = chosen;
    verdict = sameText(chosen, q.answer) ? "correct" : "wrong";
    score = points(verdict, p.hinted);
    text = `${verdict === "correct" ? cheer(p.index) : miss(p.index)} ${q.explain}`.trim();
  } else {
    answerGiven = (body.answer ?? "").trim();
    if (!answerGiven) return Response.json({ error: "Type your answer first." }, { status: 400 });
    if (row.aiTurns >= maxAiTurns(questions.length)) {
      return Response.json({ error: "This test has had a lot of answers. Skip this one or start a new test." }, { status: 429 });
    }
    let marking;
    try {
      marking = await markAnswer(q, answerGiven, { followUp: p.followUp });
    } catch (err) {
      if (err instanceof AiError) return Response.json({ error: err.message }, { status: err.status });
      console.error("[tests] marking", err);
      return Response.json({ error: "Marking failed unexpectedly. Try again." }, { status: 500 });
    }
    turns = 1;
    if (marking.followUp) {
      // Half right: one follow-up question before moving on.
      const progress = { ...p, followUp: marking.followUp };
      const next = await save(row, progress, turns, false);
      const feedback: TestFeedback = { verdict: "partly", text: marking.feedback, answer: null };
      return Response.json({ feedback, state: stateOf(next, questions, progress) });
    }
    if (p.followUp) {
      // The answer to a follow-up: right now counts ¾, otherwise it stays half right.
      verdict = marking.verdict === "correct" ? "correct" : "partly";
      score = verdict === "correct" ? 0.75 : 0.5;
    } else {
      verdict = marking.verdict;
      score = points(verdict, p.hinted);
    }
    text = marking.feedback;
  }

  const results = [...p.results, { verdict, points: score, answer: answerGiven }];
  const progress: Progress = { ...p, index: p.index + 1, followUp: null, hinted: false, results };
  const finished = progress.index >= questions.length;
  if (finished) {
    try {
      const total = results.reduce((n, r) => n + r.points, 0);
      progress.wrapUp = await wrapUpTest(
        row.title,
        questions.map((qq, i) => ({ prompt: qq.prompt, verdict: results[i]?.verdict ?? "skipped" })),
        total,
      );
      turns += 1;
    } catch {
      progress.wrapUp = plainWrapUp(questions, results);
    }
  }
  const next = await save(row, progress, turns, finished);
  const feedback: TestFeedback = { verdict, text, answer: verdict === "correct" ? null : q.answer };
  return Response.json({ feedback, state: stateOf(next, questions, progress) });
}
