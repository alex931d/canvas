import type { Metadata } from "next";
import Link from "next/link";
import { EquationBalancer } from "@/components/reference/equation-balancer";
import { CanvasCta, Faq, refLink, ReferenceShell, RefSection } from "@/components/reference/page-shell";
import { Tex } from "@/components/reference/tex";

export const metadata: Metadata = {
  title: "Chemical equation balancer (with atom check)",
  description:
    "Free chemical equation balancer: type an unbalanced equation or ionic half-equation and get the smallest whole-number coefficients, with the atom and charge count on each side as proof.",
  alternates: { canonical: "/tools/equation-balancer" },
};

export default function EquationBalancerPage() {
  return (
    <ReferenceShell
      trail={[{ href: "/tools", label: "Tools" }]}
      title="Chemical equation balancer"
      cover="ocean"
      icon="⚖️"
      intro="Type an unbalanced equation to get the smallest whole-number coefficients, with the atom count on each side so you can see it balances. Works for ionic and redox equations too."
    >
      <EquationBalancer />

      <RefSection id="how" title="How to balance an equation by hand">
        <p>
          A balanced equation has the same number of each kind of atom on both sides, and the same total charge.
          You can only change the coefficients in front of each formula, never the subscripts inside it.
        </p>
        <ol>
          <li>Write the correct formula for every reactant and product.</li>
          <li>Start with the element that appears in the fewest substances, and balance it with a coefficient.</li>
          <li>Leave hydrogen and oxygen, and elements that appear on their own (like O₂), until last.</li>
          <li>If you end up with a fraction, multiply every coefficient by the same number to clear it.</li>
          <li>Count every atom on both sides once more, and the charge if there are ions.</li>
        </ol>
        <p>
          <strong>Example: burning propane.</strong> Carbon first: 3 C on the left means 3CO₂. Then hydrogen: 8 H
          means 4H₂O. That makes 3 × 2 + 4 = 10 oxygen atoms on the right, so 5O₂ on the left:
        </p>
        <div className="overflow-x-auto rounded-lg bg-beige-100 px-4 py-3">
          <Tex latex={String.raw`\ce{C3H8 + 5O2 -> 3CO2 + 4H2O}`} display />
        </div>
      </RefSection>

      <RefSection id="ions" title="Ionic and redox equations">
        <p>
          With ions, the charges have to balance as well as the atoms. Type charges after a caret, like{" "}
          <code className="font-mono">Fe^3+</code> or <code className="font-mono">MnO4^-</code>, and electrons as{" "}
          <code className="font-mono">e^-</code>. The check table then includes a row for charge.
        </p>
        <div className="overflow-x-auto rounded-lg bg-beige-100 px-4 py-3">
          <Tex latex={String.raw`\ce{MnO4^- + 5Fe^2+ + 8H+ -> Mn^2+ + 5Fe^3+ + 4H2O}`} display />
        </div>
      </RefSection>

      <RefSection id="faq" title="Questions">
        <Faq
          items={[
            {
              q: "Why can't I just change a subscript?",
              a: "Subscripts say what the substance is. Changing H₂O to H₂O₂ turns water into hydrogen peroxide. Coefficients only change how much of it there is.",
            },
            {
              q: "It says an element appears on only one side. What's wrong?",
              a: "Usually a typo in a formula, or a product left out. Atoms can't appear or vanish in a reaction, so every element has to be on both sides.",
            },
            {
              q: "Can an equation balance in more than one way?",
              a: "Some can, when two separate reactions are hidden in one equation. The balancer gives the simplest answer it finds; check it matches the reaction you mean.",
            },
          ]}
        />
        <p className="mt-6">
          Still getting stuck? Read the{" "}
          <Link href="/guides/balancing-equations-mistakes" className={refLink}>
            7 most common mistakes when balancing equations
          </Link>
          .
        </p>
      </RefSection>

      <CanvasCta>
        On a Studiables canvas you can balance an equation, drop it next to your notes as a typeset formula, and
        work out the moles underneath. Free in your browser, no account needed.
      </CanvasCta>
    </ReferenceShell>
  );
}
