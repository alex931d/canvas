"use client";

import { ArrowUp, Check, Copy, MessageCircleQuestion, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, ConfirmDialog, SidePanel } from "@/components/kit";
import { cn } from "@/lib/utils";
import type { ChatCapture } from "./board";
import { ChatMarkdown } from "./chat-markdown";

/*
 * The AI chat beside the board: ask about the drawing, or about a part of it
 * looped with the lasso ("Ask AI" on a selection attaches a picture of it).
 * Each person's conversation is kept with the drawing on the server
 * (src/app/api/drawings/[id]/chat). Non-modal, so you keep drawing.
 */

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  image: string | null;
  createdAt: string;
};

type Failed = { message: string; image: string | null; error: string };

const QUICK = [
  { label: "Explain this", text: "Explain this to me, step by step." },
  { label: "Check my work", text: "Check my work. Is it right? If not, which step goes wrong?" },
  { label: "Give me a hint", text: "Give me a hint for the next step, without the answer." },
];

type Loaded = { messages: ChatMessage[] } | { error: string };

async function fetchChat(drawingId: string): Promise<Loaded> {
  try {
    const res = await fetch(`/api/drawings/${drawingId}/chat`);
    const json = await res.json().catch(() => null);
    if (!res.ok) return { error: json?.error ?? `Couldn't load the chat (${res.status}).` };
    return { messages: json.messages as ChatMessage[] };
  } catch {
    return { error: "Couldn't load the chat. Check your connection." };
  }
}

const THINKING = ["Reading your work…", "Thinking…", "Working it through…", "Writing it up…"];

function Thinking({ withPicture }: { withPicture: boolean }) {
  const labels = withPicture ? THINKING : THINKING.slice(1);
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % labels.length), 2200);
    return () => clearInterval(t);
  }, [labels.length]);
  return (
    <div role="status" aria-live="polite" className="flex items-center gap-3 self-start rounded-2xl rounded-bl-md bg-beige-100 px-4 py-3" data-testid="ai-thinking">
      <span className="ai-dots flex items-end gap-1" aria-hidden>
        <span />
        <span />
        <span />
      </span>
      <span key={i} className="ai-thinking-label text-sm text-grey-500">
        {labels[i]}
      </span>
    </div>
  );
}

