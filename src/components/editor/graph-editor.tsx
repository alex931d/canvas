"use client";

import { Plus, X } from "lucide-react";
import { useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type Ref } from "react";
import { Button, Switch } from "@/components/kit";
import { fitYRange, fnError, kindOf } from "@/lib/canvas/graph-render";
import { DEFAULT_VIEW } from "@/lib/canvas/surface-render";
import type { GraphElement, GraphFunction, GraphKind, GraphParam } from "@/lib/canvas/schema";
import { GRAPH_COLORS } from "./tools";

/**
 * Popover for a graph: up to six lines of any kind (y = f(x), parametric,
 * polar, an equation or contours in x and y, a slope field, a vector field),
 * calculus extras for y = f(x) (tangent, f′, area or Riemann sum), slider
 * constants, the visible ranges and the grid. Every edit previews on the
 * canvas right away (`onPreview`); "Done" saves it as one change, Escape puts
 * it back as it was. While a slope field is open, a click on the graph adds a
 * solution through that point (the board calls `addSeed`).
 */

export type GraphEditorHandle = {
  addSeed: (p: { x: number; y: number }) => boolean;
  /** Turn a 3D view by a drag of (dx, dy) screen pixels. */
  turn: (dx: number, dy: number) => void;
};

const KINDS: { kind: GraphKind; label: string; prefix: string; placeholder: string; prefix2?: string; placeholder2?: string }[] = [
  { kind: "y", label: "y = f(x)", prefix: "y =", placeholder: "sin(x)" },
  { kind: "param", label: "Parametric", prefix: "x(t) =", placeholder: "cos(t)", prefix2: "y(t) =", placeholder2: "sin(t)" },
  { kind: "polar", label: "Polar", prefix: "r =", placeholder: "1 + cos(θ)" },
  { kind: "xy", label: "Equation / contours", prefix: "", placeholder: "x^2 + y^2 = 25" },
  { kind: "slope", label: "Slope field", prefix: "dy/dx =", placeholder: "x - y" },
  { kind: "vector", label: "Vector field", prefix: "P =", placeholder: "-y", prefix2: "Q =", placeholder2: "x" },
  { kind: "surface", label: "3D surface z = f(x, y)", prefix: "z =", placeholder: "sin(x) cos(y)" },
];

const PARAM_NAMES = ["a", "b", "c", "d", "h", "k", "m", "n", "p", "q", "s", "u", "v", "w"] as const;

type FnDraft = {
  expr: string;
  expr2: string;
  kind: GraphKind;
  color: string;
  tMin: string;
  tMax: string;
  tangent: string;
  derivative: boolean;
  areaOn: boolean;
  a: string;
  b: string;
  rule: "exact" | "left" | "right" | "mid" | "trap";
  n: string;
  seeds: { x: number; y: number }[];
};

type Draft = {
  fns: FnDraft[];
  params: GraphParam[];
  xMin: string;
  xMax: string;
  yMin: string;
  yMax: string;
  grid: boolean;
  view: { yaw: number; pitch: number };
};

const fnDraft = (f: GraphFunction): FnDraft => ({
  expr: f.expr,
  expr2: f.expr2 ?? "",
  kind: kindOf(f),
  color: f.color,
  tMin: f.tMin === undefined ? "0" : String(f.tMin),
  tMax: f.tMax === undefined ? "6.2832" : String(f.tMax),
  tangent: f.tangent === null || f.tangent === undefined ? "" : String(f.tangent),
  derivative: !!f.derivative,
  areaOn: !!f.area,
  a: f.area ? String(f.area.a) : "0",
  b: f.area ? String(f.area.b) : "2",
  rule: f.area?.rule ?? "exact",
  n: f.area ? String(f.area.n) : "8",
  seeds: f.seeds ?? [],
});

const toDraft = (el: GraphElement): Draft => ({
  fns: el.fns.map(fnDraft),
  params: (el.params ?? []).map((p) => ({ ...p })),
  xMin: String(el.xMin),
  xMax: String(el.xMax),
  yMin: String(el.yMin),
  yMax: String(el.yMax),
  grid: el.grid,
  view: el.view ?? DEFAULT_VIEW,
});

