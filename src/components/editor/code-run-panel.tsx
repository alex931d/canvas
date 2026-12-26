"use client";

import { ChevronLeft, ChevronRight, CircleAlert, Pause, Pencil, Play, SkipBack, SkipForward, SquareTerminal, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/kit";
import type { TraceElement } from "@/lib/canvas/schema";
import { errorHint, explainStep, stepTitle } from "@/lib/trace/explain";
import {
  isPlayingTrace,
  onTraceChange,
  playTrace,
  resetTrace,
  setStep,
  setTraceSpeed,
  stepOf,
  stopTrace,
  traceOf,
  traceSpeed,
  traceVersion,
  type Speed,
} from "@/lib/trace/play";
import { cn } from "@/lib/utils";

/**
 * A code run's panel, beside the board: step through the program (back
 * as well as forward, or play it), with what each step did in words, the
 * code with the line about to run picked out (click a line to run to it),
 * the program's input and output, and any error explained with a hint.
 * The code can be fixed here and run again. The board's card and the
 * highlight on the handwriting follow the step.
 */
export function CodeRunPanel({
  element,
  readOnly,
  onChange,
  onClose,
}: {
  element: TraceElement;
  readOnly: boolean;
  onChange: (fields: Partial<Pick<TraceElement, "source" | "inputs">>) => void;
  onClose: () => void;
}) {
  useSyncExternalStore(onTraceChange, traceVersion, () => 0);
  const trace = traceOf(element);
  const n = trace.steps.length;
  const i = stepOf(element.id, trace);
  const step = trace.steps[i];
  const playing = isPlayingTrace(element.id);
  const last = Math.max(0, n - 1);
  const go = (to: number) => {
    stopTrace(element.id);
    setStep(element.id, Math.max(0, Math.min(last, to)));
  };
  // Stop playing when the panel goes.
  useEffect(() => () => stopTrace(element.id), [element.id]);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(element.source);
  const [inputs, setInputs] = useState(element.inputs ?? "");
  const lastSource = useRef(element.source);
  // The program changed (here or by someone else): back to the start.
  useEffect(() => {
    if (lastSource.current === element.source) return;
    lastSource.current = element.source;
    resetTrace(element.id);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!editing) setDraft(element.source);
  }, [element.source, element.id, editing]);

  const lines = element.source.split("\n");
  const usesInput = /\binput\s*\(/.test(element.source) || trace.waitingForInput;
  const hint = trace.error ? errorHint(trace.error, trace.steps[n - 1]) : "";
  const errorStep = trace.error ? last : -1;
  const words = n ? explainStep(trace, i) : "";
  const currentLine = step && step.event !== "done" ? step.line : null;
  const codeRef = useRef<HTMLOListElement>(null);
  // Keep the line that's running in view.
  useEffect(() => {
    codeRef.current?.querySelector("[aria-current=true]")?.scrollIntoView?.({ block: "nearest" });
  }, [currentLine]);

  /** Run to a line: the next step on it (after this one), else the first. */
  const runTo = (line: number) => {
    const after = trace.steps.findIndex((s, j) => j > i && s.line === line && s.event !== "done");
    const any = trace.steps.findIndex((s) => s.line === line && s.event !== "done");
    const to = after >= 0 ? after : any;
    if (to >= 0) go(to);
  };

  const applyDraft = () => {
    if (draft !== element.source) onChange({ source: draft });
    setEditing(false);
  };

  return (
    <aside
      aria-label="Code run"
      data-testid="trace-panel"
      className="absolute top-20 right-3 z-30 flex max-h-[calc(100%-6rem)] w-[min(400px,calc(100%-1.5rem))] flex-col rounded-xl border bg-card shadow-float"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        const t = e.target as HTMLElement;
        if (t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && (t as HTMLInputElement).type !== "range")) return;
        if (e.key === "ArrowRight") {
          e.preventDefault();
          go(i + 1);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          go(i - 1);
        }
      }}
    >
      <header className="flex items-center gap-2 border-b px-3 py-2">
        <SquareTerminal className="size-4 text-green" aria-hidden />
        <h2 className="flex-1 text-sm font-semibold">
          Run code{element.pseudo ? <span className="ml-1.5 font-normal text-muted-foreground">from pseudocode</span> : null}
        </h2>
        <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={onClose}>
          <X />
        </Button>
      </header>

      <div className="space-y-2 border-b px-3 py-2">
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Back to the start"
            title="Back to the start"
            onClick={() => go(0)}
            disabled={i === 0}
            data-testid="trace-first"
          >
            <SkipBack />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Step back"
            title="Step back (←)"
            onClick={() => go(i - 1)}
            disabled={i === 0}
            data-testid="trace-back"
          >
            <ChevronLeft />
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => (playing ? stopTrace(element.id) : playTrace(element.id, element))}
            disabled={n < 2}
            data-testid="trace-play"
          >
            {playing ? <Pause /> : <Play />} {playing ? "Pause" : i >= last && n > 1 ? "Play again" : "Play"}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Step forward"
            title="Step forward (→)"
            onClick={() => go(i + 1)}
            disabled={i >= last}
            data-testid="trace-next"
          >
            <ChevronRight />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="To the end"
            title="To the end"
            onClick={() => go(last)}
            disabled={i >= last}
            data-testid="trace-last"
          >
            <SkipForward />
          </Button>
          <select
            className="ml-auto h-7 rounded-md border bg-background px-1.5 text-xs"
            aria-label="Speed"
            value={traceSpeed()}
            onChange={(e) => {
              setTraceSpeed(e.target.value as Speed);
              if (playing) playTrace(element.id, element);
            }}
            data-testid="trace-speed"
          >
            <option value="slow">Slow</option>
            <option value="normal">Normal</option>
            <option value="fast">Fast</option>
          </select>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="range"
            min={0}
            max={last}
            value={i}
            onChange={(e) => go(Number(e.target.value))}
            aria-label="Step"
            className="flex-1 accent-[var(--color-green)]"
            disabled={n < 2}
            data-testid="trace-slider"
          />
          <span className="w-24 text-right text-xs text-muted-foreground tabular-nums" data-testid="trace-count">
            {n ? `Step ${i + 1} of ${n}` : "No steps"}
          </span>
        </div>
      </div>

      <div className="space-y-1 border-b px-3 py-2" aria-live="polite">
        <p className={cn("text-sm font-semibold", step?.event === "error" && "text-red")} data-testid="trace-title">
          {n ? stepTitle(trace, i) : trace.error ? `${trace.error.type} on line ${trace.error.line}` : "Nothing to run"}
        </p>
        {words ? (
          <p className="text-sm text-muted-foreground" data-testid="trace-explain">
            {words}
          </p>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-2">
        {trace.error ? (
          <div role="alert" className="space-y-1.5 rounded-md bg-red/10 px-2.5 py-2 text-sm" data-testid="trace-error">
            <p className="flex items-start gap-1.5 font-semibold text-red">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                {trace.error.type === "Stopped" ? "Stopped" : `${trace.error.type} on line ${trace.error.line}`}: {trace.error.message}
              </span>
            </p>
            {hint ? (
              <p className="text-foreground" data-testid="trace-hint">
                {hint}
              </p>
            ) : null}
            {errorStep >= 0 && i !== errorStep ? (
              <Button size="sm" variant="secondary" onClick={() => go(errorStep)} data-testid="trace-goto-error">
                Go to the error
              </Button>
            ) : null}
          </div>
        ) : null}
        {trace.truncated ? (
          <p className="rounded-md bg-muted px-2.5 py-2 text-xs text-muted-foreground" data-testid="trace-truncated">
            This program takes a lot of steps, so only the first {n - 1} are shown, then the end.
          </p>
        ) : null}

        <section className="space-y-1.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-muted-foreground">{element.pseudo ? "As Python" : "Code"}</h3>
            {!readOnly ? (
              editing ? (
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setDraft(element.source);
                      setEditing(false);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button size="sm" onClick={applyDraft} data-testid="trace-apply">
                    <Play /> Run this
                  </Button>
                </div>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => setEditing(true)} data-testid="trace-edit">
                  <Pencil /> Edit
                </Button>
              )
            ) : null}
          </div>
          {editing ? (
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Tab") {
                  e.preventDefault();
                  const t = e.currentTarget;
                  const at = t.selectionStart;
                  const next = draft.slice(0, at) + "    " + draft.slice(t.selectionEnd);
                  setDraft(next);
                  requestAnimationFrame(() => t.setSelectionRange(at + 4, at + 4));
                }
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  applyDraft();
                }
              }}
              spellCheck={false}
              rows={Math.min(18, Math.max(6, draft.split("\n").length + 1))}
              className="w-full rounded-md border bg-background p-2 font-mono text-[12.5px] leading-5"
              aria-label="Code"
              data-testid="trace-source"
            />
          ) : (
            <ol
              ref={codeRef}
              className="max-h-64 overflow-auto rounded-md border bg-[#1d1d21] py-1.5 font-mono text-[12.5px] leading-5 text-[#e6e3dc]"
              data-testid="trace-code"
            >
              {lines.map((text, j) => {
                const current = currentLine === j + 1;
                const bad = current && step?.event === "error";
                return (
                  <li key={j}>
                    <button
                      type="button"
                      className={cn(
                        "flex w-full gap-3 px-2 text-left hover:bg-white/5",
                        current && (bad ? "bg-[#c94736]/40" : "bg-[#f2bf3c]/25"),
                      )}
                      aria-current={current || undefined}
                      title="Run to this line"
                      onClick={() => runTo(j + 1)}
                      data-testid={`trace-line-${j + 1}`}
                    >
                      <span className="w-6 shrink-0 text-right text-[#5c5b63] select-none">{j + 1}</span>
                      <span className="whitespace-pre">{text || " "}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {element.pseudo && element.written?.length ? (
          <details className="text-sm" data-testid="trace-written">
            <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">Your pseudocode, as read</summary>
            <pre className="mt-1 overflow-x-auto rounded-md bg-muted p-2 font-mono text-xs leading-5">
              {element.written.map((w) => w.text).join("\n")}
            </pre>
          </details>
        ) : null}

        {usesInput ? (
          <section className="space-y-1">
            <h3 className="text-xs font-semibold text-muted-foreground">Input, one line for each input()</h3>
            <textarea
              value={inputs}
              onChange={(e) => setInputs(e.target.value)}
              onBlur={() => inputs !== (element.inputs ?? "") && onChange({ inputs })}
              readOnly={readOnly}
              rows={3}
              placeholder={"5\nAlex"}
              className="w-full rounded-md border bg-background p-2 font-mono text-[12.5px]"
              aria-label="Input"
              data-testid="trace-inputs"
            />
            {trace.waitingForInput ? (
              <p className="text-xs text-green" data-testid="trace-needs-input">
                The program is waiting for input: add a line above, then click away to run it again.
              </p>
            ) : null}
          </section>
        ) : null}

        <section className="space-y-1">
          <h3 className="text-xs font-semibold text-muted-foreground">Printed so far</h3>
          <pre
            className="max-h-40 min-h-10 overflow-auto rounded-md bg-muted p-2 font-mono text-[12.5px] whitespace-pre-wrap"
            data-testid="trace-output"
          >
            {trace.output.slice(0, step ? step.out : 0) || <span className="text-muted-foreground">Nothing yet</span>}
          </pre>
        </section>
      </div>
    </aside>
  );
}
