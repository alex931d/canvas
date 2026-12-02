import type { ChemicalElement } from "@/lib/chem/elements";

/**
 * The public tools and guides, in one list: the /tools page, the footer and
 * the sitemap all read it, so a new page only needs adding here.
 */
export const TOOLS = [
  {
    href: "/tools/molar-mass",
    title: "Molar mass calculator",
    blurb: "Type a formula, get its molar mass with the working and each element's share. Hydrates and brackets too.",
  },
  {
    href: "/tools/equation-balancer",
    title: "Chemical equation balancer",
    blurb: "Balances equations and ionic half-equations, then shows the atom count on each side as proof.",
  },
  {
    href: "/tools/periodic-table",
    title: "Periodic table",
    blurb: "All 118 elements with IUPAC atomic weights. Open any element for its molar mass and place in the table.",
  },
] as const;

export const GUIDES = [
  {
    href: "/guides/algebra-mistakes",
    title: "10 common algebra mistakes",
    blurb: "The slips that cost the most points, from dropped minus signs to lost solutions, with the fix for each.",
  },
  {
    href: "/guides/balancing-equations-mistakes",
    title: "7 mistakes when balancing chemical equations",
    blurb: "Changing subscripts, forgetting charge, miscounting brackets, and how to catch each one.",
  },
] as const;

/** "/tools/periodic-table/iron": element pages are named by element. */
export function elementSlug(el: ChemicalElement): string {
  return el.name.toLowerCase();
}

export function elementHref(el: ChemicalElement): string {
  return `/tools/periodic-table/${elementSlug(el)}`;
}