function Picture({ src, scanning = false, className }: { src: string; scanning?: boolean; className?: string }) {
  return (
    <span className={cn("relative block overflow-hidden rounded-lg border border-black/10 bg-white", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a data URL of the canvas */}
      <img src={src} alt="The part of the canvas this is about" className="block max-h-48 w-full object-contain" />
      {scanning ? <span aria-hidden className="ai-scan absolute inset-0" /> : null}
    </span>
  );
}

export function AiChatPanel({
  open,
  onOpenChange,
  drawingId,
  attachment,
  onClearAttachment,
  canAddToCanvas,
  onAddToCanvas,
  onResponse,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  drawingId: string;
  /** A picture of part of the canvas, waiting to go with the next question. */
  attachment: ChatCapture | null;
  onClearAttachment: () => void;
  canAddToCanvas: boolean;
  onAddToCanvas: (answer: string) => void;
  /** Every answer, so the editor can show how many AI uses are left. */
  onResponse: (res: Response) => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState<{ message: string; image: string | null } | null>(null);
  const [failed, setFailed] = useState<Failed | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const apply = (r: Loaded) => {
    if ("messages" in r) {
      setMessages(r.messages);
      setLoadError(null);
    } else setLoadError(r.error);
  };
  const load = () => void fetchChat(drawingId).then(apply);

  // Loaded the first time the panel opens.
  useEffect(() => {
    if (!open || messages !== null) return;
    let alive = true;
    void fetchChat(drawingId).then((r) => {
      if (!alive) return;
      if ("messages" in r) {
        setMessages(r.messages);
        setLoadError(null);
      } else setLoadError(r.error);
    });
    return () => {
      alive = false;
    };
  }, [open, messages, drawingId]);

  // A new attachment: put the cursor in the box.
  useEffect(() => {
    if (open && attachment) inputRef.current?.focus();
  }, [open, attachment]);

  // Keep the newest message in view.
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, sending, failed, open]);

  // The box grows with what's typed, up to about six lines.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [draft]);

  async function send(message: string, image: string | null) {
    const text = message.trim();
    if (!text || sending) return;
    setFailed(null);
    setSending({ message: text, image });
    setDraft("");
    onClearAttachment();
    try {
      const res = await fetch(`/api/drawings/${drawingId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, image }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? `The AI couldn't answer (${res.status}).`);
      onResponse(res);
      setMessages((m) => [...(m ?? []), json.question as ChatMessage, json.answer as ChatMessage]);
    } catch (err) {
      const error =
        err instanceof Error && !/failed to fetch|networkerror|load failed/i.test(err.message)
          ? err.message
          : "Couldn't reach the server. Check your connection and try again.";
      setFailed({ message: text, image, error });
    } finally {
      setSending(null);
    }
  }

  async function clearChat() {
    const res = await fetch(`/api/drawings/${drawingId}/chat`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) {
      setMessages([]);
      setFailed(null);
    }
    setConfirmClear(false);
  }

  async function copy(m: ChatMessage) {
    try {
      await navigator.clipboard.writeText(m.content);
      setCopied(m.id);
      setTimeout(() => setCopied((c) => (c === m.id ? null : c)), 1500);
    } catch {
      /* clipboard blocked: nothing to do */
    }
  }

  const empty = messages !== null && messages.length === 0 && !sending && !failed;

  return (
    <SidePanel
      open={open}
      onOpenChange={onOpenChange}
      modal={false}
      title="AI chat"
      description="Ask about your work. Loop around part of the canvas and choose Ask AI to show it."
      className="sm:max-w-[420px]"
      onInteractOutside={(e) => e.preventDefault()}
      onOpenAutoFocus={(e) => {
        e.preventDefault();
        inputRef.current?.focus();
      }}
      data-testid="ai-chat-panel"
    >
      {messages && messages.length > 0 ? (
        <div className="absolute top-3.5 right-14">
          <Button size="sm" variant="ghost" onClick={() => setConfirmClear(true)} title="Delete this conversation" data-testid="ai-chat-clear">
            <Trash2 /> Clear
          </Button>
        </div>
      ) : null}

      <div ref={listRef} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-2 pb-4" data-scrollable data-testid="ai-chat-messages">
        {messages === null && !loadError ? (
          <div className="flex flex-col gap-3" aria-label="Loading the chat">
            <div className="ai-skeleton h-10 w-3/5 self-end rounded-2xl" />
            <div className="ai-skeleton h-24 w-4/5 rounded-2xl" />
            <div className="ai-skeleton h-10 w-2/5 self-end rounded-2xl" />
          </div>
        ) : null}

        {loadError ? (
          <div role="alert" className="rounded-xl bg-red/5 p-4 text-sm">
            <p>{loadError}</p>
            <Button
              size="sm"
              variant="secondary"
              className="mt-3"
              onClick={() => {
                setLoadError(null);
                load();
              }}
            >
              <RotateCcw /> Try again
            </Button>
          </div>
        ) : null}

        {empty ? (
          <div className="my-auto flex flex-col items-center gap-3 px-4 py-8 text-center text-sm text-grey-500" data-testid="ai-chat-empty">
            <span className="flex size-12 items-center justify-center rounded-full bg-green/10 text-green">
              <MessageCircleQuestion className="size-6" />
            </span>
            <p className="max-w-[30ch] leading-relaxed">
              Draw a loop around your work with the lasso, then choose <strong className="text-grey-900">Ask AI</strong>. Or type any question below.
            </p>
            <p className="text-xs">Your conversation is saved with this drawing. Only you see it.</p>
          </div>
        ) : null}

        {messages?.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="flex max-w-[85%] flex-col gap-2 self-end" data-testid="ai-chat-question">
              {m.image ? <Picture src={m.image} className="w-56 self-end" /> : null}
              <div className="rounded-2xl rounded-br-md bg-green px-4 py-2.5 whitespace-pre-wrap text-white">{m.content}</div>
            </div>
          ) : (
            <div key={m.id} className="ai-answer flex max-w-[95%] flex-col gap-1.5 self-start" data-testid="ai-chat-answer">
              <div className="rounded-2xl rounded-bl-md bg-beige-100 px-4 py-3 text-[15px]">
                <ChatMarkdown text={m.content} />
              </div>
              <div className="flex gap-1">
                {canAddToCanvas ? (
                  <Button size="sm" variant="ghost" onClick={() => onAddToCanvas(m.content)} data-testid="ai-chat-add">
                    <Plus /> Add to canvas
                  </Button>
                ) : null}
                <Button size="sm" variant="ghost" onClick={() => void copy(m)} aria-label="Copy the answer">
                  {copied === m.id ? <Check /> : <Copy />} {copied === m.id ? "Copied" : "Copy"}
                </Button>
              </div>
            </div>
          ),
        )}

        {sending ? (
          <>
            <div className="flex max-w-[85%] flex-col gap-2 self-end opacity-90">
              {sending.image ? <Picture src={sending.image} scanning className="w-56 self-end" /> : null}
              <div className="rounded-2xl rounded-br-md bg-green px-4 py-2.5 whitespace-pre-wrap text-white">{sending.message}</div>
            </div>
            <Thinking withPicture={!!sending.image} />
          </>
        ) : null}

        {failed ? (
          <div className="flex flex-col gap-2" data-testid="ai-chat-failed">
            <div className="flex max-w-[85%] flex-col gap-2 self-end opacity-70">
              {failed.image ? <Picture src={failed.image} className="w-56 self-end" /> : null}
              <div className="rounded-2xl rounded-br-md bg-green px-4 py-2.5 whitespace-pre-wrap text-white">{failed.message}</div>
            </div>
            <div role="alert" className="rounded-xl bg-red/5 p-3 text-sm">
              <p>{failed.error}</p>
              <Button size="sm" variant="secondary" className="mt-2" onClick={() => void send(failed.message, failed.image)}>
                <RotateCcw /> Try again
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <form
        className="border-t border-grey-100 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft, attachment?.dataUrl ?? null);
        }}
      >
        {attachment ? (
          <div className="mb-2 flex items-start gap-2" data-testid="ai-chat-attachment">
            <Picture src={attachment.dataUrl} className="w-28" />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <p className="text-xs text-grey-500">Goes with your next question.</p>
              {!draft.trim() ? (
                <div className="flex flex-wrap gap-1.5">
                  {QUICK.map((q) => (
                    <button
                      key={q.label}
                      type="button"
                      disabled={!!sending}
                      onClick={() => void send(q.text, attachment.dataUrl)}
                      className="rounded-full bg-beige-100 px-2.5 py-1 text-xs font-semibold hover:bg-sand/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <Button type="button" size="sm" variant="ghost" aria-label="Remove the picture" onClick={onClearAttachment}>
              <X />
            </Button>
          </div>
        ) : null}
        <div className="flex items-end gap-2 rounded-xl border border-grey-300/60 bg-white p-1.5 focus-within:ring-2 focus-within:ring-ring">
          <textarea
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send(draft, attachment?.dataUrl ?? null);
              }
            }}
            rows={1}
            maxLength={4000}
            placeholder={attachment ? "Ask about this…" : "Ask a question…"}
            aria-label="Your question"
            className="max-h-42 min-h-9 flex-1 resize-none border-0 bg-transparent px-2 py-1.5 leading-snug outline-none"
            data-testid="ai-chat-input"
          />
          <Button type="submit" size="sm" disabled={!draft.trim() || !!sending} aria-label="Send" data-testid="ai-chat-send" className="size-9 rounded-lg p-0">
            <ArrowUp />
          </Button>
        </div>
        <p className="mt-1.5 px-1 text-[11px] text-grey-500">Enter to send, Shift+Enter for a new line. Each question uses one AI use.</p>
      </form>

      <ConfirmDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title="Clear this conversation?"
        description="The questions and answers about this drawing are deleted. Notes you added to the canvas stay."
        confirmLabel="Clear chat"
        onConfirm={() => void clearChat()}
      />
    </SidePanel>
  );
}
