"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/kit";
import type { CanvasElement, TheoremElement, TheoremKind } from "@/lib/canvas/schema";
import { canvasTextMeasure, kindLabel, THEOREM_KINDS, THEOREM_STYLE, theoremHeading, theoremHeight, theoremNumbers } from "@/lib/canvas/theorem-render";
import { typesetMath } from "@/lib/math/layout";
import { Tex } from "../tex";
import { AddButton, Examples, type Place } from "./shared";

/**
 * Definition, theorem and proof cards. Each kind is numbered on its own in
 * the order the cards are on the board; a proof ends with ∎. The body takes
 * $inline$ and $$display$$ LaTeX. A selected card can be changed here.
 */

const EXAMPLES: { label: string; value: { kind: TheoremKind; title: string; body: string } }[] = [
  {
    label: "Definition: continuity",
    value: { kind: "definition", title: "Continuity", body: "A function $f$ is continuous at $a$ if $$\\lim_{x \\to a} f(x) = f(a).$$" },
  },
  {
    label: "Theorem: mean value",
    value: {
      kind: "theorem",
      title: "Mean value theorem",
      body: "If $f$ is continuous on $[a, b]$ and differentiable on $(a, b)$, then there is a $c \\in (a, b)$ with $$f'(c) = \\frac{f(b) - f(a)}{b - a}.$$",
    },
  },
  {
    label: "Lagrange's theorem",
    value: { kind: "theorem", title: "Lagrange", body: "If $H$ is a subgroup of a finite group $G$, then $|H|$ divides $|G|$." },
  },
  {
    label: "Proof: √2 is irrational",
    value: {
      kind: "proof",
      title: "",
      body: "Suppose $\\sqrt{2} = p/q$ in lowest terms. Then $p^2 = 2q^2$, so $p$ is even: $p = 2k$. Then $q^2 = 2k^2$, so $q$ is even too, which contradicts lowest terms.",
    },
  },
];

const fieldCls =
  "w-full rounded-lg border border-beige-500 bg-white px-3 text-sm text-grey-900 outline-none focus-visible:border-grey-900 focus-visible:ring-[3px] focus-visible:ring-green/25";

/** The body as HTML: words, $inline$ and $$display$$ math. */
function Body({ text, italic }: { text: string; italic: boolean }) {
  return (
    <>
      {text.split("\n").map((para, i) => (
        <p key={i} className={italic ? "italic" : undefined}>
          {para
            .split(/(\$\$[^$]+\$\$|\$[^$\n]+\$)/)
            .filter(Boolean)
            .map((part, j) =>
              part.startsWith("$$") ? (
                <span key={j} className="my-1 block text-center not-italic">
                  <Tex latex={`\\displaystyle ${part.slice(2, -2)}`} />
                </span>
              ) : part.startsWith("$") ? (
                <span key={j} className="not-italic">
                  <Tex latex={part.slice(1, -1)} />
                </span>
              ) : (
                <span key={j}>{part}</span>
              ),
            )}
        </p>
      ))}
    </>
  );
}

