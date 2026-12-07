import type { Metadata } from "next";
import Link from "next/link";
import { CanvasCta, ReferenceShell, RefSection } from "@/components/reference/page-shell";
import { GUIDES, TOOLS } from "@/lib/reference/catalog";
import { linkFocus } from "@/components/landing/site-chrome";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Free chemistry and math tools for students",
  description:
    "Free, no-account study tools: a molar mass calculator, a chemical equation balancer, a periodic table, and guides to the most common algebra and chemistry mistakes.",
  alternates: { canonical: "/tools" },
};

function Card({ href, title, blurb }: { href: string; title: string; blurb: string }) {
  return (
    <li>
      <Link
        href={href}
        className={cn(
          linkFocus,
          "block h-full rounded-xl bg-beige-100 p-6 transition-colors hover:bg-sand/40",
        )}
      >
        <h3 className="text-xl font-bold tracking-[-0.02em]">{title}</h3>
        <p className="mt-2 leading-relaxed text-grey-900/80">{blurb}</p>
      </Link>
    </li>
  );
}

export default function ToolsPage() {
  return (
    <ReferenceShell
      title="Free chemistry and math tools"
      cover="forest"
      icon="🧪"
      intro="Calculators and guides that work right away in your browser. No account, no download, nothing to pay."
    >
      <RefSection id="tools" title="Chemistry tools" wide>
        <ul className="grid list-none! gap-4 pl-0! sm:grid-cols-2 lg:grid-cols-3">
          {TOOLS.map((t) => (
            <Card key={t.href} {...t} />
          ))}
        </ul>
      </RefSection>
      <RefSection id="guides" title="Guides" wide>
        <ul className="grid list-none! gap-4 pl-0! sm:grid-cols-2">
          {GUIDES.map((g) => (
            <Card key={g.href} {...g} />
          ))}
        </ul>
      </RefSection>
      <CanvasCta>
        Studiables is an infinite canvas for notes, math and chemistry: draw by hand, typeset equations and
        formulas, graph functions, and keep every step in one place. It&rsquo;s free in your browser.
      </CanvasCta>
    </ReferenceShell>
  );
}
