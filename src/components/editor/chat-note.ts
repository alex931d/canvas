import { measureText } from "@/lib/canvas/geometry";
import type { TextElement } from "@/lib/canvas/schema";
import type { FigurePart } from "@/lib/math/figures";
import { plainText } from "@/lib/text/plain";

/*
 * An AI chat answer as a sticky note on the canvas: plain text in
 * handwriting on a yellow card, the same note the API and MCP server make.
 */

const INK = "#201f24";
const NOTE_FILL = "#fff1a8";

export { plainText };

function wrap(text: string, width: number, size: number) {
  const perLine = Math.max(4, Math.floor(width / (size * 0.48)));
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      if (!line) line = word;
      else if ((line + " " + word).length <= perLine) line += " " + word;
      else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  return lines.join("\n");
}

/** A sticky note with the answer, at 0,0 (insertFigure places it). Long answers are cut at 1,500 characters. */
export function answerNote(answer: string): FigurePart[] {
  const plain = plainText(answer);
  const body = plain.length > 1500 ? `${plain.slice(0, 1500).trimEnd()}…` : plain;
  const w = 420;
  const size = 24;
  const text: Omit<TextElement, "id"> = {
    type: "text",
    color: INK,
    x: 20,
    y: 18,
    text: wrap(body || "(empty answer)", w - 40, size),
    fontSize: size,
    font: "hand",
  };
  const h = Math.max(w * 0.4, measureText({ ...text, id: "x" }).h + 36);
  return [{ type: "rect", color: NOTE_FILL, size: 1, fill: NOTE_FILL, x: 0, y: 0, w, h: Math.round(h) }, text];
}
