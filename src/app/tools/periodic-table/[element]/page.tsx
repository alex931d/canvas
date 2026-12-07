import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CanvasCta, refLink, ReferenceShell, RefSection } from "@/components/reference/page-shell";
import { PeriodicTableGrid } from "@/components/reference/periodic-table";
import { CATEGORY_LABELS, ELEMENTS, type ChemicalElement } from "@/lib/chem/elements";
import { elementHref, elementSlug } from "@/lib/reference/catalog";

/** Elements found as two-atom molecules, whose gas has double the molar mass. */
const DIATOMIC = new Set(["H", "N", "O", "F", "Cl", "Br", "I"]);

const find = (slug: string) => ELEMENTS.find((el) => elementSlug(el) === slug.toLowerCase());

function block(el: ChemicalElement): string {
  if (el.group === 0) return "f";
  if (el.group <= 2 || el.symbol === "He") return "s";
  if (el.group <= 12) return "d";
  return "p";
}

function weightText(el: ChemicalElement): string {
  return el.radioactive ? `${el.weight} g/mol (mass number of its longest-lived isotope)` : `${el.weight} g/mol`;
}

export function generateStaticParams() {
  return ELEMENTS.map((el) => ({ element: elementSlug(el) }));
}

export async function generateMetadata({ params }: PageProps<"/tools/periodic-table/[element]">): Promise<Metadata> {
  const el = find((await params).element);
  if (!el) return {};
  return {
    title: `${el.name} (${el.symbol}): atomic mass and molar mass`,
    description: `${el.name}, symbol ${el.symbol}, atomic number ${el.z}. Its molar mass is ${weightText(el)}. ${CATEGORY_LABELS[el.category]} in ${el.group > 0 ? `group ${el.group}, ` : ""}period ${el.period}.`,
    alternates: { canonical: elementHref(el) },
  };
}

export default async function ElementPage({ params }: PageProps<"/tools/periodic-table/[element]">) {
  const el = find((await params).element);
  if (!el) notFound();
  const prev = ELEMENTS.find((e) => e.z === el.z - 1);
  const next = ELEMENTS.find((e) => e.z === el.z + 1);
  const molecule = DIATOMIC.has(el.symbol) ? `${el.symbol}2` : el.symbol;

  return (
    <ReferenceShell
      trail={[
        { href: "/tools", label: "Tools" },
        { href: "/tools/periodic-table", label: "Periodic table" },
      ]}
      title={`${el.name} (${el.symbol})`}
      cover="night"
      icon="⚛️"
      intro={
        <>
          {el.name} is element {el.z}, a{/^[aeiou]/i.test(CATEGORY_LABELS[el.category]) ? "n" : ""}{" "}
          {CATEGORY_LABELS[el.category].toLowerCase()}. Its molar mass is <strong>{weightText(el)}</strong>.
        </>
      }
    >
      <dl className="grid max-w-[640px] grid-cols-2 gap-px overflow-hidden rounded-xl bg-grey-100 sm:grid-cols-3">
        {[
          ["Symbol", el.symbol],
          ["Atomic number", String(el.z)],
          ["Atomic mass", el.radioactive ? `[${el.weight}]` : String(el.weight)],
          ["Category", CATEGORY_LABELS[el.category]],
          ["Group", el.group > 0 ? String(el.group) : el.period === 6 ? "Lanthanides" : "Actinides"],
          ["Period", String(el.period)],
          ["Block", `${block(el)}-block`],
          ["Stable isotopes", el.radioactive ? "None" : "Yes"],
        ].map(([label, value]) => (
          <div key={label} className="bg-beige-100 p-4">
            <dt className="text-sm text-grey-500">{label}</dt>
            <dd className="mt-1 text-xl font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <RefSection id="molar-mass" title={`Molar mass of ${el.name.toLowerCase()}`}>
        <p>
          One mole of {el.name.toLowerCase()} atoms has a mass of {weightText(el)}.
          {DIATOMIC.has(el.symbol) ? (
            <>
              {" "}
              As a gas, {el.name.toLowerCase()} is made of two-atom molecules ({el.symbol}₂), so a mole of{" "}
              {el.symbol}₂ has twice that mass: {Number((el.weight * 2).toFixed(4))} g/mol.
            </>
          ) : null}
        </p>
        <p>
          <Link href={`/tools/molar-mass?f=${encodeURIComponent(molecule)}`} className={refLink}>
            Work out the molar mass of a compound with {el.name.toLowerCase()}
          </Link>{" "}
          in the calculator.
        </p>
      </RefSection>

      <RefSection id="table" title="In the periodic table" wide>
        <PeriodicTableGrid current={el} />
        <nav aria-label="Neighbouring elements" className="flex flex-wrap justify-between gap-4 pt-2">
          {prev ? (
            <Link href={elementHref(prev)} className={refLink}>
              ← {prev.z}. {prev.name}
            </Link>
          ) : (
            <span />
          )}
          {next ? (
            <Link href={elementHref(next)} className={refLink}>
              {next.z}. {next.name} →
            </Link>
          ) : null}
        </nav>
      </RefSection>

      <CanvasCta>
        Studiables puts the periodic table, a molar mass calculator and an equation balancer on an infinite canvas,
        next to your handwritten working. Free in your browser, no account needed.
      </CanvasCta>
    </ReferenceShell>
  );
}

