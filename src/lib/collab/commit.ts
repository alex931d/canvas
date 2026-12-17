import "server-only";

import { and, desc, eq, inArray, lt, notInArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { drawingChanges, drawingMembers, drawingSnapshots, drawings, workspaceMembers } from "@/db/schema";
import { recordEvents } from "@/lib/buddy/progress";
import { finishedCards } from "@/lib/canvas/kanban";
import { drawingDataSchema, normalizeDrawing } from "@/lib/canvas/schema";
import { drawingRoleFrom } from "@/lib/workspaces/roles";
import { applyOps, type Batch } from "./ops";
import { notify } from "./notify";

/**
 * Saves batches of changes to a drawing (see ./ops.ts), for the browser's
 * changes route and the REST API (/api/v1) alike, so everything reaches open
 * editors the same way.
 *
 * The drawing row is locked for the update, so changes from different
 * people are applied one at a time, each getting the next version number.
 * A batch id that was already applied returns its version again instead of
 * applying twice, so clients can safely retry after a timeout. Everyone
 * watching the drawing is told once the changes are committed.
 */

/** Keep about this many recent changes per drawing for catching up. */
const KEEP_CHANGES = 2000;

/**
 * Version history: a change after this long without a copy first keeps a
 * copy of the board as it was (src/db/schema.ts, drawingSnapshots).
 * SNAPSHOT_SECONDS overrides it, for tests.
 */
const SNAPSHOT_EVERY_MS = (Number(process.env.SNAPSHOT_SECONDS) || 300) * 1000;
/** The newest this many copies per drawing are kept. */
export const SNAPSHOTS_KEPT = 100;

export class CommitError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export type CommitResult = { versions: { id: string; version: number }[]; version: number; added: number };

/** Throws CommitError (404 no access, 403 view only, 413 full). */
export async function commitBatches({
  drawingId,
  userId,
  clientId,
  batches,
}: {
  drawingId: string;
  userId: string;
  /** Which tab (or API token) sent them: browsers skip their own changes in the stream. */
  clientId: string;
  batches: Batch[];
}): Promise<CommitResult> {
  const result = await db.transaction(async (tx) => {
    const [drawing] = await tx
      .select({
        userId: drawings.userId,
        workspaceId: drawings.workspaceId,
        data: drawings.data,
        version: drawings.version,
      })
      .from(drawings)
      .where(eq(drawings.id, drawingId))
      .for("update");
    if (!drawing) throw new CommitError(404, "Drawing not found.");
    // Re-check under the lock: sharing may have changed since authorizeDrawing.
    if (drawing.userId !== userId) {
      const [member] = await tx
        .select({ role: drawingMembers.role })
        .from(drawingMembers)
        .where(and(eq(drawingMembers.drawingId, drawingId), eq(drawingMembers.userId, userId)));
      // Or through the drawing's team workspace.
      const [inWorkspace] = drawing.workspaceId
        ? await tx
            .select({ role: workspaceMembers.role })
            .from(workspaceMembers)
            .where(and(eq(workspaceMembers.workspaceId, drawing.workspaceId), eq(workspaceMembers.userId, userId)))
        : [];
      const fromWorkspace = drawingRoleFrom(inWorkspace?.role);
      if (!member && !fromWorkspace) throw new CommitError(404, "Drawing not found.");
      if (member?.role !== "editor" && fromWorkspace !== "editor") {
        throw new CommitError(403, "You can view this drawing but not change it.");
      }
    }

    const seen = new Map(
      (
        await tx
          .select({ batchId: drawingChanges.batchId, version: drawingChanges.version })
          .from(drawingChanges)
          .where(
            and(
              eq(drawingChanges.drawingId, drawingId),
              inArray(
                drawingChanges.batchId,
                batches.map((b) => b.id),
              ),
            ),
          )
      ).map((r) => [r.batchId, r.version]),
    );

    const current = normalizeDrawing(drawing.data);
    let elements = current.elements;
    let version = drawing.version;
    const rows: (typeof drawingChanges.$inferInsert)[] = [];
    const versions: { id: string; version: number }[] = [];
    for (const batch of batches) {
      const done = seen.get(batch.id);
      if (done !== undefined) {
        versions.push({ id: batch.id, version: done });
        continue;
      }
      elements = applyOps(elements, batch.ops);
      version += 1;
      rows.push({ drawingId, version, batchId: batch.id, clientId, userId: userId, ops: batch.ops });
      versions.push({ id: batch.id, version });
    }
    if (rows.length === 0) return { versions, version, added: 0 };

    const data = drawingDataSchema.safeParse({ version: 2, background: current.background, elements });
    if (!data.success) throw new CommitError(413, "This drawing is full (20,000 items). Remove some to add more.");

    await snapshotBefore(tx, drawingId, drawing.version, current, userId);
    await tx.update(drawings).set({ data: data.data, version }).where(eq(drawings.id, drawingId));
    await tx.insert(drawingChanges).values(rows);
    // For the study buddies: to-do cards this person just moved to Done.
    await recordEvents(
      tx,
      userId,
      finishedCards(current.elements, elements).map((cardId) => ({ kind: "task", ref: `${drawingId}:${cardId}` })),
    );
    if (Math.floor(version / 100) !== Math.floor((version - rows.length) / 100)) {
      await tx
        .delete(drawingChanges)
        .where(
          and(eq(drawingChanges.drawingId, drawingId), lt(drawingChanges.version, sql`${version - KEEP_CHANGES}`)),
        );
    }
    return { versions, version, added: rows.length };
  });
  // After the commit, so the streams told about it can read it.
  if (result.added) await notify({ t: "change", d: drawingId });
  return result;
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Keeps a copy of the board as it was before this change, when the last copy
 * is older than SNAPSHOT_EVERY_MS (or there's none), and drops the oldest
 * beyond SNAPSHOTS_KEPT. An empty board isn't worth keeping.
 */
async function snapshotBefore(
  tx: Tx,
  drawingId: string,
  version: number,
  scene: ReturnType<typeof normalizeDrawing>,
  userId: string,
): Promise<void> {
  if (scene.elements.length === 0) return;
  const [last] = await tx
    .select({ createdAt: drawingSnapshots.createdAt, version: drawingSnapshots.version })
    .from(drawingSnapshots)
    .where(eq(drawingSnapshots.drawingId, drawingId))
    .orderBy(desc(drawingSnapshots.createdAt))
    .limit(1);
  if (last && (last.version === version || Date.now() - last.createdAt.getTime() < SNAPSHOT_EVERY_MS)) return;
  await tx.insert(drawingSnapshots).values({ drawingId, version, data: scene, count: scene.elements.length, userId });
  const keep = tx
    .select({ id: drawingSnapshots.id })
    .from(drawingSnapshots)
    .where(eq(drawingSnapshots.drawingId, drawingId))
    .orderBy(desc(drawingSnapshots.createdAt))
    .limit(SNAPSHOTS_KEPT);
  await tx.delete(drawingSnapshots).where(and(eq(drawingSnapshots.drawingId, drawingId), notInArray(drawingSnapshots.id, keep)));
}
