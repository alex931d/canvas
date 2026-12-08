"use client";

import { Plus, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/kit";
import { stepsFigure } from "@/lib/math/figures";
import { fmt, forceFigure, forceLines, sumForces, type Body, type Force } from "@/lib/math/forces";
import { Tex } from "../tex";
import { Examples, type Place } from "./shared";

/**
 * Free-body diagrams: forces with a size, a direction and where they act,
 * on a point, a box or a beam. Shows the components, the net force, the
 * acceleration for a mass and the moment about the centre, and puts the
 * diagram and the working on the canvas.
 */

type Row = { name: string; mag: string; angle: string; x: string; y: string };
type Setup = { body: Body; length: string; mass: string; rows: Row[] };

const row = (name: string, mag: number | string, angle: number | string, x: number | string = 0, y: number | string = 0): Row => ({
  name,
  mag: String(mag),
  angle: String(angle),
  x: String(x),
  y: String(y),
});

const EXAMPLES: { label: string; value: Setup }[] = [
  {
    label: "Block on a 30° slope",
    value: {
      body: "box",
      length: "4",
      mass: "5",
      rows: [row("W", 49, 270), row("N", fmt(49 * Math.cos(Math.PI / 6), 12), 120), row("f", 24.5, 30)],
    },
  },
  { label: "Pulled at an angle", value: { body: "box", length: "4", mass: "10", rows: [row("T", 50, 37), row("W", 98, 270), row("N", 68, 90), row("f", 20, 180)] } },
  { label: "Hanging sign, two ropes", value: { body: "point", length: "4", mass: "", rows: [row("T1", 100, 150), row("T2", 100, 30), row("W", 100, 270)] } },
  {
    label: "Beam on two supports",
    value: { body: "beam", length: "6", mass: "", rows: [row("R1", 400, 90, -3), row("R2", 200, 90, 3), row("W", 600, 270, -1)] },
  },
];

const fieldCls =
  "h-9 w-full min-w-0 rounded-md border border-beige-500 bg-white px-2 font-mono text-sm text-grey-900 outline-none focus-visible:border-grey-900 focus-visible:ring-[3px] focus-visible:ring-green/25";

export function ForceTool({ place, canInsert }: { place: Place; canInsert: boolean }) {
  const [setup, setSetup] = useState<Setup>(EXAMPLES[0].value);
  const [components, setComponents] = useState(true);
  const { body, rows } = setup;

  const parsed = (() => {
    const forces: Force[] = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const vals = [r.mag, r.angle, r.x || "0", r.y || "0"].map((v) => Number(v.replace("−", "-")));
      if (vals.some((v) => !Number.isFinite(v))) return { error: `Force ${i + 1}${r.name ? ` (${r.name})` : ""}: use numbers for its size, angle and position.` };
      forces.push({ name: r.name.trim() || `F${i + 1}`, mag: vals[0], angle: vals[1], x: body === "point" ? 0 : vals[2], y: body === "point" ? 0 : vals[3] });
    }
    const length = Number(setup.length);
    const mass = setup.mass.trim() ? Number(setup.mass) : null;
    if (body === "beam" && !(length > 0)) return { error: "Give the beam a length." };
    if (mass !== null && !(mass > 0)) return { error: "A mass has to be more than 0." };
    return { forces, length, mass };
  })();

  const set = (patch: Partial<Setup>) => setSetup({ ...setup, ...patch });
  const setRow = (i: number, patch: Partial<Row>) => set({ rows: rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const sum = "error" in parsed ? null : sumForces(parsed.forces);
  const lines = "error" in parsed ? [] : forceLines(parsed.forces, parsed.mass);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-bold text-grey-500">
          The body
          <select
            value={body}
            onChange={(e) => set({ body: e.target.value as Body })}
            data-testid="force-body"
            className="h-10 rounded-lg border border-beige-500 bg-white px-2 text-sm font-normal text-grey-900"
          >
            <option value="point">A point</option>
            <option value="box">A box</option>
            <option value="beam">A beam</option>
          </select>
        </label>
        {body === "beam" ? (
          <label className="flex flex-col gap-1 text-xs font-bold text-grey-500">
            Length (m)
            <input value={setup.length} onChange={(e) => set({ length: e.target.value })} inputMode="decimal" className={`${fieldCls} h-10 w-24`} />
          </label>
        ) : null}
        <label className="flex flex-col gap-1 text-xs font-bold text-grey-500">
          Mass (kg, optional)
          <input value={setup.mass} onChange={(e) => set({ mass: e.target.value })} inputMode="decimal" data-testid="force-mass" className={`${fieldCls} h-10 w-28`} />
        </label>
      </div>

      <div className="flex flex-col gap-2" data-testid="force-rows">
        <div className={`grid gap-2 text-xs text-muted-foreground ${body === "point" ? "grid-cols-[1fr_1fr_1fr_auto]" : "grid-cols-[1fr_1fr_1fr_1fr_1fr_auto]"}`}>
          <span>Name</span>
          <span>Size (N)</span>
          <span>Angle (°)</span>
          {body !== "point" ? (
            <>
              <span>At x (m)</span>
              <span>At y (m)</span>
            </>
          ) : null}
          <span className="w-8" />
        </div>
        {rows.map((r, i) => (
          <div key={i} className={`grid items-center gap-2 ${body === "point" ? "grid-cols-[1fr_1fr_1fr_auto]" : "grid-cols-[1fr_1fr_1fr_1fr_1fr_auto]"}`}>
            <input aria-label={`Force ${i + 1} name`} value={r.name} onChange={(e) => setRow(i, { name: e.target.value })} maxLength={12} className={fieldCls} />
            <input aria-label={`Force ${i + 1} size`} value={r.mag} onChange={(e) => setRow(i, { mag: e.target.value })} inputMode="decimal" className={fieldCls} />
            <input aria-label={`Force ${i + 1} angle`} value={r.angle} onChange={(e) => setRow(i, { angle: e.target.value })} inputMode="decimal" className={fieldCls} />
            {body !== "point" ? (
              <>
                <input aria-label={`Force ${i + 1} x`} value={r.x} onChange={(e) => setRow(i, { x: e.target.value })} inputMode="decimal" className={fieldCls} />
                <input aria-label={`Force ${i + 1} y`} value={r.y} onChange={(e) => setRow(i, { y: e.target.value })} inputMode="decimal" className={fieldCls} />
              </>
            ) : null}
            <Button size="icon-sm" variant="ghost" aria-label={`Remove force ${i + 1}`} disabled={rows.length < 2} onClick={() => set({ rows: rows.filter((_, j) => j !== i) })}>
              <X />
            </Button>
          </div>
        ))}
        {rows.length < 8 ? (
          <Button variant="ghost" size="sm" className="self-start" onClick={() => set({ rows: [...rows, row(`F${rows.length + 1}`, 10, 0)] })}>
            <Plus /> Add a force
          </Button>
        ) : null}
        <p className="text-xs text-muted-foreground">Angles go anticlockwise from the +x direction: 90° is up, 270° is down. Positions are from the centre.</p>
      </div>
      <Examples label="Examples" items={EXAMPLES} onPick={setSetup} />

      {"error" in parsed ? (
        <p className="text-sm text-red">{parsed.error}</p>
      ) : sum ? (
        <>
          <div className="ink-island rounded-xl border border-white/10 bg-grey-900 p-5 text-white" data-testid="force-summary">
            <p className="text-sm text-grey-300">{sum.balanced ? "In equilibrium" : "Not in equilibrium"}</p>
            <p className="mt-1 text-xl">
              Net force {fmt(sum.net)} N{sum.dir !== null ? ` at ${fmt(sum.dir)}°` : ""}
              {parsed.mass ? `, a = ${fmt(sum.net / parsed.mass)} m/s²` : ""}
              {parsed.forces.some((f) => f.x || f.y) ? `, moment ${fmt(sum.moment)} N·m` : ""}
            </p>
          </div>
          <ol className="flex flex-col gap-2 overflow-x-auto text-sm" data-testid="force-steps">
            {lines.map((l, i) => (
              <li key={i} className="min-w-max">
                <Tex latex={`\\displaystyle ${l}`} />
              </li>
            ))}
          </ol>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={components} onChange={(e) => setComponents(e.target.checked)} className="size-4 accent-primary" />
            Show each force&apos;s x and y components
          </label>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={!canInsert}
              data-testid="force-add"
              onClick={() => void place(async (ink) => forceFigure(parsed.forces, body, parsed.length, ink, components))}
            >
              <Plus /> Add the diagram
            </Button>
            <Button variant="secondary" disabled={!canInsert} onClick={() => void place((ink, measure) => stepsFigure(lines, ink, measure))}>
              <Plus /> Add the working
            </Button>
          </div>
        </>
      ) : null}
    </div>
  );
}
