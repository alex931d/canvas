import type { Metadata } from "next";
import { MistakeList, type Mistake } from "@/components/reference/mistake";
import { CanvasCta, ReferenceShell, RefSection } from "@/components/reference/page-shell";

export const metadata: Metadata = {
  title: "10 common algebra mistakes (and how to fix them)",
  description:
    "The algebra mistakes that cost students the most points, from dropped minus signs and squared sums to lost solutions and flipped inequalities, each with the correct step and why.",
  alternates: { canonical: "/guides/algebra-mistakes" },
};

const MISTAKES: Mistake[] = [
  {
    id: "moving-terms",
    title: "Moving a term without changing its sign",
    wrong: String.raw`3x - 6 = 2x + 5 \;\Rightarrow\; 3x - 2x = 5 - 6`,
    right: String.raw`3x - 6 = 2x + 5 \;\Rightarrow\; 3x - 2x = 5 + 6 \;\Rightarrow\; x = 11`,
    why: "“Moving” a term really means adding or subtracting it on both sides. Adding 6 to both sides turns −6 on the left into +6 on the right.",
  },
  {
    id: "negative-bracket",
    title: "Not distributing a minus sign",
    wrong: String.raw`5 - (x - 3) = 5 - x - 3`,
    right: String.raw`5 - (x - 3) = 5 - x + 3 = 8 - x`,
    why: "The minus in front of the bracket multiplies every term inside it, so −(−3) becomes +3.",
  },
  {
    id: "square-of-sum",
    title: "Squaring a sum term by term",
    wrong: String.raw`(a + b)^2 = a^2 + b^2`,
    right: String.raw`(a + b)^2 = a^2 + 2ab + b^2`,
    why: "(a + b)² means (a + b)(a + b): multiply every term by every term, and the two middle products give 2ab. Check with numbers: (1 + 2)² = 9, not 1 + 4 = 5.",
  },
  {
    id: "root-of-sum",
    title: "Taking the root of a sum term by term",
    wrong: String.raw`\sqrt{x^2 + 9} = x + 3`,
    right: String.raw`\sqrt{x^2 + 9} \text{ doesn't simplify}`,
    why: "Roots split over products, not sums: √(4 · 9) = √4 · √9, but √(16 + 9) = 5, not 4 + 3 = 7.",
  },
  {
    id: "cancel-terms",
    title: "Cancelling terms instead of factors",
    wrong: String.raw`\dfrac{x + 6}{x} = 6`,
    right: String.raw`\dfrac{x + 6}{x} = 1 + \dfrac{6}{x}`,
    why: "You can only cancel something that multiplies the whole top and the whole bottom. Here x is added on top, so split the fraction instead.",
  },
  {
    id: "divide-by-variable",
    title: "Dividing by a variable that could be zero",
    wrong: String.raw`x^2 = 3x \;\Rightarrow\; x = 3`,
    right: String.raw`x^2 - 3x = 0 \;\Rightarrow\; x(x - 3) = 0 \;\Rightarrow\; x = 0 \text{ or } x = 3`,
    why: "Dividing both sides by x assumes x isn't 0, which throws that solution away. Move everything to one side and factor.",
  },
  {
    id: "plus-minus",
    title: "Forgetting the negative square root",
    wrong: String.raw`x^2 = 16 \;\Rightarrow\; x = 4`,
    right: String.raw`x^2 = 16 \;\Rightarrow\; x = \pm 4`,
    why: "Both 4² and (−4)² are 16. Taking the square root of both sides of an equation needs ±.",
  },
  {
    id: "exponents",
    title: "Multiplying exponents instead of adding them",
    wrong: String.raw`x^2 \cdot x^3 = x^6`,
    right: String.raw`x^2 \cdot x^3 = x^{2+3} = x^5`,
    why: "x² · x³ is (x · x)(x · x · x): five x's. Exponents multiply only for a power of a power, (x²)³ = x⁶.",
  },
  {
    id: "inequality",
    title: "Not flipping an inequality",
    wrong: String.raw`-2x < 6 \;\Rightarrow\; x < -3`,
    right: String.raw`-2x < 6 \;\Rightarrow\; x > -3`,
    why: "Multiplying or dividing both sides by a negative number reverses the order: 1 < 2, but −1 > −2.",
  },
  {
    id: "logs",
    title: "Splitting the log of a sum",
    wrong: String.raw`\log(a + b) = \log a + \log b`,
    right: String.raw`\log(ab) = \log a + \log b`,
    why: "Logs turn products into sums, not sums into sums. log(a + b) has no simpler form.",
  },
];

export default function AlgebraMistakesPage() {
  return (
    <ReferenceShell
      trail={[{ href: "/tools", label: "Tools and guides" }]}
      title="10 common algebra mistakes"
      cover="dusk"
      icon="✍️"
      intro="Most lost marks in algebra come from the same handful of slips. Here's what each looks like, the correct step, and a quick reason so it sticks."
    >
      <MistakeList items={MISTAKES} />

      <RefSection id="catch" title="How to catch them">
        <ul>
          <li>
            <strong>Plug your answer back in.</strong> If x = 11, then 3(11) − 6 = 27 and 2(11) + 5 = 27. If both
            sides don&rsquo;t match, a step went wrong.
          </li>
          <li>
            <strong>Test a rule with small numbers.</strong> Unsure if (a + b)² = a² + b²? Try a = 1, b = 2.
          </li>
          <li>
            <strong>Write one change per line.</strong> Mistakes hide in steps done in your head. When every line
            makes one change, you can find the line where it broke.
          </li>
        </ul>
      </RefSection>

      <CanvasCta>
        On Studiables you write your working on an infinite canvas, and the step checker looks at it line by line,
        pointing to the exact step that went wrong. Drawing is free in your browser, no account needed.
      </CanvasCta>
    </ReferenceShell>
  );
}
