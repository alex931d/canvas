/*
 * Markdown and LaTeX as plain text, for places that can't typeset them:
 * sticky notes from the AI chat, and flashcards on the canvas.
 */

/** Common LaTeX as readable text, for a note that can't typeset it. */
export function readableTex(tex: string): string {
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

/** Markdown marks and math delimiters dropped; common LaTeX made readable. */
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

