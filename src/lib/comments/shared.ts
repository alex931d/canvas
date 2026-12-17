/**
 * Comments pinned to a place on a drawing, as the browser gets them (see
 * drawingComments in src/db/schema.ts and /api/drawings/[id]/comments).
 */

/** The longest comment, in characters. */
export const COMMENT_MAX = 2000;

export type PinComment = {
  id: string;
  /** The pin it replies to; null for the pin itself. */
  parentId: string | null;
  /** Who wrote it (null when their account is gone), their name and picture. */
  u: string | null;
  n: string;
  a: string | null;
  body: string;
  /** Where the pin is (world units); only pins have one. */
  x: number | null;
  y: number | null;
  /** When the thread was resolved, and who by; null while it's open. */
  resolvedAt: string | null;
  resolvedBy: string | null;
  ts: string;
  edited: boolean;
};

export type PinThread = PinComment & { replies: PinComment[] };

/** Pins with their replies (oldest first), newest pin first. */
export function threadsOf(comments: readonly PinComment[]): PinThread[] {
  const replies = new Map<string, PinComment[]>();
  for (const c of comments)
    if (c.parentId)
      replies.set(c.parentId, [...(replies.get(c.parentId) ?? []), c]);
  return comments
    .filter((c) => !c.parentId)
    .map((c) => ({
      ...c,
      replies: (replies.get(c.id) ?? []).sort((a, b) =>
        a.ts.localeCompare(b.ts),
      ),
    }))
    .sort((a, b) => b.ts.localeCompare(a.ts));
}
