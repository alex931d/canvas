import "server-only";

import { forAudience, viewer } from "@/lib/canvas/layers";
import { createHash, randomBytes } from "node:crypto";
import {
  and,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  or,
  sql,
} from "drizzle-orm";
import { db } from "@/db";
import {
  assets,
  boardReports,
  drawings,
  publishedBoards,
  users,
  type PublishedBoard,
} from "@/db/schema";
import {
  assetIdsOf,
  normalizeDrawing,
  type CanvasElement,
} from "@/lib/canvas/schema";
import { snapshotOf, type BoardSnapshot, type PublishKind } from "./snapshot";

/*
 * Public boards: a member publishes a board (or one mind map or frame of it)
 * as a snapshot at /boards/<id>, listed in the gallery or link-only. People
 * can copy one into their own boards, and report one; three reports from
 * different people hide it until an admin looks.
 */

/** Reports from this many different people hide a board until it's reviewed. */
export const HIDE_AFTER_REPORTS = 3;
export const REPORT_REASONS = [
  "spam",
  "copied",
  "rude",
  "personal",
  "other",
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

const newCode = () => {
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
  return Array.from(randomBytes(10), (b) => alphabet[b % alphabet.length]).join(
    "",
  );
};

export type PublishInput = {
  kind: PublishKind;
  elementId?: string | null;
  title: string;
  description: string;
  subject: string;
  listed: boolean;
  showAuthor: boolean;
  thumbnail: string | null;
};

export type PublishResult =
  | { ok: true; board: PublishedBoard }
  | { ok: false; status: number; error: string };

/** Publish (or update) the owner's board. Takes the board as the server has it, not as the browser sends it. */
export async function publishBoard(
  userId: string,
  drawingId: string,
  input: PublishInput,
): Promise<PublishResult> {
  const [drawing] = await db
    .select({ userId: drawings.userId, data: drawings.data, answersHidden: drawings.answersHidden })
    .from(drawings)
    .where(eq(drawings.id, drawingId));
  if (!drawing)
    return { ok: false, status: 404, error: "There's no such board." };
  if (drawing.userId !== userId)
    return {
      ok: false,
      status: 403,
      error: "Only the board's owner can publish it.",
    };
  // The public gets what a viewer gets: no teacher notes, no hidden answers.
  const board = normalizeDrawing(drawing.data);
  const snapshot = snapshotOf(
    { ...board, elements: forAudience(board.elements, viewer(drawing.answersHidden)) },
    input.kind,
    input.elementId,
  );
  if (!snapshot) {
    return {
      ok: false,
      status: 400,
      error:
        input.kind === "board"
          ? "There's nothing on the board to publish yet."
          : "That part of the board isn't there any more.",
    };
  }
  const values = {
    kind: input.kind,
    elementId: input.kind === "board" ? null : (input.elementId ?? null),
    title: input.title,
    description: input.description,
    subject: input.subject,
    listed: input.listed,
    showAuthor: input.showAuthor,
    data: snapshot,
    thumbnail: input.thumbnail,
    updatedAt: new Date(),
  };
  const [row] = await db
    .insert(publishedBoards)
    .values({ id: newCode(), drawingId, userId, ...values })
    .onConflictDoUpdate({ target: publishedBoards.drawingId, set: values })
    .returning();
  return { ok: true, board: row };
}

export async function unpublishBoard(userId: string, drawingId: string) {
  const rows = await db
    .delete(publishedBoards)
    .where(
      and(
        eq(publishedBoards.drawingId, drawingId),
        eq(publishedBoards.userId, userId),
      ),
    )
    .returning({ id: publishedBoards.id });
  return rows.length > 0;
}

/** The owner's publication of a board, if any. */
export async function publicationOf(
  userId: string,
  drawingId: string,
): Promise<PublishedBoard | null> {
  const [row] = await db
    .select()
    .from(publishedBoards)
    .where(
      and(
        eq(publishedBoards.drawingId, drawingId),
        eq(publishedBoards.userId, userId),
      ),
    );
  return row ?? null;
}

export type PublicBoard = PublishedBoard & {
  author: string | null;
  snapshot: BoardSnapshot;
};

/** A board anyone may see: published and not taken down. */
export async function publicBoard(id: string): Promise<PublicBoard | null> {
  if (!/^[a-z0-9]{6,20}$/.test(id)) return null;
  const [row] = await db
    .select({ board: publishedBoards, name: users.name })
    .from(publishedBoards)
    .innerJoin(users, eq(users.id, publishedBoards.userId))
    .where(and(eq(publishedBoards.id, id), isNull(publishedBoards.hiddenAt)));
  if (!row) return null;
  return {
    ...row.board,
    author: row.board.showAuthor ? row.name : null,
    snapshot: row.board.data as BoardSnapshot,
  };
}

/** Count a visit (not the owner's own). */
export async function countView(id: string) {
  await db
    .update(publishedBoards)
    .set({ views: sql`${publishedBoards.views} + 1` })
    .where(eq(publishedBoards.id, id));
}

export type GalleryCard = Pick<
  PublishedBoard,
  "id" | "title" | "description" | "subject" | "kind" | "views" | "updatedAt"
> & {
  author: string | null;
  hasThumbnail: boolean;
};

export const GALLERY_PAGE = 24;

/** Listed boards for the gallery: newest or most viewed, searched by words and filtered by subject. */
export async function galleryBoards(opts: {
  q?: string;
  subject?: string;
  sort?: "new" | "popular";
  page?: number;
}) {
  const where = [
    eq(publishedBoards.listed, true),
    isNull(publishedBoards.hiddenAt),
  ];
  const q = opts.q?.trim().slice(0, 80);
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    where.push(
      or(
        ilike(publishedBoards.title, like),
        ilike(publishedBoards.description, like),
        ilike(publishedBoards.subject, like),
      )!,
    );
  }
  if (opts.subject)
    where.push(
      sql`lower(${publishedBoards.subject}) = ${opts.subject.toLowerCase()}`,
    );
  const page = Math.max(1, opts.page ?? 1);
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: publishedBoards.id,
        title: publishedBoards.title,
        description: publishedBoards.description,
        subject: publishedBoards.subject,
        kind: publishedBoards.kind,
        views: publishedBoards.views,
        updatedAt: publishedBoards.updatedAt,
        showAuthor: publishedBoards.showAuthor,
        name: users.name,
        hasThumbnail: sql<boolean>`${publishedBoards.thumbnail} is not null`,
      })
      .from(publishedBoards)
      .innerJoin(users, eq(users.id, publishedBoards.userId))
      .where(and(...where))
      .orderBy(
        opts.sort === "popular"
          ? desc(publishedBoards.views)
          : desc(publishedBoards.updatedAt),
        desc(publishedBoards.id),
      )
      .limit(GALLERY_PAGE)
      .offset((page - 1) * GALLERY_PAGE),
    db
      .select({ total: count() })
      .from(publishedBoards)
      .where(and(...where)),
  ]);
  const cards: GalleryCard[] = rows.map(({ showAuthor, name, ...r }) => ({
    ...r,
    author: showAuthor ? name : null,
  }));
  return {
    cards,
    total,
    page,
    pages: Math.max(1, Math.ceil(total / GALLERY_PAGE)),
  };
}

