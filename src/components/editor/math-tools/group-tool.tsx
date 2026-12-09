"use client";

import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge, Button } from "@/components/kit";
import { cayleyGraphFigure, cayleyLayout, cayleyTableFigure, CELL_COLORS, GEN_COLORS, latticeFigure, latticeOrbit } from "@/lib/math/algebra-figures";
import { mindmapSize } from "@/lib/mindmap/draw";
import { stepsFigure } from "@/lib/math/figures";
import {
  center,
  conjugacyClasses,
  cosets,
  elementOrder,
  generated,
  GROUP_KINDS,
  identityOf,
  inverseOf,
  isAbelian,
  isCyclic,
  makeGroup,
  orderOf,
  subgroups,
  subgroupTex,
  type Group,
  type GroupKind,
} from "@/lib/math/groups";
import { cn } from "@/lib/utils";
import { Tex } from "../tex";
import { ErrorLine, type Place } from "./shared";

/** A small generating set: keep adding the element that grows the subgroup most. */
function defaultGens(g: Group): number[] {
  const gens: number[] = [];
  let have = generated(g, []);
  while (have.length < orderOf(g) && gens.length < 4) {
    let best = -1;
    let bestSize = have.length;
    for (let a = 0; a < orderOf(g); a++) {
      const size = generated(g, [...gens, a]).length;
      if (size > bestSize) {
        best = a;
        bestSize = size;
      }
    }
    if (best < 0) break;
    gens.push(best);
    have = generated(g, gens);
  }
  return gens;
}

const setTex = (g: Group, els: number[]) => `\\{${els.map((i) => g.texNames[i]).join(", ")}\\}`;

