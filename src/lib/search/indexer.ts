import "server-only";

import sharp from "sharp";
import { and, eq, gt, inArray, lt, notInArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { boardIndex, boardIndexState, drawings, inkReads } from "@/db/schema";
import { normalizeDrawing } from "@/lib/canvas/schema";
import { canReadInk, readInk } from "@/lib/ai/read-board";
import { getMembership } from "@/lib/billing/membership";
import { inkRegions, regionSvg, typedEntries } from "./extract";

/*
 * Keeping the search index (board_index) up to date, in the background
 * (src/instrumentation.ts):
 *
 *  1. Typed things: every board changed since it was last indexed has its
 *     title, text, maths and so on indexed again. Cheap, so done at once.
 *  2. Handwriting: once a member's board has been left alone for a while
 *     (INK_SETTLE_SECONDS, default 60), each new patch of writing is drawn
 *     as a picture and read by the AI; patches already read (same strokes)
 *     aren't read again. At most INK_DAILY_PATCHES (default 80) a day per
 *     person, so a busy week can't run up the AI bill.
 */

const TYPED_BATCH = 40;
const INK_BATCH = 4;
const settleSeconds = () => Number(process.env.INK_SETTLE_SECONDS ?? 60);
const dailyPatches = () => Number(process.env.INK_DAILY_PATCHES ?? 80);

export async function indexBoards(): Promise<{ typed: number; patches: number }> {
  const typed = await indexTyped();
  const patches = canReadInk() ? await indexInk() : 0;
  return { typed, patches };
}

async function indexTyped(): Promise<number> {
  const stale = await db
    .select({ id: drawings.id, title: drawings.title, data: drawings.data, version: drawings.version })
    .from(drawings)
    .leftJoin(boardIndexState, eq(boardIndexState.drawingId, drawings.id))
    .where(sql`${drawings.version} > coalesce(${boardIndexState.version}, -1)`)
    .limit(TYPED_BATCH);
  for (const d of stale) {
    const entries = typedEntries(d.title, normalizeDrawing(d.data).elements);
    await db.transaction(async (tx) => {
      await tx.delete(boardIndex).where(and(eq(boardIndex.drawingId, d.id), inArray(boardIndex.kind, ["title", "text", "math"])));
      if (entries.length) await tx.insert(boardIndex).values(entries.map((e) => ({ ...e, drawingId: d.id })));
      await tx
        .insert(boardIndexState)
        .values({ drawingId: d.id, version: d.version })
        .onConflictDoUpdate({ target: boardIndexState.drawingId, set: { version: d.version, updatedAt: new Date() } });
    });
  }
  return stale.length;
}

async function indexInk(): Promise<number> {
  const boards = await db
    .select({ id: drawings.id, userId: drawings.userId, data: drawings.data, version: drawings.version })
    .from(drawings)
    .innerJoin(boardIndexState, eq(boardIndexState.drawingId, drawings.id))
    .where(
      and(gt(drawings.version, boardIndexState.inkVersion), lt(drawings.updatedAt, sql`now() - make_interval(secs => ${settleSeconds()})`)),
    )
    .orderBy(drawings.updatedAt)
    .limit(INK_BATCH);
  let read = 0;
  for (const b of boards) {
    const owner = b.userId;
    // Reading handwriting is part of the membership (of the board's owner).
    if (!owner || !(await getMembership(owner)).isMember) {
      await markInk(b.id, b.version);
      continue;
    }
    const regions = inkRegions(normalizeDrawing(b.data).elements);
    const hashes = regions.map((r) => r.hash);
    const known = new Set(
      hashes.length
        ? (
            await db
              .select({ hash: inkReads.hash })
              .from(inkReads)
              .where(and(eq(inkReads.drawingId, b.id), inArray(inkReads.hash, hashes)))
          ).map((r) => r.hash)
        : [],
    );
    const [{ used }] = await db
      .select({ used: sql<number>`count(*)::int` })
      .from(inkReads)
      .where(and(eq(inkReads.userId, owner), gt(inkReads.readAt, sql`now() - interval '1 day'`)));
    let budget = dailyPatches() - used;
    let complete = true;
    for (const r of regions) {
      if (known.has(r.hash)) continue;
      if (budget <= 0) {
        complete = false;
        break;
      }
      budget--;
      try {
        const { svg } = regionSvg(r);
        const png = await sharp(Buffer.from(svg)).png().toBuffer();
        const got = await readInk(`data:image/png;base64,${png.toString("base64")}`);
        await db
          .insert(inkReads)
          .values({ drawingId: b.id, hash: r.hash, layer: r.layer, box: r.box, text: got.text, diagram: got.diagram, userId: owner })
          .onConflictDoNothing();
        read++;
      } catch (err) {
        console.warn("[search] couldn't read a patch", err instanceof Error ? err.message : err);
        complete = false;
        break;
      }
    }
    // Patches rubbed out or changed since: their old readings go.
    await db.delete(inkReads).where(and(eq(inkReads.drawingId, b.id), hashes.length ? notInArray(inkReads.hash, hashes) : undefined));
    const reads = await db.select().from(inkReads).where(eq(inkReads.drawingId, b.id));
    await db.transaction(async (tx) => {
      await tx.delete(boardIndex).where(and(eq(boardIndex.drawingId, b.id), inArray(boardIndex.kind, ["ink", "diagram"])));
      const rows = reads.flatMap((r) => [
        ...(r.text ? [{ drawingId: b.id, kind: "ink" as const, layer: r.layer, text: r.text, box: r.box }] : []),
        ...(r.diagram ? [{ drawingId: b.id, kind: "diagram" as const, layer: r.layer, text: r.diagram, box: r.box }] : []),
      ]);
      if (rows.length) await tx.insert(boardIndex).values(rows);
    });
    // Out of budget for today: try again tomorrow (the board stays behind).
    if (complete) await markInk(b.id, b.version);
  }
  return read;
}

const markInk = (id: string, version: number) =>
  db.update(boardIndexState).set({ inkVersion: version, updatedAt: new Date() }).where(eq(boardIndexState.drawingId, id));
