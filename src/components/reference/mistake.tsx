import { Tex } from "@/components/reference/tex";

export type Mistake = {
  id: string;
  title: string;
  /** TeX of the wrong step, and of the right one. */
  wrong: string;
  right: string;
  why: React.ReactNode;
};

/** One mistake: what it looks like, what it should be, and why. Numbered in order. */
export function MistakeList({ items }: { items: Mistake[] }) {
  return (
    <ol className="mt-2 list-none space-y-12 p-0">
      {items.map((m, i) => (
        <li key={m.id} id={m.id} className="scroll-mt-8">
          <h2 className="flex gap-3 text-2xl leading-snug font-bold tracking-[-0.02em]">
            <span className="w-8 shrink-0 text-grey-500 tabular-nums">
              {i + 1}.
            </span>
            {m.title}
          </h2>
          <div className="mt-4 grid gap-3 sm:ml-11 sm:grid-cols-2">
            <div className="rounded-xl border-2 border-red/40 bg-red/5 p-4">
              <p className="text-sm font-bold text-[#b13e2f] dark:text-red">
                <span aria-hidden>✗ </span>Wrong
              </p>
              <div className="mt-2 overflow-x-auto text-lg">
                <Tex latex={m.wrong} />
              </div>
            </div>
            <div className="rounded-xl border-2 border-green/40 bg-green/5 p-4">
              <p className="text-sm font-bold text-green">
                <span aria-hidden>✓ </span>Right
              </p>
              <div className="mt-2 overflow-x-auto text-lg">
                <Tex latex={m.right} />
              </div>
            </div>
          </div>
          <p className="mt-3 max-w-[68ch] leading-relaxed text-pretty sm:ml-11">
            {m.why}
          </p>
        </li>
      ))}
    </ol>
  );
}
