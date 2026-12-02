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
import { molarMass, parseSpecies, type MolarMass } from "@/lib/chem/formula";
import { cn } from "@/lib/utils";

const EXAMPLES = [
  "H2O",
  "NaCl",
  "C6H12O6",
  "CaCO3",
  "H2SO4",
  "CuSO4·5H2O",
  "Ca(OH)2",
  "NH4NO3",
];

const fmt = (n: number, digits = 3) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

type Outcome =
  | { ok: true; formula: string; mass: MolarMass }
  | { ok: false; error: string }
  | null;

function calculate(text: string): Outcome {
  if (!text.trim()) return null;
  try {
    const species = parseSpecies(text);
    if (species.isElectron || species.counts.size === 0)
      return { ok: false, error: "Type a chemical formula, like H2O." };
    return { ok: true, formula: species.body, mass: molarMass(species.counts) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Type a formula, get its molar mass with the working shown. The formula is
 * kept in the address (?f=NaCl), so a link can open it on a given compound.
 */
function MolarMassCalculatorInner({ initial = "H2O" }: { initial?: string }) {
  const [text, setText] = useState(initial);
  const [grams, setGrams] = useState("");
  const deferred = useDeferredValue(text);
  const result = useMemo(() => calculate(deferred), [deferred]);
  const inputId = useId();
  const gramsId = useId();

  // Open on the formula in the address, and keep the address in step.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (deferred.trim()) url.searchParams.set("f", deferred.trim());
    else url.searchParams.delete("f");
    window.history.replaceState(window.history.state, "", url);
  }, [deferred]);

  const g = Number(grams);
  const moles =
    result?.ok && grams.trim() && Number.isFinite(g) && g >= 0
      ? g / result.mass.total
      : null;

  return (
    <div className="rounded-xl bg-beige-100 p-5 sm:p-8">
      <Label htmlFor={inputId} className="text-base font-bold">
        Chemical formula
      </Label>
      <Input
        id={inputId}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={80}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
        className="mt-2 h-14 bg-white font-mono text-xl"
        aria-describedby={`${inputId}-hint`}
      />
      <p id={`${inputId}-hint`} className="mt-2 text-sm text-grey-500">
        Brackets and hydrates work: Ca(OH)2, CuSO4·5H2O (or CuSO4.5H2O).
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
          <p className="text-grey-500">Type a formula to see its molar mass.</p>
        ) : !result.ok ? (
          <p className="font-semibold text-red">{result.error}</p>
        ) : (
          <div>
            <p className="text-sm font-semibold text-grey-500">
              Molar mass of <span className="font-mono">{result.formula}</span>
            </p>
            <p className="mt-1 text-[40px] leading-none font-extrabold tracking-[-0.03em] tabular-nums sm:text-[52px]">
              {fmt(result.mass.total)}{" "}
              <span className="text-2xl font-bold text-grey-500">g/mol</span>
            </p>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[460px] border-collapse bg-white text-left text-sm tabular-nums">
                <caption className="sr-only">Molar mass by element</caption>
                <thead className="text-grey-500">
                  <tr className="border-b border-grey-100">
                    <th className="px-3 py-2 font-semibold">Element</th>
                    <th className="px-3 py-2 text-right font-semibold">
                      Atoms
                    </th>
                    <th className="px-3 py-2 text-right font-semibold">
                      Atomic mass
                    </th>
                    <th className="px-3 py-2 text-right font-semibold">
                      Mass (g/mol)
                    </th>
                    <th className="px-3 py-2 text-right font-semibold">
                      Mass %
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {result.mass.parts.map((p) => (
                    <tr
                      key={p.element.symbol}
                      className="border-b border-grey-100 last:border-0"
                    >
                      <th scope="row" className="px-3 py-2 font-semibold">
                        {p.element.name}{" "}
                        <span className="font-mono text-grey-500">
                          ({p.element.symbol})
                        </span>
                      </th>
                      <td className="px-3 py-2 text-right">{p.count}</td>
                      <td className="px-3 py-2 text-right">
                        {p.element.radioactive
                          ? `[${p.element.weight}]`
                          : p.element.weight}
                      </td>
                      <td className="px-3 py-2 text-right">{fmt(p.mass)}</td>
                      <td className="px-3 py-2 text-right">
                        {fmt(p.percent, 2)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="mt-4 font-mono text-sm break-words text-grey-900/80">
              {result.mass.parts
                .map((p) => `${p.count} × ${p.element.weight}`)
                .join(" + ")}{" "}
              = {fmt(result.mass.total)} g/mol
            </p>
            {result.mass.usesRadioactive ? (
              <p className="mt-2 text-sm text-grey-500">
                Elements in [brackets] have no stable isotopes; their mass
                number of the longest-lived isotope is used.
              </p>
            ) : null}

            <div className="mt-6 flex flex-wrap items-end gap-3 border-t border-grey-300/50 pt-5">
              <div>
                <Label htmlFor={gramsId} className="font-bold">
                  Grams to moles
                </Label>
                <div className="mt-2 flex items-center gap-2">
                  <Input
                    id={gramsId}
                    inputMode="decimal"
                    value={grams}
                    onChange={(e) => setGrams(e.target.value)}
                    placeholder="e.g. 25"
                    className="h-11 w-32 bg-white tabular-nums"
                  />
                  <span className="text-grey-500">g</span>
                </div>
              </div>
              <p
                className={cn(
                  "pb-2.5 tabular-nums",
                  moles === null && "text-grey-500",
                )}
              >
                {moles === null
                  ? "Type a mass to convert it."
                  : `${grams} g ÷ ${fmt(result.mass.total)} g/mol = ${moles.toPrecision(4)} mol`}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Opens on the formula in the address (?f=…) when there is one. */
function FromAddress({ fallback }: { fallback: string }) {
  const value = useSearchParams().get("f")?.slice(0, 80);
  return (
    <MolarMassCalculatorInner initial={value || fallback} />
  );
}

export function MolarMassCalculator({ initial = "H2O" }: { initial?: string }) {
  return (
    <Suspense fallback={<MolarMassCalculatorInner initial={initial} />}>
      <FromAddress fallback={initial} />
    </Suspense>
  );
}
