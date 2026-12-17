"use client";

import { useEffect, useMemo, useState } from "react";
import { ArchiveRestore, RotateCcw } from "lucide-react";
import { Button, SidePanel, toast } from "@/components/kit";
import {
  exportRegion,
  renderRegion,
  type RenderEnv,
} from "@/lib/canvas/render";
import type { CanvasElement, DrawingData } from "@/lib/canvas/schema";

/**
 * Version history (GET /api/drawings/[id]/history): the copies the server
 * keeps before each stretch of work. Slide back through them to see each
 * one, then put the whole board back as it was, or only bring back what has
 * gone since. Either is one ordinary change: undo takes it back, and
 * everyone on the board sees it.
 */

type Snapshot = {
  id: string;
  version: number;
  count: number;
  at: string;
  by: string | null;
};

const PREVIEW_W = 360;
const PREVIEW_H = 240;

function when(iso: string): string {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  return today
    ? `Today, ${d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`
    : d.toLocaleString(undefined, {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      });
}

/** What differs between a kept copy and the board now. */
export function compare(
  then: readonly CanvasElement[],
  now: readonly CanvasElement[],
) {
  const nowById = new Map(now.map((e) => [e.id, e]));
  const thenIds = new Set(then.map((e) => e.id));
  let changed = 0;
  const missing: CanvasElement[] = [];
  for (const el of then) {
    const cur = nowById.get(el.id);
    if (!cur) missing.push(el);
    else if (JSON.stringify(cur) !== JSON.stringify(el)) changed++;
  }
  const added = now.filter((e) => !thenIds.has(e.id)).length;
  return { missing, changed, added };
}

