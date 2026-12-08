"use client";

import "katex/dist/katex.min.css";
import katex from "katex";
import "katex/contrib/mhchem";
import { Fragment, useMemo, type ReactNode } from "react";

/*
 * The AI chat's answers: a small Markdown (paragraphs, lists, **bold**,
 * *italic*, `code`, code blocks) with math typeset by KaTeX ($…$, $$…$$,
 * \(…\), \[…\], and \ce{} for chemistry). Built as React elements; only
 * KaTeX's own output is set as HTML, with trust off.
 */

function MathSpan({ tex, display }: { tex: string; display: boolean }) {
  const html = useMemo(
    () =>
      katex.renderToString(tex, { displayMode: display, throwOnError: false, strict: "ignore", trust: false }),
    [tex, display],
  );
  return display ? (
    <div className="my-2 overflow-x-auto overflow-y-hidden py-1" dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <span dangerouslySetInnerHTML={{ __html: html }} />
  );
}

/** Inline pieces: math, code, bold, italic. */
function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  // Order matters: math and code first, so their contents aren't read as Markdown.
  const pattern =
    /\\\((.+?)\\\)|\$(?!\s)((?:\\\$|[^$\n])+?)\$(?!\d)|(\\ce\{(?:[^{}]|\{[^{}]*\})*\})|`([^`\n]+)`|\*\*(.+?)\*\*|(?<![\w*])\*(?!\s)(.+?)\*(?!\w)/g;
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(pattern)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = `${key}-${i++}`;
    if (m[1] !== undefined || m[2] !== undefined) out.push(<MathSpan key={k} tex={(m[1] ?? m[2]).trim()} display={false} />);
    else if (m[3] !== undefined) out.push(<MathSpan key={k} tex={m[3]} display={false} />);
    else if (m[4] !== undefined)
      out.push(
        <code key={k} className="rounded bg-grey-100 px-1 py-0.5 font-mono text-[0.9em]">
          {m[4]}
        </code>,
      );
    else if (m[5] !== undefined) out.push(<strong key={k}>{inline(m[5], k)}</strong>);
    else if (m[6] !== undefined) out.push(<em key={k}>{inline(m[6], k)}</em>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

type Block =
  | { kind: "p"; text: string }
  | { kind: "math"; tex: string }
  | { kind: "code"; text: string }
  | { kind: "ul" | "ol"; items: string[]; start: number };

function blocks(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const out: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push({ kind: "p", text: para.join("\n") });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const t = line.trim();
    if (t.startsWith("```")) {
      flush();
      const body: string[] = [];
      for (i++; i < lines.length && !lines[i].trim().startsWith("```"); i++) body.push(lines[i]);
      out.push({ kind: "code", text: body.join("\n") });
      continue;
    }
    const opens = t.startsWith("$$") ? "$$" : t.startsWith("\\[") ? "\\[" : null;
    if (opens) {
      flush();
      const close = opens === "$$" ? "$$" : "\\]";
      let rest = t.slice(2);
      const body: string[] = [];
      while (true) {
        const end = rest.indexOf(close);
        if (end >= 0) {
          body.push(rest.slice(0, end));
          break;
        }
        body.push(rest);
        if (++i >= lines.length) break;
        rest = lines[i];
      }
      out.push({ kind: "math", tex: body.join("\n").trim() });
      continue;
    }
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\s*(\d+)[.)]\s+(.*)$/.exec(line);
    if (bullet || numbered) {
      flush();
      const kind = bullet ? "ul" : "ol";
      const prev = out[out.length - 1];
      const text = bullet ? bullet[1] : numbered![2];
      if (prev && prev.kind === kind) prev.items.push(text);
      else out.push({ kind, items: [text], start: numbered ? Number(numbered[1]) : 1 });
      continue;
    }
    if (!t) {
      flush();
      continue;
    }
    // A line under a list item, indented: part of that item.
    const prev = out[out.length - 1];
    if (!para.length && prev && (prev.kind === "ul" || prev.kind === "ol") && /^\s{2,}/.test(line)) {
      prev.items[prev.items.length - 1] += " " + t;
      continue;
    }
    para.push(t.replace(/^#{1,6}\s+/, ""));
  }
  flush();
  return out;
}

export function ChatMarkdown({ text }: { text: string }) {
  const parts = useMemo(() => blocks(text), [text]);
  return (
    <div className="space-y-2 leading-relaxed break-words">
      {parts.map((b, i) => {
        const key = String(i);
        if (b.kind === "math") return <MathSpan key={key} tex={b.tex} display />;
        if (b.kind === "code")
          return (
            <pre key={key} className="overflow-x-auto ink-island border border-white/10 rounded-lg bg-grey-900 px-3 py-2 font-mono text-[13px] text-white">
              {b.text}
            </pre>
          );
        if (b.kind === "ul" || b.kind === "ol") {
          const List = b.kind;
          return (
            <List
              key={key}
              start={b.kind === "ol" ? b.start : undefined}
              className={b.kind === "ul" ? "list-disc space-y-1 pl-5" : "list-decimal space-y-1 pl-5"}
            >
              {b.items.map((item, j) => (
                <li key={j}>{inline(item, `${key}-${j}`)}</li>
              ))}
            </List>
          );
        }
        if (b.kind !== "p") return null;
        return (
          <p key={key}>
            {b.text.split("\n").map((line, j) => (
              <Fragment key={j}>
                {j > 0 ? <br /> : null}
                {inline(line, `${key}-${j}`)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
