"use client";

import { Plus } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { Button } from "@/components/kit";
import { parseNetlist, show, solveCircuit } from "@/lib/math/circuit";
import { circuitFigure } from "@/lib/math/circuit-figure";
import { ErrorLine, Examples, type Place } from "./shared";

/**
 * DC circuits: type the parts one per line, see every node's voltage and
 * each part's current and power (exact where it can), and put the diagram,
 * labelled with the answers, on the canvas.
 */

const EXAMPLES = [
  { label: "Voltage divider", value: "V1 a 0 12\nR1 a b 4\nR2 b 0 8" },
  { label: "Series and parallel", value: "V1 a 0 9\nR1 a b 2\nR2 b 0 6\nR3 b 0 3" },
  { label: "Two batteries", value: "V1 a 0 10\nR1 a b 5\nR2 b 0 10\nR3 b c 5\nV2 c 0 5" },
  { label: "Current source", value: "I1 0 a 2\nR1 a 0 10\nR2 a b 5\nR3 b 0 5" },
  { label: "Wheatstone bridge", value: "V1 top 0 10\nR1 top a 100\nR2 top b 200\nR3 a 0 200\nR4 b 0 400\nR5 a b 1k" },
];

export function CircuitTool({ place, canInsert }: { place: Place; canInsert: boolean }) {
  const [text, setText] = useState(EXAMPLES[1].value);
  const deferred = useDeferredValue(text);
  const result = useMemo(() => {
    const c = parseNetlist(deferred);
    if ("error" in c) return c;
    const sol = solveCircuit(c);
    if ("error" in sol) return sol;
    return { c, sol };
  }, [deferred]);

  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-xs font-bold text-grey-500">
        Parts, one per line: name, node, node, value
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          data-testid="circuit-input"
          className="min-h-[140px] w-full resize-y rounded-lg border border-beige-500 bg-white px-3 py-2 font-mono text-sm font-normal text-grey-900 outline-none focus-visible:border-grey-900 focus-visible:ring-[3px] focus-visible:ring-green/25"
        />
      </label>
      <p className="-mt-2 text-xs text-muted-foreground">
        R for resistors (Ω), V for batteries (the first node is +), I for current sources (amps from the first node to the second). Node 0 is ground.
        Values take k, M, m and u, like 2.2k.
      </p>
      <Examples label="Examples" items={EXAMPLES} onPick={setText} />
      {"error" in result ? (
        <ErrorLine>{result.error}</ErrorLine>
      ) : (
        <>
          <div className="ink-island rounded-xl border border-white/10 bg-grey-900 p-5 text-white" data-testid="circuit-voltages">
            <p className="text-sm text-grey-300">Node voltages (ground is 0 V)</p>
            <ul className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 font-mono text-sm">
              {[...result.sol.voltages].filter(([n]) => n !== "0").map(([n, v]) => (
                <li key={n}>
                  {n}: {show(v, "V")}
                </li>
              ))}
            </ul>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm" data-testid="circuit-parts">
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th className="py-1 pr-3 font-normal">Part</th>
                  <th className="py-1 pr-3 font-normal">Voltage across</th>
                  <th className="py-1 pr-3 font-normal">Current (first node → second)</th>
                  <th className="py-1 font-normal">Power</th>
                </tr>
              </thead>
              <tbody className="font-mono">
                {result.sol.parts.map((r) => (
                  <tr key={r.part.name} className="border-t border-grey-100">
                    <td className="py-1 pr-3">{r.part.name}</td>
                    <td className="py-1 pr-3">{show(r.v, "V")}</td>
                    <td className="py-1 pr-3">{show(r.i, "A")}</td>
                    <td className="py-1">
                      {show(r.p.sign() < 0 ? r.p.neg() : r.p, "W")} {r.p.sign() < 0 ? "given" : r.p.isZero() ? "" : "used"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={!canInsert}
              data-testid="circuit-add"
              onClick={() => void place(async (ink) => circuitFigure(result.c, result.sol, ink))}
            >
              <Plus /> Add the solved diagram
            </Button>
            <Button variant="secondary" disabled={!canInsert} onClick={() => void place(async (ink) => circuitFigure(result.c, null, ink))}>
              <Plus /> Just the diagram
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
