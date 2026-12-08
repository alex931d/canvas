"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/kit";
import { stepsFigure } from "@/lib/math/figures";
import {
  cols,
  det,
  eigenvalues,
  eigenvectors,
  identity,
  inverse,
  matrixTex,
  multiply,
  nullSpace,
  parseMatrix,
  polyTex,
  rank,
  rows,
  rref,
  transpose,
  type Matrix,
} from "@/lib/math/linalg";
import { Tex } from "../tex";
import { AddButton, ErrorLine, Examples, type Place } from "./shared";

type Op = "rref" | "det" | "inverse" | "eigen" | "null" | "multiply" | "transpose";

const OPS: { op: Op; label: string }[] = [
  { op: "rref", label: "Row reduce" },
  { op: "det", label: "det" },
  { op: "inverse", label: "Inverse" },
  { op: "eigen", label: "Eigenvalues" },
  { op: "null", label: "Rank & null space" },
  { op: "multiply", label: "A × B" },
  { op: "transpose", label: "Transpose" },
];

const EXAMPLES: { label: string; value: { a: string; b?: string; op: Op; augment?: boolean } }[] = [
  { label: "Solve a 3×3 system", value: { a: "2 1 -1 8\n-3 -1 2 -11\n-2 1 2 -3", op: "rref", augment: true } },
  { label: "Inverse with fractions", value: { a: "1 2 3\n0 1 4\n5 6 0", op: "inverse" } },
  { label: "Symmetric eigenvalues", value: { a: "2 1\n1 2", op: "eigen" } },
  { label: "Fibonacci matrix", value: { a: "1 1\n1 0", op: "eigen" } },
  { label: "Rotation by 90°", value: { a: "0 -1\n1 0", op: "eigen" } },
  { label: "A rank-1 matrix", value: { a: "1 2 3\n2 4 6\n3 6 9", op: "null" } },
];

type Result = { error: string } | { lines: string[]; answer: string; label: string };

function solve(op: Op, aText: string, bText: string, augment: boolean): Result | null {
  if (!aText.trim()) return null;
  const pa = parseMatrix(aText);
  if ("error" in pa) return { error: `A: ${pa.error}` };
  const A = pa.m;
  const square = rows(A) === cols(A);
  const name = `A = ${matrixTex(A, augment && cols(A) > 1 ? cols(A) - 1 : undefined)}`;
  const chain = (steps: { op: string; m: Matrix }[], aug?: number) =>
    steps.map((s) => `\\xrightarrow{${s.op}} ${matrixTex(s.m, aug)}`);
  switch (op) {
    case "rref": {
      const aug = augment && cols(A) > 1 ? cols(A) - 1 : undefined;
      const r = rref(A, aug ?? cols(A));
      if (!r.steps.length) return { lines: [name], answer: matrixTex(A, aug), label: "Already in reduced row echelon form" };
      let label = "Reduced row echelon form";
      if (aug) {
        const inconsistent = r.m.some((row) => row.slice(0, aug).every((x) => x.isZero()) && !row[aug].isZero());
        const unique = r.pivots.length === aug;
        label = inconsistent ? "No solution: a row says 0 = something else" : unique ? "One solution: read it off the last column" : `Infinitely many solutions (${aug - r.pivots.length} free variable${aug - r.pivots.length === 1 ? "" : "s"})`;
      }
      return { lines: [name, ...chain(r.steps, aug)], answer: matrixTex(r.m, aug), label };
    }
    case "det": {
      if (!square) return { error: "The determinant needs a square matrix." };
      const d = det(A)!;
      const r = rref(A);
      return {
        lines: [name, ...chain(r.steps), `\\det A = ${d.tex()}`],
        answer: `\\det A = ${d.tex()}`,
        label: d.isZero() ? "Determinant: 0, so A has no inverse" : "Determinant (row swaps flip the sign; scaling a row scales it)",
      };
    }
    case "inverse": {
      if (!square) return { error: "Only square matrices have inverses." };
      const inv = inverse(A);
      if (!inv) return { error: "A has no inverse: its determinant is 0 (its rows aren't independent)." };
      const n = rows(A);
      return {
        lines: [`\\left[A \\mid I\\right] = ${matrixTex(A.map((r, i) => [...r, ...identity(n)[i]]), n)}`, ...chain(inv.steps, n), `A^{-1} = ${matrixTex(inv.inv)}`],
        answer: `A^{-1} = ${matrixTex(inv.inv)}`,
        label: "Inverse, by row reducing [A | I]",
      };
    }
    case "eigen": {
      if (!square) return { error: "Eigenvalues need a square matrix." };
      if (rows(A) > 6) return { error: "Keep it to 6 × 6." };
      const e = eigenvalues(A)!;
      const vals = e.values.map((v) => `\\lambda = ${v.tex}${v.mult > 1 ? `\\ (\\times ${v.mult})` : ""}`);
      const vecs = e.values.flatMap((v) =>
        v.exact ? eigenvectors(A, v.exact).map((x) => `\\lambda = ${v.tex}: \\quad ${matrixTex(x)}`) : [],
      );
      return {
        lines: [name, `\\det(\\lambda I - A) = ${polyTex(e.poly)}`, ...vals, ...(vecs.length ? ["\\text{Eigenvectors:}", ...vecs] : [])],
        answer: e.values.map((v) => v.tex).join(",\\; "),
        label: `Eigenvalues: roots of ${e.poly.length - 1 === 2 ? "a quadratic" : "the characteristic polynomial"}`,
      };
    }
    case "null": {
      const rk = rank(A);
      const basis = nullSpace(A);
      const r = rref(A);
      return {
        lines: [
          name,
          `\\operatorname{rref}(A) = ${matrixTex(r.m)}`,
          `\\operatorname{rank} A = ${rk}, \\quad \\dim \\operatorname{null} A = ${basis.length}`,
          basis.length ? `\\operatorname{null} A = \\operatorname{span}\\left\\{ ${basis.map((v) => matrixTex(v)).join(", ")} \\right\\}` : "\\operatorname{null} A = \\{\\mathbf{0}\\}",
        ],
        answer: `\\operatorname{rank} A = ${rk}`,
        label: `Rank and null space (rank + nullity = ${cols(A)} columns)`,
      };
    }
    case "multiply": {
      if (!bText.trim()) return { error: "Type B too." };
      const pb = parseMatrix(bText);
      if ("error" in pb) return { error: `B: ${pb.error}` };
      const P = multiply(A, pb.m);
      if (!P) return { error: `A is ${rows(A)} × ${cols(A)} and B is ${rows(pb.m)} × ${cols(pb.m)}: A needs as many columns as B has rows.` };
      return { lines: [`${matrixTex(A)} ${matrixTex(pb.m)} = ${matrixTex(P)}`], answer: matrixTex(P), label: `AB, a ${rows(P)} × ${cols(P)} matrix` };
    }
    case "transpose": {
      const T = transpose(A);
      return { lines: [`A^{T} = ${matrixTex(T)}`], answer: `A^{T} = ${matrixTex(T)}`, label: "Transpose: rows become columns" };
    }
  }
}

