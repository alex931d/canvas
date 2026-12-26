import "server-only";

import { z } from "zod";
import type { CodeReading } from "@/lib/trace/reading";
import { AiError, askAi, parseJsonReply } from "./chat";

/*
 * Code you write by hand that runs: the AI reads handwritten Python or
 * exam-style pseudocode from a picture of the selection, says where each
 * written line is, and gives Python the app runs a step at a time
 * (src/lib/trace). Each Python line says which written line it came from,
 * so the board can highlight the student's own handwriting as it runs.
 */

const SYSTEM = `You read a student's handwritten code on Studiables (a whiteboard) so it can be run a step at a time. It's Python, or pseudocode (exam-board style, like OCR, AQA or Cambridge pseudocode, or informal), or neither.

Reply with JSON only:
{"kind":"code","language":"python","written":[{"text":"total = 0","top":0.04,"bottom":0.12}, …],"python":[{"code":"total = 0","from":1}, …]}

- written: every handwritten line, top to bottom, exactly as written (fix nothing), with where it is: top and bottom as fractions of the picture's height (0 top, 1 bottom).
- language: "python" if it's written as Python, else "pseudocode".
- python: the program as Python, one item per line, with its indentation as spaces in "code". "from" is the number (1, 2, …) of the written line it comes from.
- If it's Python: copy it line for line, fixing only what handwriting gets wrong: indentation (4 spaces a level, from how it's laid out), a missing colon after if/for/while/def/else, curly quotes, letters misread as other letters. Keep the student's mistakes in logic and naming: they're learning from what happens.
- If it's pseudocode: translate it to plain Python faithfully, keeping the names. FOR i ← 1 TO 10 is for i in range(1, 11). OUTPUT / PRINT / DISPLAY is print. INPUT x / x ← USERINPUT is x = input() (wrap in int(…) if it's used as a number). ← and = assign. ARRAY nums[5] is nums = [0] * 5. ENDIF / NEXT i / ENDWHILE / ENDFUNCTION just end blocks. REPEAT … UNTIL c is while True: … if c: break. Use // for DIV and % for MOD. Arrays stay 0-based unless the pseudocode clearly counts from 1, then keep its indexes and size the list one bigger.
- Use only: variables, numbers, strings, lists, dicts, sets, tuples, if/elif/else, while, for, range, def/return, classes, try/except, f-strings, print, input, len, int, str, float, and the math and random modules. No files, no other imports.
- If the picture isn't code or pseudocode: {"kind":"none"}`;

const lineSchema = z.object({
  text: z.string().max(400),
  top: z.number().min(-0.2).max(1.2),
  bottom: z.number().min(-0.2).max(1.2),
});
const replySchema = z.union([
  z.object({
    kind: z.literal("code"),
    language: z.enum(["python", "pseudocode"]).catch("python"),
    written: z.array(lineSchema).max(300),
    python: z
      .array(z.object({ code: z.string().max(400), from: z.number().int().min(0).max(1000).catch(0) }))
      .min(1)
      .max(400),
  }),
  z.object({ kind: z.literal("none") }),
]);

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** The code in a picture of handwriting, or null when it isn't code. */
export async function readCode(imageDataUrl: string): Promise<CodeReading | null> {
  const reply = await askAi({
    name: "code reader",
    system: SYSTEM,
    user: [
      { type: "text", text: "Read this code." },
      { type: "image_url", image_url: { url: imageDataUrl } },
    ],
    tooLong: "The AI took too long to read that code.",
  });
  let raw: unknown;
  try {
    raw = parseJsonReply(reply);
  } catch {
    throw new AiError("The code reader's answer couldn't be read. Try again.", 502);
  }
  const parsed = replySchema.safeParse(raw);
  if (!parsed.success) throw new AiError("The code reader's answer didn't make sense. Try again, or write the code more clearly.", 502);
  if (parsed.data.kind === "none") return null;
  const written = parsed.data.written
    .map((l) => {
      const top = clamp01(Math.min(l.top, l.bottom));
      const bottom = clamp01(Math.max(l.top, l.bottom));
      return { text: l.text, top, bottom: bottom - top < 0.01 ? Math.min(1, top + 0.02) : bottom };
    })
    .sort((a, b) => a.top - b.top);
  const lines = parsed.data.python.map((l) => l.code.replace(/\t/g, "    ").replace(/\s+$/, ""));
  return {
    source: lines.join("\n").slice(0, 20_000),
    pseudo: parsed.data.language === "pseudocode",
    written,
    map: parsed.data.python.map((l) => (l.from >= 1 && l.from <= written.length ? l.from - 1 : -1)),
  };
}
