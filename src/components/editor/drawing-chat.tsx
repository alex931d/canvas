"use client";

import { ArrowUp, Crosshair, MessagesSquare, RotateCcw, Share2, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Avatar, Button, SidePanel, Tip } from "@/components/kit";
import type { ChatMessage } from "@/lib/collab/notify";
import { peerColor } from "@/lib/collab/peers";
import { cn } from "@/lib/utils";

/*
 * The chat between the people on a shared drawing: the owner and everyone
 * they shared it with (view-only people too). Messages are kept with the
 * drawing (src/app/api/drawings/[id]/messages) and arrive live through the
 * drawing's event stream. A message can point at a place on the board.
 */

const MAX = 2000;
type View = { x: number; y: number; z: number };

/** The chat's messages, kept by the editor so live ones arrive while the panel is shut. */
export function useDrawingChat(drawingId: string, me: string | null) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [unread, setUnread] = useState(0);
  const openRef = useRef(false);

  const merge = useCallback((list: ChatMessage[]) => {
    setMessages((prev) => {
      const byId = new Map(prev.map((m) => [m.id, m]));
      for (const m of list) byId.set(m.id, m);
      return [...byId.values()].sort((a, b) => a.ts.localeCompare(b.ts));
    });
  }, []);

  const fetchPage = useCallback(
    async (before: string | null) => {
      try {
        const res = await fetch(`/api/drawings/${drawingId}/messages${before ? `?before=${encodeURIComponent(before)}` : ""}`);
        const json = await res.json().catch(() => null);
        if (!res.ok) throw new Error(json?.error ?? `Couldn't load the chat (${res.status}).`);
        merge(json.messages as ChatMessage[]);
        if (!before || !json.more) setMore(!!json.more);
        setLoaded(true);
        setLoadError(null);
      } catch (err) {
        setLoadError(err instanceof Error && err.message !== "Failed to fetch" ? err.message : "Couldn't load the chat. Check your connection.");
      }
    },
    [drawingId, merge],
  );

  const load = useCallback(() => fetchPage(null), [fetchPage]);
  const loadEarlier = useCallback(() => fetchPage(messages[0]?.ts ?? null), [fetchPage, messages]);

  /** A message from the live stream. Returns true when it's someone else's and the chat is shut. */
  const receive = useCallback(
    (m: ChatMessage) => {
      merge([m]);
      const unseen = m.u !== me && !openRef.current;
      if (unseen) setUnread((n) => n + 1);
      return unseen;
    },
    [me, merge],
  );

  const remove = useCallback((id: string) => setMessages((prev) => prev.filter((m) => m.id !== id)), []);

  const setOpen = useCallback((open: boolean) => {
    openRef.current = open;
    if (open) setUnread(0);
  }, []);

  return { messages, loaded, loadError, more, unread, load, loadEarlier, receive, remove, merge, setOpen };
}

export type DrawingChatState = ReturnType<typeof useDrawingChat>;

