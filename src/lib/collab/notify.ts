import "server-only";

import type { Presentation } from "@/lib/canvas/schema";
import type { DraftPiece } from "./peer-drafts";
import type { SessionState } from "./session";
import { bus } from "./bus";
import { hub } from "./hub";

/**
 * Live events for the people looking at a drawing. `notify` hands them to
 * this server's open streams straight away (from memory) and to the other
 * app servers through the bus (src/lib/collab/bus.ts). Changes themselves
 * aren't in the message: the hub reads them from drawing_changes, so a
 * message can be small, late, doubled or lost without anyone missing a
 * change.
 *
 * Call it after the database work has committed, never inside a
 * transaction: a stream told about a change must be able to read it.
 */

export type HubMessage =
  /** New rows in drawing_changes. */
  | { t: "change"; d: string }
  /** Someone's cursor, selection or arrival/departure (never stored). */
  | {
      t: "presence";
      d: string;
      c: string;
      u: string;
      n: string;
      /** Their profile picture URL, if they have one. */
      a?: string | null;
      cur: { x: number; y: number } | null;
      sel: string[];
      /** A piece of what they're drawing, or null when they've stopped (see peer-drafts.ts). */
      dr?: DraftPiece | null;
      /** Pointing with the laser, and their spotlight (see peers.ts). */
      lz?: boolean;
      sp?: { x: number; y: number; r: number } | null;
      hello?: boolean;
      bye?: boolean;
    }
  /** The title or the presentation style changed. */
  | { t: "meta"; d: string; title?: string; presentation?: Presentation }
  /** Sharing changed: subscribers re-check what they're allowed. */
  | { t: "access"; d: string }
  /** The answers layer was hidden from viewers or shown again: viewers reload the drawing. */
  | { t: "layers"; d: string; answersHidden: boolean }
  /** The owner deleted the drawing. */
  | { t: "deleted"; d: string }
  /** A chat message was posted (or, with `gone`, deleted). */
  | { t: "message"; d: string; m: ChatMessage }
  /** The study-together timer changed (null: it stopped). */
  | { t: "session"; d: string; s: SessionWire | null }
  | { t: "unmessage"; d: string; id: string }
  /** A pinned comment was added, changed, resolved or deleted: the comments are read again. */
  | { t: "comments"; d: string };

/** The timer as the people on the drawing get it: its anchor, and who started it by name. */
export type SessionWire = SessionState & { startedByName: string | null };

/** A chat message as the people on the drawing get it. */
export type ChatMessage = {
  id: string;
  /** Who wrote it (null when their account is gone), their name and picture. */
  u: string | null;
  n: string;
  a: string | null;
  body: string;
  at: { x: number; y: number; z: number } | null;
  /** When, ISO. */
  ts: string;
};

export async function notify(message: HubMessage) {
  hub.receive(message);
  await bus.publish(message);
}
