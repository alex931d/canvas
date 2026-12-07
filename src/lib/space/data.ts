import "server-only";

import { and, asc, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { io } from "next/cache";
import { db } from "@/db";
import { aiTests, courses, drawings, flashcards, goals, goalSteps, studySpaces, workspaces } from "@/db/schema";
import { requireMember } from "@/lib/billing/membership";
import { DEFAULT_QUOTE, type Space } from "./shared";

/*
 * What the dashboard (the study space) shows, read in one go for the
 * signed-in member: the space's cover, title and line; courses; goals with
 * their steps; recent tests; flashcards; drawings; and this week's activity.
 */

export type CourseSummary = {
  id: string;
  name: string;
  icon: string;
  color: string;
  cover: string;
  drawings: number;
  goals: number;
  /** Steps mastered over steps, across its goals. */
  mastered: number;
  steps: number;
};

export type GoalStepView = {
  id: string;
  title: string;
  detail: string;
  status: "todo" | "learning" | "mastered";
  bestScore: number | null;
  tests: number;
};

export type GoalView = {
  id: string;
  title: string;
  why: string | null;
  targetDate: string | null;
  source: string;
  courseId: string | null;
  tutorNote: string | null;
  status: "active" | "done" | "archived";
  createdAt: Date;
  steps: GoalStepView[];
};

export type TestSummary = {
  id: string;
  title: string;
  score: number;
  total: number;
  timeLimit: number | null;
  /** Seconds from start to finish, when finished. */
  seconds: number | null;
  finished: boolean;
  createdAt: Date;
  drawingId: string | null;
  goalId: string | null;
};

export type DashboardDrawing = {
  id: string;
  title: string;
  thumbnail: string | null;
  updatedAt: Date;
  courseId: string | null;
  workspace: string | null;
  workspaceId: string | null;
  /** People it's shared with, and whether its invite link is on. */
  members: number;
  linkShared: boolean;
};

export function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || "My";
}

export async function getSpace(userId: string, name: string): Promise<Space & { version: number }> {
  const [row] = await db
    .select({ cover: studySpaces.cover, title: studySpaces.title, quote: studySpaces.quote, icon: studySpaces.icon, updatedAt: studySpaces.updatedAt })
    .from(studySpaces)
    .where(eq(studySpaces.userId, userId));
  return {
    cover: (row?.cover ?? "dusk") as Space["cover"],
    title: row?.title ?? `${firstName(name)}'s study space`,
    quote: row?.quote ?? DEFAULT_QUOTE,
    icon: row?.icon ?? "📚",
    version: row?.updatedAt.getTime() ?? 0,
  };
}

export async function listGoals(userId: string, opts: { status?: GoalView["status"][] } = {}): Promise<GoalView[]> {
  const rows = await db
    .select()
    .from(goals)
    .where(and(eq(goals.userId, userId), opts.status ? inArray(goals.status, opts.status) : undefined))
    .orderBy(desc(goals.createdAt));
  if (!rows.length) return [];
  const steps = await db
    .select()
    .from(goalSteps)
    .where(
      inArray(
        goalSteps.goalId,
        rows.map((r) => r.id),
      ),
    )
    .orderBy(asc(goalSteps.position));
  return rows.map((g) => ({
    id: g.id,
    title: g.title,
    why: g.why,
    targetDate: g.targetDate,
    source: g.source,
    courseId: g.courseId,
    tutorNote: g.tutorNote,
    status: g.status,
    createdAt: g.createdAt,
    steps: steps
      .filter((s) => s.goalId === g.id)
      .map((s) => ({ id: s.id, title: s.title, detail: s.detail, status: s.status, bestScore: s.bestScore, tests: s.tests })),
  }));
}

/** A test's score from its stored progress (½ points for half-right answers). */
function testScore(progress: unknown, questions: unknown) {
  const p = (progress ?? {}) as { results?: { points?: number }[]; index?: number };
  const total = Array.isArray(questions) ? questions.length : 0;
  const score = (p.results ?? []).reduce((n, r) => n + (typeof r.points === "number" ? r.points : 0), 0);
  return { score, total };
}

export async function recentTests(userId: string, limit = 6): Promise<TestSummary[]> {
  const rows = await db
    .select({
      id: aiTests.id,
      title: aiTests.title,
      progress: aiTests.progress,
      questions: aiTests.questions,
      timeLimit: aiTests.timeLimit,
      createdAt: aiTests.createdAt,
      finishedAt: aiTests.finishedAt,
      drawingId: aiTests.drawingId,
      goalId: goalSteps.goalId,
    })
    .from(aiTests)
    .leftJoin(goalSteps, eq(goalSteps.id, aiTests.goalStepId))
    .where(and(eq(aiTests.userId, userId), isNotNull(aiTests.finishedAt)))
    .orderBy(desc(aiTests.createdAt))
    .limit(limit);
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    ...testScore(r.progress, r.questions),
    timeLimit: r.timeLimit,
    seconds: r.finishedAt ? Math.max(0, Math.round((r.finishedAt.getTime() - r.createdAt.getTime()) / 1000)) : null,
    finished: !!r.finishedAt,
    createdAt: r.createdAt,
    drawingId: r.drawingId,
    goalId: r.goalId,
  }));
}

