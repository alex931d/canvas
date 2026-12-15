import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
  snippetCompletion,
  type CompletionContext,
} from "@codemirror/autocomplete";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import {
  bracketMatching,
  indentOnInput,
  indentUnit,
  StreamLanguage,
  syntaxHighlighting,
} from "@codemirror/language";
import { lua } from "@codemirror/legacy-modes/mode/lua";
import { lintGutter, setDiagnostics, type Diagnostic } from "@codemirror/lint";
import { EditorState, type Extension } from "@codemirror/state";
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { codeHighlight, codeTheme } from "@/components/mindmap/orbit-cm";
import { BODY_COLORS, type LabError } from "@/lib/lab/custom/types";
import { ExperimentTemplates } from "@/lib/lab/custom/templates";

/*
 * CodeMirror for a lab's Lua: highlighting, the lab's own functions as
 * completions, and the run's error underlined on its line. Same dark panel
 * as the mind map's Orbit code.
 */

const FIELDS: Record<string, string[]> = {
  world: [
    "gravity",
    "duration",
    "ground",
    "air",
    "G",
    "bounce",
    "friction",
    "playback",
    "unit",
  ],
  ball: [
    "name",
    "x",
    "y",
    "radius",
    "mass",
    "vx",
    "vy",
    "color",
    "bounce",
    "friction",
    "fixed",
  ],
  box: [
    "name",
    "x",
    "y",
    "width",
    "height",
    "angle",
    "mass",
    "vx",
    "vy",
    "color",
    "bounce",
    "friction",
    "fixed",
  ],
  spring: ["a", "b", "x", "y", "k", "length", "damping"],
  rod: ["a", "b", "x", "y", "length"],
  force: ["on", "fx", "fy", "from", "to"],
};

function complete(ctx: CompletionContext) {
  const before = ctx.state.sliceDoc(Math.max(0, ctx.pos - 200), ctx.pos);
  const color = /\bcolor\s*=\s*["']([a-z]*)$/.exec(before);
  if (color)
    return {
      from: ctx.pos - color[1].length,
      options: Object.entries(BODY_COLORS).map(([label, hex]) => ({
        label,
        type: "enum",
        detail: hex,
      })),
    };
  const word = ctx.matchBefore(/[A-Za-z_.]+/);
  if (!word || (word.from === word.to && !ctx.explicit)) return null;
  // Inside world { … }, ball { … } and so on: that part's fields.
  const open = /\b(world|ball|box|spring|rod|force)\s*\(?\s*\{[^{}]*$/.exec(
    before,
  );
  if (open)
    return {
      from: word.from,
      options: FIELDS[open[1]].map((f) =>
        snippetCompletion(`${f} = \${}`, { label: f, type: "property" }),
      ),
    };
  return {
    from: word.from,
    options: [
      ...ExperimentTemplates.shared.reference.map((r) =>
        r.sig.startsWith("function")
          ? snippetCompletion(
              `function ${r.name}(${r.name === "update" ? "t, dt" : r.name === "hit" ? "a, b" : ""})\n\t\${}\nend`,
              {
                label: r.name,
                type: "function",
                detail: "your function",
                info: r.doc,
              },
            )
          : snippetCompletion(r.sig.replace(/"(\w+)"/, '"${$1}"'), {
              label: r.name,
              type: "function",
              info: r.doc,
            }),
      ),
      snippetCompletion("for ${i} = 1, ${10} do\n\t${}\nend", {
        label: "for i = 1, n",
        type: "keyword",
      }),
      snippetCompletion("if ${x} then\n\t${}\nend", {
        label: "if",
        type: "keyword",
      }),
      snippetCompletion("local ${name} = ${}", {
        label: "local",
        type: "keyword",
      }),
      ...[
        "math.sin",
        "math.cos",
        "math.sqrt",
        "math.abs",
        "math.pi",
        "math.rad",
        "math.deg",
        "math.random",
        "math.floor",
        "math.max",
        "math.min",
        "string.format",
        "print",
        "tostring",
      ].map((f) => ({ label: f, type: "function" })),
    ],
  };
}

export function luaExtensions(onChange: (code: string) => void): Extension[] {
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
    StreamLanguage.define(lua),
    syntaxHighlighting(codeHighlight),
    indentUnit.of("  "),
    EditorState.tabSize.of(2),
    lintGutter(),
    codeTheme,
    keymap.of([
      ...closeBracketsKeymap,
      ...completionKeymap,
      ...historyKeymap,
      indentWithTab,
      ...defaultKeymap,
    ]),
    EditorView.lineWrapping,
    EditorView.updateListener.of((u) => {
      if (u.docChanged) onChange(u.state.doc.toString());
    }),
  ];
}

/** Underline the run's error on its line (or clear it). */
export function showError(view: EditorView, error: LabError | null) {
  const doc = view.state.doc;
  const diags: Diagnostic[] = [];
  if (
    error &&
    error.line !== null &&
    error.line >= 1 &&
    error.line <= doc.lines
  ) {
    const line = doc.line(error.line);
    const text = line.text;
    const lead = text.length - text.trimStart().length;
    diags.push({
      from: line.from + lead,
      to: Math.max(line.from + lead + 1, line.to),
      severity: "error",
      message: error.message,
    });
  }
  view.dispatch(setDiagnostics(view.state, diags));
}
