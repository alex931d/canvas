"use client";

import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { bracketMatching, HighlightStyle, indentOnInput, indentUnit, StreamLanguage, syntaxHighlighting, type StreamParser } from "@codemirror/language";
import { c, cpp, csharp, java } from "@codemirror/legacy-modes/mode/clike";
import { css } from "@codemirror/legacy-modes/mode/css";
import { javascript, typescript } from "@codemirror/legacy-modes/mode/javascript";
import { python } from "@codemirror/legacy-modes/mode/python";
import { standardSQL } from "@codemirror/legacy-modes/mode/sql";
import { html } from "@codemirror/legacy-modes/mode/xml";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import { drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { Loader2, Play } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { Button, Dialog, DialogContent, Input } from "@/components/kit";
import { CODE_LANGS, codeHeight, TOKEN_COLORS } from "@/lib/canvas/code-render";
import type { CodeElement, CodeLang } from "@/lib/canvas/schema";
import { pythonLoaded, runJavaScript, runPython } from "@/lib/code/runner";
import { cn } from "@/lib/utils";

/*
 * The editor for a code block: CodeMirror with the language's colours, a
 * title, and Run for Python and JavaScript (in the browser, off the page).
 * Saving keeps the code, and the last run's output to show on the board.
 */

const MODES: Partial<Record<CodeLang, StreamParser<unknown>>> = {
  python: python as StreamParser<unknown>,
  javascript: javascript as StreamParser<unknown>,
  typescript: typescript as StreamParser<unknown>,
  java: java as StreamParser<unknown>,
  c: c as StreamParser<unknown>,
  cpp: cpp as StreamParser<unknown>,
  csharp: csharp as StreamParser<unknown>,
  sql: standardSQL as StreamParser<unknown>,
  css: css as StreamParser<unknown>,
  html: html as StreamParser<unknown>,
};

const highlight = HighlightStyle.define([
  { tag: t.comment, color: TOKEN_COLORS.comment, fontStyle: "italic" },
  { tag: [t.keyword, t.controlKeyword, t.definitionKeyword, t.modifier], color: TOKEN_COLORS.keyword },
  { tag: [t.string, t.special(t.string)], color: TOKEN_COLORS.string },
  { tag: [t.number, t.bool, t.atom], color: TOKEN_COLORS.number },
  { tag: [t.standard(t.variableName), t.typeName, t.className], color: TOKEN_COLORS.builtin },
  { tag: [t.function(t.variableName), t.propertyName], color: TOKEN_COLORS.function },
  { tag: [t.tagName, t.angleBracket], color: TOKEN_COLORS.tag },
  { tag: [t.operator, t.punctuation, t.bracket], color: TOKEN_COLORS.punct },
  { tag: t.variableName, color: TOKEN_COLORS.plain },
]);

const theme = EditorView.theme(
  {
    "&": { height: "100%", backgroundColor: "#1d1d21", color: TOKEN_COLORS.plain, fontSize: "14px" },
    ".cm-scroller": { fontFamily: '"JetBrains Mono Variable", ui-monospace, monospace', lineHeight: "1.6" },
    ".cm-content": { caretColor: "#82c9d7", padding: "10px 0" },
    ".cm-cursor": { borderLeftColor: "#82c9d7", borderLeftWidth: "2px" },
    ".cm-gutters": { backgroundColor: "#1d1d21", color: "#5c5b63", border: "none" },
    ".cm-activeLine": { backgroundColor: "rgba(255,255,255,0.04)" },
    ".cm-activeLineGutter": { backgroundColor: "transparent", color: "#e6e3dc" },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": { backgroundColor: "rgba(130,201,215,0.25) !important" },
    "&.cm-focused": { outline: "none" },
    ".cm-matchingBracket": { backgroundColor: "rgba(130,201,215,0.2)", color: "inherit" },
  },
  { dark: true },
);

/**
 * CodeMirror set up for a code block: the language's colours, the dark
 * theme, brackets and indenting. Shared by the canvas's code editor and the
 * code modules in lessons (src/components/learn/learn-code.tsx).
 */
export function codeExtensions({
  lang,
  readOnly = false,
  onChange,
  label = "Code",
  langSlot,
}: {
  lang: CodeLang;
  readOnly?: boolean;
  onChange?: (code: string) => void;
  label?: string;
  /** Put the language in this compartment, to change it later. */
  langSlot?: Compartment;
}): Extension {
  const mode = MODES[lang];
  const language = mode ? StreamLanguage.define(mode) : [];
  return [
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightActiveLine(),
    drawSelection(),
    history(),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    indentUnit.of(lang === "python" ? "    " : "  "),
    keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
    langSlot ? langSlot.of(language) : language,
    syntaxHighlighting(highlight),
    theme,
    EditorState.readOnly.of(readOnly),
    EditorView.editable.of(!readOnly),
    EditorView.updateListener.of((u) => {
      if (u.docChanged) onChange?.(u.state.doc.toString());
    }),
    EditorView.contentAttributes.of({ "aria-label": label }),
  ];
}

export const STARTERS: Record<CodeLang, string> = {
  python: 'def greet(name):\n    return f"Hello, {name}!"\n\nfor name in ["Ada", "Alan"]:\n    print(greet(name))\n',
  javascript: "const squares = [1, 2, 3, 4].map((n) => n * n);\nconsole.log(squares);\n",
  typescript: "function add(a: number, b: number): number {\n  return a + b;\n}\n",
  java: 'public class Main {\n  public static void main(String[] args) {\n    System.out.println("Hello");\n  }\n}\n',
  c: '#include <stdio.h>\n\nint main(void) {\n  printf("Hello\\n");\n  return 0;\n}\n',
  cpp: '#include <iostream>\n\nint main() {\n  std::cout << "Hello" << std::endl;\n}\n',
  csharp: 'Console.WriteLine("Hello");\n',
  sql: "SELECT name, grade\nFROM students\nWHERE grade >= 90\nORDER BY grade DESC;\n",
  html: '<!doctype html>\n<h1 class="title">Hello</h1>\n',
  css: ".title {\n  color: teal;\n  font-size: 2rem;\n}\n",
  text: "",
};

export function CodeEditor({
  element,
  readOnly,
  onDone,
}: {
  element: CodeElement;
  readOnly: boolean;
  /** Closing: the block as it should be saved (or the same one, unchanged). */
  onDone: (el: CodeElement) => void;
}) {
  const [lang, setLang] = useState<CodeLang>(element.lang);
  const [title, setTitle] = useState(element.title ?? "");
  const [output, setOutput] = useState<{ text: string; error: boolean } | null>(
    element.output !== undefined ? { text: element.output, error: !!element.outputError } : null,
  );
  const [running, setRunning] = useState<null | "run" | "load">(null);
  const viewRef = useRef<EditorView | null>(null);
  const langSlot = useRef(new Compartment());
  const sourceRef = useRef(element.source);

  // CodeMirror mounts into the dialog's portal: a callback ref sees the node when it's there.
  const mount = useCallback(
    (node: HTMLDivElement | null) => {
      viewRef.current?.destroy();
      viewRef.current = null;
      if (!node) return;
      viewRef.current = new EditorView({
        parent: node,
        state: EditorState.create({
          doc: element.source,
          extensions: [
            codeExtensions({
              lang: element.lang,
              readOnly,
              onChange: (code) => (sourceRef.current = code),
              langSlot: langSlot.current,
            }),
          ],
        }),
      });
      if (!readOnly) viewRef.current.focus();
    },
    // Mounted once per dialog; language changes go through the compartment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const changeLang = (next: CodeLang) => {
    setLang(next);
    const mode = MODES[next];
    viewRef.current?.dispatch({ effects: langSlot.current.reconfigure(mode ? StreamLanguage.define(mode) : []) });
    // An empty block, or one still showing the last language's starter, gets this one's.
    const src = sourceRef.current.trim();
    if (!src || Object.values(STARTERS).some((s) => s.trim() === src)) {
      const doc = STARTERS[next];
      viewRef.current?.dispatch({ changes: { from: 0, to: viewRef.current.state.doc.length, insert: doc } });
      sourceRef.current = doc;
    }
  };

  const runs = CODE_LANGS.find((l) => l.lang === lang)?.runs ?? false;
  const run = async () => {
    if (!runs || running) return;
    const code = sourceRef.current;
    setRunning(lang === "python" && !pythonLoaded() ? "load" : "run");
    const r = lang === "python" ? await runPython(code, () => setRunning("load")) : await runJavaScript(code);
    setRunning(null);
    setOutput({ text: r.output, error: !r.ok });
  };

  const close = () => {
    const source = sourceRef.current.slice(0, 20_000);
    const next: CodeElement = { ...element, lang, source, title: title.trim().slice(0, 80) || undefined };
    if (!next.title) delete next.title;
    if (output) {
      next.output = output.text.slice(0, 8000);
      if (output.error) next.outputError = true;
      else delete next.outputError;
    } else {
      delete next.output;
      delete next.outputError;
    }
    onDone({ ...next, h: Math.max(30, codeHeight(next)) });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent
        title={readOnly ? "Code" : "Edit code"}
        size="xl"
        className="sm:max-w-[min(1000px,calc(100vw-2rem))]"
        onKeyDown={(e) => {
          // The board's shortcuts stay out of the editor.
          e.stopPropagation();
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            e.preventDefault();
            void run();
          }
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={lang}
            onChange={(e) => changeLang(e.target.value as CodeLang)}
            disabled={readOnly}
            aria-label="Language"
            data-testid="code-lang"
            className="h-9 rounded-lg border bg-background px-2 text-sm"
          >
            {CODE_LANGS.map((l) => (
              <option key={l.lang} value={l.lang}>
                {l.label}
              </option>
            ))}
          </select>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={80}
            placeholder="Title (optional)"
            aria-label="Title"
            disabled={readOnly}
            className="h-9 min-w-0 flex-1"
          />
          {runs ? (
            <Button onClick={() => void run()} disabled={!!running} data-testid="code-run" title="Run (⌘↵)">
              {running ? <Loader2 className="animate-spin" /> : <Play />}
              {running === "load" ? "Loading Python…" : running ? "Running…" : "Run"}
            </Button>
          ) : null}
        </div>
        <div ref={mount} className="h-[min(52vh,520px)] overflow-hidden rounded-lg border border-white/10" data-testid="code-editor" />
        {runs ? (
          <div className="ink-island rounded-lg border border-white/10 bg-[#121215] p-3" data-testid="code-output">
            <div className="mb-1 flex items-center gap-2">
              <span className={cn("font-mono text-[11px] tracking-widest uppercase", output?.error ? "text-[#f28b82]" : "text-[#7f8391]")}>
                {output?.error ? "Error" : "Output"}
              </span>
              {output ? (
                <button type="button" className="ml-auto text-xs text-[#7f8391] hover:text-white" onClick={() => setOutput(null)}>
                  Clear
                </button>
              ) : null}
            </div>
            <pre className={cn("max-h-48 overflow-auto font-mono text-[13px] whitespace-pre-wrap", output?.error ? "text-[#f28b82]" : "text-[#d8d5ce]")}>
              {output ? output.text || "(no output)" : lang === "python" ? "Run it to see what it prints. Python loads the first time (about 10 MB)." : "Run it to see what it logs."}
            </pre>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Python and JavaScript can run here; other languages are for showing code.</p>
        )}
        <div className="flex justify-end">
          <Button onClick={close} data-testid="code-done">
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
