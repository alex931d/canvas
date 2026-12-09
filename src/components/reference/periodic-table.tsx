import Link from "next/link";
import {
  CATEGORY_LABELS,
  ELEMENTS,
  formatWeight,
  type ChemicalElement,
  type ElementCategory,
} from "@/lib/chem/elements";
import { CATEGORY_COLORS, tablePosition } from "@/lib/chem/table";
import { elementHref } from "@/lib/reference/catalog";
import { cn } from "@/lib/utils";

/** The full table, every tile a link to its element's page. Scrolls sideways on narrow screens. */
export function PeriodicTableGrid({ current }: { current?: ChemicalElement }) {
  return (
    <div>
      <div className="overflow-x-auto pb-2">
        <ol
          className="grid min-w-[760px] list-none! gap-[3px] p-0!"
          style={{
            gridTemplateColumns: "repeat(18, minmax(0, 1fr))",
            gridTemplateRows: "repeat(7, auto) 12px repeat(2, auto)",
          }}
          aria-label="Periodic table"
        >
          {ELEMENTS.map((el) => {
            const { col, row } = tablePosition(el);
            const here = current?.z === el.z;
            return (
              <li
                key={el.z}
                style={{ gridColumn: col, gridRow: row }}
                className="min-w-0"
              >
                <Link
                  href={elementHref(el)}
                  aria-current={here ? "page" : undefined}
                  title={`${el.name}: ${formatWeight(el)}`}
                  className={cn(
                    "paper relative flex aspect-square flex-col items-center justify-center rounded-[5px] text-grey-900 outline-none hover:ring-2 hover:ring-grey-900/60 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-grey-900",
                    here && "ring-2 ring-grey-900",
                  )}
                  style={{ backgroundColor: CATEGORY_COLORS[el.category] }}
                >
                  <span className="text-[9px] leading-none tabular-nums opacity-70">
                    {el.z}
                  </span>
                  <span className="text-[15px] leading-tight font-bold">
                    {el.symbol}
                  </span>
                  <span className="sr-only">{el.name}</span>
                  <span className="hidden text-[8px] leading-none tabular-nums opacity-70 lg:block">
                    {formatWeight(el, 2)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
      <ul
        className="mt-4 flex list-none! flex-wrap gap-x-4 gap-y-2 p-0! text-sm"
        aria-label="Categories"
      >
        {(Object.keys(CATEGORY_LABELS) as ElementCategory[]).map((c) => (
          <li key={c} className="flex items-center gap-1.5">
            <span
              aria-hidden
              className="size-3 rounded-sm"
              style={{ backgroundColor: CATEGORY_COLORS[c] }}
            />
            {CATEGORY_LABELS[c]}
          </li>
        ))}
      </ul>
    </div>
  );
}