export function TheoremTool({
  place,
  canInsert,
  elements,
  editing,
  onUpdate,
  onStopEditing,
}: {
  place: Place;
  canInsert: boolean;
  elements: readonly CanvasElement[];
  /** A card on the board being changed, or null to make a new one. */
  editing: TheoremElement | null;
  onUpdate: (el: TheoremElement) => void;
  onStopEditing: () => void;
}) {
  const [kind, setKind] = useState<TheoremKind>(editing?.kind ?? "theorem");
  const [title, setTitle] = useState(editing?.title ?? "");
  const [body, setBody] = useState(editing?.body ?? "");
  const numbers = useMemo(() => theoremNumbers(elements), [elements]);
  // What number the card has (or would get, as the newest of its kind).
  const n =
    kind === "proof"
      ? null
      : editing && editing.kind === kind
        ? (numbers.get(editing.id) ?? 1)
        : elements.filter((e) => e.type === "theorem" && e.kind === kind && e.id !== editing?.id).length + 1;
  const style = THEOREM_STYLE[kind];
  const italic = ["theorem", "lemma", "proposition", "corollary"].includes(kind);
  const ready = body.trim().length > 0;

  /** The card at this width, tall enough for its words and its typeset equations. */
  const card = async (w: number) => {
    const draft = { kind, title: title.trim().slice(0, 120), body: body.slice(0, 4000), w };
    const texs = [
      ...[...draft.body.matchAll(/\$\$([^$]+)\$\$/g)].map((m) => `\\displaystyle ${m[1].trim()}`),
      ...[...draft.body.replace(/\$\$[^$]+\$\$/g, "").matchAll(/\$([^$\n]+)\$/g)].map((m) => m[1].trim()),
    ];
    const sizes = new Map<string, { w: number; h: number }>();
    await Promise.all(
      texs.map(async (t) => {
        try {
          const l = await typesetMath(t);
          sizes.set(t, { w: l.width, h: l.height });
        } catch {
          /* a TeX mistake: its size is guessed */
        }
      }),
    );
    return { ...draft, h: theoremHeight(draft, canvasTextMeasure, n, (t) => sizes.get(t) ?? null) + 8 };
  };

  return (
    <div className="flex flex-col gap-4">
      {editing ? (
        <div className="flex items-center gap-2 rounded-lg border border-primary/40 bg-muted px-3 py-2 text-sm" data-testid="theorem-editing">
          <span className="flex-1">
            Changing {kindLabel(editing.kind)}
            {numbers.get(editing.id) ? ` ${numbers.get(editing.id)}` : ""} on the board.
          </span>
          <Button variant="ghost" size="sm" onClick={onStopEditing}>
            Make a new card instead
          </Button>
        </div>
      ) : null}
      <div className="grid grid-cols-[auto_1fr] items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-bold text-grey-500">
          Kind
          <select value={kind} onChange={(e) => setKind(e.target.value as TheoremKind)} data-testid="theorem-kind" className={`${fieldCls} h-10 font-normal`}>
            {THEOREM_KINDS.map((k) => (
              <option key={k.kind} value={k.kind}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-bold text-grey-500">
          Name (optional)
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            placeholder={kind === "proof" ? "of Theorem 1" : "Mean value theorem"}
            data-testid="theorem-title"
            className={`${fieldCls} h-10 font-normal`}
          />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-xs font-bold text-grey-500">
        {kind === "proof" ? "Proof" : "Statement"}
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={4000}
          spellCheck
          data-testid="theorem-body"
          placeholder="Words, with $inline$ math and $$display$$ math in LaTeX."
          className={`${fieldCls} min-h-[120px] resize-y py-2 font-normal`}
        />
      </label>
      {!editing ? (
        <Examples
          label="Examples"
          items={EXAMPLES}
          onPick={(v) => {
            setKind(v.kind);
            setTitle(v.title);
            setBody(v.body);
          }}
        />
      ) : null}
      {ready ? (
        <div
          className="paper rounded-xl border-y border-r border-l-[5px] p-4 font-serif text-[17px] leading-relaxed text-grey-900"
          style={{ background: style.fill, borderColor: kind === "proof" ? "#d9d6cf" : style.edge, borderLeftColor: style.edge }}
          data-testid="theorem-preview"
        >
          <span className="font-bold" style={{ color: kind === "proof" ? undefined : style.edge === "#6b6a72" ? undefined : style.edge }}>
            {kind === "proof" ? <em>{theoremHeading({ kind, title }, n)}</em> : theoremHeading({ kind, title }, n)}
          </span>{" "}
          <Body text={body} italic={italic} />
          {kind === "proof" ? <p className="text-right">∎</p> : null}
        </div>
      ) : null}
      {editing ? (
        <Button
          disabled={!canInsert || !ready}
          data-testid="theorem-save"
          onClick={async () => {
            const next = await card(editing.w);
            onUpdate({ ...editing, ...next, h: Math.max(next.h, 30) });
          }}
        >
          Save changes
        </Button>
      ) : (
        <AddButton testId="theorem-add" disabled={!canInsert || !ready} onClick={() => void place(async () => [{ type: "theorem", x: 0, y: 0, ...(await card(560)) }])}>
          Add the card to the canvas
        </AddButton>
      )}
    </div>
  );
}
