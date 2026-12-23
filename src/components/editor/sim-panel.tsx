"use client";

import { Check, ChevronDown, Pause, Play, Plus, RefreshCw, Trash2, X, Zap } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button, Switch } from "@/components/kit";
import { bulbGlow, solveCircuit } from "@/lib/sim/circuit";
import { directionWord, motionAt, solveForces } from "@/lib/sim/forces";
import { FIELDS, MOVES, noteEdit } from "@/lib/sim/merge";
import {
  OPTICS_DEVICES,
  PART_LABELS,
  SIM_NAMES,
  si,
  type CircuitModel,
  type CircuitPart,
  type ForcesModel,
  type OpticsDevice,
  type SimModel,
} from "@/lib/sim/model";
import { isPlaying, isRereading, onSimPlay, playSim, stopSim } from "@/lib/sim/play";
import { guessRight, readSim, shown, type Reading } from "@/lib/sim/readings";
import type { SimElement } from "@/lib/canvas/schema";
import { cn } from "@/lib/utils";

/**
 * A simulation's panel, beside the board: the numbers the AI read from the
 * sketch, to change (values, switches, forces, angles), the readings with
 * their working step by step, predict mode (guess first, then check), the
 * motion played over the sketch, and whether it re-reads the sketch as
 * it's drawn on. The board's picture follows each change.
 */
export function SimPanel({
  element,
  readOnly,
  onChange,
  onFlags,
  onReread,
  onClose,
}: {
  element: SimElement;
  readOnly: boolean;
  onChange: (model: SimModel) => void;
  /** Predict mode, and reading the sketch again as it changes. */
  onFlags: (flags: { predict?: boolean; auto?: boolean }) => void;
  /** Read the sketch again now. */
  onReread?: () => void;
  onClose: () => void;
}) {
  const model = element.model;
  const predict = !!element.predict;
  const readings = readSim(model);
  const playing = useSyncExternalStore(
    onSimPlay,
    () => isPlaying(element.id),
    () => false,
  );
  const rereading = useSyncExternalStore(
    onSimPlay,
    () => isRereading(element.id),
    () => false,
  );
  // Stop the motion when the panel goes.
  useEffect(() => () => stopSim(element.id), [element.id]);
  const edit = (next: SimModel, key: string) => onChange(noteEdit(next, key));

  return (
    <aside
      aria-label="Simulation"
      data-testid="sim-panel"
      className="absolute top-20 right-3 z-30 flex max-h-[calc(100%-6rem)] w-[min(380px,calc(100%-1.5rem))] flex-col rounded-xl border bg-card shadow-float"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <header className="flex items-center gap-2 border-b px-3 py-2">
        <Zap className="size-4 text-green" aria-hidden />
        <h2 className="flex-1 text-sm font-semibold">{SIM_NAMES[model.kind]} simulation</h2>
        {onReread && !readOnly ? (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Read the sketch again"
            title="Read the sketch again"
            onClick={onReread}
            disabled={rereading}
            data-testid="sim-reread"
          >
            <RefreshCw className={cn(rereading && "animate-spin")} />
          </Button>
        ) : null}
        <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={onClose}>
          <X />
        </Button>
      </header>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-3 py-2 text-sm">
        <label className="flex items-center gap-2">
          <Switch checked={predict} onCheckedChange={(on) => onFlags({ predict: on })} disabled={readOnly} data-testid="sim-predict" />
          Predict first
        </label>
        {!readOnly ? (
          <label className="flex items-center gap-2" title="When you draw on or rub out the sketch, it's read again">
            <Switch checked={element.auto !== false} onCheckedChange={(on) => onFlags({ auto: on })} data-testid="sim-auto" />
            Update as I draw
          </label>
        ) : null}
        {MOVES.has(model.kind) ? (
          <Button
            size="sm"
            variant="secondary"
            className="ml-auto"
            onClick={() => (playing ? stopSim(element.id) : playSim(element.id))}
            data-testid="sim-play-board"
          >
            {playing ? <Pause /> : <Play />} {playing ? "Stop" : "Play it"}
          </Button>
        ) : null}
      </div>
      <p className="border-b px-3 py-2 text-sm font-medium" data-testid="sim-headline">
        {rereading ? "Reading your changes…" : predict ? "Guess the readings below, then check." : readings.headline}
      </p>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-2">
        {!readings.ok && readings.message ? (
          <p role="alert" className="rounded-md bg-red/10 px-2.5 py-2 text-sm text-red">
            {readings.message}
          </p>
        ) : null}
        {model.kind === "circuit" ? (
          <CircuitControls model={model} readOnly={readOnly} onEdit={edit} hide={predict} />
        ) : model.kind === "forces" ? (
          <ForcesControls model={model} readOnly={readOnly} onEdit={edit} hide={predict} />
        ) : (
          <FieldControls model={model} readOnly={readOnly} onEdit={edit} />
        )}
        {predict ? (
          <PredictReadings
            key={JSON.stringify(model)}
            readings={readings.readings}
            onReveal={() => onFlags({ predict: false })}
            readOnly={readOnly}
          />
        ) : (
          <ReadingList readings={readings.readings} />
        )}
      </div>
      <p className="border-t px-3 py-2 text-xs leading-snug text-grey-500">
        Read from your drawing by the AI. If it got something wrong, change it here; the board updates as you go.
      </p>
    </aside>
  );
}

