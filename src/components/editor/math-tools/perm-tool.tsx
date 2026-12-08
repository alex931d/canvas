"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { stepsFigure } from "@/lib/math/figures";
import { compose, cycleTex, cycleType, invert, order, parsePerm, power, sign, transpositions, twoLineTex, type Perm } from "@/lib/math/perm";
import { Tex } from "../tex";
import { AddButton, ErrorLine, Examples, type Place } from "./shared";

const EXAMPLES = [
  { label: "(1 2 3)(4 5)", value: { s: "(1 2 3)(4 5)", t: "" } },
  { label: "Not disjoint: (1 2)(2 3)(1 4)", value: { s: "(1 2)(2 3)(1 4)", t: "" } },
  { label: "One-line [3 1 4 2 5]", value: { s: "[3 1 4 2 5]", t: "" } },
  { label: "στ vs τσ", value: { s: "(1 2 3)", t: "(1 2)" } },
];

const inputCls =
  "h-11 w-full rounded-lg border border-beige-500 bg-white px-3 font-mono text-base font-normal text-grey-900 outline-none focus-visible:border-grey-900 focus-visible:ring-[3px] focus-visible:ring-green/25";

export function PermTool({ place, canInsert }: { place: Place; canInsert: boolean }) {
  const [s, setS] = useState("(1 2 3)(4 5)");
  const [t, setT] = useState("");
  const [k, setK] = useState("2");
  const ds = useDeferredValue(s);
  const dt = useDeferredValue(t);

  const result = useMemo(() => {
    if (!ds.trim()) return null;
    const ps = parsePerm(ds);
    if ("error" in ps) return { error: `σ: ${ps.error}` };
    let pt: Perm | null = null;
    if (dt.trim()) {
      const r = parsePerm(dt);
      if ("error" in r) return { error: `τ: ${r.error}` };
      pt = r.p;
    }
    const n = Math.max(ps.p.length, pt?.length ?? 0);
    const pad = (p: Perm) => [...p, ...Array.from({ length: n - p.length }, (_, i) => p.length + i)];
    const sig = pad(ps.p);
    const tau = pt ? pad(pt) : null;
    const tr = transpositions(sig);
    const ord = order(sig);
    const kk = Number(k);
    const lines = [
      `\\sigma = ${cycleTex(sig)} = ${twoLineTex(sig)}`,
      `\\text{one-line: } [${sig.map((v) => v + 1).join("\\ ")}]`,
      `\\operatorname{ord}(\\sigma) = ${ord}${cycleType(sig).some((c) => c > 1) ? ` = \\operatorname{lcm}(${cycleType(sig).filter((c) => c > 1).join(", ")})` : ""}`,
      `\\operatorname{sgn}(\\sigma) = ${sign(sig) > 0 ? "+1 \\ (\\text{even})" : "-1 \\ (\\text{odd})"}`,
      `\\text{cycle type: } (${cycleType(sig).join(", ")})`,
      `\\sigma^{-1} = ${cycleTex(invert(sig))}`,
      tr.length ? `\\sigma = ${tr.map(([a, b]) => `(${a}\\;${b})`).join("")} \\quad (${tr.length} \\text{ transpositions})` : "\\sigma = e",
      ...(Number.isInteger(kk) && Math.abs(kk) <= 1000 && k.trim() ? [`\\sigma^{${kk}} = ${cycleTex(power(sig, kk))}`] : []),
      ...(tau
        ? [
            `\\tau = ${cycleTex(tau)}`,
            `\\sigma\\tau = ${cycleTex(compose(sig, tau))}`,
            `\\tau\\sigma = ${cycleTex(compose(tau, sig))}`,
            `\\tau\\sigma\\tau^{-1} = ${cycleTex(compose(compose(tau, sig), invert(tau)))} \\quad (\\text{same cycle type as } \\sigma)`,
          ]
        : []),
    ];
    return { lines, answer: `\\sigma = ${cycleTex(sig)}`, ord, even: sign(sig) > 0 };
  }, [ds, dt, k]);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-xs font-bold text-grey-500">
          σ
          <input value={s} onChange={(e) => setS(e.target.value)} spellCheck={false} autoComplete="off" data-testid="perm-sigma" className={inputCls} placeholder="(1 2 3)(4 5)" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-bold text-grey-500">
          τ (optional, to compose)
          <input value={t} onChange={(e) => setT(e.target.value)} spellCheck={false} autoComplete="off" data-testid="perm-tau" className={inputCls} placeholder="(1 2)" />
        </label>
      </div>
      <label className="flex items-center gap-2 text-xs font-bold text-grey-500">
        Power k
        <input value={k} onChange={(e) => setK(e.target.value)} inputMode="numeric" data-testid="perm-k" className={`${inputCls} h-9 w-20`} />
      </label>
      <p className="-mt-2 text-xs text-muted-foreground">
        Cycles like <code className="font-mono">(1 2 3)(4 5)</code> (they needn&apos;t be disjoint) or one-line notation like{" "}
        <code className="font-mono">[2 3 1]</code>. Products act right to left, like functions: in στ, τ goes first.
      </p>
      <Examples
        label="Examples"
        items={EXAMPLES}
        onPick={(v) => {
          setS(v.s);
          setT(v.t);
        }}
      />
      {!result ? null : "error" in result ? (
        <ErrorLine>{result.error}</ErrorLine>
      ) : (
        <>
          <div className="ink-island rounded-xl border border-white/10 bg-grey-900 p-5 text-white">
            <p className="text-sm text-grey-300">
              Order {result.ord}, {result.even ? "even" : "odd"}
            </p>
            <div className="mt-1 text-2xl" data-testid="perm-answer">
              <Tex latex={result.answer} />
            </div>
          </div>
          <ol className="flex flex-col gap-2 overflow-x-auto text-sm" data-testid="perm-steps">
            {result.lines.map((l, i) => (
              <li key={i} className="min-w-max">
                <Tex latex={`\\displaystyle ${l}`} />
              </li>
            ))}
          </ol>
          <AddButton testId="perm-add" disabled={!canInsert} onClick={() => void place((ink, measure) => stepsFigure(result.lines, ink, measure))}>
            Add to canvas
          </AddButton>
        </>
      )}
    </div>
  );
}