export function HistoryPanel({
  open,
  onOpenChange,
  drawingId,
  elements,
  env,
  canEdit,
  onRestore,
  onBringBack,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  drawingId: string;
  /** The board now. */
  elements: readonly CanvasElement[];
  env: RenderEnv;
  canEdit: boolean;
  /** Put the board back as `elements` (one change). */
  onRestore: (elements: CanvasElement[]) => void;
  /** Add these back (one change). */
  onBringBack: (elements: CanvasElement[]) => void;
}) {
  const [list, setList] = useState<Snapshot[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [scenes, setScenes] = useState<Map<string, DrawingData>>(
    () => new Map(),
  );

  // The list, read again each time the panel opens.
  useEffect(() => {
    if (!open) return;
    let live = true;
    fetch(`/api/drawings/${drawingId}/history`)
      .then(async (r) => {
        const body = await r.json().catch(() => null);
        if (!r.ok) throw new Error(body?.error ?? "Couldn't load the history.");
        return body.snapshots as Snapshot[];
      })
      .then((s) => {
        if (!live) return;
        setError(null);
        setList(s);
        setIndex(0);
      })
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [open, drawingId]);

  const shown = list?.[index] ?? null;
  const scene = shown ? scenes.get(shown.id) : undefined;

  // The scene of the copy being looked at.
  useEffect(() => {
    if (!shown || scenes.has(shown.id)) return;
    let live = true;
    fetch(`/api/drawings/${drawingId}/history/${shown.id}`)
      .then(async (r) => {
        const body = await r.json().catch(() => null);
        if (!r.ok)
          throw new Error(body?.error ?? "Couldn't load that version.");
        return body.snapshot.data as DrawingData;
      })
      .then((d) => live && setScenes((m) => new Map(m).set(shown.id, d)))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [shown, scenes, drawingId]);

  const preview = useMemo(() => {
    if (!scene) return null;
    const b = exportRegion(scene.elements, 24);
    const aspect = PREVIEW_W / PREVIEW_H;
    const region =
      b.w / b.h > aspect
        ? {
            x: b.x,
            y: b.y + b.h / 2 - b.w / aspect / 2,
            w: b.w,
            h: b.w / aspect,
          }
        : {
            x: b.x + b.w / 2 - (b.h * aspect) / 2,
            y: b.y,
            w: b.h * aspect,
            h: b.h,
          };
    try {
      const dpr =
        typeof window === "undefined"
          ? 1
          : Math.min(2, window.devicePixelRatio || 1);
      return renderRegion({
        elements: scene.elements,
        background: scene.background,
        region,
        scale: (PREVIEW_W * dpr) / region.w,
        env,
      }).toDataURL("image/png");
    } catch {
      return null;
    }
  }, [scene, env]);

  const diff = useMemo(
    () => (scene ? compare(scene.elements, elements) : null),
    [scene, elements],
  );

  const restore = () => {
    if (!scene) return;
    // Unchanged things stay the same objects, so only real differences are sent.
    const now = new Map(elements.map((e) => [e.id, e]));
    onRestore(
      scene.elements.map((el) => {
        const cur = now.get(el.id);
        return cur && JSON.stringify(cur) === JSON.stringify(el) ? cur : el;
      }),
    );
    toast.success("Board put back. Undo takes it back again.", {
      id: "history",
    });
  };

  return (
    <SidePanel
      open={open}
      onOpenChange={onOpenChange}
      modal={false}
      title="Version history"
      description="A copy is kept before each stretch of work. Slide back to see one."
      className="overflow-y-auto sm:max-w-[420px]"
      onInteractOutside={(e) => e.preventDefault()}
      data-scrollable
      data-testid="history-panel"
    >
      <div className="flex flex-col gap-4 px-5 pb-6">
        {error ? (
          <p className="rounded-lg bg-red/10 p-3 text-sm text-red" role="alert">
            {error}
          </p>
        ) : null}
        {list === null && !error ? (
          <p className="text-sm text-grey-500">Loading…</p>
        ) : null}
        {list && list.length === 0 ? (
          <p className="text-sm text-grey-500" data-testid="history-empty">
            No earlier versions yet. One is kept when you come back to this
            board and change it.
          </p>
        ) : null}
        {list && list.length > 0 && shown ? (
          <>
            <label className="flex flex-col gap-2 text-sm">
              <span className="flex justify-between gap-2">
                <span>Older</span>
                <span>Newer</span>
              </span>
              <input
                type="range"
                min={0}
                max={list.length - 1}
                step={1}
                // Newest on the right.
                value={list.length - 1 - index}
                onChange={(e) =>
                  setIndex(list.length - 1 - Number(e.target.value))
                }
                aria-label="Which version"
                aria-valuetext={when(shown.at)}
                className="w-full accent-green"
                data-testid="history-scrubber"
              />
            </label>
            <div
              className="overflow-hidden rounded-lg border bg-white"
              style={{ aspectRatio: `${PREVIEW_W} / ${PREVIEW_H}` }}
            >
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={preview}
                  alt={`The board at ${when(shown.at)}`}
                  className="size-full object-contain"
                  data-testid="history-preview"
                />
              ) : (
                <p className="grid size-full place-items-center text-sm text-grey-500">
                  Loading…
                </p>
              )}
            </div>
            <div className="text-sm" data-testid="history-info">
              <p className="font-bold">{when(shown.at)}</p>
              <p className="text-grey-500">
                {shown.count} {shown.count === 1 ? "thing" : "things"}
                {shown.by ? `, before ${shown.by} changed it` : ""}
              </p>
              {diff ? (
                <p className="mt-1 text-grey-500" data-testid="history-diff">
                  Since then: {diff.added} added, {diff.missing.length} removed,{" "}
                  {diff.changed} changed.
                </p>
              ) : null}
            </div>
            {canEdit ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  onClick={restore}
                  disabled={!scene}
                  data-testid="history-restore"
                >
                  <RotateCcw /> Put the board back
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!diff || diff.missing.length === 0}
                  onClick={() => {
                    if (!diff) return;
                    onBringBack(diff.missing);
                    toast.success(
                      `Brought back ${diff.missing.length} ${diff.missing.length === 1 ? "thing" : "things"}.`,
                      { id: "history" },
                    );
                  }}
                  data-testid="history-bring-back"
                >
                  <ArchiveRestore /> Bring back what&apos;s gone
                  {diff && diff.missing.length
                    ? ` (${diff.missing.length})`
                    : ""}
                </Button>
              </div>
            ) : (
              <p className="text-sm text-grey-500">
                You can look back, but only editors can put things back.
              </p>
            )}
            <ol className="flex flex-col gap-1 text-sm" aria-label="Versions">
              {list.map((s, i) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setIndex(i)}
                    aria-current={i === index || undefined}
                    className="w-full rounded-md px-2 py-1.5 text-left hover:bg-grey-100 aria-[current]:bg-green/10 aria-[current]:font-bold"
                    data-testid="history-item"
                  >
                    {when(s.at)}{" "}
                    <span className="font-normal text-grey-500">
                      ({s.count})
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </>
        ) : null}
      </div>
    </SidePanel>
  );
}
