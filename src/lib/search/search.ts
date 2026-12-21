import "server-only";

import { and, desc, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { boardIndex, drawingMembers, drawings, workspaceMembers } from "@/db/schema";
import { mayReceive } from "@/lib/canvas/layers";
import { drawingRoleFrom } from "@/lib/workspaces/roles";

/*
 * Searching everything someone can open: their boards, boards shared with
 * them and their workspaces' boards, through the index the background
 * indexer keeps (src/lib/search/indexer.ts). Words match whole or in part,
 * so "photosyn" and "x^2" find things too. A viewer's results leave out
 * teacher notes and hidden answers, like the board itself does.
 */

export type SearchHit = {
  kind: "title" | "text" | "math" | "ink" | "diagram";
  text: string;
  /** Where the match is in `text`, for highlighting (-1: matched as words, not as typed). */
  at: number;
  length: number;
  box: { x: number; y: number; w: number; h: number } | null;
  elementId: string | null;
};
export type SearchResult = { drawingId: string; title: string; thumbnail: string | null; updatedAt: Date; hits: SearchHit[] };

const SNIPPET = 140;

export async function searchBoards(userId: string, query: string, limit = 30): Promise<SearchResult[]> {
  const q = query.trim().replace(/\s+/g, " ").slice(0, 100);
  if (q.length < 2) return [];
  const boards = await db
    .select({
      id: drawings.id,
      title: drawings.title,
      thumbnail: drawings.thumbnail,
      updatedAt: drawings.updatedAt,
      answersHidden: drawings.answersHidden,
      ownerId: drawings.userId,
      memberRole: drawingMembers.role,
      workspaceRole: workspaceMembers.role,
    })
    .from(drawings)
    .leftJoin(drawingMembers, and(eq(drawingMembers.drawingId, drawings.id), eq(drawingMembers.userId, userId)))
    .leftJoin(workspaceMembers, and(eq(workspaceMembers.workspaceId, drawings.workspaceId), eq(workspaceMembers.userId, userId)))
    .where(or(eq(drawings.userId, userId), isNotNull(drawingMembers.userId), isNotNull(workspaceMembers.userId)))
    .orderBy(desc(drawings.updatedAt))
    .limit(2000);
  if (!boards.length) return [];
  const byId = new Map(boards.map((b) => [b.id, b]));

  const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const words = sql`plainto_tsquery('simple', ${q})`;
  const rows = await db
    .select({
      drawingId: boardIndex.drawingId,
      kind: boardIndex.kind,
      layer: boardIndex.layer,
      elementId: boardIndex.elementId,
      text: boardIndex.text,
      box: boardIndex.box,
      rank: sql<number>`ts_rank(to_tsvector('simple', ${boardIndex.text}), ${words}) + case when ${boardIndex.text} ilike ${like} then 0.5 else 0 end + case when ${boardIndex.kind} = 'title' then 0.3 else 0 end`,
    })
    .from(boardIndex)
    .where(
      and(
        inArray(boardIndex.drawingId, [...byId.keys()]),
        sql`(to_tsvector('simple', ${boardIndex.text}) @@ ${words} or ${boardIndex.text} ilike ${like})`,
      ),
    )
    .orderBy(
      desc(
        sql`ts_rank(to_tsvector('simple', ${boardIndex.text}), ${words}) + case when ${boardIndex.text} ilike ${like} then 0.5 else 0 end`,
      ),
    )
    .limit(400);

  const results = new Map<string, SearchResult & { rank: number }>();
  for (const r of rows) {
    const b = byId.get(r.drawingId)!;
    const role =
      b.ownerId === userId ? "owner" : b.memberRole === "editor" || drawingRoleFrom(b.workspaceRole) === "editor" ? "editor" : "viewer";
    if (!mayReceive({ layer: r.layer === "sketch" ? undefined : r.layer }, { canEdit: role !== "viewer", answersHidden: b.answersHidden }))
      continue;
    let res = results.get(r.drawingId);
    if (!res) {
      res = { drawingId: b.id, title: b.title, thumbnail: b.thumbnail, updatedAt: b.updatedAt, hits: [], rank: r.rank };
      results.set(r.drawingId, res);
    }
    if (res.hits.length < 3 && !res.hits.some((h) => h.text === r.text && h.kind === r.kind)) res.hits.push(snippet(r, q));
  }
  return [...results.values()]
    .sort((a, b) => b.rank - a.rank || b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, limit)
    .map(({ rank: _r, ...rest }) => (void _r, rest));
}

/** The part of the text around the match. */
function snippet(r: { kind: SearchHit["kind"]; text: string; box: SearchHit["box"]; elementId: string | null }, q: string): SearchHit {
  const i = r.text.toLowerCase().indexOf(q.toLowerCase());
  const first = i >= 0 ? i : r.text.toLowerCase().indexOf(q.toLowerCase().split(" ")[0]);
  const from = Math.max(0, (first >= 0 ? first : 0) - 50);
  const cut = r.text.slice(from, from + SNIPPET);
  const text = `${from > 0 ? "…" : ""}${cut}${from + SNIPPET < r.text.length ? "…" : ""}`;
  const at = i >= 0 ? i - from + (from > 0 ? 1 : 0) : -1;
  return { kind: r.kind, text, at, length: i >= 0 ? q.length : 0, box: r.box, elementId: r.elementId };
}