export async function listCourses(userId: string): Promise<CourseSummary[]> {
  const rows = await db.select().from(courses).where(eq(courses.userId, userId)).orderBy(asc(courses.position), asc(courses.createdAt));
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [drawingCounts, goalRows] = await Promise.all([
    db
      .select({ courseId: drawings.courseId, n: sql<number>`count(*)::int` })
      .from(drawings)
      .where(and(eq(drawings.userId, userId), inArray(drawings.courseId, ids)))
      .groupBy(drawings.courseId),
    db
      .select({
        courseId: goals.courseId,
        goals: sql<number>`count(distinct ${goals.id})::int`,
        steps: sql<number>`count(${goalSteps.id})::int`,
        mastered: sql<number>`count(${goalSteps.id}) filter (where ${goalSteps.status} = 'mastered')::int`,
      })
      .from(goals)
      .leftJoin(goalSteps, eq(goalSteps.goalId, goals.id))
      .where(and(eq(goals.userId, userId), inArray(goals.courseId, ids), inArray(goals.status, ["active", "done"])))
      .groupBy(goals.courseId),
  ]);
  return rows.map((c) => {
    const g = goalRows.find((x) => x.courseId === c.id);
    return {
      id: c.id,
      name: c.name,
      icon: c.icon,
      color: c.color,
      cover: c.cover,
      drawings: drawingCounts.find((x) => x.courseId === c.id)?.n ?? 0,
      goals: g?.goals ?? 0,
      steps: g?.steps ?? 0,
      mastered: g?.mastered ?? 0,
    };
  });
}

/** Monday 00:00 of this week, in UTC (good enough for a weekly strip). */
function startOfWeek(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day);
  return d;
}

/** How much studying happened each day this week (tests finished, cards reviewed, drawings edited). */
async function weekActivity(userId: string) {
  const from = startOfWeek();
  const dayOf = (col: unknown) => sql<number>`(extract(isodow from ${col} at time zone 'UTC')::int - 1)`;
  const [t, c, d] = await Promise.all([
    db
      .select({ day: dayOf(aiTests.finishedAt), n: sql<number>`count(*)::int` })
      .from(aiTests)
      .where(and(eq(aiTests.userId, userId), gte(aiTests.finishedAt, from)))
      .groupBy(sql`1`),
    db
      .select({ day: dayOf(flashcards.lastReviewedAt), n: sql<number>`count(*)::int` })
      .from(flashcards)
      .where(and(eq(flashcards.userId, userId), gte(flashcards.lastReviewedAt, from)))
      .groupBy(sql`1`),
    db
      .select({ day: dayOf(drawings.updatedAt), n: sql<number>`count(*)::int` })
      .from(drawings)
      .where(and(eq(drawings.userId, userId), gte(drawings.updatedAt, from)))
      .groupBy(sql`1`),
  ]);
  return Array.from({ length: 7 }, (_, day) => ({
    tests: t.find((r) => r.day === day)?.n ?? 0,
    cards: c.find((r) => r.day === day)?.n ?? 0,
    drawings: d.find((r) => r.day === day)?.n ?? 0,
  }));
}

export async function dashboardData() {
  await io();
  const user = await requireMember();
  const [space, courseList, goalList, tests, cards, drawingRows, week, decks] = await Promise.all([
    getSpace(user.id, user.name),
    listCourses(user.id),
    listGoals(user.id, { status: ["active", "done"] }),
    recentTests(user.id),
    db
      .select({
        total: sql<number>`count(*)::int`,
        due: sql<number>`count(*) filter (where ${flashcards.dueAt} <= now())::int`,
      })
      .from(flashcards)
      .where(eq(flashcards.userId, user.id))
      .then((r) => r[0] ?? { total: 0, due: 0 }),
    db
      .select({
        id: drawings.id,
        title: drawings.title,
        thumbnail: drawings.thumbnail,
        updatedAt: drawings.updatedAt,
        courseId: drawings.courseId,
        workspace: workspaces.name,
        workspaceId: drawings.workspaceId,
        members: sql<number>`(select count(*)::int from drawing_members where drawing_members.drawing_id = ${drawings.id})`,
        linkShared: sql<boolean>`${drawings.shareToken} is not null`,
      })
      .from(drawings)
      .leftJoin(workspaces, eq(workspaces.id, drawings.workspaceId))
      .where(eq(drawings.userId, user.id))
      .orderBy(desc(drawings.updatedAt))
      .limit(60),
    weekActivity(user.id),
    db
      .select({ deck: flashcards.deck, cards: sql<number>`count(*)::int` })
      .from(flashcards)
      .where(eq(flashcards.userId, user.id))
      .groupBy(flashcards.deck)
      .orderBy(desc(sql`max(${flashcards.createdAt})`))
      .limit(50),
  ]);
  return {
    user: { id: user.id, name: user.name },
    space,
    courses: courseList,
    goals: goalList,
    tests,
    cards,
    drawings: drawingRows as DashboardDrawing[],
    week,
    decks,
  };
}
export type DashboardData = Awaited<ReturnType<typeof dashboardData>>;
