import "server-only";

import { sql } from "drizzle-orm";
import { io } from "next/cache";
import { db } from "@/db";
import { avatarUrl } from "@/lib/profile/avatar";

/*
 * What a workspace shows besides its drawings: the study progress of the
 * people who chose to share it (goal steps mastered and test scores, week by
 * week), and a feed of what's happened lately. Call these only after
 * getWorkspace() has checked the signed-in person is in the workspace.
 *
 * Nobody's goals or scores are shown unless they turned sharing on for this
 * workspace (workspace_members.share_progress).
 */

export const WEEKS = 8;

type Rows<T> = { rows: T[] };
const rowsOf = <T>(r: unknown) => (r as Rows<T>).rows;

/** Monday 00:00 UTC of the week holding `d`. */
function weekStart(d: Date) {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
  return x;
}

export type MemberProgress = {
  userId: string;
  name: string;
  avatarUrl: string | null;
  goals: number;
  stepsMastered: number;
  stepsTotal: number;
  /** Mastered steps in each of the last WEEKS weeks, oldest first. */
  weekly: number[];
  tests: number;
  /** Average score (0–1) of their finished tests in those weeks, or null. */
  avgScore: number | null;
};

export type WorkspaceProgress = {
  /** Whether the signed-in person shares theirs. */
  sharing: boolean;
  sharers: number;
  members: number;
  /** The weeks' first days (yyyy-mm-dd), oldest first. */
  weeks: string[];
  mastered: number[];
  /** Average test score (0–1) each week, null with no tests. */
  scores: (number | null)[];
  testsPerWeek: number[];
  people: MemberProgress[];
};

export async function workspaceProgress(workspaceId: string, meId: string): Promise<WorkspaceProgress> {
  await io();
  const first = weekStart(new Date(Date.now() - (WEEKS - 1) * 7 * 86400_000));
  const weeks = Array.from({ length: WEEKS }, (_, i) => new Date(first.getTime() + i * 7 * 86400_000));
  const weekOf = (d: Date) => Math.floor((d.getTime() - first.getTime()) / (7 * 86400_000));

  const members = rowsOf<{ user_id: string; name: string; avatar_updated_at: Date | null; share_progress: boolean }>(
    await db.execute(sql`
      select m.user_id, u.name, u.avatar_updated_at, m.share_progress
      from workspace_members m join users u on u.id = m.user_id
      where m.workspace_id = ${workspaceId}
      order by u.name`),
  );
  const sharers = members.filter((m) => m.share_progress);
  const ids = sharers.map((m) => m.user_id);
  const empty: WorkspaceProgress = {
    sharing: !!members.find((m) => m.user_id === meId)?.share_progress,
    sharers: sharers.length,
    members: members.length,
    weeks: weeks.map((w) => w.toISOString().slice(0, 10)),
    mastered: weeks.map(() => 0),
    scores: weeks.map(() => null),
    testsPerWeek: weeks.map(() => 0),
    people: [],
  };
  if (!ids.length) return empty;
  const idList = sql.join(
    ids.map((id) => sql`${id}::uuid`),
    sql`, `,
  );

  const [steps, mastered, tests] = await Promise.all([
    db.execute(sql`
      select g.user_id, count(distinct g.id)::int as goals, count(s.id)::int as total,
             count(s.id) filter (where s.status = 'mastered')::int as mastered
      from goals g left join goal_steps s on s.goal_id = g.id
      where g.user_id in (${idList}) and g.status = 'active'
      group by g.user_id`),
    db.execute(sql`
      select g.user_id, s.mastered_at
      from goal_steps s join goals g on g.id = s.goal_id
      where g.user_id in (${idList}) and s.mastered_at >= ${first.toISOString()}`),
    db.execute(sql`
      select t.user_id, t.finished_at,
             jsonb_array_length(t.questions) as questions,
             (select coalesce(sum((r->>'points')::float), 0) from jsonb_array_elements(t.progress->'results') r) as points
      from ai_tests t
      where t.user_id in (${idList}) and t.finished_at >= ${first.toISOString()}`),
  ]);

  const stepRows = rowsOf<{ user_id: string; goals: number; total: number; mastered: number }>(steps);
  const masteredRows = rowsOf<{ user_id: string; mastered_at: Date | string }>(mastered);
  const testRows = rowsOf<{ user_id: string; finished_at: Date | string; questions: number; points: number }>(tests);

  const out = { ...empty };
  const scoreSum = weeks.map(() => 0);
  const people: MemberProgress[] = sharers.map((m) => ({
    userId: m.user_id,
    name: m.name,
    avatarUrl: avatarUrl(m.user_id, m.avatar_updated_at ? new Date(m.avatar_updated_at) : null),
    goals: 0,
    stepsMastered: 0,
    stepsTotal: 0,
    weekly: weeks.map(() => 0),
    tests: 0,
    avgScore: null,
  }));
  const byId = new Map(people.map((p) => [p.userId, p]));
  for (const r of stepRows) {
    const p = byId.get(r.user_id);
    if (!p) continue;
    p.goals = Number(r.goals);
    p.stepsTotal = Number(r.total);
    p.stepsMastered = Number(r.mastered);
  }
  for (const r of masteredRows) {
    const w = weekOf(new Date(r.mastered_at));
    if (w < 0 || w >= WEEKS) continue;
    out.mastered[w]++;
    const p = byId.get(r.user_id);
    if (p) p.weekly[w]++;
  }
  const personScores = new Map<string, number[]>();
  for (const r of testRows) {
    const q = Number(r.questions);
    if (!q) continue;
    const score = Math.max(0, Math.min(1, Number(r.points) / q));
    const w = weekOf(new Date(r.finished_at));
    if (w >= 0 && w < WEEKS) {
      out.testsPerWeek[w]++;
      scoreSum[w] += score;
    }
    personScores.set(r.user_id, [...(personScores.get(r.user_id) ?? []), score]);
  }
  out.mastered = [...out.mastered];
  out.scores = out.testsPerWeek.map((n, i) => (n ? scoreSum[i] / n : null));
  for (const p of people) {
    const s = personScores.get(p.userId) ?? [];
    p.tests = s.length;
    p.avgScore = s.length ? s.reduce((a, b) => a + b, 0) / s.length : null;
  }
  out.people = people.sort((a, b) => b.stepsMastered - a.stepsMastered || a.name.localeCompare(b.name));
  return out;
}

