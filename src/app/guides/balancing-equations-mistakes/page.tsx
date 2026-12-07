import type { Metadata } from "next";
import Link from "next/link";
import { MistakeList, type Mistake } from "@/components/reference/mistake";
import { CanvasCta, refLink, ReferenceShell, RefSection } from "@/components/reference/page-shell";

export const metadata: Metadata = {
  title: "7 common mistakes when balancing chemical equations",
  description:
    "Why your chemical equation won't balance: changing subscripts, forgetting diatomic elements, miscounting brackets, ignoring charge and more, each with the correct version.",
  alternates: { canonical: "/guides/balancing-equations-mistakes" },
};

const MISTAKES: Mistake[] = [
  {
    id: "subscripts",
    title: "Changing a subscript to make it balance",
    wrong: String.raw`\ce{H2 + O2 -> H2O2}`,
    right: String.raw`\ce{2H2 + O2 -> 2H2O}`,
    why: "Changing H₂O to H₂O₂ balances the atoms but turns water into hydrogen peroxide, a different substance. Only change the coefficients in front.",
  },
  {
    id: "diatomic",
    title: "Writing diatomic elements as single atoms",
    wrong: String.raw`\ce{H + Cl -> HCl}`,
    right: String.raw`\ce{H2 + Cl2 -> 2HCl}`,
    why: "Seven elements exist as two-atom molecules: H₂, N₂, O₂, F₂, Cl₂, Br₂ and I₂. Write them that way whenever they appear on their own.",
  },
  {
    id: "brackets",
    title: "Not multiplying through brackets",
    wrong: String.raw`\ce{Ca(OH)2}: \text{ 1 O, 1 H}`,
    right: String.raw`\ce{Ca(OH)2}: \text{ 2 O, 2 H}`,
    why: "The 2 after the bracket multiplies everything inside it. Ca(OH)₂ has one calcium, two oxygens and two hydrogens.",
  },
  {
    id: "coefficients",
    title: "Applying a coefficient to only part of a formula",
    wrong: String.raw`\ce{3H2O}: \text{ 6 H, 1 O}`,
    right: String.raw`\ce{3H2O}: \text{ 6 H, 3 O}`,
    why: "A coefficient multiplies every atom in the formula it stands in front of: three water molecules have three oxygen atoms.",
  },
  {
    id: "charge",
    title: "Balancing atoms but not charge",
    wrong: String.raw`\ce{Fe^3+ + Cu -> Fe^2+ + Cu^2+}`,
    right: String.raw`\ce{2Fe^3+ + Cu -> 2Fe^2+ + Cu^2+}`,
    why: "In the wrong version the atoms match, but the charge is +3 on the left and +4 on the right. In ionic equations, the total charge on both sides has to match too.",
  },
  {
    id: "fractions",
    title: "Leaving fractions in the answer",
    wrong: String.raw`\ce{C2H6 + 7/2 O2 -> 2CO2 + 3H2O}`,
    right: String.raw`\ce{2C2H6 + 7O2 -> 4CO2 + 6H2O}`,
    why: "A fraction is fine while you work, but the final answer uses whole numbers: multiply every coefficient by the same number to clear it.",
  },
  {
    id: "lowest-terms",
    title: "Not reducing to the smallest whole numbers",
    wrong: String.raw`\ce{4H2 + 2O2 -> 4H2O}`,
    right: String.raw`\ce{2H2 + O2 -> 2H2O}`,
    why: "Both versions balance, but the convention is the smallest whole numbers. If every coefficient shares a factor, divide it out.",
  },
];

export default function BalancingMistakesPage() {
  return (
    <ReferenceShell
      trail={[{ href: "/tools", label: "Tools and guides" }]}
      title="7 mistakes when balancing chemical equations"
      cover="lavender"
      icon="🧪"
      intro="If an equation won't balance, or your answer doesn't match the book, it's usually one of these. Each shows the mistake, the right version, and why."
    >
      <MistakeList items={MISTAKES} />

      <RefSection id="check" title="Check any equation">
        <p>
          Count each element on both sides, and the charge if there are ions. Or paste it into the{" "}
          <Link href="/tools/equation-balancer" className={refLink}>
            equation balancer
          </Link>
          , which balances it and shows the count on each side.
        </p>
      </RefSection>

      <CanvasCta>
        On a Studiables canvas you can write the equation by hand, balance it with the built-in balancer, and work
        out the moles with the molar mass calculator, all in one place. Free in your browser.
      </CanvasCta>
    </ReferenceShell>
  );
}
