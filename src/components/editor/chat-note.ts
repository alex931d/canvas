import { measureText } from "@/lib/canvas/geometry";
import type { TextElement } from "@/lib/canvas/schema";
import type { FigurePart } from "@/lib/math/figures";

/*
 * An AI chat answer as a sticky note on the canvas: plain text in
 * handwriting on a yellow card, the same note the API and MCP server make.
 */

const INK = "#201f24";
const NOTE_FILL = "#fff1a8";

/** An answer as plain text for a note on the canvas: Markdown marks and math delimiters dropped. */
/** Common LaTeX as readable text, for a note that can't typeset it. */
function readableTex(tex: string): string {
  let t = tex;
  for (let i = 0; i < 4; i++) {
    t = t
      .replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, (_m, a: string, b: string) =>
        `${/^\w+$/.test(a) ? a : `(${a})`}/${/^\w+$/.test(b) ? b : `(${b})`}`,
      )
      .replace(/\\sqrt\{([^{}]*)\}/g, (_m, a: string) => (/^\w+$/.test(a) ? `√${a}` : `√(${a})`));
  }
  const SUP: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", n: "ⁿ", "-": "⁻", "+": "⁺" };
  return t
    .replace(/\^\{?([0-9n+-]{1,3})\}?/g, (m, d: string) => ([...d].every((c) => SUP[c]) ? [...d].map((c) => SUP[c]).join("") : m))
    .replace(/\\pm/g, "±")
    .replace(/\\mp/g, "∓")
    .replace(/\\times/g, "×")
    .replace(/\\cdot/g, "·")
    .replace(/\\div/g, "÷")
    .replace(/\\(le|leq)\b/g, "≤")
    .replace(/\\(ge|geq)\b/g, "≥")
    .replace(/\\(ne|neq)\b/g, "≠")
    .replace(/\\approx/g, "≈")
    .replace(/\\(Rightarrow|implies)/g, "⇒")
    .replace(/\\to\b|\\rightarrow/g, "→")
    .replace(/\\infty/g, "∞")
    .replace(/\\pi/g, "π")
    .replace(/\\theta/g, "θ")
    .replace(/\\(alpha|beta|Delta|delta)/g, (_m, g: string) => ({ alpha: "α", beta: "β", Delta: "Δ", delta: "δ" })[g] ?? g)
    .replace(/\\ce\{([^{}]*)\}/g, "$1")
    .replace(/\\(text|mathrm|mathbf)\{([^{}]*)\}/g, "$2")
    .replace(/\\(quad|qquad|,|;|!)/g, " ")
    .replace(/\\left|\\right/g, "")
    .replace(/[{}]/g, "")
    .replace(/ {2,}/g, " ");
}

export function plainText(text: string): string {
  return text
    .replace(/```[^\n]*\n?/g, "")
    .replace(/\$\$([\s\S]+?)\$\$/g, (_m, t: string) => readableTex(t.trim()))
    .replace(/\\\[([\s\S]+?)\\\]/g, (_m, t: string) => readableTex(t.trim()))
    .replace(/\\\((.+?)\\\)/g, (_m, t: string) => readableTex(t))
    .replace(/\$([^$\n]+)\$/g, (_m, t: string) => readableTex(t))
    .replace(/\\ce\{([^{}]*)\}/g, "$1")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/(?<![\w*])\*(?!\s)(.+?)\*(?!\w)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*•]\s+/gm, "• ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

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