export type ActivityItem = {
  kind: "edit" | "drawing" | "joined" | "mastered" | "test";
  at: string;
  who: string;
  avatarUrl: string | null;
  /** The words after the name. */
  what: string;
  /** The drawing or goal it's about, when there's one to open. */
  href: string | null;
};

/** What's happened in the workspace lately, newest first. */
export async function workspaceActivity(workspaceId: string, limit = 25): Promise<ActivityItem[]> {
  await io();
  const since = new Date(Date.now() - 30 * 86400_000).toISOString();
  const [edits, made, joined, mastered, tests] = await Promise.all([
    db.execute(sql`
      select d.id, d.title, c.user_id, u.name, u.avatar_updated_at, count(*)::int as changes, max(c.created_at) as at
      from drawing_changes c
      join drawings d on d.id = c.drawing_id
      left join users u on u.id = c.user_id
      where d.workspace_id = ${workspaceId} and c.created_at >= ${since}
      group by d.id, d.title, c.user_id, u.name, u.avatar_updated_at, date_trunc('hour', c.created_at)
      order by at desc limit ${limit}`),
    db.execute(sql`
      select d.id, d.title, d.user_id, u.name, u.avatar_updated_at, d.created_at as at
      from drawings d left join users u on u.id = d.user_id
      where d.workspace_id = ${workspaceId} and d.created_at >= ${since}
      order by d.created_at desc limit ${limit}`),
    db.execute(sql`
      select m.user_id, u.name, u.avatar_updated_at, m.role, m.created_at as at
      from workspace_members m join users u on u.id = m.user_id
      where m.workspace_id = ${workspaceId} and m.created_at >= ${since}
      order by m.created_at desc limit ${limit}`),
    db.execute(sql`
      select g.user_id, u.name, u.avatar_updated_at, s.title, g.title as goal, s.mastered_at as at
      from goal_steps s join goals g on g.id = s.goal_id join users u on u.id = g.user_id
      join workspace_members m on m.user_id = g.user_id and m.workspace_id = ${workspaceId} and m.share_progress
      where s.mastered_at >= ${since}
      order by s.mastered_at desc limit ${limit}`),
    db.execute(sql`
      select t.user_id, u.name, u.avatar_updated_at, t.title, t.finished_at as at,
             jsonb_array_length(t.questions) as questions,
             (select coalesce(sum((r->>'points')::float), 0) from jsonb_array_elements(t.progress->'results') r) as points
      from ai_tests t join users u on u.id = t.user_id
      join workspace_members m on m.user_id = t.user_id and m.workspace_id = ${workspaceId} and m.share_progress
      where t.finished_at >= ${since}
      order by t.finished_at desc limit ${limit}`),
  ]);
  type Who = { user_id: string | null; name: string | null; avatar_updated_at: Date | string | null };
  const who = (r: Who) => ({
    who: r.name ?? "Someone",
    avatarUrl: r.user_id ? avatarUrl(r.user_id, r.avatar_updated_at ? new Date(r.avatar_updated_at) : null) : null,
  });
  const iso = (d: Date | string) => new Date(d).toISOString();
  const items: ActivityItem[] = [
    ...rowsOf<Who & { id: string; title: string; changes: number; at: Date }>(edits).map((r) => ({
      kind: "edit" as const,
      at: iso(r.at),
      ...who(r),
      what: `edited “${r.title}”${Number(r.changes) > 1 ? ` (${r.changes} changes)` : ""}`,
      href: `/drawings/${r.id}`,
    })),
    ...rowsOf<Who & { id: string; title: string; at: Date }>(made).map((r) => ({
      kind: "drawing" as const,
      at: iso(r.at),
      ...who(r),
      what: `added the drawing “${r.title}”`,
      href: `/drawings/${r.id}`,
    })),
    ...rowsOf<Who & { role: string; at: Date }>(joined).map((r) => ({
      kind: "joined" as const,
      at: iso(r.at),
      ...who(r),
      what: r.role === "owner" ? "made the workspace" : "joined the workspace",
      href: null,
    })),
    ...rowsOf<Who & { title: string; goal: string; at: Date }>(mastered).map((r) => ({
      kind: "mastered" as const,
      at: iso(r.at),
      ...who(r),
      what: `mastered “${r.title}” in ${r.goal}`,
      href: null,
    })),
    ...rowsOf<Who & { title: string; at: Date; questions: number; points: number }>(tests).map((r) => ({
      kind: "test" as const,
      at: iso(r.at),
      ...who(r),
      what: `scored ${Number(r.questions) ? Math.round((Number(r.points) / Number(r.questions)) * 100) : 0}% on a test: ${r.title}`,
      href: null,
    })),
  ];
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

export type WorkspaceCardStats = {
  /** Edits on each of the last 14 days, oldest first. */
  daily: number[];
  lastActive: string | null;
  people: { userId: string; name: string; avatarUrl: string | null }[];
};

/** For the list of workspaces: two weeks of edits, when it was last busy, and a few faces. */
export async function workspaceCardStats(ids: string[]): Promise<Map<string, WorkspaceCardStats>> {
  await io();
  const out = new Map<string, WorkspaceCardStats>(ids.map((id) => [id, { daily: Array(14).fill(0), lastActive: null, people: [] }]));
  if (!ids.length) return out;
  const idList = sql.join(
    ids.map((id) => sql`${id}::uuid`),
    sql`, `,
  );
  const today = new Date();
  const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) - 13 * 86400_000);
  const [edits, active, people] = await Promise.all([
    db.execute(sql`
      select d.workspace_id, date_trunc('day', c.created_at at time zone 'UTC') as day, count(*)::int as n
      from drawing_changes c join drawings d on d.id = c.drawing_id
      where d.workspace_id in (${idList}) and c.created_at >= ${start.toISOString()}
      group by 1, 2`),
    db.execute(sql`select workspace_id, max(updated_at) as at from drawings where workspace_id in (${idList}) group by 1`),
    db.execute(sql`
      select * from (
        select m.workspace_id, m.user_id, u.name, u.avatar_updated_at,
               row_number() over (partition by m.workspace_id order by case m.role when 'owner' then 0 when 'admin' then 1 else 2 end, m.created_at) as k
        from workspace_members m join users u on u.id = m.user_id
        where m.workspace_id in (${idList})
      ) x where k <= 5`),
  ]);
  for (const r of rowsOf<{ workspace_id: string; day: Date | string; n: number }>(edits)) {
    const s = out.get(r.workspace_id);
    const i = Math.round((new Date(`${String(r.day instanceof Date ? r.day.toISOString() : r.day).slice(0, 10)}T00:00:00Z`).getTime() - start.getTime()) / 86400_000);
    if (s && i >= 0 && i < 14) s.daily[i] += Number(r.n);
  }
  for (const r of rowsOf<{ workspace_id: string; at: Date | string | null }>(active)) {
    const s = out.get(r.workspace_id);
    if (s && r.at) s.lastActive = new Date(r.at).toISOString();
  }
  for (const r of rowsOf<{ workspace_id: string; user_id: string; name: string; avatar_updated_at: Date | string | null }>(people)) {
    out.get(r.workspace_id)?.people.push({
      userId: r.user_id,
      name: r.name,
      avatarUrl: avatarUrl(r.user_id, r.avatar_updated_at ? new Date(r.avatar_updated_at) : null),
    });
  }
  return out;
}
