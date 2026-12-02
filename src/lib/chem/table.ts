import type { ChemicalElement, ElementCategory } from "./elements";

/** Tile colors by category, shared by the editor's panel and the public periodic table. */
export const CATEGORY_COLORS: Record<ElementCategory, string> = {
  alkali: "#f9c8a0",
  "alkaline-earth": "#f6e39b",
  transition: "#c6e3f0",
  lanthanide: "#e9dcc4",
  actinide: "#f0d0f0",
  "post-transition": "#c9e7d2",
  metalloid: "#e2d4f5",
  nonmetal: "#d3dbf7",
  halogen: "#fbcfdc",
  "noble-gas": "#e5e3e8",
};

/**
 * Grid column and row for an element in an 18-column table, with the
 * lanthanides and actinides in two rows below it (rows 9 and 10; row 8 is a gap).
 */
export function tablePosition(el: ChemicalElement): { col: number; row: number } {
  if (el.group > 0) return { col: el.group, row: el.period };
  const first = el.period === 6 ? 57 : 89;
  return { col: 3 + (el.z - first), row: el.period + 3 };
}
