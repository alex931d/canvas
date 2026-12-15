"use client";

import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { CheckCircle2, ExternalLink, Loader2, Play, RotateCcw, XCircle } from "lucide-react";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { codeExtensions } from "@/components/code/code-editor";
import { Button, toast } from "@/components/kit";
import { codeHeight } from "@/lib/canvas/code-render";
import { type CodeElement, emptyDrawing } from "@/lib/canvas/schema";
import { runJavaScript } from "@/lib/code/runner";
import type { TestRun } from "@/lib/code/tests";
import { BrowserLibrary } from "@/lib/local-store/library";
import { cn } from "@/lib/utils";

/*
 * Code in lessons, as the canvas's code blocks: the same editor and the same
 * runner (a worker, off the page). A code step is an example to run, change
 * and run again, with Reset to go back and Open on a canvas to keep working
 * on it as a code block in a drawing of your own. Program questions use the
 * editor too, and show which of their tests pass.
 */

/** A CodeMirror editor that reports its text; `doc` is only read when it's made (change `key` to reset it). */
function Editor({ doc, onChange, label, testid }: { doc: string; onChange: (code: string) => void; label: string; testid?: string }) {
  const changed = useRef(onChange);
  useLayoutEffect(() => {
    changed.current = onChange;
  });
  const view = useRef<EditorView | null>(null);
  const mount = useCallback(
    (node: HTMLDivElement | null) => {
      view.current?.destroy();
      view.current = null;
      if (!node) return;
      view.current = new EditorView({
        parent: node,
        state: EditorState.create({ doc, extensions: [codeExtensions({ lang: "javascript", label, onChange: (c) => changed.current(c) })] }),
      });
    },
    // Made once per mount; the parent remounts it (with a new key) to reset.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  return (
    <div
      ref={mount}
      // The lesson's own shortcuts (space, arrows) stay out of the code.
      onKeyDown={(e) => e.stopPropagation()}
      className="max-h-[420px] min-h-[120px] overflow-auto rounded-lg border border-white/10 bg-[#1d1d21]"
      data-testid={testid}
    />
  );
}

function Output({ text, error, placeholder, testid }: { text: string | null; error: boolean; placeholder: string; testid?: string }) {
  return (
    <div className="ink-island rounded-lg border border-white/10 bg-[#121215] p-3" data-testid={testid}>
      <span className={cn("font-mono text-[11px] tracking-widest uppercase", error ? "text-[#f28b82]" : "text-[#7f8391]")}>{error ? "Error" : "Output"}</span>
      <pre className={cn("mt-1 max-h-48 overflow-auto font-mono text-[13px] whitespace-pre-wrap", error ? "text-[#f28b82]" : "text-[#d8d5ce]")}>
        {text === null ? placeholder : text || "(nothing logged)"}
      </pre>
    </div>
  );
}

/** Put code on a new canvas in this browser, as a code block, and open it. */
export async function openOnCanvas(source: string, title: string) {
  const w = 600;
  const block: CodeElement = { id: crypto.randomUUID(), type: "code", x: 0, y: 0, w, h: 30, lang: "javascript", source, title: title.slice(0, 80) };
  block.h = Math.max(30, codeHeight(block));
  try {
    const drawing = await BrowserLibrary.shared.create({ title, data: { ...emptyDrawing(), elements: [block] } });
    window.open(`/local/${drawing.id}`, "_blank", "noopener");
  } catch {
    toast.error("This browser can't save drawings (private windows sometimes can't).");
  }
}

/** A code step: an example to run and tweak. */
export function LearnCode({ title, source }: { title: string; source: string }) {
  const code = useRef(source);
  const [version, setVersion] = useState(0);
  const [out, setOut] = useState<{ text: string; error: boolean } | null>(null);
  const [running, setRunning] = useState(false);
  const run = async () => {
    if (running) return;
    setRunning(true);
    const r = await runJavaScript(code.current);
    setRunning(false);
    setOut({ text: r.output, error: !r.ok });
  };
  const reset = () => {
    code.current = source;
    setVersion((v) => v + 1);
    setOut(null);
  };
  return (
    <div
      className="grid gap-2"
      data-testid="learn-code"
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
          e.preventDefault();
          void run();
        }
      }}
    >
      <Editor key={version} doc={source} onChange={(c) => (code.current = c)} label={`Code: ${title}`} testid="learn-code-editor" />
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => void run()} disabled={running} data-testid="learn-code-run" title="Run (⌘↵)">
          {running ? <Loader2 className="animate-spin" /> : <Play />} {running ? "Running…" : "Run"}
        </Button>
        <Button size="sm" variant="ghost" onClick={reset} data-testid="learn-code-reset">
          <RotateCcw /> Reset
        </Button>
        <Button size="sm" variant="ghost" className="ml-auto" onClick={() => void openOnCanvas(code.current, title)} data-testid="learn-code-canvas">
          <ExternalLink /> Open on a canvas
        </Button>
      </div>
      <Output text={out?.text ?? null} error={!!out?.error} placeholder="Run it to see what it logs. Then change it and run it again." testid="learn-code-output" />
    </div>
  );
}

/** The editor for a program question. */
export function ProgramEditor({ starter, onChange, version = 0, testid }: { starter: string; onChange: (code: string) => void; version?: number; testid?: string }) {
  return <Editor key={version} doc={starter} onChange={onChange} label="Your program" testid={testid} />;
}

/** Which tests passed, and what the program logged. */
export function TestResults({ run, testid }: { run: TestRun; testid?: string }) {
  const passed = run.results.filter((r) => r.ok).length;
  return (
    <div className="grid gap-2" data-testid={testid}>
      <p className={cn("text-sm font-semibold", passed === run.results.length ? "text-green" : "text-red")}>
        {passed} of {run.results.length} tests pass
      </p>
      <ul className="grid gap-1 text-sm">
        {run.results.map((r, i) => (
          <li key={i} className="flex items-start gap-2">
            {r.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-green" /> : <XCircle className="mt-0.5 size-4 shrink-0 text-red" />}
            <span>
              <code className="font-mono text-[13px]">{r.name}</code>
              {r.error && !run.error ? <span className="text-grey-500">: {r.error}</span> : null}
            </span>
          </li>
        ))}
      </ul>
      {run.error || run.output ? <Output text={run.error ?? run.output} error={!!run.error} placeholder="" /> : null}
    </div>
  );
}