// ------------------------------------------------------------ readings

/** One reading, with its working folded away under it. */
function ReadingRow({ r, open, onToggle, children }: { r: Reading; open: boolean; onToggle: () => void; children?: React.ReactNode }) {
  return (
    <li className="py-1.5" data-reading={r.id}>
      <div className="flex items-center gap-2">
        <span className="flex-1 text-sm">{r.label}</span>
        {children ?? (
          <span className="text-sm font-semibold tabular-nums" data-testid={`sim-value-of-${r.id}`}>
            {shown(r)}
          </span>
        )}
        {r.working.length ? (
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-label={`${open ? "Hide" : "Show"} the working for ${r.label.toLowerCase()}`}
            className="grid size-6 place-items-center rounded-md text-grey-500 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-green"
          >
            <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
          </button>
        ) : null}
      </div>
      {open ? (
        <ol
          className="mt-1 space-y-0.5 rounded-md bg-muted px-2.5 py-1.5 font-mono text-xs leading-relaxed text-grey-700"
          data-testid={`sim-working-${r.id}`}
        >
          {r.working.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ol>
      ) : null}
    </li>
  );
}

function ReadingList({ readings }: { readings: Reading[] }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const all = readings.length > 0 && readings.every((r) => !r.working.length || open.has(r.id));
  if (!readings.length) return null;
  return (
    <section aria-label="Readings">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold text-grey-600">Readings</h3>
        <button
          type="button"
          className="rounded-md px-1.5 py-0.5 text-xs font-medium text-green outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-green"
          onClick={() => setOpen(all ? new Set() : new Set(readings.map((r) => r.id)))}
          data-testid="sim-show-working"
        >
          {all ? "Hide the working" : "Show all the working"}
        </button>
      </div>
      <ul className="divide-y" data-testid="sim-readings">
        {readings.map((r) => (
          <ReadingRow
            key={r.id}
            r={r}
            open={open.has(r.id)}
            onToggle={() =>
              setOpen((o) => {
                const next = new Set(o);
                if (next.has(r.id)) next.delete(r.id);
                else next.add(r.id);
                return next;
              })
            }
          />
        ))}
      </ul>
    </section>
  );
}

/** Predict mode: a box for each reading worth guessing; Check marks each guess and shows the working. */
function PredictReadings({ readings, onReveal, readOnly }: { readings: Reading[]; onReveal: () => void; readOnly: boolean }) {
  const asked = readings.filter((r) => r.predict && Number.isFinite(r.value));
  const [guesses, setGuesses] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);
  if (!asked.length) return <p className="text-sm text-grey-600">Nothing to predict here yet.</p>;
  const right = asked.filter((r) => guessRight(Number(guesses[r.id]), r)).length;
  return (
    <section aria-label="Your predictions" className="space-y-2">
      <h3 className="text-xs font-semibold text-grey-600">What do you think it will be?</h3>
      <ul className="divide-y" data-testid="sim-predictions">
        {asked.map((r) => {
          const g = guesses[r.id] ?? "";
          const ok = guessRight(Number(g), r);
          return (
            <ReadingRow key={r.id} r={{ ...r, working: checked ? r.working : [] }} open={checked} onToggle={() => {}}>
              <span className="flex items-center gap-1">
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  value={g}
                  disabled={checked}
                  aria-label={`Your guess: ${r.label}`}
                  data-testid={`sim-guess-${r.id}`}
                  onChange={(e) => setGuesses((o) => ({ ...o, [r.id]: e.target.value }))}
                  className="h-8 w-20 rounded-md border bg-background px-2 text-right text-sm tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-green disabled:opacity-80"
                />
                <span className="w-9 text-xs text-grey-500">{r.unit}</span>
                {checked ? (
                  ok ? (
                    <Check className="size-4 text-green" aria-label="Right" />
                  ) : (
                    <span className="text-xs font-semibold text-red tabular-nums" data-testid={`sim-answer-${r.id}`}>
                      {shown(r)}
                    </span>
                  )
                ) : null}
              </span>
            </ReadingRow>
          );
        })}
      </ul>
      {checked ? (
        <div className="space-y-2">
          <p className="text-sm font-medium" data-testid="sim-score" aria-live="polite">
            {right === asked.length ? "All right! " : ""}
            {right} of {asked.length} right (within 5%).
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setChecked(false);
                setGuesses({});
              }}
            >
              Try again
            </Button>
            {!readOnly ? (
              <Button size="sm" onClick={onReveal} data-testid="sim-reveal">
                Show the answers on the board
              </Button>
            ) : null}
          </div>
        </div>
      ) : (
        <Button
          size="sm"
          onClick={() => setChecked(true)}
          disabled={!asked.some((r) => (guesses[r.id] ?? "").trim() !== "")}
          data-testid="sim-check"
        >
          Check my guesses
        </Button>
      )}
    </section>
  );
}

