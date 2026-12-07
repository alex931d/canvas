import type { Metadata } from "next";
import Link from "next/link";
import { CanvasCta, Faq, refLink, ReferenceShell, RefSection } from "@/components/reference/page-shell";
import { PeriodicTableGrid } from "@/components/reference/periodic-table";

export const metadata: Metadata = {
  title: "Periodic table with atomic masses",
  description:
    "Interactive periodic table of all 118 elements with IUPAC standard atomic weights. Open any element for its molar mass, group, period and category.",
  alternates: { canonical: "/tools/periodic-table" },
};

export default function PeriodicTablePage() {
  return (
    <ReferenceShell
      trail={[{ href: "/tools", label: "Tools" }]}
      title="Periodic table"
      cover="night"
      icon="🔬"
      intro="All 118 elements with their atomic masses. Select an element for its molar mass, group, period and category."
    >
      <PeriodicTableGrid />

      <RefSection id="reading" title="Reading the table">
        <ul>
          <li>The small number is the atomic number: how many protons the element has.</li>
          <li>
            The number under the symbol is the standard atomic weight, which is also the element&rsquo;s molar mass in
            g/mol. Numbers in [brackets] are for elements with no stable isotopes: the mass number of the
            longest-lived one.
          </li>
          <li>Columns are groups (1–18), with similar chemistry. Rows are periods (1–7).</li>
          <li>The two rows underneath are the lanthanides and actinides, which belong in periods 6 and 7.</li>
        </ul>
      </RefSection>

      <RefSection id="faq" title="Questions">
        <Faq
          items={[
            {
              q: "Where do these atomic masses come from?",
              a: "The IUPAC Commission on Isotopic Abundances and Atomic Weights (CIAAW), Atomic Weights 2021, with the 2024 revisions. Where IUPAC gives a range, the conventional value is used (H 1.008, C 12.011, Cl 35.45).",
            },
            {
              q: "How do I get a compound's molar mass?",
              a: (
                <>
                  Add up the atomic masses of every atom in its formula, or type the formula into the{" "}
                  <Link href="/tools/molar-mass" className={refLink}>
                    molar mass calculator
                  </Link>
                  .
                </>
              ),
            },
          ]}
        />
      </RefSection>

      <CanvasCta>
        The same periodic table is built into every Studiables canvas, next to the molar mass calculator and the
        equation balancer. Free in your browser, no account needed.
      </CanvasCta>
    </ReferenceShell>
  );
}
