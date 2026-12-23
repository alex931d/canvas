"use client";

import { Pause, Play, Plus, Trash2, X, Zap } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/kit";
import { bulbGlow } from "@/lib/sim/circuit";
import { simHeadline, solveSim } from "@/lib/sim/draw";
import { directionWord, motionAt } from "@/lib/sim/forces";
import { PART_LABELS, si, type CircuitModel, type CircuitPart, type ForcesModel, type SimModel } from "@/lib/sim/model";
import type { SimElement } from "@/lib/canvas/schema";
import { cn } from "@/lib/utils";

/**
 * A simulation's panel, beside the board: the parts or forces the AI read
 * from the sketch, to change (values, switches, forces), with the results
 * worked out as you type. The board's picture follows each change.
 */
export function SimPanel({
  element,
  readOnly,
  onChange,
  onClose,
}: {
  element: SimElement;
  readOnly: boolean;
  onChange: (model: SimModel) => void;
  onClose: () => void;
}) {
  const model = element.model;
  return (
    <aside
      aria-label="Simulation"
      data-testid="sim-panel"
      className="absolute top-20 right-3 z-30 flex max-h-[calc(100%-6rem)] w-[min(360px,calc(100%-1.5rem))] flex-col rounded-xl border bg-card shadow-float"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <header className="flex items-center gap-2 border-b px-3 py-2">
        <Zap className="size-4 text-green" aria-hidden />
        <h2 className="flex-1 text-sm font-semibold">{model.kind === "circuit" ? "Circuit simulation" : "Forces simulation"}</h2>
        <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={onClose}>
          <X />
        </Button>
      </header>
      <p className="border-b px-3 py-2 text-sm font-medium" data-testid="sim-headline">
        {simHeadline(model)}
      </p>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        {model.kind === "circuit" ? (
          <CircuitControls model={model} readOnly={readOnly} onChange={onChange} />
        ) : (
          <ForcesControls model={model} readOnly={readOnly} onChange={onChange} />
        )}
      </div>
      <p className="border-t px-3 py-2 text-xs leading-snug text-grey-500">
        Read from your drawing by the AI. If it got a part wrong, change it here; the board updates as you go.
      </p>
    </aside>
  );
}

/** A number box that keeps what's typed while it's half-written, and reports good numbers. */
function NumberBox({
  value,
  onValue,
  unit,
  label,
  min = 0,
  max = 1e6,
  disabled,
  testId,
}: {
  value: number;
  onValue: (v: number) => void;
  unit: string;
  label: string;
  min?: number;
  max?: number;
  disabled?: boolean;
  testId?: string;
}) {
  const [text, setText] = useState(String(value));
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    if (Number(text) !== value) setText(String(value));
  }
  return (
    <label className="flex items-center gap-1 text-sm">
      <span className="sr-only">{label}</span>
      <input
        type="number"
        inputMode="decimal"
        value={text}
        min={min}
        max={max}
        step="any"
        disabled={disabled}
        data-testid={testId}
        onChange={(e) => {
          setText(e.target.value);
          const v = Number(e.target.value);
          if (e.target.value.trim() !== "" && Number.isFinite(v) && v >= min && v <= max) onValue(v);
        }}
        className="h-8 w-20 rounded-md border bg-background px-2 text-right tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-green disabled:opacity-60"
      />
      <span className="w-6 text-grey-500">{unit}</span>
    </label>
  );
}