export function GroupTool({ place, canInsert }: { place: Place; canInsert: boolean }) {
  const [kind, setKind] = useState<GroupKind>("dihedral");
  const meta = GROUP_KINDS.find((k) => k.kind === kind)!;
  const [p1, setP1] = useState(String(meta.param?.def ?? ""));
  const [p2, setP2] = useState(String(meta.param2?.def ?? ""));
  const made = useMemo(() => makeGroup(kind, Number(p1), Number(p2)), [kind, p1, p2]);
  const g = "error" in made ? null : made;
  const info = useMemo(() => {
    if (!g) return null;
    const subs = subgroups(g);
    return { subs, abelian: isAbelian(g), cyclic: isCyclic(g), center: center(g), classes: conjugacyClasses(g), orders: g.names.map((_, i) => elementOrder(g, i)) };
  }, [g]);
  const [picked, setPicked] = useState<{ key: string; sub: number; gens: number[] } | null>(null);
  const key = g ? `${g.name}` : "";
  // Choices reset when the group changes.
  const sub = picked?.key === key ? picked.sub : -1;
  const gens = g ? (picked?.key === key ? picked.gens : defaultGens(g)) : [];
  const pick = (patch: Partial<{ sub: number; gens: number[] }>) => setPicked({ key, sub, gens, ...patch });

  const changeKind = (k: GroupKind) => {
    const m = GROUP_KINDS.find((x) => x.kind === k)!;
    setKind(k);
    setP1(String(m.param?.def ?? ""));
    setP2(String(m.param2?.def ?? ""));
  };

  const fieldCls =
    "h-10 w-20 rounded-lg border border-beige-500 bg-white px-3 font-mono text-sm text-grey-900 outline-none focus-visible:border-grey-900 focus-visible:ring-[3px] focus-visible:ring-green/25";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-bold text-grey-500">
          Group
          <select
            value={kind}
            onChange={(e) => changeKind(e.target.value as GroupKind)}
            data-testid="group-kind"
            className="h-10 rounded-lg border border-beige-500 bg-white px-2 text-sm font-normal text-grey-900"
          >
            {GROUP_KINDS.map((k) => (
              <option key={k.kind} value={k.kind}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        {meta.param ? (
          <label className="flex flex-col gap-1 text-xs font-bold text-grey-500">
            {meta.param.label}
            <input inputMode="numeric" value={p1} onChange={(e) => setP1(e.target.value)} data-testid="group-n" className={fieldCls} />
          </label>
        ) : null}
        {meta.param2 ? (
          <label className="flex flex-col gap-1 text-xs font-bold text-grey-500">
            {meta.param2.label}
            <input inputMode="numeric" value={p2} onChange={(e) => setP2(e.target.value)} data-testid="group-m" className={fieldCls} />
          </label>
        ) : null}
      </div>

      {"error" in made ? <ErrorLine>{made.error}</ErrorLine> : null}
      {g && info ? (
        <>
          <div className="ink-island rounded-xl border border-white/10 bg-grey-900 p-5 text-white" data-testid="group-summary">
            <p className="text-sm text-grey-300">
              Order {orderOf(g)}
              {info.cyclic ? ", cyclic" : info.abelian ? ", abelian" : ", not abelian"} · {info.subs.length} subgroups ·{" "}
              {info.classes.length} conjugacy classes
            </p>
            <div className="mt-1 text-xl">
              <Tex latex={`${g.tex}, \\quad |${g.tex}| = ${orderOf(g)}, \\quad Z(${g.tex}) = ${setTex(g, info.center)}`} />
            </div>
          </div>

          <section className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold">Cayley table</h3>
              <Button
                variant="secondary"
                size="sm"
                className="ml-auto"
                disabled={!canInsert}
                data-testid="group-add-table"
                onClick={() => void place(async (ink) => cayleyTableFigure(g, ink))}
              >
                <Plus /> Add to canvas
              </Button>
            </div>
            <div className="max-h-[360px] overflow-auto rounded-lg border" data-scrollable>
              <table className="border-collapse font-mono text-xs" data-testid="cayley-table">
                <thead>
                  <tr>
                    <th className="sticky top-0 left-0 z-10 border bg-muted px-2 py-1">{g.op}</th>
                    {g.names.map((n, j) => (
                      <th key={j} className="sticky top-0 border bg-muted px-2 py-1 whitespace-nowrap">
                        {n}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {g.table.map((row, i) => (
                    <tr key={i}>
                      <th className="sticky left-0 border bg-muted px-2 py-1 whitespace-nowrap">{g.names[i]}</th>
                      {row.map((v, j) => (
                        <td key={j} className="paper border px-2 py-1 text-center whitespace-nowrap text-grey-900" style={{ background: CELL_COLORS[v % CELL_COLORS.length] }}>
                          {g.names[v]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-bold">Elements</h3>
            <div className="flex flex-wrap gap-1.5" data-testid="group-elements">
              {g.names.map((n, i) => (
                <span key={i} className="rounded-md border px-2 py-1 text-xs">
                  <Tex latex={`${g.texNames[i]}`} /> <span className="text-muted-foreground">order {info.orders[i]}, inverse </span>
                  <Tex latex={g.texNames[inverseOf(g, i)]} />
                </span>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Conjugacy classes:{" "}
              <Tex latex={info.classes.map((c) => setTex(g, c)).join(",\\ ")} />
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold">Subgroups</h3>
              <Button
                variant="secondary"
                size="sm"
                className="ml-auto"
                disabled={!canInsert}
                data-testid="group-add-lattice"
                onClick={() => void place((ink, measure) => latticeFigure(g, info.subs, ink, measure))}
              >
                <Plus /> Add the lattice
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!canInsert}
                data-testid="group-add-lattice-map"
                title="As a Hasse-diagram mind map you can edit in Orbit"
                onClick={() =>
                  void place(async () => {
                    const source = latticeOrbit(g, info.subs);
                    const { w, h } = mindmapSize(source);
                    return [{ type: "mindmap", x: 0, y: 0, w, h, source }];
                  })
                }
              >
                <Plus /> As a mind map
              </Button>
            </div>
            <ul className="flex flex-col" data-testid="group-subgroups">
              {info.subs.map((s, i) => (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => pick({ sub: sub === i ? -1 : i })}
                    aria-pressed={sub === i}
                    className={cn(
                      "flex w-full items-center gap-3 border-b border-grey-100 px-2 py-1.5 text-left text-sm hover:bg-muted",
                      sub === i && "bg-muted",
                    )}
                  >
                    <span className="min-w-0 flex-1 overflow-x-auto">
                      <Tex latex={subgroupTex(g, s)} />
                    </span>
                    <span className="text-xs text-muted-foreground">order {s.els.length}</span>
                    {s.normal ? <Badge>normal</Badge> : null}
                  </button>
                </li>
              ))}
            </ul>
            {sub >= 0 && info.subs[sub] ? (
              <Cosets g={g} subIndex={sub} subs={info.subs} place={place} canInsert={canInsert} />
            ) : (
              <p className="text-xs text-muted-foreground">Pick a subgroup to see its cosets.</p>
            )}
          </section>

          <section className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold">Cayley graph</h3>
              <Button
                variant="secondary"
                size="sm"
                className="ml-auto"
                disabled={!canInsert || !gens.length}
                data-testid="group-add-graph"
                onClick={() => void place(async (ink) => cayleyGraphFigure(g, gens, ink))}
              >
                <Plus /> Add to canvas
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Generators">
              {g.names.map((n, i) =>
                i === identityOf(g) ? null : (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={gens.includes(i)}
                    onClick={() => pick({ gens: gens.includes(i) ? gens.filter((x) => x !== i) : gens.length < 4 ? [...gens, i] : gens })}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 font-mono text-xs",
                      gens.includes(i) ? "border-transparent text-[#fff]" : "hover:bg-muted",
                    )}
                    style={gens.includes(i) ? { background: GEN_COLORS[gens.indexOf(i) % GEN_COLORS.length] } : undefined}
                  >
                    {n}
                  </button>
                ),
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {gens.length === 0
                ? "Pick up to four generators."
                : generated(g, gens).length === orderOf(g)
                  ? "These generate the whole group."
                  : `These only generate a subgroup of order ${generated(g, gens).length}, so the graph falls into pieces.`}
            </p>
            <GraphPreview g={g} gens={gens} />
          </section>
        </>
      ) : null}
    </div>
  );
}

function Cosets({ g, subIndex, subs, place, canInsert }: { g: Group; subIndex: number; subs: ReturnType<typeof subgroups>; place: Place; canInsert: boolean }) {
  const h = subs[subIndex];
  const H = subgroupTex(g, h);
  const left = cosets(g, h.els, "left");
  const right = cosets(g, h.els, "right");
  const name = (rep: number) => (g.op === "+" ? `${g.texNames[rep]} + H` : `${g.texNames[rep]}H`);
  const rname = (rep: number) => (g.op === "+" ? `H + ${g.texNames[rep]}` : `H${g.texNames[rep]}`);
  const lines = [
    `H = ${H} = ${setTex(g, h.els)}`,
    `[G : H] = ${orderOf(g)} / ${h.els.length} = ${left.length}`,
    ...left.map((c) => `${name(c.rep)} = ${setTex(g, c.els)}`),
    ...(h.normal ? [`H \\trianglelefteq G, \\text{ so } G/H \\text{ is a group of order } ${left.length}`] : right.map((c) => `${rname(c.rep)} = ${setTex(g, c.els)}`)),
  ];
  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3" data-testid="group-cosets">
      <p className="text-xs text-muted-foreground">
        {h.normal ? "Normal: left and right cosets agree." : "Not normal: some left and right cosets differ."}
      </p>
      <ol className="flex flex-col gap-1.5 overflow-x-auto text-sm">
        {lines.map((l, i) => (
          <li key={i} className="min-w-max">
            <Tex latex={l} />
          </li>
        ))}
      </ol>
      <Button variant="secondary" size="sm" className="self-start" disabled={!canInsert} onClick={() => void place((ink, measure) => stepsFigure(lines, ink, measure))}>
        <Plus /> Add the cosets
      </Button>
    </div>
  );
}

function GraphPreview({ g, gens }: { g: Group; gens: number[] }) {
  const r = 100;
  const at = cayleyLayout(g, r);
  const n = orderOf(g);
  return (
    <svg viewBox="-125 -125 250 250" className="mx-auto h-56 w-56" aria-label="Cayley graph preview" role="img">
      <defs>
        {GEN_COLORS.map((c, i) => (
          <marker key={i} id={`gh${i}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M0 0L10 5L0 10z" fill={c} />
          </marker>
        ))}
      </defs>
      {gens.map((s, gi) => {
        const inv = g.table[s][s] === identityOf(g);
        return g.names.map((_, x) => {
          const y = g.table[x][s];
          if (y === x || (inv && y < x)) return null;
          const a = at[x];
          const b = at[y];
          const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
          const pad = 10;
          return (
            <line
              key={`${gi}-${x}`}
              x1={a.x + ((b.x - a.x) / d) * pad}
              y1={a.y + ((b.y - a.y) / d) * pad}
              x2={b.x - ((b.x - a.x) / d) * pad}
              y2={b.y - ((b.y - a.y) / d) * pad}
              stroke={GEN_COLORS[gi % GEN_COLORS.length]}
              strokeWidth={1.6}
              markerEnd={inv ? undefined : `url(#gh${gi % GEN_COLORS.length})`}
            />
          );
        });
      })}
      {at.map((p, i) => (
        <g key={i}>
          <circle cx={p.x} cy={p.y} r={8} fill="white" stroke="currentColor" strokeWidth={1} />
          {n <= 12 ? (
            <text x={p.x} y={p.y + 3} textAnchor="middle" fontSize={7} fill="currentColor">
              {g.names[i].length > 4 ? "" : g.names[i]}
            </text>
          ) : null}
        </g>
      ))}
    </svg>
  );
}