const areaCls =
  "min-h-[112px] w-full resize-y rounded-lg border border-beige-500 bg-white px-3 py-2 font-mono text-sm text-grey-900 outline-none focus-visible:border-grey-900 focus-visible:ring-[3px] focus-visible:ring-green/25";

export function MatrixTool({ place, canInsert }: { place: Place; canInsert: boolean }) {
  const [op, setOp] = useState<Op>("rref");
  const [a, setA] = useState("2 1 -1 8\n-3 -1 2 -11\n-2 1 2 -3");
  const [b, setB] = useState("1 0\n0 1\n1 1");
  const [augment, setAugment] = useState(true);
  const dA = useDeferredValue(a);
  const dB = useDeferredValue(b);
  const result = useMemo(() => solve(op, dA, dB, augment), [op, dA, dB, augment]);

  return (
    <div className="flex flex-col gap-4">
      <ToggleGroup value={op} onValueChange={(v) => v && setOp(v as Op)} aria-label="Operation" size="md" className="flex-wrap">
        {OPS.map((o) => (
          <ToggleGroupItem key={o.op} value={o.op}>
            {o.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div className={op === "multiply" ? "grid grid-cols-2 gap-3" : "flex flex-col"}>
        <label className="flex flex-col gap-1 text-xs font-bold text-grey-500">
          Matrix A, one row per line
          <textarea value={a} onChange={(e) => setA(e.target.value)} spellCheck={false} data-testid="matrix-a" className={areaCls} />
        </label>
        {op === "multiply" ? (
          <label className="flex flex-col gap-1 text-xs font-bold text-grey-500">
            Matrix B
            <textarea value={b} onChange={(e) => setB(e.target.value)} spellCheck={false} data-testid="matrix-b" className={areaCls} />
          </label>
        ) : null}
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">
        Whole numbers, decimals or fractions like <code className="font-mono">-3/4</code>, separated by spaces or commas. Up to 6 × 6.
      </p>
      {op === "rref" ? (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={augment} onChange={(e) => setAugment(e.target.checked)} className="size-4 accent-primary" />
          The last column is the right-hand side of a system
        </label>
      ) : null}
      <Examples
        label="Examples"
        items={EXAMPLES}
        onPick={(v) => {
          setA(v.a);
          setOp(v.op);
          if (v.augment !== undefined) setAugment(v.augment);
        }}
      />
      {!result ? null : "error" in result ? (
        <ErrorLine>{result.error}</ErrorLine>
      ) : (
        <>
          <div className="ink-island overflow-x-auto rounded-xl border border-white/10 bg-grey-900 p-5 text-white">
            <p className="text-sm text-grey-300" data-testid="matrix-label">
              {result.label}
            </p>
            <div className="mt-2 text-lg" data-testid="matrix-answer">
              <Tex latex={result.answer} />
            </div>
          </div>
          {result.lines.length > 1 ? (
            <ol className="flex flex-col gap-3 overflow-x-auto text-sm" data-testid="matrix-steps">
              {result.lines.map((s, i) => (
                <li key={i} className="min-w-max">
                  <Tex latex={`\\displaystyle ${s}`} />
                </li>
              ))}
            </ol>
          ) : null}
          <AddButton testId="matrix-add" disabled={!canInsert} onClick={() => void place((ink, measure) => stepsFigure(result.lines, ink, measure))}>
            Add the working to the canvas
          </AddButton>
        </>
      )}
    </div>
  );
}
