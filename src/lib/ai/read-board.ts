import "server-only";

import { z } from "zod";
import { askAi, isAiConfigured, parseJsonReply } from "./chat";

/*
 * Reading a patch of handwriting for search (src/lib/search/indexer.ts):
 * the words and maths written there, and what any drawing in it shows. It
 * runs in the background, on the board owner's behalf.
 */

const replySchema = z.object({ text: z.string().max(4000).default(""), diagram: z.string().max(400).default("") });

export const canReadInk = isAiConfigured;

export async function readInk(imageDataUrl: string): Promise<{ text: string; diagram: string }> {
  const system = `You read a patch of a student's whiteboard on Studiables so they can search their boards later: handwriting, maths, sketches and diagrams. Read all of it.

Reply with JSON only: {"text": "...", "diagram": "..."}
- text: every word and number written there, in reading order, as plain text. Write maths in LaTeX between $…$. No commentary.
- diagram: if there's a drawing, diagram or graph, one short sentence saying what it shows, with its labels ("a labelled diagram of a plant cell: nucleus, chloroplast, cell wall"). Otherwise "".
If nothing can be read, give "" for both.`;
  const reply = await askAi({
    name: "board reader",
    system,
    user: [
      { type: "text", text: "Read this patch of the board." },
      { type: "image_url", image_url: { url: imageDataUrl } },
    ],
    tooLong: "The AI took too long to read that.",
  });
  let raw: unknown = null;
  try {
    raw = parseJsonReply(reply);
  } catch {
    /* below */
  }
  const parsed = replySchema.safeParse(raw);
  return parsed.success ? { text: parsed.data.text.trim(), diagram: parsed.data.diagram.trim() } : { text: "", diagram: "" };
}
