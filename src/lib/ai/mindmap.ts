import "server-only";

import { MINDMAP_SOURCE_MAX } from "@/lib/canvas/schema";
import { run } from "@/lib/mindmap/orbit";
import { ORBIT_GUIDE } from "@/lib/mindmap/reference";
import { AiError, askAi, parseJsonReply } from "./chat";

/*
 * The AI writing Orbit (src/lib/mindmap/orbit.ts): a mind map of a topic
 * framed on the canvas (from a picture of the frame and the words in it),
 * or a change to a map's code asked for in the editor. Its code is run
 * here; if it has a mistake, the AI is shown the error once to fix it.
 */

export type MindmapAsk = {
  /** A picture of a framed topic (data URL). */
  image?: string | null;
  /** Typed text and equations in the frame. */
  text?: string;
  /** What the student asked for, in the editor. */
  request?: string;
  /** The map's code now, when changing it. */
  code?: string;
};

export type MindmapReply = { title: string; code: string };

const SYSTEM = `You draw mind maps in Orbit for students inside Studiables, a canvas where they write notes by hand.

${ORBIT_GUIDE}

A good study mind map: the topic in the centre; 3 to 7 main branches for the big ideas, each with its own colour; 2 to 5 short children each, a level deeper only where the notes go deeper; labels of a few words, with details in notes; a link or two where ideas connect across branches. Keep it under 60 nodes. Indent with two spaces.

Reply with JSON only: {"title": "the topic in a few words", "code": "the whole Orbit program"}`;

function content(ask: MindmapAsk) {
  const parts: string[] = [];
  if (ask.code !== undefined) {
    parts.push(`The mind map's code now:\n${ask.code.slice(0, MINDMAP_SOURCE_MAX)}`);
    parts.push(
      ask.request?.trim()
        ? `Change it as the student asks, keeping what they didn't ask to change, and their comments: ${ask.request.trim()}`
        : "Tidy it up and fill in what's missing.",
    );
  } else if (ask.image) {
    parts.push(
      `Make a mind map of the topic in this picture of the student's notes. Read all of it first: handwriting, equations, diagrams. Only use what the notes cover; leave out what you can't read.${ask.request?.trim() ? ` They asked: ${ask.request.trim()}` : ""}`,
    );
  } else {
    parts.push(`Make a mind map: ${ask.request?.trim() || "a topic of your choice"}`);
  }
  if (ask.text?.trim()) parts.push(`Typed text and equations in the frame:\n${ask.text.trim().slice(0, 3000)}`);
  const text = { type: "text" as const, text: parts.join("\n\n") };
  return ask.image ? [text, { type: "image_url" as const, image_url: { url: ask.image } }] : [text];
}

/** The code from a reply, without a code fence the AI may have wrapped it in. */
export function codeOf(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/^\s*```[a-z]*\n/i, "")
    .replace(/\n```\s*$/, "")
    .replace(/\r\n/g, "\n")
    .trim()
    .concat("\n");
}

export async function writeMindmap(ask: MindmapAsk): Promise<MindmapReply> {
  const user = content(ask);
  const call = (u: typeof user | string = user) =>
    askAi({
      name: "mind map writer",
      system: SYSTEM,
      user: u,
      temperature: 0.3,
      tooLong: "The AI took too long to make that mind map. Try a smaller frame.",
    });
  let raw = await call();
  for (let attempt = 0; ; attempt++) {
    type Reply = { title?: unknown; code?: unknown } | null;
    const reply = ((): Reply => {
      try {
        return parseJsonReply(raw) as Reply;
      } catch {
        return null; // not JSON: no code
      }
    })();
    const code = codeOf(reply?.code);
    const title = typeof reply?.title === "string" && reply.title.trim() ? reply.title.trim().slice(0, 80) : "Mind map";
    if (!code.trim()) throw new AiError("The AI didn't write a mind map. Try again.", 502);
    if (code.length > MINDMAP_SOURCE_MAX) throw new AiError("The AI's mind map was too long. Try a smaller frame.", 502);
    const result = run(code);
    if (result.ok) return { title, code };
    if (attempt >= 1) throw new AiError(`The AI's mind map had a mistake it couldn't fix (line ${result.error.line}: ${result.error.message}). Try again.`, 502);
    // Show it the mistake once.
    raw = await call(`This mind map's Orbit code has a mistake on line ${result.error.line}: ${result.error.message}\n\n${code}\nReply with the whole program fixed, as the same JSON, title included.`);
  }
}
