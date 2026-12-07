import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { aiTests, goals, goalSteps } from "@/db/schema";
import { AiError } from "@/lib/ai/chat";
import { markAnswer, wrapUpTest } from "@/lib/ai/study";
import { getCurrentSession } from "@/lib/auth/session";
import { limiters } from "@/lib/auth/rate-limit";
import { membershipRequiredResponse } from "@/lib/billing/membership";
import { points, sameText, type TestFeedback, type Verdict } from "@/lib/study/ai-study";
import {
  cheer,
  deadlineOf,
  GRACE_MS,
  maxAiTurns,
  miss,
  plainWrapUp,
  progressOf,
  questionsOf,
  stateOf,
  type Progress,
  type StepInfo,
  type TestRow,
} from "@/lib/study/tests";

/**
 * One AI test, taken one question at a time.
 *
 *   GET   -> { state }
 *   POST  { action: "answer", answer?, choice? } | { action: "hint" } | { action: "skip" }
 *         | { action: "time-up" } -> { feedback, state }
 *
 * Multiple-choice answers are marked here; written ones by the AI, which
 * may ask one follow-up about a half-right answer. Marking is part of the
 * test (its start was the AI use), but rate limited and capped per test.
 * A timed test ends when its time runs out: the questions left count as
 * skipped. A test on a goal's step marks the step learnt (80% or more) or
 * being learnt when it's finished.
 */

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("answer"), answer: z.string().max(2000).optional(), choice: z.number().int().min(0).max(5).optional() }),
  z.object({ action: z.literal("hint") }),
  z.object({ action: z.literal("skip") }),
  z.object({ action: z.literal("time-up") }),
]);

/** The goal step a test counts towards, as the test window shows it. */
async function stepInfo(row: TestRow): Promise<StepInfo> {
  if (!row.goalStepId) return null;
  const [s] = await db
    .select({ id: goalSteps.id, title: goalSteps.title, goalId: goalSteps.goalId, status: goalSteps.status })
    .from(goalSteps)
    .innerJoin(goals, eq(goals.id, goalSteps.goalId))
    .where(and(eq(goalSteps.id, row.goalStepId), eq(goals.userId, row.userId)));
  return s ?? null;
}

/** A finished test's score goes on its goal step: 80% or more masters it. */
async function recordOnStep(row: TestRow, score: number, total: number) {
  if (!row.goalStepId || total === 0) return;
  const share = score / total;
  const mastered = share >= 0.8;
  await db
    .update(goalSteps)
    .set({
      tests: sql`${goalSteps.tests} + 1`,
      bestScore: sql`greatest(coalesce(${goalSteps.bestScore}, 0), ${share})`,
      status: mastered ? "mastered" : sql`case when ${goalSteps.status} = 'mastered' then 'mastered' else 'learning' end`,
      masteredAt: mastered ? sql`coalesce(${goalSteps.masteredAt}, now())` : undefined,
    })
    .where(eq(goalSteps.id, row.goalStepId));
  await db.update(goals).set({ updatedAt: new Date() }).where(eq(goals.id, sql`(select goal_id from goal_steps where id = ${row.goalStepId})`));
}

/** Wrap up a finished test: the tutor's words (or plain ones), and its goal step. */
async function finish(row: TestRow, title: string, questions: ReturnType<typeof questionsOf>, progress: Progress) {
  const total = progress.results.reduce((n, r) => n + r.points, 0);
  let turns = 0;
  try {
    progress.wrapUp = await wrapUpTest(
      title,
      questions.map((qq, i) => ({ prompt: qq.prompt, verdict: progress.results[i]?.verdict ?? "skipped" })),
      total,
    );
    turns = 1;
  } catch {
    progress.wrapUp = plainWrapUp(questions, progress.results);
  }
  await recordOnStep(row, total, questions.length);
  return turns;
}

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
  return Response.json({ state: stateOf(l.row, undefined, undefined, await stepInfo(l.row)) });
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

  // Time's up: the questions left count as skipped.
  const deadline = deadlineOf(row);
  const late = !!deadline && Date.now() > deadline.getTime() + GRACE_MS;
  if (body.action === "time-up" || late) {
    if (!deadline) return Response.json({ error: "This test has no time limit." }, { status: 400 });
    if (Date.now() < deadline.getTime() - 3000) return Response.json({ error: "There's still time left." }, { status: 409 });
    const results = [...p.results];
    while (results.length < questions.length) results.push({ verdict: "skipped", points: 0, answer: "" });
    const progress: Progress = { ...p, index: questions.length, followUp: null, hinted: false, results, timedOut: true };
    const turns = await finish(row, row.title, questions, progress);
    const next = await save(row, progress, turns, true);
    const feedback: TestFeedback = {
      verdict: "skipped",
      text: `Time's up! ${questions.length - p.results.length === 1 ? "The last question counts" : `The ${questions.length - p.results.length} questions left count`} as skipped.`,
      answer: null,
    };
    return Response.json({ feedback, state: stateOf(next, questions, progress, await stepInfo(row)) });
  }

  if (body.action === "hint") {
    const progress = { ...p, hinted: true };
    const next = await save(row, progress, 0, false);
    const feedback: TestFeedback = { verdict: "hint", text: q.hint || "Read the question again slowly: what is it really asking?", answer: null };
    return Response.json({ feedback, state: stateOf(next, questions, progress, await stepInfo(row)) });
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
      return Response.json({ feedback, state: stateOf(next, questions, progress, await stepInfo(row)) });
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
  if (finished) turns += await finish(row, row.title, questions, progress);
  const next = await save(row, progress, turns, finished);
  const feedback: TestFeedback = { verdict, text, answer: verdict === "correct" ? null : q.answer };
  return Response.json({ feedback, state: stateOf(next, questions, progress, await stepInfo(row)) });
}
