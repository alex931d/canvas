"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, MessageSquarePlus, RotateCcw, Trash2, X } from "lucide-react";
import { Avatar, Button, toast } from "@/components/kit";
import type { Point } from "@/lib/canvas/geometry";
import {
  COMMENT_MAX,
  threadsOf,
  type PinComment,
  type PinThread,
} from "@/lib/comments/shared";

/**
 * Comments pinned to places on a drawing (/api/drawings/[id]/comments): the
 * numbered pins over the board, and the thread of the open one with its
 * replies. Pins sit at a board position, so they move with it when it pans
 * and zooms. Resolved threads are hidden unless asked for.
 */

/** Loads the comments and keeps them fresh; `reload` is called when the live stream says they changed. */
export function useComments(drawingId: string, enabled: boolean) {
  const [comments, setComments] = useState<PinComment[]>([]);
  const live = useRef(0);

  const reload = useCallback(async () => {
    if (!enabled) return;
    const ask = ++live.current;
    const r = await fetch(`/api/drawings/${drawingId}/comments`).catch(
      () => null,
    );
    const body = r?.ok ? await r.json().catch(() => null) : null;
    if (ask === live.current && body)
      setComments(body.comments as PinComment[]);
  }, [drawingId, enabled]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const send = useCallback(
    async (
      method: "POST" | "PATCH" | "DELETE",
      path: string,
      body?: unknown,
    ): Promise<string | null> => {
      const r = await fetch(`/api/drawings/${drawingId}/comments${path}`, {
        method,
        headers: body ? { "content-type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      }).catch(() => null);
      const res = await r?.json().catch(() => null);
      if (!r?.ok) {
        toast.error(
          res?.error ?? "Couldn't save that comment. Check your connection.",
          { id: "comment-error" },
        );
        return null;
      }
      await reload();
      return (res?.id as string | undefined) ?? "";
    },
    [drawingId, reload],
  );

  return {
    comments,
    threads: useMemo(() => threadsOf(comments), [comments]),
    reload,
    pin: (body: string, at: Point) =>
      send("POST", "", { body, x: at.x, y: at.y }),
    reply: (body: string, parentId: string) =>
      send("POST", "", { body, parentId }),
    resolve: (id: string, resolved: boolean) =>
      send("PATCH", `/${id}`, { resolved }),
    remove: (id: string) => send("DELETE", `/${id}`),
  };
}

export type CommentsApi = ReturnType<typeof useComments>;

function when(iso: string): string {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  if (new Date().toDateString() === d.toDateString())
    return d.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    });
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

const PIN = 30;
const CARD_W = 300;

export function CommentsLayer({
  api,
  toScreen,
  open,
  onOpen,
  draft,
  onDraftDone,
  showResolved,
  me,
  canModerate,
  viewport,
}: {
  api: CommentsApi;
  toScreen: (p: Point) => Point;
  /** The thread shown, if any. */
  open: string | null;
  onOpen: (id: string | null) => void;
  /** Where a new pin is being written. */
  draft: Point | null;
  onDraftDone: () => void;
  showResolved: boolean;
  me: string | null;
  /** Can edit the drawing: may resolve and delete anyone's comments. */
  canModerate: boolean;
  viewport: { w: number; h: number };
}) {
  const shown = api.threads.filter(
    (t) => showResolved || !t.resolvedAt || t.id === open,
  );
  // Numbered oldest first, so a pin keeps its number as others are added.
  const numbers = useMemo(() => {
    const m = new Map<string, number>();
    [...api.threads].reverse().forEach((t, i) => m.set(t.id, i + 1));
    return m;
  }, [api.threads]);
  const thread = open ? (api.threads.find((t) => t.id === open) ?? null) : null;
  const anchor =
    draft ??
    (thread && thread.x != null && thread.y != null
      ? { x: thread.x, y: thread.y }
      : null);
  const a = anchor ? toScreen(anchor) : null;
  // The card goes to the right of the pin, or to its left near the edge.
  const cardLeft = a
    ? a.x + PIN + CARD_W + 12 > viewport.w
      ? Math.max(8, a.x - CARD_W - 12)
      : a.x + PIN / 2 + 10
    : 0;
  const cardTop = a
    ? Math.min(Math.max(8, a.y - PIN), Math.max(8, viewport.h - 380))
    : 0;

  return (
    <div
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
      data-testid="comment-pins"
    >
      {shown.map((t) => {
        if (t.x == null || t.y == null) return null;
        const s = toScreen({ x: t.x, y: t.y });
        if (
          s.x < -PIN ||
          s.y < -PIN ||
          s.x > viewport.w + PIN ||
          s.y > viewport.h + PIN
        )
          return null;
        const active = t.id === open;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onOpen(active ? null : t.id)}
            className="pointer-events-auto absolute grid place-items-center rounded-full rounded-bl-none border-2 border-white bg-green text-xs font-bold text-white shadow-md transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green data-[active]:scale-110 data-[resolved]:bg-grey-400"
            style={{ left: s.x, top: s.y - PIN, width: PIN, height: PIN }}
            data-active={active || undefined}
            data-resolved={t.resolvedAt ? "" : undefined}
            aria-label={`Comment ${numbers.get(t.id)} by ${t.n}${t.replies.length ? `, ${t.replies.length} ${t.replies.length === 1 ? "reply" : "replies"}` : ""}${t.resolvedAt ? ", resolved" : ""}`}
            aria-expanded={active}
            data-testid="comment-pin"
          >
            {numbers.get(t.id)}
          </button>
        );
      })}
      {draft && a ? (
        <span
          aria-hidden
          className="absolute rounded-full rounded-bl-none border-2 border-white bg-green shadow-md"
          style={{ left: a.x, top: a.y - PIN, width: PIN, height: PIN }}
        />
      ) : null}
      {a && (draft || thread) ? (
        <div
          className="pointer-events-auto absolute flex max-h-[360px] flex-col rounded-xl border bg-card shadow-xl"
          style={{ left: cardLeft, top: cardTop, width: CARD_W }}
          role="dialog"
          aria-label={
            draft
              ? "New comment"
              : `Comment ${thread ? numbers.get(thread.id) : ""}`
          }
          data-testid="comment-card"
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              if (draft) onDraftDone();
              else onOpen(null);
            }
          }}
        >
          {thread && !draft ? (
            <ThreadView
              thread={thread}
              api={api}
              me={me}
              canModerate={canModerate}
              onClose={() => onOpen(null)}
            />
          ) : null}
          <Composer
            key={draft ? `draft-${draft.x},${draft.y}` : `reply-${open}`}
            placeholder={draft ? "Add a comment…" : "Reply…"}
            label={draft ? "Comment" : "Reply"}
            onCancel={draft ? onDraftDone : undefined}
            onSend={async (body) => {
              if (draft) {
                const id = await api.pin(body, draft);
                if (id === null) return false;
                onDraftDone();
                if (id) onOpen(id);
                return true;
              }
              return thread
                ? (await api.reply(body, thread.id)) !== null
                : false;
            }}
          />
        </div>
      ) : null}
    </div>
  );
}

