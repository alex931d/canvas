import "katex/dist/katex.min.css";
import katex from "katex";
import "katex/contrib/mhchem";

/**
 * TeX typeset on the server with KaTeX (\ce{} works too, through mhchem),
 * so guides show real math without any script. Safe to inject: trust is off,
 * so no links or raw HTML get through.
 */
export function Tex({
  latex,
  display = false,
  className,
}: {
  latex: string;
  display?: boolean;
  className?: string;
}) {
  const html = katex.renderToString(latex, {
    displayMode: display,
    throwOnError: false,
    strict: "ignore",
    trust: false,
    output: "htmlAndMathml",
  });
  return (
    <span className={className} dangerouslySetInnerHTML={{ __html: html }} />
  );
}
