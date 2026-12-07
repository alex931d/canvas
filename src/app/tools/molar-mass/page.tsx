import type { Metadata } from "next";
import Link from "next/link";
import { MolarMassCalculator } from "@/components/reference/molar-mass-calculator";
import { CanvasCta, Faq, refLink, ReferenceShell, RefSection } from "@/components/reference/page-shell";
import { ELEMENT_BY_SYMBOL } from "@/lib/chem/elements";
import { molarMass, parseSpecies } from "@/lib/chem/formula";

export const metadata: Metadata = {
  title: "Molar mass calculator (with working shown)",
  description:
    "Free molar mass calculator: type any chemical formula, including brackets and hydrates, and get the molar mass in g/mol with each element's contribution and mass percent. Uses IUPAC atomic weights.",
  alternates: { canonical: "/tools/molar-mass" },
};

/** Worked out here with the same code as the calculator, so the page can't disagree with it. */
const COMMON = [
  ["H2O", "Water"],
  ["CO2", "Carbon dioxide"],
  ["NaCl", "Sodium chloride (table salt)"],
  ["C6H12O6", "Glucose"],
  ["NaOH", "Sodium hydroxide"],
  ["HCl", "Hydrochloric acid"],
  ["H2SO4", "Sulfuric acid"],
  ["NH3", "Ammonia"],
  ["CaCO3", "Calcium carbonate"],
  ["CH4", "Methane"],
  ["C2H5OH", "Ethanol"],
  ["CuSO4·5H2O", "Copper(II) sulfate pentahydrate"],
] as const;

const mass = (formula: string) => molarMass(parseSpecies(formula).counts);
const fmt = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

export default function MolarMassPage() {
  const glucose = mass("C6H12O6");
  const [c, h, o] = ["C", "H", "O"].map((s) => ELEMENT_BY_SYMBOL.get(s)!);

  return (
    <ReferenceShell
      trail={[{ href: "/tools", label: "Tools" }]}
      title="Molar mass calculator"
      cover="rain"
      icon="⚗️"
      intro="Type a chemical formula to get its molar mass in g/mol, with the working shown, each element's share, and a grams-to-moles converter."
    >
      <MolarMassCalculator />

      <RefSection id="what" title="What molar mass is">
        <p>
          The molar mass of a substance is the mass of one mole of it, in grams per mole (g/mol). One mole is
          6.022 × 10²³ particles, so the molar mass tells you how many grams you need to weigh out to get that many
          molecules or formula units.
        </p>
        <p>
          It has the same number as the substance&rsquo;s formula mass in atomic mass units: a water molecule has a
          mass of about 18.015 u, and a mole of water has a mass of about 18.015 g.
        </p>
      </RefSection>

      <RefSection id="how" title="How to calculate molar mass">
        <ol>
          <li>Count the atoms of each element in the formula. A number after brackets multiplies everything inside them.</li>
          <li>
            Look up each element&rsquo;s atomic mass on the{" "}
            <Link href="/tools/periodic-table" className={refLink}>
              periodic table
            </Link>
            .
          </li>
          <li>Multiply each atomic mass by its count, then add them up.</li>
        </ol>
        <p>
          <strong>Example: glucose, C₆H₁₂O₆.</strong> It has 6 carbon, 12 hydrogen and 6 oxygen atoms:
        </p>
        <p className="rounded-lg bg-beige-100 px-4 py-3 font-mono text-sm leading-relaxed">
          6 × {c.weight} + 12 × {h.weight} + 6 × {o.weight} = {fmt(glucose.total)} g/mol
        </p>
        <p>
          For a hydrate like CuSO₄·5H₂O, add the water too: the molar mass of CuSO₄ plus five times that of H₂O.
        </p>
      </RefSection>

      <RefSection id="common" title="Molar masses of common compounds">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] border-collapse text-left tabular-nums">
            <thead className="text-sm text-grey-500">
              <tr className="border-b border-grey-100">
                <th className="py-2 pr-4 font-semibold">Compound</th>
                <th className="py-2 pr-4 font-semibold">Formula</th>
                <th className="py-2 text-right font-semibold">Molar mass (g/mol)</th>
              </tr>
            </thead>
            <tbody>
              {COMMON.map(([formula, name]) => (
                <tr key={formula} className="border-b border-grey-100 last:border-0">
                  <td className="py-2 pr-4">{name}</td>
                  <td className="py-2 pr-4 font-mono">
                    <Link href={`/tools/molar-mass?f=${encodeURIComponent(formula)}`} className={refLink}>
                      {formula}
                    </Link>
                  </td>
                  <td className="py-2 text-right">{fmt(mass(formula).total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </RefSection>

      <RefSection id="faq" title="Questions">
        <Faq
          items={[
            {
              q: "Why is my textbook's answer slightly different?",
              a: "Books round atomic masses differently (O as 16 or 16.00, Cl as 35.5). This calculator uses the IUPAC standard atomic weights, so expect agreement to about one decimal place.",
            },
            {
              q: "Is molar mass the same as molecular weight?",
              a: "They're the same number. Molecular weight (or formula mass) is in atomic mass units per molecule; molar mass is in grams per mole.",
            },
            {
              q: "How do I convert grams to moles?",
              a: "Divide the mass in grams by the molar mass: moles = grams ÷ (g/mol). The converter under the result does it for you.",
            },
            {
              q: "Can I type charges or states?",
              a: "Yes. Charges (SO4^2-) and states like (aq) are ignored for the mass, since electrons weigh almost nothing.",
            },
          ]}
        />
      </RefSection>

      <CanvasCta>
        Doing a stoichiometry problem? Studiables has this calculator, the equation balancer and the periodic table
        built into an infinite canvas, next to your handwritten working. Free, no account needed.
      </CanvasCta>
    </ReferenceShell>
  );
}