function ThreadView({
  thread,
  api,
  me,
  canModerate,
  onClose,
}: {
  thread: PinThread;
  api: CommentsApi;
  me: string | null;
  canModerate: boolean;
  onClose: () => void;
}) {
  const mayResolve = canModerate || thread.u === me;
  return (
    <>
      <div className="flex items-center gap-1 border-b px-3 py-1.5">
        <p className="mr-auto text-sm font-bold">
          {thread.resolvedAt ? `Resolved by ${thread.resolvedBy}` : "Comment"}
        </p>
        {mayResolve ? (
          <Button
            size="icon-sm"
            variant="ghost"
            onClick={() =>
              void api
                .resolve(thread.id, !thread.resolvedAt)
                .then((ok) => ok !== null && !thread.resolvedAt && onClose())
            }
            aria-label={thread.resolvedAt ? "Reopen" : "Resolve"}
            title={thread.resolvedAt ? "Reopen" : "Resolve"}
            data-testid={
              thread.resolvedAt ? "comment-reopen" : "comment-resolve"
            }
          >
            {thread.resolvedAt ? <RotateCcw /> : <Check />}
          </Button>
        ) : null}
        <Button
          size="icon-sm"
          variant="ghost"
          onClick={onClose}
          aria-label="Close"
          data-testid="comment-close"
        >
          <X />
        </Button>
      </div>
      <ol
        className="flex flex-col gap-3 overflow-y-auto px-3 py-2"
        data-scrollable
      >
        {[thread, ...thread.replies].map((c) => (
          <li
            key={c.id}
            className="group flex gap-2"
            data-testid="comment-item"
          >
            <Avatar name={c.n} src={c.a} className="size-7 shrink-0 text-xs" />
            <div className="min-w-0 flex-1">
              <p className="flex items-baseline gap-2 text-xs">
                <span className="truncate font-bold">{c.n}</span>
                <span className="shrink-0 text-grey-500">
                  {when(c.ts)}
                  {c.edited ? ", edited" : ""}
                </span>
                {canModerate || c.u === me ? (
                  <button
                    type="button"
                    className="ml-auto opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                    aria-label={
                      c.parentId
                        ? "Delete reply"
                        : "Delete comment and its replies"
                    }
                    title="Delete"
                    onClick={() => {
                      void api
                        .remove(c.id)
                        .then((ok) => ok !== null && !c.parentId && onClose());
                    }}
                    data-testid="comment-delete"
                  >
                    <Trash2 className="size-3.5 text-grey-500 hover:text-red" />
                  </button>
                ) : null}
              </p>
              <p
                className="text-sm break-words whitespace-pre-wrap"
                data-testid="comment-body"
              >
                {c.body}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

function Composer({
  placeholder,
  label,
  onSend,
  onCancel,
}: {
  placeholder: string;
  label: string;
  onSend: (body: string) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const send = async () => {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    const ok = await onSend(body);
    setBusy(false);
    if (ok) setText("");
  };
  return (
    <form
      className="flex flex-col gap-2 border-t p-2 first:border-t-0"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <textarea
        ref={ref}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            void send();
          }
        }}
        maxLength={COMMENT_MAX}
        rows={2}
        placeholder={placeholder}
        aria-label={label}
        className="w-full resize-none rounded-md border bg-background px-2 py-1.5 text-sm outline-none focus-visible:border-green"
        data-testid="comment-input"
      />
      <div className="flex justify-end gap-2">
        {onCancel ? (
          <Button size="sm" variant="ghost" type="button" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button
          size="sm"
          type="submit"
          disabled={!text.trim() || busy}
          data-testid="comment-send"
        >
          <MessageSquarePlus /> {label === "Reply" ? "Reply" : "Comment"}
        </Button>
      </div>
    </form>
  );
}