function rangeError(min: string, max: string, axis: string): string | null {
  const a = Number(min);
  const b = Number(max);
  if (min.trim() === "" || max.trim() === "" || !Number.isFinite(a) || !Number.isFinite(b)) return `Enter both ${axis} limits.`;
  if (Math.abs(a) > 1e6 || Math.abs(b) > 1e6) return `Keep ${axis} between −1,000,000 and 1,000,000.`;
  if (a >= b) return `The ${axis} "to" value has to be bigger than "from".`;
  return null;
}

const num = (s: string) => (s.trim() === "" ? NaN : Number(s));
const ok = (v: number) => Number.isFinite(v) && Math.abs(v) <= 1e6;

/** One line as saved, or null while a number in it is invalid. */
function toFn(f: FnDraft): GraphFunction | null {
  const out: GraphFunction = { expr: f.expr.trim().slice(0, 200), color: f.color };
  if (f.kind !== "y") out.kind = f.kind;
  if (f.kind === "param" || f.kind === "vector") out.expr2 = f.expr2.trim().slice(0, 200);
  if (f.kind === "param" || f.kind === "polar") {
    const t0 = num(f.tMin);
    const t1 = num(f.tMax);
    if (!ok(t0) || !ok(t1) || t0 >= t1) return null;
    out.tMin = t0;
    out.tMax = t1;
  }
  if (f.kind === "y") {
    if (f.tangent.trim()) {
      const t = num(f.tangent);
      if (!ok(t)) return null;
      out.tangent = t;
    }
    if (f.derivative) out.derivative = true;
    if (f.areaOn) {
      const a = num(f.a);
      const b = num(f.b);
      const n = Math.round(num(f.n));
      if (!ok(a) || !ok(b) || (f.rule !== "exact" && !(n >= 1 && n <= 200))) return null;
      out.area = { a, b, rule: f.rule, n: f.rule === "exact" ? 8 : n };
    }
  }
  if (f.kind === "slope" && f.seeds.length) out.seeds = f.seeds.slice(-8);
  return out;
}

/** The draft as an element, or null while something is invalid. */
function apply(base: GraphElement, d: Draft): GraphElement | null {
  if (rangeError(d.xMin, d.xMax, "x") || rangeError(d.yMin, d.yMax, "y")) return null;
  const fns: GraphFunction[] = [];
  for (const f of d.fns) {
    if (!f.expr.trim()) continue;
    const g = toFn(f);
    if (!g) return null;
    fns.push(g);
  }
  if (fns.length === 0) return null;
  const next: GraphElement = {
    ...base,
    fns,
    xMin: Number(d.xMin),
    xMax: Number(d.xMax),
    yMin: Number(d.yMin),
    yMax: Number(d.yMax),
    grid: d.grid,
  };
  if (d.params.length) next.params = d.params;
  else delete next.params;
  if (fns.some((f) => f.kind === "surface")) next.view = { yaw: Math.round(d.view.yaw * 10) / 10, pitch: Math.round(d.view.pitch * 10) / 10 };
  else delete next.view;
  return next;
}

const inputCls =
  "h-8 w-full min-w-0 rounded-md border border-input bg-background px-2 font-mono text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40";

