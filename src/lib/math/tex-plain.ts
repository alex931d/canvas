/*
 * Simple LaTeX to the plain expression syntax src/lib/math/expr.ts reads:
 * fractions, roots, powers, products, Greek letters and named functions.
 * Enough for an equation read from handwriting or typed in a maths box;
 * anything it doesn't know is dropped, and the expression checker decides.
 */
export function latexToExpr(tex: string): string {
  let s = tex.replace(/\\left|\\right|\\,|\\;|\\!|\\ |\\displaystyle/g, "");
  for (let i = 0; i < 4; i++) {
    s = s
      .replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, "(($1)/($2))")
      .replace(/\\sqrt\[([^\]]*)\]\{([^{}]*)\}/g, "(($2)^(1/($1)))")
      .replace(/\\sqrt\{([^{}]*)\}/g, "sqrt($1)")
      .replace(/\^\{([^{}]*)\}/g, "^($1)")
      .replace(/_\{[^{}]*\}/g, "");
  }
  return s
    .replace(/\\(cdot|times)/g, "*")
    .replace(/\\div/g, "/")
    .replace(/\\pi/g, "pi")
    .replace(/\\theta/g, "θ")
    .replace(/\\(sin|cos|tan|sec|csc|cot|ln|log|exp|arcsin|arccos|arctan)/g, "$1")
    .replace(/\\[a-zA-Z]+/g, "")
    .replace(/[{}]/g, "")
    .replace(/−/g, "-")
    .trim();
}