// ------------------------------------------------------------ controls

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
      <span className="w-9 text-grey-500">{unit}</span>
    </label>
  );
}

type EditFn = (next: SimModel, key: string) => void;

/** The kinds without their own controls: a number box for each of their values. */
function FieldControls({ model, readOnly, onEdit }: { model: SimModel; readOnly: boolean; onEdit: EditFn }) {
  const fields = FIELDS[model.kind] ?? [];
  const values = model as unknown as Record<string, number>;
  return (
    <section aria-label="Values" className="space-y-1.5" data-testid="sim-fields">
      {model.kind === "optics" ? (
        <label className="flex items-center justify-between gap-2 text-sm">
          <span>Lens or mirror</span>
          <select
            value={model.device}
            disabled={readOnly}
            onChange={(e) => onEdit({ ...model, device: e.target.value as OpticsDevice }, "device")}
            className="h-8 rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-green"
            data-testid="sim-device"
          >
            {OPTICS_DEVICES.map((d) => (
              <option key={d} value={d}>
                {d[0].toUpperCase() + d.slice(1)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {fields.map((f) => (
        <div key={f.key} className="flex items-center justify-between gap-2">
          <span className="text-sm">{f.label}</span>
          <NumberBox
            value={values[f.key]}
            unit={f.unit}
            label={f.label}
            min={f.min}
            max={f.max}
            disabled={readOnly}
            onValue={(v) => onEdit({ ...model, [f.key]: v } as SimModel, f.key)}
            testId={`sim-field-${f.key}`}
          />
        </div>
      ))}
    </section>
  );
}

function CircuitControls({ model, readOnly, onEdit, hide }: { model: CircuitModel; readOnly: boolean; onEdit: EditFn; hide: boolean }) {
  const result = solveCircuit(model);
  const glow = result.ok ? bulbGlow(model, result) : new Map<string, number>();
  const set = (id: string, patch: Partial<CircuitPart>, field: string) =>
    onEdit({ ...model, parts: model.parts.map((p) => (p.id === id ? { ...p, ...patch } : p)) }, `${id}.${field}`);
  const shownParts = model.parts.filter((p) => p.kind !== "wire");
  return (
    <ul className="divide-y" data-testid="sim-parts">
      {shownParts.map((p) => {
        const r = result.ok ? result.parts.get(p.id) : undefined;
        const name = p.label ? `${PART_LABELS[p.kind]} ${p.label}` : PART_LABELS[p.kind];
        return (
          <li key={p.id} className="py-2" data-part={p.id}>
            <div className="flex items-center gap-2">
              <span className="flex-1 text-sm font-medium">
                {name}
                {!hide && p.kind === "bulb" && (glow.get(p.id) ?? 0) > 0.01 ? (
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
                  onValue={(v) => set(p.id, { value: v }, "value")}
                  testId={`sim-value-${p.id}`}
                />
              ) : p.kind === "resistor" || p.kind === "bulb" ? (
                <NumberBox
                  value={p.value}
                  unit="Ω"
                  label={`${name} resistance`}
                  min={0.001}
                  disabled={readOnly}
                  onValue={(v) => set(p.id, { value: v }, "value")}
                  testId={`sim-value-${p.id}`}
                />
              ) : p.kind === "switch" ? (
                <Button
                  size="sm"
                  variant={p.closed ? "primary" : "secondary"}
                  disabled={readOnly}
                  onClick={() => set(p.id, { closed: !p.closed }, "closed")}
                  aria-pressed={p.closed}
                  data-testid={`sim-switch-${p.id}`}
                >
                  {p.closed ? "Closed" : "Open"}
                </Button>
              ) : null}
            </div>
            {r && !hide ? (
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
  );
}

const DIRECTIONS: { label: string; angle: number }[] = [
  { label: "→", angle: 0 },
  { label: "↑", angle: 90 },
  { label: "←", angle: 180 },
  { label: "↓", angle: 270 },
];

function ForcesControls({ model, readOnly, onEdit, hide }: { model: ForcesModel; readOnly: boolean; onEdit: EditFn; hide: boolean }) {
  const setForce = (id: string, patch: Partial<ForcesModel["forces"][number]>, field: string) =>
    onEdit({ ...model, forces: model.forces.map((f) => (f.id === id ? { ...f, ...patch } : f)) }, `${id}.${field}`);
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
          onValue={(mass) => onEdit({ ...model, body: { ...model.body, mass } }, "body.mass")}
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
                onChange={(e) => setForce(f.id, { label: e.target.value }, "label")}
                className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-green"
              />
              <NumberBox
                value={f.size}
                unit="N"
                label="Size"
                disabled={readOnly}
                onValue={(size) => setForce(f.id, { size }, "size")}
                testId={`sim-force-${f.id}`}
              />
              {!readOnly && model.forces.length > 1 ? (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Remove this force"
                  onClick={() => onEdit({ ...model, forces: model.forces.filter((x) => x.id !== f.id) }, `${f.id}.size`)}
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
                  onClick={() => setForce(f.id, { angle: d.angle }, "angle")}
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
                  onValue={(angle) => setForce(f.id, { angle }, "angle")}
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
          onClick={() =>
            onEdit({ ...model, forces: [...model.forces, { id: nextId(), label: "", size: 10, angle: 0 }] }, `${nextId()}.size`)
          }
        >
          <Plus /> Add a force
        </Button>
      ) : null}
      {!hide ? <MotionPreview model={model} /> : null}
    </div>
  );
}

/** The object starting from rest and moving as the resultant pushes it, for a few seconds. */
function MotionPreview({ model }: { model: ForcesModel }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const r = solveForces(model);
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
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const end = motionAt(r, model.body.mass, SECONDS);
    const reach = Math.max(1e-6, Math.abs(end.x), Math.abs(end.y));
    const k = (Math.min(W, H) / 2 - 22) / reach;
    const origin = { x: W / 2 - (end.x * k) / 2, y: H / 2 + (end.y * k) / 2 };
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
        <span className="text-xs text-grey-500">
          {r.balanced ? "Balanced: it stays still (or keeps moving steadily)." : `From rest, for ${SECONDS} s`}
        </span>
      </div>
    </div>
  );
}