export function GraphEditor({
  ref,
  element,
  style,
  onPreview,
  onDone,
  onCancel,
}: {
  ref?: Ref<GraphEditorHandle>;
  element: GraphElement;
  style: CSSProperties;
  onPreview: (el: GraphElement) => void;
  onDone: (el: GraphElement) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(element));
  const draftRef = useRef(draft);
  const firstInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    firstInput.current?.focus();
    firstInput.current?.select();
  }, []);

  const update = (next: Draft) => {
    draftRef.current = next;
    setDraft(next);
    const el = apply(element, next);
    if (el) onPreview(el);
  };

  useImperativeHandle(ref, () => ({
    addSeed: (p) => {
      const d = draftRef.current;
      const i = d.fns.findIndex((f) => f.kind === "slope" && f.expr.trim());
      if (i < 0) return false;
      const round = (v: number) => Math.round(v * 1000) / 1000;
      const seeds = [...d.fns[i].seeds, { x: round(p.x), y: round(p.y) }].slice(-8);
      update({ ...d, fns: d.fns.map((f, j) => (j === i ? { ...f, seeds } : f)) });
      return true;
    },
    turn: (dx, dy) => {
      const d = draftRef.current;
      const yaw = ((((d.view.yaw + dx * 0.5 + 180) % 360) + 360) % 360) - 180;
      const pitch = Math.max(0, Math.min(90, d.view.pitch + dy * 0.4));
      update({ ...d, view: { yaw, pitch } });
    },
  }));

  const setFn = (i: number, patch: Partial<FnDraft>) => update({ ...draft, fns: draft.fns.map((f, j) => (j === i ? { ...f, ...patch } : f)) });

  const setParam = (i: number, patch: Partial<GraphParam>) =>
    update({ ...draft, params: draft.params.map((p, j) => (j === i ? { ...p, ...patch } : p)) });

  const xError = rangeError(draft.xMin, draft.xMax, "x");
  const yError = rangeError(draft.yMin, draft.yMax, "y");
  const result = apply(element, draft);
  const paramsEl = { params: draft.params };

  const fit = () => {
    if (!result) return;
    const r = fitYRange(result);
    if (r) update({ ...draft, yMin: String(r.yMin), yMax: String(r.yMax) });
  };

  const done = () => {
    if (result) onDone(result);
  };

  const freeName = PARAM_NAMES.find((n) => !draft.params.some((p) => p.name === n));

  return (
    <div
      role="dialog"
      aria-label="Graph"
      className="absolute z-30 flex max-h-[calc(100%-24px)] w-[min(400px,calc(100%-24px))] flex-col gap-3 overflow-y-auto rounded-xl border bg-card p-3 shadow-float"
      style={style}
      data-scrollable
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          onCancel();
        } else if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") {
          e.preventDefault();
          done();
        }
      }}
    >
      <p className="text-sm font-bold">Lines</p>
      <ul className="flex flex-col gap-3">
        {draft.fns.map((fn, i) => {
          const meta = KINDS.find((k) => k.kind === fn.kind) ?? KINDS[0];
          const partial = toFn(fn);
          const error =
            fn.expr.trim() && partial ? fnError(paramsEl, partial) : fn.expr.trim() ? "Check the numbers below." : null;
          return (
            <li key={i} className="flex flex-col gap-1.5 rounded-lg border p-2" data-testid="graph-line">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label={`Change colour of line ${i + 1}`}
                  title="Change colour"
                  className="size-5 shrink-0 rounded-full ring-2 ring-white outline-none ring-offset-1 focus-visible:ring-ring"
                  style={{ backgroundColor: fn.color, boxShadow: `0 0 0 1px ${fn.color}` }}
                  onClick={() => setFn(i, { color: GRAPH_COLORS[(GRAPH_COLORS.indexOf(fn.color) + 1) % GRAPH_COLORS.length] })}
                />
                <select
                  aria-label={`Kind of line ${i + 1}`}
                  value={fn.kind}
                  onChange={(e) => {
                    const kind = e.target.value as GraphKind;
                    const first3d = kind === "surface" && !draft.fns.some((f) => f.kind === "surface");
                    // A surface's window is x by y: start it square.
                    update({
                      ...draft,
                      ...(first3d ? { yMin: draft.xMin, yMax: draft.xMax } : {}),
                      fns: draft.fns.map((f, j) => (j === i ? { ...f, kind } : f)),
                    });
                  }}
                  className="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm"
                >
                  {KINDS.map((k) => (
                    <option key={k.kind} value={k.kind}>
                      {k.label}
                    </option>
                  ))}
                </select>
                {draft.fns.length > 1 ? (
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Remove line ${i + 1}`}
                    onClick={() => update({ ...draft, fns: draft.fns.filter((_, j) => j !== i) })}
                  >
                    <X />
                  </Button>
                ) : null}
              </div>
              <ExprInput
                inputRef={i === 0 ? firstInput : undefined}
                label={`Function ${i + 1}`}
                prefix={meta.prefix}
                placeholder={meta.placeholder}
                value={fn.expr}
                invalid={!!error}
                onChange={(expr) => setFn(i, { expr })}
              />
              {meta.prefix2 ? (
                <ExprInput
                  label={`Function ${i + 1}, second part`}
                  prefix={meta.prefix2}
                  placeholder={meta.placeholder2 ?? ""}
                  value={fn.expr2}
                  invalid={!!error}
                  onChange={(expr2) => setFn(i, { expr2 })}
                />
              ) : null}
              {error ? <p className="text-xs text-red">{error}</p> : null}

              {fn.kind === "param" || fn.kind === "polar" ? (
                <div className="grid grid-cols-[auto_1fr_auto_1fr] items-center gap-2 text-sm">
                  <span className="text-muted-foreground">{fn.kind === "polar" ? "θ" : "t"} from</span>
                  <input aria-label="t from" inputMode="decimal" value={fn.tMin} onChange={(e) => setFn(i, { tMin: e.target.value })} className={inputCls} />
                  <span className="text-muted-foreground">to</span>
                  <input aria-label="t to" inputMode="decimal" value={fn.tMax} onChange={(e) => setFn(i, { tMax: e.target.value })} className={inputCls} />
                </div>
              ) : null}

              {fn.kind === "y" ? (
                <div className="flex flex-col gap-1.5 text-sm">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <label className="flex items-center gap-2">
                      <Switch
                        checked={fn.tangent !== ""}
                        onCheckedChange={(on) => setFn(i, { tangent: on ? "1" : "" })}
                        aria-label={`Tangent line for line ${i + 1}`}
                      />
                      Tangent at x =
                    </label>
                    {fn.tangent !== "" ? (
                      <input
                        aria-label="Tangent x"
                        inputMode="decimal"
                        value={fn.tangent}
                        onChange={(e) => setFn(i, { tangent: e.target.value })}
                        className={`${inputCls} w-20`}
                      />
                    ) : null}
                    <label className="flex items-center gap-2">
                      <Switch checked={fn.derivative} onCheckedChange={(derivative) => setFn(i, { derivative })} aria-label={`Derivative of line ${i + 1}`} />
                      f′(x)
                    </label>
                  </div>
                  {fn.tangent !== "" && Number.isFinite(num(fn.tangent)) ? (
                    <input
                      type="range"
                      aria-label="Move the tangent point"
                      min={draft.xMin}
                      max={draft.xMax}
                      step={(Number(draft.xMax) - Number(draft.xMin)) / 400 || 0.01}
                      value={fn.tangent}
                      onChange={(e) => setFn(i, { tangent: e.target.value })}
                      className="accent-primary"
                    />
                  ) : null}
                  <label className="flex items-center gap-2">
                    <Switch checked={fn.areaOn} onCheckedChange={(areaOn) => setFn(i, { areaOn })} aria-label={`Area under line ${i + 1}`} />
                    Area / Riemann sum
                  </label>
                  {fn.areaOn ? (
                    <div className="grid grid-cols-[auto_1fr_auto_1fr] items-center gap-2">
                      <span className="text-muted-foreground">from</span>
                      <input aria-label="Area from" inputMode="decimal" value={fn.a} onChange={(e) => setFn(i, { a: e.target.value })} className={inputCls} />
                      <span className="text-muted-foreground">to</span>
                      <input aria-label="Area to" inputMode="decimal" value={fn.b} onChange={(e) => setFn(i, { b: e.target.value })} className={inputCls} />
                      <span className="text-muted-foreground">rule</span>
                      <select
                        aria-label="Area rule"
                        value={fn.rule}
                        onChange={(e) => setFn(i, { rule: e.target.value as FnDraft["rule"] })}
                        className="h-8 min-w-0 rounded-md border border-input bg-background px-1 text-sm"
                      >
                        <option value="exact">Exact</option>
                        <option value="left">Left</option>
                        <option value="right">Right</option>
                        <option value="mid">Midpoint</option>
                        <option value="trap">Trapezoid</option>
                      </select>
                      {fn.rule !== "exact" ? (
                        <>
                          <span className="text-muted-foreground">n</span>
                          <input
                            aria-label="Pieces"
                            inputMode="numeric"
                            value={fn.n}
                            onChange={(e) => setFn(i, { n: e.target.value })}
                            className={inputCls}
                          />
                        </>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {fn.kind === "slope" ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="flex-1">
                    {fn.seeds.length
                      ? `${fn.seeds.length} solution${fn.seeds.length === 1 ? "" : "s"}. Click the graph to add another.`
                      : "Click the graph to draw the solution through that point."}
                  </span>
                  {fn.seeds.length ? (
                    <Button variant="ghost" size="sm" onClick={() => setFn(i, { seeds: [] })}>
                      Clear
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {draft.fns.length < 6 ? (
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          onClick={() =>
            update({
              ...draft,
              fns: [
                ...draft.fns,
                fnDraft({ expr: "", color: GRAPH_COLORS.find((c) => !draft.fns.some((f) => f.color === c)) ?? GRAPH_COLORS[0] }),
              ],
            })
          }
        >
          <Plus /> Add line
        </Button>
      ) : null}

      <div className="flex flex-col gap-2">
        <p className="text-sm font-bold">Sliders</p>
        {draft.params.length === 0 ? (
          <p className="text-xs text-muted-foreground">Use a letter like a or k in a line, then add a slider for it.</p>
        ) : null}
        {draft.params.map((p, i) => (
          <div key={p.name} className="flex flex-col gap-1" data-testid="graph-param">
            <div className="flex items-center gap-2 text-sm">
              <span className="w-14 font-mono">
                {p.name} = {Math.round(p.value * 1000) / 1000}
              </span>
              <input
                type="range"
                aria-label={`Slider ${p.name}`}
                min={p.min}
                max={p.max}
                step={(p.max - p.min) / 200}
                value={p.value}
                onChange={(e) => setParam(i, { value: Number(e.target.value) })}
                className="min-w-0 flex-1 accent-primary"
              />
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={`Remove slider ${p.name}`}
                onClick={() => update({ ...draft, params: draft.params.filter((_, j) => j !== i) })}
              >
                <X />
              </Button>
            </div>
            <div className="grid grid-cols-[auto_1fr_auto_1fr] items-center gap-2 pl-14 text-xs">
              <span className="text-muted-foreground">from</span>
              <NumberField
                label={`${p.name} from`}
                value={p.min}
                onCommit={(min) => min < p.max && setParam(i, { min, value: Math.max(min, p.value) })}
              />
              <span className="text-muted-foreground">to</span>
              <NumberField
                label={`${p.name} to`}
                value={p.max}
                onCommit={(max) => max > p.min && setParam(i, { max, value: Math.min(max, p.value) })}
              />
            </div>
          </div>
        ))}
        {draft.params.length < 5 && freeName ? (
          <Button
            variant="ghost"
            size="sm"
            className="self-start"
            onClick={() => update({ ...draft, params: [...draft.params, { name: freeName, value: 1, min: -5, max: 5 }] })}
          >
            <Plus /> Add slider {freeName}
          </Button>
        ) : null}
      </div>

      <fieldset className="grid grid-cols-[auto_1fr_auto_1fr] items-center gap-x-2 gap-y-2 text-sm">
        <legend className="mb-2 text-sm font-bold">Window</legend>
        <RangeInputs axis="x" min={draft.xMin} max={draft.xMax} onChange={(a, b) => update({ ...draft, xMin: a, xMax: b })} />
        <RangeInputs axis="y" min={draft.yMin} max={draft.yMax} onChange={(a, b) => update({ ...draft, yMin: a, yMax: b })} />
      </fieldset>
      {xError || yError ? <p className="text-xs text-red">{xError ?? yError}</p> : null}

      {draft.fns.some((f) => f.kind === "surface") ? (
        <div className="flex flex-col gap-2 text-sm" data-testid="graph-view">
          <p className="text-sm font-bold">3D view</p>
          <label className="flex items-center gap-2">
            <span className="w-10 text-muted-foreground">Turn</span>
            <input
              type="range"
              aria-label="Turn"
              min={-180}
              max={180}
              step={1}
              value={draft.view.yaw}
              onChange={(e) => update({ ...draft, view: { ...draft.view, yaw: Number(e.target.value) } })}
              className="min-w-0 flex-1 accent-primary"
            />
          </label>
          <label className="flex items-center gap-2">
            <span className="w-10 text-muted-foreground">Tilt</span>
            <input
              type="range"
              aria-label="Tilt"
              min={0}
              max={90}
              step={1}
              value={draft.view.pitch}
              onChange={(e) => update({ ...draft, view: { ...draft.view, pitch: Number(e.target.value) } })}
              className="min-w-0 flex-1 accent-primary"
            />
          </label>
          <p className="text-xs text-muted-foreground">Or drag the graph to turn it. x and y set the window; z fits the surface. Only surfaces are drawn in 3D.</p>
        </div>
      ) : null}

      <div className="flex items-center gap-3">
        {draft.fns.some((f) => f.kind !== "surface") ? (
          <Button variant="secondary" size="sm" onClick={fit} disabled={!result}>
            Fit y to the curves
          </Button>
        ) : null}
        <label className="ml-auto flex items-center gap-2 text-sm">
          <Switch checked={draft.grid} onCheckedChange={(grid) => update({ ...draft, grid })} aria-label="Grid" />
          Grid
        </label>
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" onClick={done} disabled={!result}>
          Done
        </Button>
      </div>
    </div>
  );
}

function ExprInput({
  inputRef,
  label,
  prefix,
  placeholder,
  value,
  invalid,
  onChange,
}: {
  inputRef?: Ref<HTMLInputElement>;
  label: string;
  prefix: string;
  placeholder: string;
  value: string;
  invalid: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex min-w-0 items-center rounded-lg border border-input bg-background focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/40">
      {prefix ? <span className="shrink-0 pl-3 font-mono text-sm whitespace-nowrap text-muted-foreground">{prefix}</span> : null}
      <input
        ref={inputRef}
        aria-label={label}
        aria-invalid={invalid}
        value={value}
        maxLength={200}
        spellCheck={false}
        autoComplete="off"
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 min-w-0 flex-1 bg-transparent px-2 font-mono text-sm outline-none"
      />
    </label>
  );
}

/** A number box that only reports a valid number, and goes back to the last one on blur. */
function NumberField({ label, value, onCommit }: { label: string; value: number; onCommit: (v: number) => void }) {
  const [text, setText] = useState(String(value));
  const [last, setLast] = useState(value);
  if (last !== value) {
    setLast(value);
    setText(String(value));
  }
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const v = num(e.target.value);
        if (ok(v)) onCommit(v);
      }}
      onBlur={() => setText(String(value))}
      className={`${inputCls} h-7 text-xs`}
    />
  );
}

function RangeInputs({
  axis,
  min,
  max,
  onChange,
}: {
  axis: string;
  min: string;
  max: string;
  onChange: (min: string, max: string) => void;
}) {
  return (
    <>
      <span className="text-muted-foreground">{axis} from</span>
      <input aria-label={`${axis} from`} inputMode="decimal" value={min} onChange={(e) => onChange(e.target.value, max)} className={inputCls} />
      <span className="text-muted-foreground">to</span>
      <input aria-label={`${axis} to`} inputMode="decimal" value={max} onChange={(e) => onChange(min, e.target.value)} className={inputCls} />
    </>
  );
}
