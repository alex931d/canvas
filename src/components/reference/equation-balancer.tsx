"use client";

import {
  Suspense,
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useState,
} from "react";
import { useSearchParams } from "next/navigation";
import { Input, Label } from "@/components/kit";
import { balanceEquation } from "@/lib/chem/balance";

const EXAMPLES = [
  "Fe + O2 -> Fe2O3",
  "C3H8 + O2 -> CO2 + H2O",
  "Al + HCl -> AlCl3 + H2",
  "KMnO4 + HCl -> KCl + MnCl2 + H2O + Cl2",
  "Cu + HNO3 -> Cu(NO3)2 + NO + H2O",
  "MnO4^- + Fe^2+ + H^+ -> Mn^2+ + Fe^3+ + H2O",
];

/**
 * Type an unbalanced equation, get the smallest whole-number coefficients and
 * the atom count on each side as proof. Kept in the address (?eq=…).
 */
function EquationBalancerInner({
  initial = "Fe + O2 -> Fe2O3",
}: {
  initial?: string;
}) {
  const [text, setText] = useState(initial);
  const deferred = useDeferredValue(text);
  const result = useMemo(
    () => (deferred.trim() ? balanceEquation(deferred) : null),
    [deferred],
  );
  const inputId = useId();

  useEffect(() => {
    const url = new URL(window.location.href);
    if (deferred.trim()) url.searchParams.set("eq", deferred.trim());
    else url.searchParams.delete("eq");
    window.history.replaceState(window.history.state, "", url);
  }, [deferred]);

  return (
    <div className="rounded-xl bg-beige-100 p-5 sm:p-8">
      <Label htmlFor={inputId} className="text-base font-bold">
        Unbalanced equation
      </Label>
      <Input
        id={inputId}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={200}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
        className="mt-2 h-14 bg-white font-mono text-lg"
        aria-describedby={`${inputId}-hint`}
      />
      <p id={`${inputId}-hint`} className="mt-2 text-sm text-grey-500">
        Separate the sides with -&gt; or =. Write charges like Fe^3+ or SO4^2-,
        and electrons as e^-.
      </p>
      <div className="mt-3 flex flex-wrap gap-2" aria-label="Examples">
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={() => setText(ex)}
            className="rounded-full bg-white px-3 py-1.5 font-mono text-sm shadow-[inset_0_0_0_1px_rgb(152_144_139_/_0.45)] hover:bg-sand/40 focus-visible:ring-2 focus-visible:ring-grey-900 focus-visible:outline-none"
          >
            {ex}
          </button>
        ))}
      </div>

      <div className="mt-6" aria-live="polite">
        {result === null ? (
          <p className="text-grey-500">Type an equation to balance it.</p>
        ) : !result.ok ? (
          <p className="font-semibold text-red">{result.error}</p>
        ) : (
          <div>
            <p className="text-sm font-semibold text-grey-500">Balanced</p>
            <p className="mt-1 text-[26px] leading-snug font-bold break-words sm:text-[34px]">
              {result.text}
            </p>
            <p className="mt-2 text-sm text-grey-500">
              Coefficients: {result.coefficients.join(", ")} (the smallest whole
              numbers that work)
            </p>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full max-w-[520px] border-collapse bg-white text-left text-sm tabular-nums">
                <caption className="px-3 pt-3 pb-1 text-left font-bold">
                  Check: atoms on each side
                </caption>
                <thead className="text-grey-500">
                  <tr className="border-b border-grey-100">
                    <th className="px-3 py-2 font-semibold">Element</th>
                    <th className="px-3 py-2 text-right font-semibold">Left</th>
                    <th className="px-3 py-2 text-right font-semibold">
                      Right
                    </th>
                    <th className="px-3 py-2 font-semibold">
                      <span className="sr-only">Matches</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row) => (
                    <tr
                      key={row.symbol}
                      className="border-b border-grey-100 last:border-0"
                    >
                      <th
                        scope="row"
                        className="px-3 py-2 font-mono font-semibold"
                      >
                        {row.symbol === "charge" ? "Charge" : row.symbol}
                      </th>
                      <td className="px-3 py-2 text-right">{row.left}</td>
                      <td className="px-3 py-2 text-right">{row.right}</td>
                      <td className="px-3 py-2 font-bold text-green">
                        {row.left === row.right ? "✓" : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Opens on the equation in the address (?eq=…) when there is one. */
function FromAddress({ fallback }: { fallback: string }) {
  const value = useSearchParams().get("eq")?.slice(0, 200);
  return (
    <EquationBalancerInner initial={value || fallback} />
  );
}

export function EquationBalancer({
  initial = "Fe + O2 -> Fe2O3",
}: {
  initial?: string;
}) {
  return (
    <Suspense fallback={<EquationBalancerInner initial={initial} />}>
      <FromAddress fallback={initial} />
    </Suspense>
  );
}