/** The subjects people publish under most, for the gallery's filter. */
export async function gallerySubjects(most = 12): Promise<string[]> {
  const rows = await db
    .select({
      subject: sql<string>`min(${publishedBoards.subject})`,
      n: count(),
    })
    .from(publishedBoards)
    .where(
      and(
        eq(publishedBoards.listed, true),
        isNull(publishedBoards.hiddenAt),
        sql`${publishedBoards.subject} <> ''`,
      ),
    )
    .groupBy(sql`lower(${publishedBoards.subject})`)
    .orderBy(desc(count()))
    .limit(most);
  return rows.map((r) => r.subject);
}

/** Listed boards for the sitemap. */
export async function listedBoardIds(): Promise<
  { id: string; updatedAt: Date }[]
> {
  return db
    .select({ id: publishedBoards.id, updatedAt: publishedBoards.updatedAt })
    .from(publishedBoards)
    .where(
      and(eq(publishedBoards.listed, true), isNull(publishedBoards.hiddenAt)),
    )
    .orderBy(desc(publishedBoards.updatedAt))
    .limit(5000);
}

/** A board's picture, decoded from its data URL. */
export async function boardThumbnail(
  id: string,
): Promise<{ type: string; bytes: Buffer } | null> {
  const [row] = await db
    .select({ thumbnail: publishedBoards.thumbnail })
    .from(publishedBoards)
    .where(and(eq(publishedBoards.id, id), isNull(publishedBoards.hiddenAt)));
  const m = row?.thumbnail
    ? /^data:(image\/(?:png|webp|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(
        row.thumbnail,
      )
    : null;
  return m ? { type: m[1], bytes: Buffer.from(m[2], "base64") } : null;
}

/** Report a board. One report per person; enough of them hide it. Returns whether it's now hidden. */
export async function reportBoard(
  boardId: string,
  reporter: string,
  reason: ReportReason,
  details: string,
) {
  const inserted = await db
    .insert(boardReports)
    .values({
      boardId,
      reporter: createHash("sha256")
        .update(reporter)
        .digest("hex")
        .slice(0, 32),
      reason,
      details: details.slice(0, 1000),
    })
    .onConflictDoNothing()
    .returning({ id: boardReports.id });
  const [{ open }] = await db
    .select({ open: count() })
    .from(boardReports)
    .where(
      and(eq(boardReports.boardId, boardId), isNull(boardReports.resolvedAt)),
    );
  if (open >= HIDE_AFTER_REPORTS) {
    await db
      .update(publishedBoards)
      .set({
        hiddenAt: new Date(),
        hiddenReason: "Hidden after reports, waiting for review.",
      })
      .where(
        and(eq(publishedBoards.id, boardId), isNull(publishedBoards.hiddenAt)),
      );
    return { counted: inserted.length > 0, hidden: true };
  }
  return { counted: inserted.length > 0, hidden: false };
}

/** Reported boards for the admin page, most reported first. */
export async function reportedBoards() {
  return db
    .select({
      id: publishedBoards.id,
      title: publishedBoards.title,
      hiddenAt: publishedBoards.hiddenAt,
      reports: count(boardReports.id),
      reasons: sql<string[]>`array_agg(distinct ${boardReports.reason})`,
      details: sql<
        string[]
      >`array_remove(array_agg(${boardReports.details}), '')`,
      owner: users.email,
    })
    .from(boardReports)
    .innerJoin(publishedBoards, eq(publishedBoards.id, boardReports.boardId))
    .innerJoin(users, eq(users.id, publishedBoards.userId))
    .where(isNull(boardReports.resolvedAt))
    .groupBy(publishedBoards.id, users.email)
    .orderBy(desc(count(boardReports.id)))
    .limit(50);
}

/** An admin's decision: keep it up (and clear the reports), or take it down. */
export async function reviewBoard(id: string, decision: "keep" | "remove") {
  await db
    .update(boardReports)
    .set({ resolvedAt: new Date() })
    .where(eq(boardReports.boardId, id));
  await db
    .update(publishedBoards)
    .set(
      decision === "keep"
        ? { hiddenAt: null, hiddenReason: null }
        : { hiddenAt: new Date(), hiddenReason: "Taken down after review." },
    )
    .where(eq(publishedBoards.id, id));
}

/** Whether a public board shows this picture or video (so it may be served to anyone). */
export function showsAsset(board: PublicBoard, assetId: string) {
  return assetIdsOf(board.snapshot.elements).has(assetId);
}

/**
 * A copy of a public board in someone's own boards: its elements, with the
 * pictures and videos copied too (under new ids).
 */
export async function copyBoard(
  userId: string,
  board: PublicBoard,
): Promise<string> {
  const ids = [...assetIdsOf(board.snapshot.elements)];
  const renamed = new Map(ids.map((id) => [id, crypto.randomUUID()]));
  const elements = board.snapshot.elements.map((e) =>
    "assetId" in e && renamed.has(e.assetId as string)
      ? ({ ...e, assetId: renamed.get(e.assetId as string)! } as CanvasElement)
      : e,
  );
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(drawings)
      .values({
        userId,
        title: board.title.slice(0, 120),
        data: { version: 2, background: board.snapshot.background, elements },
      })
      .returning({ id: drawings.id });
    if (ids.length) {
      const originals = await tx
        .select()
        .from(assets)
        .where(
          and(inArray(assets.id, ids), eq(assets.drawingId, board.drawingId)),
        );
      if (originals.length) {
        await tx.insert(assets).values(
          originals.map((a) => ({
            ...a,
            id: renamed.get(a.id)!,
            drawingId: row.id,
            createdAt: new Date(),
          })),
        );
      }
    }
    return row.id;
  });
}

/** Whether any guide is listed in the gallery (for indexing it). */
export async function hasListedBoards(): Promise<boolean> {
  const [row] = await db
    .select({ id: publishedBoards.id })
    .from(publishedBoards)
    .where(and(eq(publishedBoards.listed, true), isNull(publishedBoards.hiddenAt)))
    .limit(1);
  return Boolean(row);
}