function when(ts: string, now: number) {
  const t = new Date(ts).getTime();
  const s = Math.max(0, (now - t) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  const d = new Date(t);
  const today = new Date(now).toDateString() === d.toDateString();
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return today ? time : `${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })}, ${time}`;
}

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function DrawingChat({
  open,
  onOpenChange,
  drawingId,
  me,
  isOwner,
  chat,
  othersHere,
  viewPoint,
  onShow,
  onShare,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  drawingId: string;
  me: string | null;
  isOwner: boolean;
  chat: DrawingChatState;
  /** How many other people have the drawing open now. */
  othersHere: number;
  viewPoint: () => View | null;
  onShow: (at: View) => void;
  /** Open the share dialog (owners only). */
  onShare: (() => void) | null;
}) {
  const [draft, setDraft] = useState("");
  const [point, setPoint] = useState<View | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true);
  const now = useNow();
  const { messages, loaded, loadError, more, load, loadEarlier, merge, remove, setOpen } = chat;

  useEffect(() => {
    setOpen(open);
    if (open && !loaded) void load();
  }, [open, loaded, load, setOpen]);

  // Keep to the newest message unless you've scrolled up to read.
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages, open]);

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/drawings/${drawingId}/messages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body, at: point }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? `Couldn't send it (${res.status}).`);
      merge([json.message as ChatMessage]);
      setDraft("");
      setPoint(null);
      stick.current = true;
    } catch (err) {
      setError(err instanceof Error && err.message !== "Failed to fetch" ? err.message : "Couldn't send it. Check your connection.");
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }

  async function del(id: string) {
    const res = await fetch(`/api/drawings/${drawingId}/messages/${id}`, { method: "DELETE" }).catch(() => null);
    if (res && (res.ok || res.status === 404)) remove(id);
    else setError("Couldn't delete the message. Try again.");
  }

  const empty = loaded && messages.length === 0;

  return (
    <SidePanel
      open={open}
      onOpenChange={onOpenChange}
      modal={false}
      title="Chat"
      description={
        othersHere > 0
          ? `${othersHere === 1 ? "1 other person is" : `${othersHere} people are`} here now.`
          : "Everyone who can open this drawing sees these messages."
      }
      className="sm:max-w-[380px]"
      onInteractOutside={(e) => e.preventDefault()}
      onOpenAutoFocus={(e) => {
        e.preventDefault();
        inputRef.current?.focus();
      }}
      data-testid="drawing-chat"
    >
      <div
        ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
        className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-5 pt-1 pb-4"
        data-scrollable
        data-testid="drawing-chat-messages"
      >
        {!loaded && !loadError ? (
          <div className="flex flex-col gap-3" aria-label="Loading the chat">
            <div className="ai-skeleton h-10 w-3/5 rounded-2xl" />
            <div className="ai-skeleton h-10 w-2/5 self-end rounded-2xl" />
          </div>
        ) : null}

        {loadError ? (
          <div role="alert" className="rounded-xl bg-red/5 p-4 text-sm">
            <p>{loadError}</p>
            <Button size="sm" variant="secondary" className="mt-3" onClick={() => void load()}>
              <RotateCcw /> Try again
            </Button>
          </div>
        ) : null}

        {more ? (
          <Button size="sm" variant="ghost" className="self-center" onClick={() => { stick.current = false; void loadEarlier(); }} data-testid="drawing-chat-earlier">
            Load earlier messages
          </Button>
        ) : null}

        {empty ? (
          <div className="my-auto flex flex-col items-center gap-3 px-4 py-8 text-center text-sm text-grey-500" data-testid="drawing-chat-empty">
            <span className="flex size-12 items-center justify-center rounded-full bg-green/10 text-green">
              <MessagesSquare className="size-6" />
            </span>
            <p className="max-w-[30ch] leading-relaxed">
              Talk with the people you draw with. Use <strong className="text-grey-900">Point here</strong> to send them to the part of the board you mean.
            </p>
            {onShare ? (
              <Button size="sm" variant="secondary" onClick={onShare}>
                <Share2 /> Invite someone
              </Button>
            ) : null}
          </div>
        ) : null}

        {messages.map((m, i) => {
          const mine = m.u !== null && m.u === me;
          const prev = messages[i - 1];
          const grouped = !!prev && prev.u === m.u && new Date(m.ts).getTime() - new Date(prev.ts).getTime() < 5 * 60_000;
          const canDelete = mine || isOwner;
          return (
            <div
              key={m.id}
              className={cn("group flex gap-2", mine ? "flex-row-reverse" : "", grouped ? "" : "mt-3")}
              data-testid="drawing-chat-message"
              data-mine={mine ? "" : undefined}
            >
              {mine ? null : grouped ? (
                <span className="w-8 shrink-0" />
              ) : (
                <Avatar name={m.n} src={m.a} className="size-8 text-xs" style={m.u ? { backgroundColor: peerColor(m.u) } : undefined} />
              )}
              <div className={cn("flex max-w-[78%] min-w-0 flex-col gap-1", mine ? "items-end" : "items-start")}>
                {grouped ? null : (
                  <p className="px-1 text-xs text-grey-500">
                    {mine ? null : <span className="font-semibold text-grey-900">{m.n} </span>}
                    <time dateTime={m.ts}>{when(m.ts, now)}</time>
                  </p>
                )}
                <div
                  className={cn(
                    "rounded-2xl px-3.5 py-2 text-[15px] break-words whitespace-pre-wrap",
                    mine ? "rounded-br-md bg-green text-white" : "rounded-bl-md bg-beige-100",
                  )}
                >
                  {m.body}
                </div>
                {m.at ? (
                  <button
                    type="button"
                    onClick={() => onShow(m.at!)}
                    className="flex items-center gap-1 rounded-full px-1.5 text-xs font-semibold text-green hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    data-testid="drawing-chat-show"
                  >
                    <Crosshair className="size-3.5" /> Show me
                  </button>
                ) : null}
              </div>
              {canDelete ? (
                <button
                  type="button"
                  onClick={() => void del(m.id)}
                  aria-label="Delete the message"
                  className="self-center rounded-md p-1 text-grey-400 opacity-0 group-hover:opacity-100 hover:text-red focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  data-testid="drawing-chat-delete"
                >
                  <Trash2 className="size-4" />
                </button>
              ) : null}
            </div>
          );
        })}
      </div>

      <form
        className="border-t border-grey-100 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        {error ? (
          <p role="alert" className="mb-2 rounded-lg bg-red/5 px-3 py-2 text-sm" data-testid="drawing-chat-error">
            {error}
          </p>
        ) : null}
        {point ? (
          <div className="mb-2 flex items-center gap-2 rounded-lg bg-green/10 px-3 py-1.5 text-sm" data-testid="drawing-chat-point">
            <Crosshair className="size-4 text-green" />
            <span className="flex-1">Goes with a link to this view.</span>
            <button type="button" onClick={() => setPoint(null)} aria-label="Remove the link to this view" className="rounded p-0.5 hover:bg-green/10">
              <X className="size-4" />
            </button>
          </div>
        ) : null}
        <div className="flex items-end gap-2">
          <Tip content="Send them to what you're looking at now">
            <Button
              type="button"
              variant="ghost"
              size="icon-md"
              aria-label="Point here"
              aria-pressed={!!point}
              onClick={() => setPoint(point ? null : viewPoint())}
              data-testid="drawing-chat-point-here"
            >
              <Crosshair />
            </Button>
          </Tip>
          <textarea
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send();
              }
            }}
            rows={1}
            maxLength={MAX}
            placeholder="Write a message"
            aria-label="Message"
            className="max-h-32 min-h-10 flex-1 resize-none rounded-xl bg-beige-100 px-3 py-2 text-[15px] outline-none field-sizing-content focus-visible:ring-2 focus-visible:ring-ring"
            data-testid="drawing-chat-input"
          />
          <Button type="submit" size="icon-md" aria-label="Send" disabled={!draft.trim() || sending} data-testid="drawing-chat-send">
            <ArrowUp />
          </Button>
        </div>
      </form>
    </SidePanel>
  );
}
