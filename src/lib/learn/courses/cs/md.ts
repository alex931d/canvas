/**
 * For writing the course: a template tag that keeps backslashes as typed
 * (like String.raw, so regular expressions such as \d+ stay as they are),
 * with three escapes for writing JavaScript inside a template string:
 * \` is a backtick, \${ is a literal "${", and a line of ~~~ (or ~~~js)
 * is a code fence.
 */
export const md = (s: TemplateStringsArray, ...v: unknown[]) =>
  String.raw(s, ...v)
    .replace(/\\`/g, "`")
    .replace(/\\\$\{/g, "${")
    .replace(/^(\s*)~~~/gm, "$1```");

/** The same, for code (programs, starters and examples). */
export const js = md;
