/** Handwritten code as read by the AI (src/lib/ai/read-code.ts): its Python, and where each written line is. */
export type CodeReading = {
  source: string;
  /** It was written as pseudocode. */
  pseudo: boolean;
  /** The handwritten lines, top to bottom, as fractions of the picture's height. */
  written: { text: string; top: number; bottom: number }[];
  /** For each Python line, the written line (0-based) it came from, or -1. */
  map: number[];
};