function CircuitControls({ model, readOnly, onChange }: { model: CircuitModel; readOnly: boolean; onChange: (m: SimModel) => void }) {
  const solved = solveSim(model);
  const result = solved.kind === "circuit" ? solved.result : null;
  const glow = result ? bulbGlow(model, result) : new Map<string, number>();
  const set = (id: string, patch: Partial<CircuitPart>) =>
    onChange({ ...model, parts: model.parts.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  const shown = model.parts.filter((p) => p.kind !== "wire");
  return (
    <div className="space-y-2">
      {result && !result.ok ? (
        <p role="alert" className="rounded-md bg-red/10 px-2.5 py-2 text-sm text-red">
          {result.message}
        </p>
      ) : null}
      <ul className="divide-y" data-testid="sim-parts">
        {shown.map((p) => {
          const r = result?.ok ? result.parts.get(p.id) : undefined;
          const name = p.label ? `${PART_LABELS[p.kind]} ${p.label}` : PART_LABELS[p.kind];
          return (
            <li key={p.id} className="py-2" data-part={p.id}>
              <div className="flex items-center gap-2">
                <span className="flex-1 text-sm font-medium">
                  {name}
                  {p.kind === "bulb" && (glow.get(p.id) ?? 0) > 0.01 ? (
                    <span
                      className="ml-1.5 inline-block size-2.5 rounded-full bg-gold align-middle"
                      style={{ opacity: 0.35 + 0.65 * (glow.get(p.id) ?? 0) }}
                      aria-label="lit"
                    />
                  ) : null}
                </span>
                {p.kind === "battery" ? (
                  <NumberBox
                    value={p.value}
                    unit="V"
                    label={`${name} voltage`}
                    disabled={readOnly}
                    onValue={(v) => set(p.id, { value: v })}
                    testId={`sim-value-${p.id}`}
                  />
                ) : p.kind === "resistor" || p.kind === "bulb" ? (
                  <NumberBox
                    value={p.value}
                    unit="Ω"
                    label={`${name} resistance`}
                    min={0.001}
                    disabled={readOnly}
                    onValue={(v) => set(p.id, { value: v })}
                    testId={`sim-value-${p.id}`}
                  />
                ) : p.kind === "switch" ? (
                  <Button
                    size="sm"
                    variant={p.closed ? "primary" : "secondary"}
                    disabled={readOnly}
                    onClick={() => set(p.id, { closed: !p.closed })}
                    aria-pressed={p.closed}
                    data-testid={`sim-switch-${p.id}`}
                  >
                    {p.closed ? "Closed" : "Open"}
                  </Button>
                ) : null}
              </div>
              {r ? (
                <p className="mt-0.5 text-xs text-grey-600 tabular-nums" data-testid={`sim-reading-${p.id}`}>
                  {p.kind === "voltmeter"
                    ? `reads ${si(Math.abs(r.voltage), "V")}`
                    : p.kind === "ammeter"
                      ? `reads ${si(Math.abs(r.current), "A")}`
                      : p.kind === "switch"
                        ? p.closed
                          ? `${si(Math.abs(r.current), "A")} through it`
                          : `${si(Math.abs(r.voltage), "V")} across the gap`
                        : `${si(Math.abs(r.current), "A")} · ${si(Math.abs(r.voltage), "V")} · ${si(r.power, "W")}`}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const DIRECTIONS: { label: string; angle: number }[] = [
  { label: "→", angle: 0 },
  { label: "↑", angle: 90 },
  { label: "←", angle: 180 },
  { label: "↓", angle: 270 },
];

function ForcesControls({ model, readOnly, onChange }: { model: ForcesModel; readOnly: boolean; onChange: (m: SimModel) => void }) {
  const solved = solveSim(model);
  const r = solved.kind === "forces" ? solved.result : null;
  const setForce = (id: string, patch: Partial<ForcesModel["forces"][number]>) =>
    onChange({ ...model, forces: model.forces.map((f) => (f.id === id ? { ...f, ...patch } : f)) });
  const nextId = () => {
    let n = model.forces.length + 1;
    while (model.forces.some((f) => f.id === `F${n}`)) n++;
    return `F${n}`;
  };
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">Mass of the {model.body.label || "object"}</span>
        <NumberBox
          value={model.body.mass}
          unit="kg"
          label="Mass"
          min={0.001}
          disabled={readOnly}
          onValue={(mass) => onChange({ ...model, body: { ...model.body, mass } })}
          testId="sim-mass"
        />
      </div>
      <ul className="divide-y" data-testid="sim-forces">
        {model.forces.map((f) => (
          <li key={f.id} className="space-y-1.5 py-2" data-force={f.id}>
            <div className="flex items-center gap-2">
              <input
                value={f.label}
                placeholder="Force"
                aria-label="Name of the force"
                disabled={readOnly}
                maxLength={24}
                onChange={(e) => setForce(f.id, { label: e.target.value })}
                className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-green"
              />
              <NumberBox
                value={f.size}
                unit="N"
                label="Size"
                disabled={readOnly}
                onValue={(size) => setForce(f.id, { size })}
                testId={`sim-force-${f.id}`}
              />
              {!readOnly && model.forces.length > 1 ? (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Remove this force"
                  onClick={() => onChange({ ...model, forces: model.forces.filter((x) => x.id !== f.id) })}
                >
                  <Trash2 />
                </Button>
              ) : null}
            </div>
            <div className="flex items-center gap-1">
              {DIRECTIONS.map((d) => (
                <button
                  key={d.angle}
                  type="button"
                  disabled={readOnly}
                  aria-label={`Point it ${directionWord(d.angle)}`}
                  aria-pressed={((f.angle % 360) + 360) % 360 === d.angle}
                  onClick={() => setForce(f.id, { angle: d.angle })}
                  className="grid size-7 place-items-center rounded-md border text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-green aria-pressed:border-green aria-pressed:bg-green/10"
                >
                  {d.label}
                </button>
              ))}
              <span className="ml-auto">
                <NumberBox
                  value={f.angle}
                  unit="°"
                  label="Direction in degrees"
                  min={-360}
                  max={360}
                  disabled={readOnly}
                  onValue={(angle) => setForce(f.id, { angle })}
                />
              </span>
            </div>
          </li>
        ))}
      </ul>
      {!readOnly && model.forces.length < 12 ? (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => onChange({ ...model, forces: [...model.forces, { id: nextId(), label: "", size: 10, angle: 0 }] })}
        >
          <Plus /> Add a force
        </Button>
      ) : null}
      {r ? (
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 rounded-md bg-muted px-3 py-2 text-sm tabular-nums" data-testid="sim-results">
          <dt className="text-grey-600">Across (x)</dt>
          <dd>{si(r.fx, "N")}</dd>
          <dt className="text-grey-600">Up (y)</dt>
          <dd>{si(r.fy, "N")}</dd>
          <dt className="text-grey-600">Resultant</dt>
          <dd>{r.balanced ? "none: balanced" : `${si(r.size, "N")} ${directionWord(r.angle)}`}</dd>
          <dt className="text-grey-600">Acceleration</dt>
          <dd>{si(r.accel, "m/s²")}</dd>
        </dl>
      ) : null}
      {r ? <MotionPreview model={model} /> : null}
    </div>
  );
}

/** The object starting from rest and moving as the resultant pushes it, for a few seconds. */
function MotionPreview({ model }: { model: ForcesModel }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const solved = solveSim(model);
  const r = solved.kind === "forces" ? solved.result : null;
  const SECONDS = 3;

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const start = performance.now() - t * 1000;
    const tick = (now: number) => {
      const next = Math.min(SECONDS, (now - start) / 1000);
      setT(next);
      if (next < SECONDS) raf = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !r) return;
    const dpr = window.devicePixelRatio || 1;
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // Scale so the whole three seconds of motion fits.
    const end = motionAt(r, model.body.mass, SECONDS);
    const reach = Math.max(1e-6, Math.abs(end.x), Math.abs(end.y));
    const k = (Math.min(W, H) / 2 - 22) / reach;
    const origin = { x: W / 2 - (end.x * k) / 2, y: H / 2 + (end.y * k) / 2 };
    // the path
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "#b9b4ad";
    ctx.beginPath();
    ctx.moveTo(origin.x, origin.y);
    ctx.lineTo(origin.x + end.x * k, origin.y - end.y * k);
    ctx.stroke();
    ctx.setLineDash([]);
    const now = motionAt(r, model.body.mass, t);
    const at = { x: origin.x + now.x * k, y: origin.y - now.y * k };
    ctx.fillStyle = "#277c78";
    ctx.beginPath();
    ctx.roundRect(at.x - 12, at.y - 12, 24, 24, 4);
    ctx.fill();
    ctx.fillStyle = "#201f24";
    ctx.font = "12px ui-sans-serif, system-ui, sans-serif";
    ctx.fillText(`t = ${t.toFixed(1)} s`, 8, 16);
    ctx.fillText(`v = ${si(now.speed, "m/s")}`, 8, 32);
    ctx.fillText(`moved ${si(Math.hypot(now.x, now.y), "m")}`, 8, 48);
  }, [r, t, model.body.mass]);

  if (!r) return null;
  return (
    <div className="rounded-md border">
      <canvas
        ref={canvasRef}
        className="block h-40 w-full"
        aria-label="The object moving under the resultant force, from rest"
        role="img"
      />
      <div className="flex items-center gap-2 border-t px-2 py-1.5">
        <Button
          size="sm"
          variant="secondary"
          disabled={r.balanced}
          onClick={() => {
            if (!playing && t >= SECONDS) setT(0);
            setPlaying(!playing);
          }}
          data-testid="sim-play"
        >
          {playing ? <Pause /> : <Play />} {playing ? "Pause" : t > 0 && t < SECONDS ? "Carry on" : "Play the motion"}
        </Button>
        <span className={cn("text-xs text-grey-500", r.balanced && "text-grey-600")}>
          {r.balanced ? "Balanced: it stays still (or keeps moving steadily)." : `From rest, for ${SECONDS} s`}
        </span>
      </div>
    </div>
  );
}
