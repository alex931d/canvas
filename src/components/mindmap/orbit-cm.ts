import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap, snippetCompletion, type CompletionContext } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { bracketMatching, HighlightStyle, indentOnInput, indentUnit, StreamLanguage, syntaxHighlighting, type StringStream } from "@codemirror/language";
import { linter, lintGutter, type Diagnostic } from "@codemirror/lint";
import { EditorState, type Extension } from "@codemirror/state";
import { drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers, placeholder } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { NODE_COLORS, NODE_SHAPES, run } from "@/lib/mindmap/orbit";

/*
 * CodeMirror for Orbit: highlighting, indenting, the first mistake
 * underlined as you type, and completions for the mind map parts.
 */

const KEYWORDS = new Set(["and", "break", "do", "else", "elseif", "end", "for", "function", "if", "in", "local", "not", "or", "return", "then", "while"]);
const MAP_WORDS = new Set(["map", "node", "link"]);
const BUILTINS = new Set(["print", "tostring", "tonumber", "type", "ipairs", "pairs", "error", "math", "string", "table"]);
const OPTIONS = new Set(["color", "shape", "note", "id", "side", "bold"]);

type State = { long: string | null; comment: boolean; indent: number };

const orbit = StreamLanguage.define<State>({
  name: "orbit",
  startState: () => ({ long: null, comment: false, indent: 0 }),
  copyState: (s) => ({ ...s }),
  token(stream: StringStream, state: State) {
    if (state.long) {
      const close = state.long;
      const i = stream.string.indexOf(close, stream.pos);
      if (i < 0) stream.skipToEnd();
      else {
        stream.pos = i + close.length;
        state.long = null;
      }
      return state.comment ? "comment" : "string";
    }
    if (stream.eatSpace()) return null;
    if (stream.match("--")) {
      const long = stream.match(/^\[(=*)\[/) as RegExpMatchArray | null;
      if (long) {
        state.long = `]${long[1]}]`;
        state.comment = true;
        const close = state.long;
        const i = stream.string.indexOf(close, stream.pos);
        if (i >= 0) {
          stream.pos = i + close.length;
          state.long = null;
        } else stream.skipToEnd();
        return "comment";
      }
      stream.skipToEnd();
      return "comment";
    }
    const long = stream.match(/^\[(=*)\[/) as RegExpMatchArray | null;
    if (long) {
      state.long = `]${long[1]}]`;
      state.comment = false;
      const i = stream.string.indexOf(state.long, stream.pos);
      if (i >= 0) {
        stream.pos = i + state.long.length;
        state.long = null;
      } else stream.skipToEnd();
      return "string";
    }
    const ch = stream.peek();
    if (ch === '"' || ch === "'") {
      stream.next();
      let escaped = false;
      while (!stream.eol()) {
        const c = stream.next();
        if (c === ch && !escaped) break;
        escaped = !escaped && c === "\\";
      }
      return "string";
    }
    if (stream.match(/^0x[0-9a-f]+/i) || stream.match(/^\d*\.?\d+(e[+-]?\d+)?/i)) return "number";
    const word = stream.match(/^[A-Za-z_][A-Za-z0-9_]*/) as RegExpMatchArray | null;
    if (word) {
      const w = word[0];
      if (w === "do" || w === "then" || w === "function") state.indent++;
      else if (w === "end" || w === "elseif") state.indent = Math.max(0, state.indent - 1);
      if (w === "true" || w === "false" || w === "nil") return "atom";
      if (MAP_WORDS.has(w)) return "keyword2";
      if (KEYWORDS.has(w)) return "keyword";
      if (BUILTINS.has(w)) return "builtin";
      if (OPTIONS.has(w) && stream.match(/^\s*=/, false)) return "property";
      return "variable";
    }
    if (stream.eat("{")) {
      state.indent++;
      return null;
    }
    if (stream.eat("}")) {
      state.indent = Math.max(0, state.indent - 1);
      return null;
    }
    if (stream.match(/^(\.\.\.|\.\.|==|~=|<=|>=|\/\/|[-+*/%^#<>=])/)) return "operator";
    stream.next();
    return null;
  },
  languageData: {
    commentTokens: { line: "--" },
    indentOnInput: /^\s*(end|else|elseif)$/,
  },
  indent(state, textAfter, cx) {
    // One step in for each block that's open; end, else and } go back out.
    const out = /^\s*(end|else|elseif|\})/.test(textAfter) ? 1 : 0;
    return Math.max(0, state.indent - out) * cx.unit;
  },
  tokenTable: { keyword2: t.definitionKeyword, builtin: t.standard(t.variableName), property: t.propertyName },
});

/** Colours for the code (on the dark panel). */
export const codeHighlight = HighlightStyle.define([
  { tag: t.comment, color: "#8d8c89", fontStyle: "italic" },
  { tag: t.keyword, color: "#c7b8ff" },
  { tag: t.definitionKeyword, color: "#7fd1c3", fontWeight: "600" },
  { tag: t.string, color: "#f4c58a" },
  { tag: t.number, color: "#f19a8b" },
  { tag: t.atom, color: "#f19a8b" },
  { tag: t.standard(t.variableName), color: "#9ec5ff" },
  { tag: t.propertyName, color: "#f5a3cd" },
  { tag: t.operator, color: "#b3b3b3" },
  { tag: t.variableName, color: "#ebeae7" },
]);

export const codeTheme = EditorView.theme(
  {
    "&": { height: "100%", backgroundColor: "transparent", color: "#ebeae7", fontSize: "13.5px" },
    ".cm-scroller": { fontFamily: '"IBM Plex Mono", ui-monospace, monospace', lineHeight: "1.65" },
    ".cm-content": { caretColor: "#7fd1c3", padding: "12px 0 40vh" },
    ".cm-cursor": { borderLeftColor: "#7fd1c3", borderLeftWidth: "2px" },
    ".cm-gutters": { backgroundColor: "transparent", color: "#6b6a72", border: "none" },
    ".cm-lineNumbers .cm-gutterElement": { padding: "0 10px 0 14px" },
    ".cm-activeLine": { backgroundColor: "rgba(255,255,255,0.04)" },
    ".cm-activeLineGutter": { backgroundColor: "transparent", color: "#ebeae7" },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": { backgroundColor: "rgba(127,209,195,0.25) !important" },
    ".cm-selectionMatch": { backgroundColor: "rgba(255,255,255,0.08)" },
    "&.cm-focused": { outline: "none" },
    ".cm-matchingBracket": { backgroundColor: "rgba(127,209,195,0.2)", color: "inherit" },
    ".cm-tooltip": { backgroundColor: "#2a2930", border: "1px solid #3a3940", borderRadius: "8px", color: "#ebeae7" },
    ".cm-tooltip-autocomplete > ul > li[aria-selected]": { backgroundColor: "#3f6fc4", color: "#fff" },
    ".cm-completionDetail": { color: "#b3b3b3", fontStyle: "normal", marginLeft: "8px" },
    ".cm-diagnostic-error": { borderLeft: "3px solid #f19a8b" },
    ".cm-lintRange-error": { backgroundImage: "none", textDecoration: "underline wavy #f19a8b", textUnderlineOffset: "3px" },
    ".cm-lint-marker": { width: "0.8em", height: "0.8em" },
    ".cm-placeholder": { color: "#6b6a72" },
    ".orbit-flash": { backgroundColor: "rgba(127,209,195,0.18)", borderRadius: "3px" },
  },
  { dark: true },
);

/** The first mistake, underlined where it is. */
const orbitLint = linter(
  (view) => {
    const src = view.state.doc.toString();
    const r = run(src);
    if (r.ok) return [];
    const from = Math.min(r.error.from, src.length);
    const to = Math.max(from, Math.min(r.error.to, src.length));
    const d: Diagnostic = { from, to: to === from && from < src.length ? from + 1 : to, severity: "error", message: r.error.message };
    return [d];
  },
  { delay: 350 },
);

function complete(ctx: CompletionContext) {
  // Inside a string after color = or shape = : the allowed values.
  const before = ctx.state.sliceDoc(Math.max(0, ctx.pos - 40), ctx.pos);
  const value = /\b(color|shape|side)\s*=\s*["']([a-z]*)$/.exec(before);
  if (value) {
    const list = value[1] === "color" ? Object.keys(NODE_COLORS) : value[1] === "shape" ? [...NODE_SHAPES] : ["left", "right"];
    return {
      from: ctx.pos - value[2].length,
      options: list.map((v) => ({ label: v, type: "enum", detail: value[1] === "color" ? NODE_COLORS[v as keyof typeof NODE_COLORS] : undefined })),
    };
  }
  const word = ctx.matchBefore(/[A-Za-z_.]+/);
  if (!word || (word.from === word.to && !ctx.explicit)) return null;
  const inTable = /\{[^}]*$/.test(ctx.state.sliceDoc(Math.max(0, ctx.pos - 120), ctx.pos));
  if (inTable) {
    return {
      from: word.from,
      options: [
        snippetCompletion('color = "${blue}"', { label: "color", type: "property", detail: "branch colour" }),
        snippetCompletion('shape = "${box}"', { label: "shape", type: "property", detail: NODE_SHAPES.join(", ") }),
        snippetCompletion('note = "${}"', { label: "note", type: "property", detail: "small text under it" }),
        snippetCompletion('side = "${left}"', { label: "side", type: "property", detail: "left or right" }),
        snippetCompletion("bold = true", { label: "bold", type: "property" }),
        snippetCompletion('id = "${}"', { label: "id", type: "property", detail: "for links" }),
      ],
    };
  }
  return {
    from: word.from,
    options: [
      snippetCompletion('node "${Idea}"', { label: "node", type: "keyword", detail: "a branch" }),
      snippetCompletion('node "${Idea}" do\n\t${}\nend', { label: "node … do", type: "keyword", detail: "a branch with children" }),
      snippetCompletion('map "${Topic}" do\n\t${}\nend', { label: "map", type: "keyword", detail: "the centre" }),
      snippetCompletion('link("${from}", "${to}")', { label: "link", type: "function", detail: "an arrow between nodes" }),
      snippetCompletion("for i, ${v} in ipairs(${list}) do\n\t${}\nend", { label: "for … in ipairs", type: "keyword" }),
      snippetCompletion("for ${i} = 1, ${3} do\n\t${}\nend", { label: "for i = 1, n", type: "keyword" }),
      snippetCompletion("local function ${name}(${})\n\t${}\nend", { label: "local function", type: "keyword" }),
      snippetCompletion("if ${x} then\n\t${}\nend", { label: "if", type: "keyword" }),
      snippetCompletion("local ${name} = ${}", { label: "local", type: "keyword" }),
      ...["print", "tostring", "tonumber", "ipairs", "pairs", "type"].map((f) => ({ label: f, type: "function" })),
      ...["math.floor", "math.ceil", "math.abs", "math.sqrt", "math.max", "math.min", "math.pi", "string.upper", "string.lower", "string.rep", "string.sub", "string.format", "string.len", "table.insert", "table.remove", "table.concat"].map(
        (f) => ({ label: f, type: "function" }),
      ),
    ],
  };
}

export function orbitExtensions(onChange: (code: string) => void, onCursor: (pos: number, code: string) => void): Extension[] {
  return [
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightActiveLine(),
    history(),
    drawSelection(),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    autocompletion({ override: [complete], icons: false }),
    orbit,
    syntaxHighlighting(codeHighlight),
    indentUnit.of("  "),
    EditorState.tabSize.of(2),
    orbitLint,
    lintGutter(),
    codeTheme,
    placeholder('map "Topic" do … end'),
    keymap.of([...closeBracketsKeymap, ...completionKeymap, ...historyKeymap, indentWithTab, ...defaultKeymap]),
    EditorView.lineWrapping,
    EditorView.updateListener.of((u) => {
      if (u.docChanged) onChange(u.state.doc.toString());
      // Only the person moving the cursor (clicking, typing, arrow keys) picks a node: not the
      // selection the map itself sets, or its edits.
      const byHand = u.transactions.some(
        (tr) => !tr.isUserEvent("input.map") && (tr.isUserEvent("select") || tr.isUserEvent("input") || tr.isUserEvent("delete") || tr.isUserEvent("move")),
      );
      if (u.selectionSet && u.view.hasFocus && byHand) onCursor(u.state.selection.main.head, u.state.doc.toString());
    }),
  ];
}
