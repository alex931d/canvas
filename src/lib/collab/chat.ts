import type { ChatMessage } from "./notify";
import { avatarUrl } from "@/lib/profile/avatar";

/** The longest chat message, in characters. */
export const MESSAGE_MAX = 2000;

export type MessageRow = { id: string; userId: string | null; name: string | null; avatar: Date | null; body: string; at: ChatMessage["at"]; createdAt: Date };

export function toMessage(r: MessageRow): ChatMessage {
  return {
    id: r.id,
    u: r.userId,
    n: r.name ?? "Someone",
    a: r.userId ? avatarUrl(r.userId, r.avatar) : null,
    body: r.body,
    at: r.at ?? null,
    ts: r.createdAt.toISOString(),
  };
}

