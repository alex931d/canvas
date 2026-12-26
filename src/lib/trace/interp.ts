import { PySyntaxError } from "./lexer";
import { parse, type Expr, type Param, type Stmt } from "./parser";
import {
  PyBound,
  PyBuiltin,
  PyClass,
  PyDict,
  PyExc,
  PyExcType,
  PyFloat,
  PyFunc,
  PyInstance,
  PyIter,
  PyList,
  PyModule,
  PyRange,
  PySet,
  PyTuple,
  Scope,
  fakeAddress,
  floatRepr,
  hashKey,
  isHeap,
  isInt,
  strRepr,
  typeName,
  type Kw,
  type Val,
} from "./values";

/*
 * Studiables' own small Python, run a step at a time. It runs the Python
 * students write at school (variables, lists, dicts, loops, functions,
 * recursion, classes, try/except, f-strings, math and random) and records
 * a snapshot before every line: each function call's variables, every
 * list and object they point at, and what's been printed. The board and
 * the panel step through those snapshots, backwards as well as forwards.
 *
 * It's deliberately small and safe: no files, no network, nothing outside
 * the program. Runs stop after too much work (an endless loop), deep
 * recursion stops with Python's RecursionError, and random numbers come
 * from a fixed seed, so the same program always gives the same steps.
 */

// ------------------------------------------------------------ snapshots

export type ValSnap = { t: "int" | "float" | "str" | "bool" | "none" | "func" | "class" | "other"; p: string } | { r: number };
export type ObjSnap = {
  kind: "list" | "tuple" | "dict" | "set" | "object" | "iter";
  label: string;
  items?: ValSnap[];
  entries?: [ValSnap, ValSnap][];
  fields?: [string, ValSnap][];
  /** How many more items there are than are shown. */
  more?: number;
};
export type FrameSnap = { id: number; name: string; line: number; vars: [string, ValSnap][]; ret?: ValSnap };
export type StepEvent = "line" | "call" | "return" | "error" | "done" | "input";
export type Step = { line: number; event: StepEvent; frames: FrameSnap[]; heap: Record<number, ObjSnap>; out: number };
export type TraceError = { type: string; message: string; line: number };
export type Trace = {
  steps: Step[];
  output: string;
  error: TraceError | null;
  /** More steps ran than are kept: the last step is the end. */
  truncated: boolean;
  /** It stopped at input() with no more inputs given. */
  waitingForInput: boolean;
};

export const MAX_STEPS = 2500;
const MAX_WORK = 3_000_000;
const MAX_MS = 3000;
const MAX_DEPTH = 150;
const SHOW_ITEMS = 40;
const SHOW_OBJECTS = 60;
const MAX_LEN = 1_000_000;

// ------------------------------------------------------------ signals

class BreakSig {}
class ContinueSig {}
class ReturnSig {
  constructor(public value: Val) {}
}
class StopRun {
  /** The snapshot where it stopped, taken before the stack unwinds. */
  snap?: Step;
  constructor(public why: "work" | "time" | "input") {}
}
export class PyError extends Error {
  line?: number;
  /** The snapshot where it happened, taken before the stack unwinds (used if nothing catches it). */
  snap?: Step;
  constructor(
    public typeName: string,
    public value: PyExc | PyInstance,
    msg: string,
  ) {
    super(msg);
  }
}

// ------------------------------------------------------------ exceptions

const EXC = new Map<string, PyExcType>();
function exc(name: string, base: string | null) {
  EXC.set(name, new PyExcType(name, base ? EXC.get(base)! : null));
}
exc("BaseException", null);
exc("Exception", "BaseException");
exc("ArithmeticError", "Exception");
exc("ZeroDivisionError", "ArithmeticError");
exc("OverflowError", "ArithmeticError");
exc("LookupError", "Exception");
exc("IndexError", "LookupError");
exc("KeyError", "LookupError");
exc("ValueError", "Exception");
exc("TypeError", "Exception");
exc("NameError", "Exception");
exc("UnboundLocalError", "NameError");
exc("AttributeError", "Exception");
exc("RuntimeError", "Exception");
exc("RecursionError", "RuntimeError");
exc("NotImplementedError", "RuntimeError");
exc("StopIteration", "Exception");
exc("AssertionError", "Exception");
exc("ImportError", "Exception");
exc("ModuleNotFoundError", "ImportError");
exc("EOFError", "Exception");
exc("MemoryError", "Exception");

const excChain = (t: PyExcType | PyClass | null): string[] => {
  const out: string[] = [];
  for (let c: PyExcType | PyClass | null = t; c; c = c.base) out.push(c.name);
  return out;
};
const isExcClass = (c: PyClass): boolean => {
  for (let b: PyClass | PyExcType | null = c.base; b; b = b.base) if (b instanceof PyExcType) return true;
  return false;
};

/** The names a function's body assigns to: its locals, as Python decides before running it. */
function assigned(body: Stmt[], params: Param[]) {
  const locals = new Set(params.map((p) => p.name));
  const globals = new Set<string>();
  const nonlocals = new Set<string>();
  const target = (e: Expr) => {
    if (e.k === "name") locals.add(e.id);
    else if (e.k === "star") target(e.e);
    else if (e.k === "tuple" || e.k === "list") e.items.forEach(target);
  };
  const walk = (list: Stmt[]) => {
    for (const s of list) {
      switch (s.k) {
        case "assign":
          s.targets.forEach(target);
          break;
        case "aug":
          target(s.target);
          break;
        case "for":
          target(s.target);
          walk(s.body);
          walk(s.orelse);
          break;
        case "if":
        case "while":
          walk(s.body);
          walk(s.orelse);
          break;
        case "def":
        case "class":
          locals.add(s.name);
          break;
        case "import":
          s.names.forEach((n) => n.as !== "*" && locals.add(n.as.split(".")[0]));
          break;
        case "try":
          walk(s.body);
          s.handlers.forEach((h) => {
            if (h.name) locals.add(h.name);
            walk(h.body);
          });
          walk(s.orelse);
          walk(s.final);
          break;
        case "del":
          s.targets.forEach(target);
          break;
        case "global":
          s.names.forEach((n) => globals.add(n));
          break;
        case "nonlocal":
          s.names.forEach((n) => nonlocals.add(n));
          break;
      }
    }
  };
  walk(body);
  for (const n of globals) locals.delete(n);
  for (const n of nonlocals) locals.delete(n);
  return { locals, globals, nonlocals };
}

type Frame = { id: number; name: string; scope: Scope; home: Scope; line: number; ret?: Val };

/** A tiny seeded random number generator (mulberry32): the same program gives the same run. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A set's items in the order Python shows them: small non-negative ints come out in order
 * (that's how CPython's hashing falls); anything else in the order added.
 */
export function setValues(s: PySet): Val[] {
  const vals = [...s.map.values()];
  if (vals.length && vals.every((v) => typeof v === "number" && v >= 0 && v < 2 ** 30))
    return (vals as number[]).slice().sort((a, b) => a - b);
  return vals;
}

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);
const norm = (b: bigint): number | bigint => (b <= MAX_SAFE && b >= -MAX_SAFE ? Number(b) : b);
const toBig = (v: number | bigint) => (typeof v === "bigint" ? v : BigInt(v));

const DUNDER: Record<string, string> = {
  "+": "__add__",
  "-": "__sub__",
  "*": "__mul__",
  "/": "__truediv__",
  "//": "__floordiv__",
  "%": "__mod__",
  "**": "__pow__",
  "<": "__lt__",
  ">": "__gt__",
  "<=": "__le__",
  ">=": "__ge__",
  "==": "__eq__",
  "!=": "__ne__",
};

class Interp {
  nid = 1;
  steps: Step[] = [];
  out = "";
  frames: Frame[] = [];
  globals = new Scope(null);
  builtins = new Map<string, Val>();
  modules = new Map<string, () => PyModule>();
  work = 0;
  started = Date.now();
  truncated = false;
  inputPos = 0;
  rand = seeded(20251);
  handling: (PyExc | PyInstance)[] = [];
  lastLine = 1;
  frameIds = 1;

  constructor(
    public inputs: string[],
    public maxSteps: number,
  ) {
    this.setupBuiltins();
  }

  get frame() {
    return this.frames[this.frames.length - 1];
  }
  id() {
    return this.nid++;
  }
  list(items: Val[] = []) {
    return new PyList(this.id(), items);
  }
  tuple(items: Val[]) {
    return new PyTuple(this.id(), items);
  }
  dict(pairs: [Val, Val][] = []) {
    const d = new PyDict(this.id());
    for (const [k, v] of pairs) this.dictSet(d, k, v);
    return d;
  }
  set(items: Val[] = []) {
    const s = new PySet(this.id());
    for (const v of items) this.setAdd(s, v);
    return s;
  }
  iter(items: Val[], label = "iterator") {
    return new PyIter(this.id(), items, label);
  }

  err(type: string, msg: string): never {
    throw new PyError(type, new PyExc(EXC.get(type)!, [msg]), msg);
  }
  tick() {
    this.work++;
    if (this.work > MAX_WORK) this.stop("work");
    if ((this.work & 4095) === 0 && Date.now() - this.started > MAX_MS) this.stop("time");
  }
  stop(why: StopRun["why"]): never {
    const s = new StopRun(why);
    s.snap = this.snapshot(why === "input" ? "input" : "error");
    throw s;
  }
  /** The last step: the snapshot taken where it stopped, if there is one. */
  finish(snap: Step | undefined, event: StepEvent) {
    if (!snap) return this.record(event, true);
    if (this.steps.length >= this.maxSteps) this.steps.pop();
    this.steps.push(snap);
  }

  // ------------------------------------------------------------ running

  run(src: string): Trace {
    let error: TraceError | null = null;
    let waiting = false;
    let program: Stmt[];
    try {
      program = parse(src);
    } catch (e) {
      if (e instanceof PySyntaxError) {
        return {
          steps: [],
          output: "",
          error: { type: "SyntaxError", message: e.message, line: e.line },
          truncated: false,
          waitingForInput: false,
        };
      }
      throw e;
    }
    this.frames.push({ id: this.frameIds++, name: "Global", scope: this.globals, home: this.globals, line: 1 });
    try {
      this.exec(program);
      this.frame.line = this.lastLine;
      this.record("done", true);
    } catch (e) {
      // Back to the frame it happened in, for the last snapshot.
      if (e instanceof PyError) {
        const line = e.line ?? this.frame.line;
        error = { type: e.typeName, message: e.message, line };
        this.frame.line = line;
        this.finish(e.snap, "error");
      } else if (e instanceof StopRun) {
        if (e.why === "input") {
          waiting = true;
          this.finish(e.snap, "input");
        } else {
          error = {
            type: "Stopped",
            message: "It ran for too long, so it was stopped. Is there a loop that never ends?",
            line: e.snap?.line ?? this.frame.line,
          };
          this.finish(e.snap, "error");
        }
      } else if (e instanceof ReturnSig) {
        error = { type: "SyntaxError", message: "'return' outside function", line: this.frame.line };
        this.record("error", true);
      } else if (e instanceof BreakSig || e instanceof ContinueSig) {
        error = { type: "SyntaxError", message: `'${e instanceof BreakSig ? "break" : "continue"}' outside loop`, line: this.frame.line };
        this.record("error", true);
      } else if (e instanceof RangeError) {
        error = { type: "RecursionError", message: "maximum recursion depth exceeded", line: this.frame.line };
        this.record("error", true);
      } else throw e;
    }
    return { steps: this.steps, output: this.out, error, truncated: this.truncated, waitingForInput: waiting };
  }

  record(event: StepEvent, force = false) {
    if (this.steps.length >= this.maxSteps - 1 && !force) {
      this.truncated = true;
      return;
    }
    if (this.steps.length >= this.maxSteps) this.steps.pop();
    this.steps.push(this.snapshot(event));
  }

  snapshot(event: StepEvent): Step {
    const heap: Record<number, ObjSnap> = {};
    const queue: Exclude<Val, null>[] = [];
    const seen = new Set<number>();
    const enc = (v: Val): ValSnap => {
      if (isHeap(v)) {
        if (!seen.has(v.id) && seen.size < SHOW_OBJECTS) {
          seen.add(v.id);
          queue.push(v);
        }
        return seen.has(v.id) ? { r: v.id } : { t: "other", p: "…" };
      }
      if (v === null) return { t: "none", p: "None" };
      if (typeof v === "boolean") return { t: "bool", p: v ? "True" : "False" };
      if (isInt(v)) return { t: "int", p: v.toString() };
      if (v instanceof PyFloat) return { t: "float", p: floatRepr(v.v) };
      if (typeof v === "string") return { t: "str", p: strRepr(v.length > 60 ? v.slice(0, 58) + "…" : v) };
      if (v instanceof PyFunc)
        return { t: "func", p: `function ${v.name === "<lambda>" ? "lambda" : v.name}(${v.params.map((p) => p.name).join(", ")})` };
      if (v instanceof PyClass) return { t: "class", p: `class ${v.name}` };
      if (v instanceof PyExcType) return { t: "class", p: `class ${v.name}` };
      if (v instanceof PyBuiltin) return { t: "func", p: v.isType ? `class ${v.name}` : `built-in ${v.name}` };
      if (v instanceof PyBound) return { t: "func", p: `method ${v.fn.name}` };
      if (v instanceof PyModule) return { t: "other", p: `module ${v.name}` };
      return { t: "other", p: this.repr(v) };
    };
    const frames: FrameSnap[] = this.frames.map((f) => {
      const vars: [string, ValSnap][] = [];
      for (const [k, v] of f.home.vars) if (!k.startsWith("__")) vars.push([k, enc(v)]);
      return { id: f.id, name: f.name, line: f.line, vars, ...(f.ret !== undefined ? { ret: enc(f.ret) } : {}) };
    });
    while (queue.length) {
      const v = queue.shift()!;
      if (v instanceof PyList || v instanceof PyTuple || v instanceof PyIter) {
        const items = v.items.slice(0, SHOW_ITEMS).map(enc);
        heap[v.id] = {
          kind: v instanceof PyList ? "list" : v instanceof PyTuple ? "tuple" : "iter",
          label: v instanceof PyIter ? v.label : typeName(v),
          items,
          ...(v.items.length > SHOW_ITEMS ? { more: v.items.length - SHOW_ITEMS } : {}),
        };
      } else if (v instanceof PyDict) {
        const all = [...v.map.values()];
        heap[v.id] = {
          kind: "dict",
          label: "dict",
          entries: all.slice(0, SHOW_ITEMS).map(([k, x]) => [enc(k), enc(x)]),
          ...(all.length > SHOW_ITEMS ? { more: all.length - SHOW_ITEMS } : {}),
        };
      } else if (v instanceof PySet) {
        const all = setValues(v);
        heap[v.id] = {
          kind: "set",
          label: "set",
          items: all.slice(0, SHOW_ITEMS).map(enc),
          ...(all.length > SHOW_ITEMS ? { more: all.length - SHOW_ITEMS } : {}),
        };
      } else if (v instanceof PyInstance) {
        heap[v.id] = {
          kind: "object",
          label: v.cls.name,
          fields: [...v.fields].filter(([k]) => !k.startsWith("__")).map(([k, x]) => [k, enc(x)]),
        };
      }
    }
    return { line: this.frame.line, event, frames, heap, out: this.out.length };
  }

  exec(list: Stmt[]) {
    for (const s of list) this.execOne(s);
  }

  execOne(s: Stmt) {
    this.frame.line = s.line;
    this.lastLine = s.line;
    this.tick();
    this.record("line");
    try {
      this.execStmt(s);
    } catch (e) {
      if (e instanceof PyError && e.line === undefined) {
        e.line = s.line;
        e.snap = { ...this.snapshot("error"), line: s.line };
      }
      throw e;
    }
  }

  /** Back at a loop's first line for the next time round. */
  again(s: Stmt) {
    this.frame.line = s.line;
    this.lastLine = s.line;
    this.tick();
    this.record("line");
  }

  execStmt(s: Stmt): void {
    switch (s.k) {
      case "expr":
        this.eval(s.e);
        return;
      case "assign": {
        const v = this.eval(s.value);
        for (const t of s.targets) this.assign(t, v);
        return;
      }
      case "aug":
        return this.augAssign(s.target, s.op, s.value);
      case "pass":
        return;
      case "break":
        throw new BreakSig();
      case "continue":
        throw new ContinueSig();
      case "return":
        throw new ReturnSig(s.value ? this.eval(s.value) : null);
      case "if":
        if (this.truthy(this.eval(s.test))) this.exec(s.body);
        else if (s.orelse.length === 1 && s.orelse[0].k === "if" && s.orelse[0].line !== s.line) this.execOne(s.orelse[0]);
        else this.exec(s.orelse);
        return;
      case "while": {
        let first = true;
        for (;;) {
          if (!first) this.again(s);
          first = false;
          if (!this.truthy(this.eval(s.test))) break;
          try {
            this.exec(s.body);
          } catch (e) {
            if (e instanceof BreakSig) return;
            if (e instanceof ContinueSig) continue;
            throw e;
          }
        }
        this.exec(s.orelse);
        return;
      }
      case "for": {
        const iterable = this.eval(s.iter);
        let first = true;
        for (const v of this.iterate(iterable)) {
          if (!first) this.again(s);
          first = false;
          this.assign(s.target, v);
          try {
            this.exec(s.body);
          } catch (e) {
            if (e instanceof BreakSig) return;
            if (e instanceof ContinueSig) continue;
            throw e;
          }
        }
        this.exec(s.orelse);
        return;
      }
      case "def": {
        const scope = this.frame.scope;
        const f = this.makeFunc(s.name, s.params, s.body, s.line, scope.isClass ? scope.parent! : scope);
        this.setName(s.name, f);
        return;
      }
      case "class":
        return this.makeClass(s);
      case "global":
      case "nonlocal":
        return;
      case "del":
        for (const t of s.targets) this.del(t);
        return;
      case "import":
        return this.doImport(s);
      case "try":
        return this.doTry(s);
      case "raise":
        return this.raise(s.e);
      case "assert":
        if (!this.truthy(this.eval(s.test))) {
          const msg = s.msg ? this.str(this.eval(s.msg)) : "";
          throw new PyError("AssertionError", new PyExc(EXC.get("AssertionError")!, msg ? [msg] : []), msg);
        }
        return;
    }
  }

  makeFunc(name: string, params: Param[], body: Stmt[] | Expr, line: number, scope: Scope) {
    const defaults = params.map((p) => (p.default ? this.eval(p.default) : undefined));
    const a = Array.isArray(body)
      ? assigned(body, params)
      : { locals: new Set(params.map((p) => p.name)), globals: new Set<string>(), nonlocals: new Set<string>() };
    return new PyFunc(this.id(), name, params, defaults, body, scope, line, a.locals, a.globals, a.nonlocals);
  }

  makeClass(s: Extract<Stmt, { k: "class" }>) {
    const base = s.base ? this.eval(s.base) : null;
    if (base !== null && !(base instanceof PyClass) && !(base instanceof PyExcType))
      this.err("TypeError", "a class can only inherit from another class");
    const cls = new PyClass(this.id(), s.name, base);
    const scope = new Scope(this.frame.scope);
    scope.isClass = true;
    const outer = this.frame.scope;
    this.frame.scope = scope;
    try {
      this.exec(s.body);
    } finally {
      this.frame.scope = outer;
    }
    for (const [k, v] of scope.vars) cls.attrs.set(k, v);
    this.setName(s.name, cls);
  }

  doImport(s: Extract<Stmt, { k: "import" }>) {
    const load = (name: string) => {
      const make = this.modules.get(name);
      if (!make) this.err("ModuleNotFoundError", `No module named '${name}'`);
      return make();
    };
    if (s.from) {
      const m = load(s.from);
      for (const n of s.names) {
        if (n.name === "*") {
          for (const [k, v] of m.attrs) this.setName(k, v);
          continue;
        }
        const v = m.attrs.get(n.name);
        if (v === undefined) this.err("ImportError", `cannot import name '${n.name}' from '${s.from}'`);
        this.setName(n.as, v);
      }
      return;
    }
    for (const n of s.names) this.setName(n.as, load(n.name));
  }

  doTry(s: Extract<Stmt, { k: "try" }>) {
    let failed = false;
    try {
      try {
        this.exec(s.body);
      } catch (e) {
        if (!(e instanceof PyError)) throw e;
        failed = true;
        const chain = e.value instanceof PyExc ? excChain(e.value.type) : excChain(e.value.cls);
        for (const h of s.handlers) {
          let matches = !h.type;
          if (h.type) {
            const t = this.eval(h.type);
            const types = t instanceof PyTuple ? t.items : [t];
            matches = types.some((x) => (x instanceof PyExcType || x instanceof PyClass) && chain.includes(x.name));
          }
          if (!matches) continue;
          this.frame.line = h.line;
          this.record("line");
          if (h.name) this.setName(h.name, e.value);
          this.handling.push(e.value);
          try {
            this.exec(h.body);
          } finally {
            this.handling.pop();
          }
          return;
        }
        throw e;
      }
      if (!failed) this.exec(s.orelse);
    } finally {
      if (s.final.length) this.exec(s.final);
    }
  }

  raise(e?: Expr): never {
    if (!e) {
      const cur = this.handling[this.handling.length - 1];
      if (!cur) this.err("RuntimeError", "No active exception to reraise");
      throw this.toError(cur);
    }
    let v = this.eval(e);
    if (v instanceof PyExcType) v = new PyExc(v, []);
    if (v instanceof PyClass) v = this.call(v, [], new Map());
    if (v instanceof PyExc || (v instanceof PyInstance && isExcClass(v.cls))) throw this.toError(v);
    this.err("TypeError", "exceptions must derive from BaseException");
  }

  toError(v: PyExc | PyInstance) {
    if (v instanceof PyExc) return new PyError(v.type.name, v, v.args.length ? this.str(v.args[0]) : "");
    const args = v.excArgs ?? [];
    return new PyError(v.cls.name, v, args.length ? this.str(args[0]) : "");
  }

  // ------------------------------------------------------------ names

  lookup(name: string): Val {
    const scope = this.frame.scope;
    if (scope.locals?.has(name)) {
      const v = scope.vars.get(name);
      if (v !== undefined) return v;
      this.err("UnboundLocalError", `cannot access local variable '${name}' where it is not associated with a value`);
    }
    for (let s: Scope | null = scope; s; s = s.parent) {
      if (s.isClass && s !== scope) continue;
      const v = s.vars.get(name);
      if (v !== undefined) return v;
    }
    const b = this.builtins.get(name);
    if (b !== undefined) return b;
    this.err("NameError", `name '${name}' is not defined`);
  }

  setName(name: string, v: Val) {
    const scope = this.frame.scope;
    if (scope.globals?.has(name)) return void this.globals.vars.set(name, v);
    if (scope.nonlocals?.has(name)) {
      for (let s = scope.parent; s; s = s.parent) {
        if (s.vars.has(name)) return void s.vars.set(name, v);
      }
    }
    scope.vars.set(name, v);
  }

  assign(t: Expr, v: Val) {
    switch (t.k) {
      case "name":
        return this.setName(t.id, v);
      case "tuple":
      case "list": {
        const items = [...this.iterate(v)];
        const star = t.items.findIndex((x) => x.k === "star");
        if (star >= 0) {
          // first, *rest = items: the starred name takes what's left over, as a list.
          const after = t.items.length - star - 1;
          if (items.length < t.items.length - 1)
            this.err("ValueError", `not enough values to unpack (expected at least ${t.items.length - 1}, got ${items.length})`);
          t.items.slice(0, star).forEach((x, i) => this.assign(x, items[i]));
          this.assign((t.items[star] as Extract<Expr, { k: "star" }>).e, this.list(items.slice(star, items.length - after)));
          t.items.slice(star + 1).forEach((x, i) => this.assign(x, items[items.length - after + i]));
          return;
        }
        if (items.length !== t.items.length) {
          this.err(
            "ValueError",
            items.length > t.items.length
              ? `too many values to unpack (expected ${t.items.length})`
              : `not enough values to unpack (expected ${t.items.length}, got ${items.length})`,
          );
        }
        t.items.forEach((x, i) => this.assign(x, items[i]));
        return;
      }
      case "attr":
        return this.setAttr(this.eval(t.obj), t.name, v);
      case "index":
        return this.setIndex(this.eval(t.obj), t.index, v);
    }
    this.err("SyntaxError", "can't assign to that");
  }

  augAssign(t: Expr, op: string, valueExpr: Expr) {
    if (t.k === "name") {
      const cur = this.lookup(t.id);
      const v = this.eval(valueExpr);
      return this.setName(t.id, this.inPlace(op, cur, v));
    }
    if (t.k === "attr") {
      const obj = this.eval(t.obj);
      const cur = this.getAttr(obj, t.name);
      return this.setAttr(obj, t.name, this.inPlace(op, cur, this.eval(valueExpr)));
    }
    if (t.k === "index") {
      const obj = this.eval(t.obj);
      const idx = this.eval(t.index);
      const cur = this.getIndex(obj, idx);
      const v = this.inPlace(op, cur, this.eval(valueExpr));
      return this.setIndexValue(obj, idx, v);
    }
    this.err("SyntaxError", "can't assign to that");
  }

  /** +=: a list changes in place (so everything pointing at it sees the change). */
  inPlace(op: string, a: Val, b: Val): Val {
    if (op === "+" && a instanceof PyList) {
      for (const x of this.iterate(b)) a.items.push(x);
      return a;
    }
    return this.binop(op, a, b);
  }

  del(t: Expr) {
    if (t.k === "name") {
      const scope = this.frame.scope;
      if (!scope.vars.delete(t.id)) this.err("NameError", `name '${t.id}' is not defined`);
      return;
    }
    if (t.k === "index") {
      const obj = this.eval(t.obj);
      if (t.index.k === "slice" && obj instanceof PyList) {
        const [lo, hi] = this.sliceBounds(obj.items.length, t.index);
        obj.items.splice(lo, Math.max(0, hi - lo));
        return;
      }
      const idx = this.eval(t.index);
      if (obj instanceof PyList) obj.items.splice(this.normIndex(obj.items.length, idx, "list assignment"), 1);
      else if (obj instanceof PyDict) {
        const k = this.key(idx);
        if (!obj.map.delete(k)) throw this.keyError(idx);
      } else this.err("TypeError", `'${typeName(obj)}' object doesn't support item deletion`);
      return;
    }
    if (t.k === "attr") {
      const obj = this.eval(t.obj);
      if (!(obj instanceof PyInstance) || !obj.fields.delete(t.name))
        this.err("AttributeError", `'${typeName(obj)}' object has no attribute '${t.name}'`);
      return;
    }
    if (t.k === "tuple") t.items.forEach((x) => this.del(x));
  }

  // ------------------------------------------------------------ expressions

  eval(e: Expr): Val {
    switch (e.k) {
      case "num":
        return e.float ? new PyFloat(e.v) : Number.isSafeInteger(e.v) ? e.v : BigInt(Math.round(e.v));
      case "str":
        return e.v;
      case "fstr": {
        let s = "";
        for (const p of e.parts)
          s +=
            typeof p === "string"
              ? p
              : this.format(
                  p.conv === "r" ? this.repr(this.eval(p.e)) : p.conv === "s" ? this.str(this.eval(p.e)) : this.eval(p.e),
                  p.spec,
                );
        return s;
      }
      case "const":
        return e.v;
      case "name":
        return this.lookup(e.id);
      case "list":
        return this.list(e.items.map((x) => this.eval(x)));
      case "tuple":
        return this.tuple(e.items.map((x) => this.eval(x)));
      case "set":
        return this.set(e.items.map((x) => this.eval(x)));
      case "dict":
        return this.dict(e.keys.map((k, i) => [this.eval(k), this.eval(e.values[i])]));
      case "comp":
        return this.comprehension(e);
      case "bin":
        return this.binop(e.op, this.eval(e.l), this.eval(e.r));
      case "unary": {
        const v = this.eval(e.e);
        if (e.op === "not") return !this.truthy(v);
        if (e.op === "~") return norm(~toBig(this.intOf(v, "~")!));
        if (typeof v === "boolean") return e.op === "-" ? -Number(v) : Number(v);
        if (isInt(v)) return e.op === "-" ? (typeof v === "bigint" ? norm(-v) : v === 0 ? 0 : -v) : v;
        if (v instanceof PyFloat) return new PyFloat(e.op === "-" ? -v.v : v.v);
        this.err("TypeError", `bad operand type for unary ${e.op}: '${typeName(v)}'`);
        break;
      }
      case "bool": {
        const l = this.eval(e.l);
        if (e.op === "and") return this.truthy(l) ? this.eval(e.r) : l;
        return this.truthy(l) ? l : this.eval(e.r);
      }
      case "cmp": {
        let left = this.eval(e.first);
        for (let i = 0; i < e.ops.length; i++) {
          const right = this.eval(e.rest[i]);
          if (!this.compareOp(e.ops[i], left, right)) return false;
          left = right;
        }
        return true;
      }
      case "ifexp":
        return this.truthy(this.eval(e.test)) ? this.eval(e.body) : this.eval(e.orelse);
      case "call": {
        const fn = this.eval(e.fn);
        const args = e.args.map((a) => this.eval(a));
        if (e.star) args.push(...this.iterate(this.eval(e.star)));
        const kw: Kw = new Map();
        for (const k of e.kwargs) kw.set(k.name, this.eval(k.value));
        return this.call(fn, args, kw);
      }
      case "attr":
        return this.getAttr(this.eval(e.obj), e.name);
      case "index": {
        const obj = this.eval(e.obj);
        if (e.index.k === "slice") return this.getSlice(obj, e.index);
        return this.getIndex(obj, this.eval(e.index));
      }
      case "slice":
        this.err("SyntaxError", "a slice (:) only works inside [ ]");
        break;
      case "star":
        this.err("SyntaxError", "can't use starred expression here");
        break;
      case "lambda":
        return this.makeFunc("<lambda>", e.params, e.body, e.line, this.frame.scope.isClass ? this.frame.scope.parent! : this.frame.scope);
    }
    return null;
  }

  comprehension(e: Extract<Expr, { k: "comp" }>): Val {
    const scope = new Scope(this.frame.scope);
    const outer = this.frame.scope;
    const results: Val[] = [];
    const pairs: [Val, Val][] = [];
    const loop = (g: number) => {
      if (g === e.gens.length) {
        if (e.kind === "dict") pairs.push([this.eval(e.elt), this.eval(e.value!)]);
        else results.push(this.eval(e.elt));
        return;
      }
      const gen = e.gens[g];
      // The first iterable is evaluated outside, as in Python.
      const iterable = g === 0 ? ((this.frame.scope = outer), this.eval(gen.iter)) : this.eval(gen.iter);
      this.frame.scope = scope;
      for (const v of this.iterate(iterable)) {
        this.assign(gen.target, v);
        if (gen.ifs.every((c) => this.truthy(this.eval(c)))) loop(g + 1);
      }
    };
    try {
      loop(0);
    } finally {
      this.frame.scope = outer;
    }
    if (e.kind === "list") return this.list(results);
    if (e.kind === "set") return this.set(results);
    if (e.kind === "dict") return this.dict(pairs);
    return this.iter(results, "generator");
  }

  // ------------------------------------------------------------ calling

  call(fn: Val, args: Val[], kw: Kw): Val {
    this.tick();
    if (fn instanceof PyFunc) return this.callFunc(fn, args, kw);
    if (fn instanceof PyBuiltin) return fn.fn(args, kw);
    if (fn instanceof PyBound) {
      if (fn.fn instanceof PyFunc) return this.callFunc(fn.fn, [fn.self, ...args], kw);
      return fn.fn.fn([fn.self, ...args], kw);
    }
    if (fn instanceof PyClass) {
      const inst = new PyInstance(this.id(), fn);
      const init = this.classAttr(fn, "__init__");
      if (init instanceof PyFunc) {
        const r = this.callFunc(init, [inst, ...args], kw, fn.name);
        if (r !== null) this.err("TypeError", "__init__() should return None");
      } else if (isExcClass(fn)) inst.excArgs = args;
      else if (args.length || kw.size) this.err("TypeError", `${fn.name}() takes no arguments`);
      if (isExcClass(fn) && !inst.excArgs) inst.excArgs = args;
      return inst;
    }
    if (fn instanceof PyExcType) return new PyExc(fn, args);
    this.err("TypeError", `'${typeName(fn)}' object is not callable`);
  }

  callFunc(f: PyFunc, args: Val[], kw: Kw, label?: string): Val {
    if (this.frames.length > MAX_DEPTH) this.err("RecursionError", "maximum recursion depth exceeded");
    const scope = new Scope(f.scope);
    scope.locals = f.locals;
    scope.globals = f.globals;
    scope.nonlocals = f.nonlocals;
    const name = f.name;
    const given = args.length;
    const positional = f.params.filter((p) => !p.star);
    const star = f.params.find((p) => p.star);
    if (given > positional.length && !star) {
      const self = args.length > 0 && f.params[0]?.name === "self" ? 1 : 0;
      this.err(
        "TypeError",
        `${name}() takes ${positional.length - self} positional argument${positional.length - self === 1 ? "" : "s"} but ${given - self} ${given - self === 1 ? "was" : "were"} given`,
      );
    }
    positional.forEach((p, i) => {
      if (i < given) {
        if (kw.has(p.name)) this.err("TypeError", `${name}() got multiple values for argument '${p.name}'`);
        scope.vars.set(p.name, args[i]);
      } else if (kw.has(p.name)) scope.vars.set(p.name, kw.get(p.name)!);
      else {
        const d = f.defaults[f.params.indexOf(p)];
        if (d === undefined) {
          const missing = positional.slice(i).filter((q) => !kw.has(q.name) && f.defaults[f.params.indexOf(q)] === undefined);
          this.err(
            "TypeError",
            `${name}() missing ${missing.length} required positional argument${missing.length === 1 ? "" : "s"}: ${missing.map((q) => `'${q.name}'`).join(" and ")}`,
          );
        }
        scope.vars.set(p.name, d);
      }
    });
    if (star) scope.vars.set(star.name, this.tuple(args.slice(positional.length)));
    for (const k of kw.keys())
      if (!f.params.some((p) => p.name === k && !p.star)) this.err("TypeError", `${name}() got an unexpected keyword argument '${k}'`);

    if (!Array.isArray(f.body)) {
      // A lambda: its expression, in its own scope, with no steps of its own.
      const outer = this.frame.scope;
      this.frame.scope = scope;
      try {
        return this.eval(f.body);
      } finally {
        this.frame.scope = outer;
      }
    }
    const frame: Frame = {
      id: this.frameIds++,
      name: label && name === "__init__" ? `${label}.__init__` : name,
      scope,
      home: scope,
      line: f.line,
    };
    this.frames.push(frame);
    let result: Val = null;
    try {
      this.record("call");
      try {
        this.exec(f.body);
      } catch (e) {
        if (!(e instanceof ReturnSig)) throw e;
        result = e.value;
      }
      frame.ret = result;
      this.record("return");
    } finally {
      this.frames.pop();
      this.lastLine = this.frame.line;
    }
    return result;
  }

  // ------------------------------------------------------------ attributes

  classAttr(cls: PyClass | PyExcType | null, name: string): Val | undefined {
    for (let c = cls; c; c = c.base) {
      if (c instanceof PyClass && c.attrs.has(name)) return c.attrs.get(name);
    }
    return undefined;
  }

  getAttr(obj: Val, name: string): Val {
    if (obj instanceof PyInstance) {
      const f = obj.fields.get(name);
      if (f !== undefined) return f;
      const a = this.classAttr(obj.cls, name);
      if (a !== undefined) return a instanceof PyFunc ? new PyBound(obj, a) : a;
      if (name === "args" && obj.excArgs) return this.tuple(obj.excArgs);
      this.err("AttributeError", `'${obj.cls.name}' object has no attribute '${name}'`);
    }
    if (obj instanceof PyClass) {
      const a = this.classAttr(obj, name);
      if (a !== undefined) return a;
      if (name === "__name__") return obj.name;
      this.err("AttributeError", `type object '${obj.name}' has no attribute '${name}'`);
    }
    if (obj instanceof PyModule) {
      const a = obj.attrs.get(name);
      if (a !== undefined) return a;
      this.err("AttributeError", `module '${obj.name}' has no attribute '${name}'`);
    }
    if (obj instanceof PyExc && name === "args") return this.tuple(obj.args);
    if ((obj instanceof PyFunc || obj instanceof PyBuiltin) && name === "__name__") return obj.name;
    const table = this.methods.get(typeName(obj));
    const m = table?.get(name);
    if (m) return new PyBound(obj, m);
    if (obj instanceof PyFloat && name === "real") return obj;
    this.err("AttributeError", `'${typeName(obj)}' object has no attribute '${name}'`);
  }

  setAttr(obj: Val, name: string, v: Val) {
    if (obj instanceof PyInstance) return void obj.fields.set(name, v);
    if (obj instanceof PyClass) return void obj.attrs.set(name, v);
    this.err("AttributeError", `'${typeName(obj)}' object attribute '${name}' is read-only`);
  }

  dunder(obj: Val, name: string): PyFunc | null {
    if (!(obj instanceof PyInstance)) return null;
    const m = this.classAttr(obj.cls, name);
    return m instanceof PyFunc ? m : null;
  }

  // ------------------------------------------------------------ indexing

  normIndex(len: number, idx: Val, what: string): number {
    const i = this.indexInt(idx, what);
    const j = i < 0 ? i + len : i;
    if (j < 0 || j >= len) this.err("IndexError", `${what} index out of range`);
    return j;
  }
  indexInt(idx: Val, what: string): number {
    if (typeof idx === "boolean") return Number(idx);
    if (typeof idx === "number") return idx;
    if (typeof idx === "bigint") this.err("IndexError", `cannot fit 'int' into an index-sized integer`);
    this.err("TypeError", `${what.split(" ")[0]} indices must be integers or slices, not ${typeName(idx)}`);
  }

  getIndex(obj: Val, idx: Val): Val {
    if (obj instanceof PyList) return obj.items[this.normIndex(obj.items.length, idx, "list")];
    if (obj instanceof PyTuple) return obj.items[this.normIndex(obj.items.length, idx, "tuple")];
    if (typeof obj === "string") {
      const chars = [...obj];
      return chars[this.normIndex(chars.length, idx, "string")];
    }
    if (obj instanceof PyDict) {
      const hit = obj.map.get(this.key(idx));
      if (!hit) throw this.keyError(idx);
      return hit[1];
    }
    if (obj instanceof PyRange) return obj.at(this.normIndex(obj.length, idx, "range object"));
    const d = this.dunder(obj, "__getitem__");
    if (d) return this.callFunc(d, [obj, idx], new Map());
    this.err("TypeError", `'${typeName(obj)}' object is not subscriptable`);
  }

  setIndex(obj: Val, index: Expr, v: Val) {
    if (index.k === "slice") {
      if (!(obj instanceof PyList)) this.err("TypeError", `'${typeName(obj)}' object does not support slice assignment`);
      const [lo, hi, step] = this.sliceBounds(obj.items.length, index);
      if (step !== 1) this.err("ValueError", "slice assignment with a step isn't supported here");
      obj.items.splice(lo, Math.max(0, hi - lo), ...this.iterate(v));
      return;
    }
    this.setIndexValue(obj, this.eval(index), v);
  }
  setIndexValue(obj: Val, idx: Val, v: Val) {
    if (obj instanceof PyList) return void (obj.items[this.normIndex(obj.items.length, idx, "list assignment")] = v);
    if (obj instanceof PyDict) return this.dictSet(obj, idx, v);
    if (typeof obj === "string") this.err("TypeError", "'str' object does not support item assignment");
    if (obj instanceof PyTuple) this.err("TypeError", "'tuple' object does not support item assignment");
    const d = this.dunder(obj, "__setitem__");
    if (d) return void this.callFunc(d, [obj, idx, v], new Map());
    this.err("TypeError", `'${typeName(obj)}' object does not support item assignment`);
  }

  sliceBounds(len: number, s: Extract<Expr, { k: "slice" }>): [number, number, number] {
    const num = (e: Expr | undefined) => {
      if (!e) return null;
      const v = this.eval(e);
      if (v === null) return null;
      return this.indexInt(v, "slice");
    };
    const step = num(s.step) ?? 1;
    if (step === 0) this.err("ValueError", "slice step cannot be zero");
    const clamp = (v: number | null, def: number, lo: number, hi: number) => {
      if (v === null) return def;
      if (v < 0) v += len;
      return Math.min(Math.max(v, lo), hi);
    };
    if (step > 0) return [clamp(num(s.lo), 0, 0, len), clamp(num(s.hi), len, 0, len), step];
    return [clamp(num(s.lo), len - 1, -1, len - 1), clamp(num(s.hi), -1, -1, len - 1), step];
  }

  getSlice(obj: Val, s: Extract<Expr, { k: "slice" }>): Val {
    const pick = <T>(items: T[]): T[] => {
      const [lo, hi, step] = this.sliceBounds(items.length, s);
      const out: T[] = [];
      if (step > 0) for (let i = lo; i < hi; i += step) out.push(items[i]);
      else for (let i = lo; i > hi; i += step) out.push(items[i]);
      return out;
    };
    if (obj instanceof PyList) return this.list(pick(obj.items));
    if (obj instanceof PyTuple) return this.tuple(pick(obj.items));
    if (typeof obj === "string") return pick([...obj]).join("");
    if (obj instanceof PyRange) {
      const vals = pick(Array.from({ length: Math.min(obj.length, MAX_LEN) }, (_, i) => obj.at(i)));
      return this.list(vals);
    }
    this.err("TypeError", `'${typeName(obj)}' object is not subscriptable`);
  }

  key(v: Val): string {
    const k = hashKey(v);
    if (k === null) this.err("TypeError", `unhashable type: '${typeName(v)}'`);
    return k;
  }
  keyError(k: Val) {
    return new PyError("KeyError", new PyExc(EXC.get("KeyError")!, [k]), this.repr(k));
  }
  dictSet(d: PyDict, k: Val, v: Val) {
    const key = this.key(k);
    const old = d.map.get(key);
    d.map.set(key, [old ? old[0] : k, v]);
  }
  setAdd(s: PySet, v: Val) {
    const key = this.key(v);
    if (!s.map.has(key)) s.map.set(key, v);
  }

  // ------------------------------------------------------------ iterating

  *iterate(v: Val): Generator<Val> {
    if (v instanceof PyList || v instanceof PyTuple) {
      for (let i = 0; i < v.items.length; i++) {
        this.tick();
        yield v.items[i];
      }
      return;
    }
    if (v instanceof PyIter) {
      while (v.pos < v.items.length) {
        this.tick();
        yield v.items[v.pos++];
      }
      return;
    }
    if (typeof v === "string") {
      for (const c of v) {
        this.tick();
        yield c;
      }
      return;
    }
    if (v instanceof PyRange) {
      const n = v.length;
      for (let i = 0; i < n; i++) {
        this.tick();
        yield v.at(i);
      }
      return;
    }
    if (v instanceof PyDict) {
      const size = v.map.size;
      for (const [k] of [...v.map.values()]) {
        this.tick();
        if (v.map.size !== size) this.err("RuntimeError", "dictionary changed size during iteration");
        yield k;
      }
      return;
    }
    if (v instanceof PySet) {
      for (const x of setValues(v)) {
        this.tick();
        yield x;
      }
      return;
    }
    const d = this.dunder(v, "__iter__");
    if (d) {
      yield* this.iterate(this.callFunc(d, [v], new Map()));
      return;
    }
    this.err("TypeError", `'${typeName(v)}' object is not iterable`);
  }
  items(v: Val): Val[] {
    const out: Val[] = [];
    for (const x of this.iterate(v)) {
      out.push(x);
      if (out.length > MAX_LEN) this.err("MemoryError", "that's too many items for Studiables to run");
    }
    return out;
  }

  // ------------------------------------------------------------ arithmetic

  truthy(v: Val): boolean {
    if (v === null) return false;
    if (typeof v === "boolean") return v;
    if (typeof v === "number") return v !== 0;
    if (typeof v === "bigint") return v !== BigInt(0);
    if (v instanceof PyFloat) return v.v !== 0;
    if (typeof v === "string") return v.length > 0;
    if (v instanceof PyList || v instanceof PyTuple) return v.items.length > 0;
    if (v instanceof PyDict || v instanceof PySet) return v.map.size > 0;
    if (v instanceof PyRange) return v.length > 0;
    if (v instanceof PyInstance) {
      const b = this.dunder(v, "__bool__");
      if (b) return this.truthy(this.callFunc(b, [v], new Map()));
      const l = this.dunder(v, "__len__");
      if (l) return this.truthy(this.callFunc(l, [v], new Map()));
    }
    return true;
  }

  /** An int (or bool) as an int; undefined if it isn't one. */
  intOf(v: Val, op: string): number | bigint | undefined {
    if (typeof v === "boolean") return Number(v);
    if (isInt(v)) return v;
    this.err("TypeError", `unsupported operand type for ${op}: '${typeName(v)}'`);
  }

  numOf(v: Val): number | bigint | PyFloat | null {
    if (typeof v === "boolean") return Number(v);
    if (isInt(v) || v instanceof PyFloat) return v;
    return null;
  }

  binop(op: string, a: Val, b: Val): Val {
    const x = this.numOf(a);
    const y = this.numOf(b);
    if (x !== null && y !== null) return this.arith(op, x, y);
    const da = this.dunder(a, DUNDER[op] ?? "");
    if (da) return this.callFunc(da, [a, b], new Map());
    if (typeof a === "string") {
      if (op === "+" && typeof b === "string") return this.checkLen(a + b);
      if (op === "*" && y !== null && !(y instanceof PyFloat)) return this.checkLen(a.repeat(Math.max(0, Number(y))));
      if (op === "%") return this.percent(a, b);
      if (op === "+") this.err("TypeError", `can only concatenate str (not "${typeName(b)}") to str`);
    }
    if (typeof b === "string" && op === "*" && x !== null && !(x instanceof PyFloat))
      return this.checkLen(b.repeat(Math.max(0, Number(x))));
    if (a instanceof PyList || a instanceof PyTuple) {
      const make = (items: Val[]) => (a instanceof PyList ? this.list(items) : this.tuple(items));
      if (op === "+" && b instanceof (a instanceof PyList ? PyList : PyTuple)) return make([...a.items, ...(b as PyList).items]);
      if (op === "*" && y !== null && !(y instanceof PyFloat)) {
        const n = Math.max(0, Number(y));
        if (n * a.items.length > MAX_LEN) this.err("MemoryError", "that list is too long for Studiables to run");
        const out: Val[] = [];
        for (let i = 0; i < n; i++) out.push(...a.items);
        return make(out);
      }
      if (op === "+") this.err("TypeError", `can only concatenate ${typeName(a)} (not "${typeName(b)}") to ${typeName(a)}`);
    }
    if ((b instanceof PyList || b instanceof PyTuple) && op === "*" && x !== null && !(x instanceof PyFloat)) return this.binop("*", b, a);
    if (a instanceof PySet && b instanceof PySet) {
      const av = [...a.map.values()];
      const inB = (v: Val) => b.map.has(this.key(v));
      if (op === "|") return this.set([...av, ...b.map.values()]);
      if (op === "&") return this.set(av.filter(inB));
      if (op === "-") return this.set(av.filter((v) => !inB(v)));
      if (op === "^") return this.set([...av.filter((v) => !inB(v)), ...[...b.map.values()].filter((v) => !a.map.has(this.key(v)))]);
    }
    if (a instanceof PyDict && b instanceof PyDict && op === "|") {
      const d = this.dict([...a.map.values()]);
      for (const [k, v] of b.map.values()) this.dictSet(d, k, v);
      return d;
    }
    this.err("TypeError", `unsupported operand type(s) for ${op}: '${typeName(a)}' and '${typeName(b)}'`);
  }

  checkLen(s: string) {
    if (s.length > MAX_LEN) this.err("MemoryError", "that string is too long for Studiables to run");
    return s;
  }

  arith(op: string, a: number | bigint | PyFloat, b: number | bigint | PyFloat): Val {
    if (a instanceof PyFloat || b instanceof PyFloat || op === "/") {
      const x = a instanceof PyFloat ? a.v : Number(a);
      const y = b instanceof PyFloat ? b.v : Number(b);
      const anyFloat = a instanceof PyFloat || b instanceof PyFloat;
      switch (op) {
        case "+":
          return new PyFloat(x + y);
        case "-":
          return new PyFloat(x - y);
        case "*":
          return new PyFloat(x * y);
        case "/":
          if (y === 0) this.err("ZeroDivisionError", anyFloat ? "float division by zero" : "division by zero");
          return new PyFloat(x / y);
        case "//":
          if (y === 0) this.err("ZeroDivisionError", "float floor division by zero");
          return new PyFloat(Math.floor(x / y));
        case "%":
          if (y === 0) this.err("ZeroDivisionError", "float modulo");
          return new PyFloat(x - y * Math.floor(x / y));
        case "**": {
          if (x === 0 && y < 0) this.err("ZeroDivisionError", "0.0 cannot be raised to a negative power");
          const r = Math.pow(x, y);
          if (Number.isNaN(r) && x < 0) this.err("ValueError", "a negative number can't be raised to a fractional power here");
          if (!Number.isFinite(r)) this.err("OverflowError", "the result is too large");
          return new PyFloat(r);
        }
      }
      this.err("TypeError", `unsupported operand type(s) for ${op}: 'float' and 'float'`);
    }
    if (typeof a === "number" && typeof b === "number") {
      let r: number | null = null;
      switch (op) {
        case "+":
          r = a + b;
          break;
        case "-":
          r = a - b;
          break;
        case "*":
          r = a * b;
          break;
        case "//":
          if (b === 0) this.err("ZeroDivisionError", "integer division or modulo by zero");
          r = Math.floor(a / b);
          break;
        case "%":
          if (b === 0) this.err("ZeroDivisionError", "integer division or modulo by zero");
          r = ((a % b) + b) % b;
          if (Object.is(r, -0)) r = 0;
          break;
        case "**":
          if (b < 0) {
            if (a === 0) this.err("ZeroDivisionError", "0.0 cannot be raised to a negative power");
            return new PyFloat(Math.pow(a, b));
          }
          r = Math.pow(a, b);
          break;
      }
      if (r !== null && Number.isSafeInteger(r) && !(op === "//" && Math.abs(a) > 2 ** 52)) return r;
    }
    const x = toBig(a as number | bigint);
    const y = toBig(b as number | bigint);
    const zero = BigInt(0);
    switch (op) {
      case "+":
        return norm(x + y);
      case "-":
        return norm(x - y);
      case "*":
        return norm(x * y);
      case "//": {
        if (y === zero) this.err("ZeroDivisionError", "integer division or modulo by zero");
        const q = x / y;
        return norm(q * y !== x && x < zero !== y < zero ? q - BigInt(1) : q);
      }
      case "%": {
        if (y === zero) this.err("ZeroDivisionError", "integer division or modulo by zero");
        const m = x % y;
        return norm(m !== zero && m < zero !== y < zero ? m + y : m);
      }
      case "**": {
        if (y < zero) return new PyFloat(Math.pow(Number(x), Number(y)));
        if (Number(y) * Math.log10(Math.abs(Number(x)) || 1) > 4300)
          this.err("OverflowError", "that number is too big (more than 4300 digits)");
        return norm(x ** y);
      }
      case "&":
        return norm(x & y);
      case "|":
        return norm(x | y);
      case "^":
        return norm(x ^ y);
      case "<<":
        if (y > BigInt(4000)) this.err("OverflowError", "that number is too big");
        return norm(x << y);
      case ">>":
        return norm(x >> y);
    }
    this.err("TypeError", `unsupported operand type(s) for ${op}: 'int' and 'int'`);
  }

  eq(a: Val, b: Val): boolean {
    const x = this.numOf(a);
    const y = this.numOf(b);
    if (x !== null && y !== null) {
      if (typeof x === "bigint" || typeof y === "bigint") {
        if (x instanceof PyFloat || y instanceof PyFloat)
          return Number(x instanceof PyFloat ? x.v : x) === Number(y instanceof PyFloat ? y.v : y);
        return toBig(x) === toBig(y);
      }
      return (x instanceof PyFloat ? x.v : x) === (y instanceof PyFloat ? y.v : y);
    }
    if (typeof a === "string" || typeof b === "string") return a === b;
    if (a === null || b === null) return a === b;
    if ((a instanceof PyList && b instanceof PyList) || (a instanceof PyTuple && b instanceof PyTuple)) {
      return a.items.length === b.items.length && a.items.every((v, i) => this.eq(v, b.items[i]));
    }
    if (a instanceof PyDict && b instanceof PyDict) {
      if (a.map.size !== b.map.size) return false;
      for (const [k, [, v]] of a.map) {
        const o = b.map.get(k);
        if (!o || !this.eq(v, o[1])) return false;
      }
      return true;
    }
    if (a instanceof PySet && b instanceof PySet) return a.map.size === b.map.size && [...a.map.keys()].every((k) => b.map.has(k));
    if (a instanceof PyRange && b instanceof PyRange) return a.start === b.start && a.stop === b.stop && a.step === b.step;
    const d = this.dunder(a, "__eq__");
    if (d) return this.truthy(this.callFunc(d, [a, b], new Map()));
    return a === b;
  }

  /** -1, 0 or 1; a TypeError when they can't be ordered. */
  cmp(a: Val, b: Val, op: string): number {
    const x = this.numOf(a);
    const y = this.numOf(b);
    if (x !== null && y !== null) {
      const xv = x instanceof PyFloat ? x.v : x;
      const yv = y instanceof PyFloat ? y.v : y;
      if (typeof xv === "bigint" || typeof yv === "bigint") {
        if (typeof xv === "number" && !Number.isInteger(xv)) return xv < Number(yv) ? -1 : xv > Number(yv) ? 1 : 0;
        if (typeof yv === "number" && !Number.isInteger(yv)) return Number(xv) < yv ? -1 : Number(xv) > yv ? 1 : 0;
        const bx = toBig(xv as number | bigint);
        const by = toBig(yv as number | bigint);
        return bx < by ? -1 : bx > by ? 1 : 0;
      }
      return xv < yv ? -1 : xv > yv ? 1 : 0;
    }
    if (typeof a === "string" && typeof b === "string") return a < b ? -1 : a > b ? 1 : 0;
    if ((a instanceof PyList && b instanceof PyList) || (a instanceof PyTuple && b instanceof PyTuple)) {
      const n = Math.min(a.items.length, b.items.length);
      for (let i = 0; i < n; i++) {
        if (!this.eq(a.items[i], b.items[i])) return this.cmp(a.items[i], b.items[i], op);
      }
      return a.items.length - b.items.length < 0 ? -1 : a.items.length > b.items.length ? 1 : 0;
    }
    const d = this.dunder(a, "__lt__");
    if (d) {
      if (this.truthy(this.callFunc(d, [a, b], new Map()))) return -1;
      return this.truthy(this.callFunc(d, [b, a], new Map())) ? 1 : 0;
    }
    this.err("TypeError", `'${op}' not supported between instances of '${typeName(a)}' and '${typeName(b)}'`);
  }

  compareOp(op: string, a: Val, b: Val): boolean {
    switch (op) {
      case "==":
        return this.eq(a, b);
      case "!=":
        return !this.eq(a, b);
      case "<":
        return this.cmp(a, b, op) < 0;
      case ">":
        return this.cmp(a, b, op) > 0;
      case "<=":
        return this.cmp(a, b, op) <= 0;
      case ">=":
        return this.cmp(a, b, op) >= 0;
      case "in":
        return this.contains(b, a);
      case "not in":
        return !this.contains(b, a);
      case "is":
        return this.same(a, b);
      case "is not":
        return !this.same(a, b);
    }
    return false;
  }

  same(a: Val, b: Val) {
    if (typeof a === "number" && typeof b === "number") return a === b && Math.abs(a) <= 256;
    return a === b;
  }

  contains(container: Val, v: Val): boolean {
    if (typeof container === "string") {
      if (typeof v !== "string") this.err("TypeError", `'in <string>' requires string as left operand, not ${typeName(v)}`);
      return container.includes(v);
    }
    if (container instanceof PyDict) return container.map.has(this.key(v));
    if (container instanceof PySet) return container.map.has(this.key(v));
    if (container instanceof PyRange) {
      const n = this.numOf(v);
      if (n === null || n instanceof PyFloat) return false;
      const i = Number(n);
      const k = (i - container.start) / container.step;
      return Number.isInteger(k) && k >= 0 && k < container.length;
    }
    const d = this.dunder(container, "__contains__");
    if (d) return this.truthy(this.callFunc(d, [container, v], new Map()));
    for (const x of this.iterate(container)) if (this.eq(x, v)) return true;
    return false;
  }

  // ------------------------------------------------------------ text

  repr(v: Val, seen = new Set<object>()): string {
    if (v === null) return "None";
    if (typeof v === "boolean") return v ? "True" : "False";
    if (isInt(v)) return v.toString();
    if (v instanceof PyFloat) return floatRepr(v.v);
    if (typeof v === "string") return strRepr(v);
    if (typeof v === "object" && seen.has(v)) return v instanceof PyDict ? "{...}" : "[...]";
    const inner = (x: Val) => this.repr(x, new Set([...seen, v as object]));
    if (v instanceof PyList) return "[" + v.items.map(inner).join(", ") + "]";
    if (v instanceof PyTuple) return v.items.length === 1 ? `(${inner(v.items[0])},)` : "(" + v.items.map(inner).join(", ") + ")";
    if (v instanceof PyDict) return "{" + [...v.map.values()].map(([k, x]) => `${inner(k)}: ${inner(x)}`).join(", ") + "}";
    if (v instanceof PySet) return v.map.size ? "{" + setValues(v).map(inner).join(", ") + "}" : "set()";
    if (v instanceof PyRange) return v.step === 1 ? `range(${v.start}, ${v.stop})` : `range(${v.start}, ${v.stop}, ${v.step})`;
    if (v instanceof PyIter)
      return v.label.startsWith("dict_") ? `${v.label}([${v.items.map(inner).join(", ")}])` : `<${v.label} object at ${fakeAddress(v.id)}>`;
    if (v instanceof PyFunc) return `<function ${v.name} at ${fakeAddress(v.id)}>`;
    if (v instanceof PyBuiltin) return v.isType ? `<class '${v.name}'>` : `<built-in function ${v.name}>`;
    if (v instanceof PyBound) return `<bound method ${v.fn.name}>`;
    if (v instanceof PyClass) return `<class '__main__.${v.name}'>`;
    if (v instanceof PyExcType) return `<class '${v.name}'>`;
    if (v instanceof PyModule) return `<module '${v.name}'>`;
    if (v instanceof PyExc) return `${v.type.name}(${v.args.map(inner).join(", ")})`;
    if (v instanceof PyInstance) {
      const r = this.dunder(v, "__repr__");
      if (r) return this.str(this.callFunc(r, [v], new Map()));
      if (v.excArgs) return `${v.cls.name}(${v.excArgs.map(inner).join(", ")})`;
      return `<__main__.${v.cls.name} object at ${fakeAddress(v.id)}>`;
    }
    return String(v);
  }

  str(v: Val): string {
    if (typeof v === "string") return v;
    if (v instanceof PyExc) return v.args.length === 1 ? this.str(v.args[0]) : v.args.length ? this.repr(this.tuple(v.args)) : "";
    if (v instanceof PyInstance) {
      const s = this.dunder(v, "__str__");
      if (s) {
        const r = this.callFunc(s, [v], new Map());
        if (typeof r !== "string") this.err("TypeError", `__str__ returned non-string (type ${typeName(r)})`);
        return r;
      }
      if (v.excArgs) return v.excArgs.length === 1 ? this.str(v.excArgs[0]) : v.excArgs.length ? this.repr(this.tuple(v.excArgs)) : "";
    }
    return this.repr(v);
  }

  /** format(value, spec): what an f-string's {x:.2f} does. */
  format(v: Val, spec: string): string {
    if (!spec) return this.str(v);
    const m = /^(?:(.)?([<>^=]))?([+\- ])?(#)?(0)?(\d+)?([,_])?(?:\.(\d+))?([bcdeEfFgGnosxX%])?$/.exec(spec);
    if (!m) this.err("ValueError", `Invalid format specifier '${spec}'`);
    const [, fillC, alignC, sign, , zero, widthS, group, precS, typeC] = m;
    const prec = precS !== undefined ? Number(precS) : undefined;
    let body: string;
    const n = this.numOf(v);
    let numeric = false;
    if (typeC && "eEfFgGn%".includes(typeC)) {
      if (n === null) this.err("ValueError", `Unknown format code '${typeC}' for object of type '${typeName(v)}'`);
      numeric = true;
      const x = n instanceof PyFloat ? n.v : Number(n);
      const p = prec ?? 6;
      if (typeC === "f" || typeC === "F") body = x.toFixed(p);
      else if (typeC === "%") body = (x * 100).toFixed(p) + "%";
      else if (typeC === "e" || typeC === "E") {
        body = x.toExponential(p).replace(/e([+-])(\d)$/, "e$10$2");
        if (typeC === "E") body = body.toUpperCase();
      } else body = String(Number(x.toPrecision(p || 1)));
    } else if (typeC && "dbxXoc".includes(typeC)) {
      if (n === null || n instanceof PyFloat) this.err("ValueError", `Unknown format code '${typeC}' for object of type '${typeName(v)}'`);
      numeric = true;
      const i = toBig(n as number | bigint);
      if (typeC === "c") body = String.fromCharCode(Number(i));
      else
        body =
          typeC === "d"
            ? i.toString()
            : typeC === "b"
              ? i.toString(2)
              : typeC === "o"
                ? i.toString(8)
                : typeC === "x"
                  ? i.toString(16)
                  : i.toString(16).toUpperCase();
    } else if (n !== null && typeC !== "s") {
      numeric = true;
      if (prec !== undefined && n instanceof PyFloat) body = String(Number(n.v.toPrecision(prec)));
      else body = this.str(v);
    } else {
      body = this.str(v);
      if (prec !== undefined) body = body.slice(0, prec);
    }
    if (numeric && group) {
      const [int, frac] = body.replace("-", "").split(".");
      const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, group);
      body = (body.startsWith("-") ? "-" : "") + grouped + (frac !== undefined ? "." + frac : "");
    }
    if (numeric && sign && !body.startsWith("-")) body = (sign === "+" ? "+" : sign === " " ? " " : "") + body;
    const width = widthS ? Number(widthS) : 0;
    const fill = fillC ?? (zero && !alignC ? "0" : " ");
    const align = alignC ?? (zero ? "=" : numeric ? ">" : "<");
    if (body.length >= width) return body;
    const pad = width - body.length;
    if (align === "<") return body + fill.repeat(pad);
    if (align === ">") return fill.repeat(pad) + body;
    if (align === "^") return fill.repeat(Math.floor(pad / 2)) + body + fill.repeat(Math.ceil(pad / 2));
    const signPart = /^[+\- ]/.test(body) ? body[0] : "";
    return signPart + fill.repeat(pad) + body.slice(signPart.length);
  }

  /** "%d apples" % n: old-style formatting. */
  percent(fmt: string, arg: Val): string {
    const args = arg instanceof PyTuple ? arg.items : [arg];
    let i = 0;
    const out = fmt.replace(
      /%([-+ 0#]*)(\d+)?(?:\.(\d+))?([sdifrx%])/g,
      (_, flags: string, width?: string, prec?: string, type?: string) => {
        if (type === "%") return "%";
        if (i >= args.length) this.err("TypeError", "not enough arguments for format string");
        const v = args[i++];
        const align = flags.includes("-") ? "<" : "";
        const spec = `${align}${flags.includes("0") ? "0" : ""}${width ?? ""}${prec !== undefined ? "." + prec : ""}${type === "i" ? "d" : type === "s" || type === "r" ? "" : type}`;
        return this.format(type === "r" ? this.repr(v) : type === "s" ? this.str(v) : v, spec);
      },
    );
    if (i < args.length) this.err("TypeError", "not all arguments converted during string formatting");
    return out;
  }

  // ------------------------------------------------------------ built-ins

  methods = new Map<string, Map<string, PyBuiltin>>();

  num(v: Val): number {
    const n = this.numOf(v);
    if (n === null) this.err("TypeError", `must be a number, not ${typeName(v)}`);
    return n instanceof PyFloat ? n.v : Number(n);
  }

  sortItems(items: Val[], kw: Kw) {
    const key = kw.get("key");
    const reverse = this.truthy(kw.get("reverse") ?? false);
    const keyed = items.map((v) => ({ v, k: key && key !== null ? this.call(key, [v], new Map()) : v }));
    keyed.sort((a, b) => this.cmp(a.k, b.k, "<"));
    if (reverse) {
      // Python's reverse keeps equal items in their original order.
      keyed.reverse();
      const out: typeof keyed = [];
      for (let i = 0; i < keyed.length;) {
        let j = i;
        while (j + 1 < keyed.length && this.cmp(keyed[j + 1].k, keyed[i].k, "<") === 0) j++;
        out.push(...keyed.slice(i, j + 1).reverse());
        i = j + 1;
      }
      return out.map((x) => x.v);
    }
    return keyed.map((x) => x.v);
  }

  minMax(args: Val[], kw: Kw, sign: 1 | -1, name: string): Val {
    const items = args.length === 1 ? this.items(args[0]) : args;
    if (!items.length) {
      if (kw.has("default")) return kw.get("default")!;
      this.err("ValueError", `${name}() arg is an empty sequence`);
    }
    const key = kw.get("key");
    let best = items[0];
    let bestK = key ? this.call(key, [best], new Map()) : best;
    for (const v of items.slice(1)) {
      const k = key ? this.call(key, [v], new Map()) : v;
      if (this.cmp(k, bestK, sign > 0 ? ">" : "<") * sign > 0) {
        best = v;
        bestK = k;
      }
    }
    return best;
  }

  toInt(v: Val, base?: Val): Val {
    if (base !== undefined) {
      if (typeof v !== "string") this.err("TypeError", "int() can't convert non-string with explicit base");
      const b = Number(this.intOf(base, "int"));
      const s = v.trim().toLowerCase().replace(/_/g, "");
      const digits = b === 16 ? s.replace(/^0x/, "") : b === 2 ? s.replace(/^0b/, "") : b === 8 ? s.replace(/^0o/, "") : s;
      const ok = /^[+-]?[0-9a-z]+$/.test(digits) && [...digits.replace(/^[+-]/, "")].every((c) => parseInt(c, 36) < b);
      if (!ok) this.err("ValueError", `invalid literal for int() with base ${b}: ${strRepr(v)}`);
      return parseInt(digits, b);
    }
    if (typeof v === "boolean") return Number(v);
    if (isInt(v)) return v;
    if (v instanceof PyFloat) {
      if (!Number.isFinite(v.v)) this.err(Number.isNaN(v.v) ? "ValueError" : "OverflowError", "cannot convert float to integer");
      const t = Math.trunc(v.v);
      return Number.isSafeInteger(t) ? t : norm(BigInt(t));
    }
    if (typeof v === "string") {
      const s = v.trim().replace(/_/g, "");
      if (!/^[+-]?\d+$/.test(s)) this.err("ValueError", `invalid literal for int() with base 10: ${strRepr(v)}`);
      return norm(BigInt(s));
    }
    this.err("TypeError", `int() argument must be a string or a number, not '${typeName(v)}'`);
  }

  toFloat(v: Val): PyFloat {
    if (typeof v === "string") {
      const s = v.trim().toLowerCase();
      if (/^[+-]?(inf|infinity)$/.test(s)) return new PyFloat(s.startsWith("-") ? -Infinity : Infinity);
      if (s === "nan") return new PyFloat(NaN);
      if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/.test(s.replace(/_/g, "")))
        this.err("ValueError", `could not convert string to float: ${strRepr(v)}`);
      return new PyFloat(Number(s.replace(/_/g, "")));
    }
    const n = this.numOf(v);
    if (n === null) this.err("TypeError", `float() argument must be a string or a real number, not '${typeName(v)}'`);
    return new PyFloat(n instanceof PyFloat ? n.v : Number(n));
  }

  round(v: Val, nd?: Val): Val {
    const x = this.num(v);
    if (nd === undefined || nd === null) {
      if (isInt(v) || typeof v === "boolean") return Number(v);
      const f = Math.floor(x);
      const d = x - f;
      const r = d > 0.5 ? f + 1 : d < 0.5 ? f : f % 2 === 0 ? f : f + 1;
      return r;
    }
    const n = Number(this.intOf(nd, "round"));
    if (isInt(v)) return n >= 0 ? v : Math.round(Number(v) / 10 ** -n) * 10 ** -n;
    // Python rounds the float's exact binary value (so 2.675 rounds to 2.67), with exact halves to even.
    if (n >= 0 && n <= 60 && Number.isFinite(x)) {
      // toFixed gives the exact decimal expansion: an exact half shows as 5 then zeros.
      const exact = Math.abs(x).toFixed(Math.min(100, n + 40));
      const dot = exact.indexOf(".");
      const rest = exact.slice(dot + 1 + n);
      if (/^50*$/.test(rest)) {
        const kept = exact.slice(0, dot + 1 + n).replace(/\.$/, "");
        const last = Number(kept[kept.length - 1]);
        const down = last % 2 === 0;
        const mag = down ? Number(kept) : Number(kept) + 10 ** -n;
        return new PyFloat(Number((x < 0 ? -mag : mag).toFixed(n)));
      }
    }
    if (n < 0) return new PyFloat(Math.round(x / 10 ** -n) * 10 ** -n);
    return new PyFloat(Number(x.toFixed(Math.min(n, 100))));
  }

  setupBuiltins() {
    const B = this.builtins;
    const def = (name: string, fn: (args: Val[], kw: Kw) => Val, isType = false) => {
      const b = new PyBuiltin(name, fn, isType);
      B.set(name, b);
      return b;
    };
    const arity = (name: string, args: Val[], min: number, max = min) => {
      if (args.length < min || args.length > max) {
        this.err(
          "TypeError",
          min === max
            ? `${name}() takes exactly ${min} argument${min === 1 ? "" : "s"} (${args.length} given)`
            : `${name}() expected ${min === 0 ? "at most" : "at least"} ${args.length < min ? min : max} arguments, got ${args.length}`,
        );
      }
    };
    def("print", (args, kw) => {
      const sep = kw.has("sep") && kw.get("sep") !== null ? this.str(kw.get("sep")!) : " ";
      const end = kw.has("end") && kw.get("end") !== null ? this.str(kw.get("end")!) : "\n";
      this.out += args.map((a) => this.str(a)).join(sep) + end;
      if (this.out.length > 100_000) this.out = this.out.slice(-80_000);
      return null;
    });
    def("input", (args) => {
      if (args.length) this.out += this.str(args[0]);
      if (this.inputPos >= this.inputs.length) this.stop("input");
      const v = this.inputs[this.inputPos++];
      this.out += v + "\n";
      return v;
    });
    def("len", (args) => {
      arity("len", args, 1);
      const v = args[0];
      if (typeof v === "string") return [...v].length;
      if (v instanceof PyList || v instanceof PyTuple) return v.items.length;
      if (v instanceof PyDict || v instanceof PySet) return v.map.size;
      if (v instanceof PyRange) return v.length;
      const d = this.dunder(v, "__len__");
      if (d) return this.callFunc(d, [v], new Map());
      this.err("TypeError", `object of type '${typeName(v)}' has no len()`);
    });
    def("range", (args) => {
      arity("range", args, 1, 3);
      const n = args.map((a) => {
        if (a instanceof PyFloat) this.err("TypeError", "'float' object cannot be interpreted as an integer");
        return Number(this.intOf(a, "range"));
      });
      const [start, stop, step] = n.length === 1 ? [0, n[0], 1] : [n[0], n[1], n[2] ?? 1];
      if (step === 0) this.err("ValueError", "range() arg 3 must not be zero");
      return new PyRange(start, stop, step);
    });
    def("int", (args) => (args.length ? this.toInt(args[0], args[1]) : 0), true);
    def("float", (args) => (args.length ? this.toFloat(args[0]) : new PyFloat(0)), true);
    def("str", (args) => (args.length ? this.str(args[0]) : ""), true);
    def("bool", (args) => (args.length ? this.truthy(args[0]) : false), true);
    def("list", (args) => this.list(args.length ? this.items(args[0]) : []), true);
    def("tuple", (args) => this.tuple(args.length ? this.items(args[0]) : []), true);
    def("set", (args) => this.set(args.length ? this.items(args[0]) : []), true);
    def(
      "dict",
      (args, kw) => {
        const d = this.dict();
        if (args.length) {
          const src = args[0];
          if (src instanceof PyDict) for (const [k, v] of src.map.values()) this.dictSet(d, k, v);
          else
            for (const pair of this.iterate(src)) {
              const kv = this.items(pair);
              if (kv.length !== 2) this.err("ValueError", "dictionary update sequence element has the wrong length");
              this.dictSet(d, kv[0], kv[1]);
            }
        }
        for (const [k, v] of kw) this.dictSet(d, k, v);
        return d;
      },
      true,
    );
    def("type", (args) => {
      arity("type", args, 1);
      const v = args[0];
      if (v instanceof PyInstance) return v.cls;
      if (v instanceof PyExc) return v.type;
      return B.get(typeName(v)) ?? new PyBuiltin(typeName(v), () => null, true);
    });
    def("isinstance", (args) => {
      arity("isinstance", args, 2);
      const [v, t] = args;
      const types = t instanceof PyTuple ? t.items : [t];
      return types.some((ty) => {
        if (ty instanceof PyBuiltin && ty.isType) {
          const n = typeName(v);
          return n === ty.name || (ty.name === "int" && n === "bool");
        }
        if (ty instanceof PyClass && v instanceof PyInstance) return excChain(v.cls).includes(ty.name);
        if (ty instanceof PyExcType)
          return v instanceof PyExc ? excChain(v.type).includes(ty.name) : v instanceof PyInstance && excChain(v.cls).includes(ty.name);
        return false;
      });
    });
    def("abs", (args) => {
      arity("abs", args, 1);
      const n = this.numOf(args[0]);
      if (n === null) {
        const d = this.dunder(args[0], "__abs__");
        if (d) return this.callFunc(d, [args[0]], new Map());
        this.err("TypeError", `bad operand type for abs(): '${typeName(args[0])}'`);
      }
      if (n instanceof PyFloat) return new PyFloat(Math.abs(n.v));
      return typeof n === "bigint" ? (n < BigInt(0) ? -n : n) : Math.abs(n);
    });
    def("min", (args, kw) => this.minMax(args, kw, -1, "min"));
    def("max", (args, kw) => this.minMax(args, kw, 1, "max"));
    def("sum", (args) => {
      let total: Val = args[1] ?? 0;
      for (const v of this.iterate(args[0])) total = this.binop("+", total, v);
      return total;
    });
    def("sorted", (args, kw) => this.list(this.sortItems(this.items(args[0]), kw)));
    def("reversed", (args) => this.iter(this.items(args[0]).reverse(), "list_reverseiterator"));
    def("enumerate", (args, kw) => {
      let i = Number(this.intOf(kw.get("start") ?? args[1] ?? 0, "enumerate"));
      return this.iter(
        this.items(args[0]).map((v) => this.tuple([i++, v])),
        "enumerate",
      );
    });
    def("zip", (args) => {
      const lists = args.map((a) => this.items(a));
      const n = lists.length ? Math.min(...lists.map((l) => l.length)) : 0;
      return this.iter(
        Array.from({ length: n }, (_, i) => this.tuple(lists.map((l) => l[i]))),
        "zip",
      );
    });
    def("map", (args) => {
      const [f, ...its] = args;
      const lists = its.map((a) => this.items(a));
      const n = lists.length ? Math.min(...lists.map((l) => l.length)) : 0;
      return this.iter(
        Array.from({ length: n }, (_, i) =>
          this.call(
            f,
            lists.map((l) => l[i]),
            new Map(),
          ),
        ),
        "map",
      );
    });
    def("filter", (args) => {
      const [f, it] = args;
      return this.iter(
        this.items(it).filter((v) => this.truthy(f === null ? v : this.call(f, [v], new Map()))),
        "filter",
      );
    });
    def("round", (args) => this.round(args[0], args[1]));
    def("pow", (args) => {
      if (args.length === 3) {
        const [b, e, m] = args.map((a) => toBig(this.intOf(a, "pow")!));
        let r = BigInt(1);
        let base = ((b % m) + m) % m;
        let ex = e;
        while (ex > BigInt(0)) {
          if (ex & BigInt(1)) r = (r * base) % m;
          base = (base * base) % m;
          ex >>= BigInt(1);
        }
        return norm(r);
      }
      return this.binop("**", args[0], args[1]);
    });
    def("divmod", (args) => this.tuple([this.binop("//", args[0], args[1]), this.binop("%", args[0], args[1])]));
    def("any", (args) => this.items(args[0]).some((v) => this.truthy(v)));
    def("all", (args) => this.items(args[0]).every((v) => this.truthy(v)));
    def("ord", (args) => {
      const s = args[0];
      if (typeof s !== "string" || [...s].length !== 1)
        this.err("TypeError", `ord() expected a character, but string of length ${typeof s === "string" ? s.length : 0} found`);
      return s.codePointAt(0)!;
    });
    def("chr", (args) => String.fromCodePoint(Number(this.intOf(args[0], "chr"))));
    def("hex", (args) => {
      const i = toBig(this.intOf(args[0], "hex")!);
      return (i < BigInt(0) ? "-0x" : "0x") + (i < BigInt(0) ? -i : i).toString(16);
    });
    def("bin", (args) => {
      const i = toBig(this.intOf(args[0], "bin")!);
      return (i < BigInt(0) ? "-0b" : "0b") + (i < BigInt(0) ? -i : i).toString(2);
    });
    def("oct", (args) => {
      const i = toBig(this.intOf(args[0], "oct")!);
      return (i < BigInt(0) ? "-0o" : "0o") + (i < BigInt(0) ? -i : i).toString(8);
    });
    def("id", (args) => {
      const v = args[0];
      return isHeap(v) ? 140000000 + v.id * 48 : 9000000 + (hashKey(v)?.length ?? 0);
    });
    def("repr", (args) => this.repr(args[0]));
    def("hash", (args) => (this.key(args[0]).length * 2654435761) % 2 ** 31);
    def("iter", (args) => this.iter(this.items(args[0])));
    def("next", (args) => {
      const it = args[0];
      if (!(it instanceof PyIter)) this.err("TypeError", `'${typeName(it)}' object is not an iterator`);
      if (it.pos >= it.items.length) {
        if (args.length > 1) return args[1];
        this.err("StopIteration", "");
      }
      return it.items[it.pos++];
    });
    def("format", (args) => this.format(args[0], args[1] === undefined ? "" : this.str(args[1])));
    def(
      "callable",
      (args) => args[0] instanceof PyFunc || args[0] instanceof PyBuiltin || args[0] instanceof PyBound || args[0] instanceof PyClass,
    );
    def("hasattr", (args) => {
      try {
        this.getAttr(args[0], this.str(args[1]));
        return true;
      } catch (e) {
        if (e instanceof PyError) return false;
        throw e;
      }
    });
    def("getattr", (args) => {
      try {
        return this.getAttr(args[0], this.str(args[1]));
      } catch (e) {
        if (e instanceof PyError && args.length > 2) return args[2];
        throw e;
      }
    });
    def("setattr", (args) => {
      this.setAttr(args[0], this.str(args[1]), args[2]);
      return null;
    });
    def("exit", () => this.stop("work"));
    for (const [name, t] of EXC) B.set(name, t);
    B.set("object", new PyClass(this.id(), "object", null));
    B.set("NotImplemented", null);

    this.setupModules();
    this.setupMethods();
  }

  setupModules() {
    const fn = (name: string, f: (args: Val[], kw: Kw) => Val) => new PyBuiltin(name, f);
    const f1 = (name: string, f: (x: number) => number) => fn(name, (a) => new PyFloat(f(this.num(a[0]))));
    this.modules.set("math", () => {
      const m = new Map<string, Val>([
        ["pi", new PyFloat(Math.PI)],
        ["e", new PyFloat(Math.E)],
        ["tau", new PyFloat(2 * Math.PI)],
        ["inf", new PyFloat(Infinity)],
        ["nan", new PyFloat(NaN)],
        [
          "sqrt",
          fn("sqrt", (a) => {
            const x = this.num(a[0]);
            if (x < 0) this.err("ValueError", "math domain error");
            return new PyFloat(Math.sqrt(x));
          }),
        ],
        ["isqrt", fn("isqrt", (a) => Math.floor(Math.sqrt(this.num(a[0]))))],
        ["floor", fn("floor", (a) => (isInt(a[0]) ? a[0] : this.toInt(new PyFloat(Math.floor(this.num(a[0]))))))],
        ["ceil", fn("ceil", (a) => (isInt(a[0]) ? a[0] : this.toInt(new PyFloat(Math.ceil(this.num(a[0]))))))],
        ["trunc", fn("trunc", (a) => this.toInt(new PyFloat(Math.trunc(this.num(a[0])))))],
        ["fabs", f1("fabs", Math.abs)],
        ["pow", fn("pow", (a) => new PyFloat(Math.pow(this.num(a[0]), this.num(a[1]))))],
        ["exp", f1("exp", Math.exp)],
        [
          "log",
          fn("log", (a) => {
            const x = this.num(a[0]);
            if (x <= 0) this.err("ValueError", "math domain error");
            return new PyFloat(a.length > 1 ? Math.log(x) / Math.log(this.num(a[1])) : Math.log(x));
          }),
        ],
        ["log2", f1("log2", Math.log2)],
        ["log10", f1("log10", Math.log10)],
        ["sin", f1("sin", Math.sin)],
        ["cos", f1("cos", Math.cos)],
        ["tan", f1("tan", Math.tan)],
        ["asin", f1("asin", Math.asin)],
        ["acos", f1("acos", Math.acos)],
        ["atan", f1("atan", Math.atan)],
        ["atan2", fn("atan2", (a) => new PyFloat(Math.atan2(this.num(a[0]), this.num(a[1]))))],
        ["hypot", fn("hypot", (a) => new PyFloat(Math.hypot(...a.map((x) => this.num(x)))))],
        ["radians", f1("radians", (x) => (x * Math.PI) / 180)],
        ["degrees", f1("degrees", (x) => (x * 180) / Math.PI)],
        [
          "gcd",
          fn("gcd", (a) => {
            let [x, y] = a.map((v) => Math.abs(Number(this.intOf(v, "gcd"))));
            while (y) [x, y] = [y, x % y];
            return x;
          }),
        ],
        [
          "factorial",
          fn("factorial", (a) => {
            const n = Number(this.intOf(a[0], "factorial"));
            if (n < 0) this.err("ValueError", "factorial() not defined for negative values");
            if (n > 1500) this.err("OverflowError", "that number is too big");
            let r = BigInt(1);
            for (let i = 2; i <= n; i++) r *= BigInt(i);
            return norm(r);
          }),
        ],
        [
          "isclose",
          fn(
            "isclose",
            (a) => Math.abs(this.num(a[0]) - this.num(a[1])) <= 1e-9 * Math.max(Math.abs(this.num(a[0])), Math.abs(this.num(a[1]))),
          ),
        ],
      ]);
      return new PyModule("math", m);
    });
    this.modules.set("random", () => {
      const r = this.rand;
      const int = (v: Val) => Number(this.intOf(v, "random"));
      return new PyModule(
        "random",
        new Map<string, Val>([
          ["random", fn("random", () => new PyFloat(r()))],
          [
            "randint",
            fn("randint", (a) => {
              const lo = int(a[0]);
              const hi = int(a[1]);
              if (hi < lo) this.err("ValueError", `empty range in randrange(${lo}, ${hi + 1})`);
              return lo + Math.floor(r() * (hi - lo + 1));
            }),
          ],
          [
            "randrange",
            fn("randrange", (a) => {
              const [lo, hi, st] = a.length === 1 ? [0, int(a[0]), 1] : [int(a[0]), int(a[1]), a[2] !== undefined ? int(a[2]) : 1];
              const n = Math.ceil((hi - lo) / st);
              if (n <= 0) this.err("ValueError", "empty range for randrange()");
              return lo + st * Math.floor(r() * n);
            }),
          ],
          ["uniform", fn("uniform", (a) => new PyFloat(this.num(a[0]) + r() * (this.num(a[1]) - this.num(a[0]))))],
          [
            "choice",
            fn("choice", (a) => {
              const items = this.items(a[0]);
              if (!items.length) this.err("IndexError", "Cannot choose from an empty sequence");
              return items[Math.floor(r() * items.length)];
            }),
          ],
          [
            "shuffle",
            fn("shuffle", (a) => {
              const l = a[0];
              if (!(l instanceof PyList)) this.err("TypeError", "shuffle() needs a list");
              for (let i = l.items.length - 1; i > 0; i--) {
                const j = Math.floor(r() * (i + 1));
                [l.items[i], l.items[j]] = [l.items[j], l.items[i]];
              }
              return null;
            }),
          ],
          [
            "sample",
            fn("sample", (a) => {
              const items = this.items(a[0]);
              const k = int(a[1]);
              if (k > items.length) this.err("ValueError", "Sample larger than population or is negative");
              const pool = [...items];
              const out: Val[] = [];
              for (let i = 0; i < k; i++) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
              return this.list(out);
            }),
          ],
          ["seed", fn("seed", () => null)],
        ]),
      );
    });
    this.modules.set("time", () => {
      let t = 1_700_000_000;
      return new PyModule(
        "time",
        new Map<string, Val>([
          ["sleep", fn("sleep", () => null)],
          ["time", fn("time", () => new PyFloat((t += 0.001)))],
        ]),
      );
    });
  }

  setupMethods() {
    const table = (type: string, entries: Record<string, (self: Val, args: Val[], kw: Kw) => Val>) => {
      const m = new Map<string, PyBuiltin>();
      for (const [name, f] of Object.entries(entries)) m.set(name, new PyBuiltin(name, (args, kw) => f(args[0], args.slice(1), kw)));
      this.methods.set(type, m);
    };
    const L = (v: Val) => v as PyList;
    const S = (v: Val) => v as string;
    const D = (v: Val) => v as PyDict;
    const T = (v: Val) => v as PySet;
    const int = (v: Val, what: string) => Number(this.intOf(v, what));
    table("list", {
      append: (s, a) => (L(s).items.push(a[0]), null),
      extend: (s, a) => (L(s).items.push(...this.items(a[0])), null),
      insert: (s, a) => {
        const items = L(s).items;
        let i = int(a[0], "insert");
        if (i < 0) i = Math.max(0, items.length + i);
        items.splice(Math.min(i, items.length), 0, a[1]);
        return null;
      },
      pop: (s, a) => {
        const items = L(s).items;
        if (!items.length) this.err("IndexError", "pop from empty list");
        const i = a.length ? this.normIndex(items.length, a[0], "pop") : items.length - 1;
        return items.splice(i, 1)[0];
      },
      remove: (s, a) => {
        const items = L(s).items;
        const i = items.findIndex((v) => this.eq(v, a[0]));
        if (i < 0) this.err("ValueError", "list.remove(x): x not in list");
        items.splice(i, 1);
        return null;
      },
      index: (s, a) => {
        const i = L(s).items.findIndex((v) => this.eq(v, a[0]));
        if (i < 0) this.err("ValueError", `${this.repr(a[0])} is not in list`);
        return i;
      },
      count: (s, a) => L(s).items.filter((v) => this.eq(v, a[0])).length,
      sort: (s, a, kw) => {
        const sorted = this.sortItems(L(s).items, kw);
        L(s).items.splice(0, sorted.length, ...sorted);
        return null;
      },
      reverse: (s) => (L(s).items.reverse(), null),
      clear: (s) => (L(s).items.splice(0), null),
      copy: (s) => this.list([...L(s).items]),
    });
    table("tuple", {
      count: (s, a) => (s as PyTuple).items.filter((v) => this.eq(v, a[0])).length,
      index: (s, a) => {
        const i = (s as PyTuple).items.findIndex((v) => this.eq(v, a[0]));
        if (i < 0) this.err("ValueError", "tuple.index(x): x not in tuple");
        return i;
      },
    });
    const strip = (s: string, chars: Val | undefined, left: boolean, right: boolean) => {
      const set = chars === undefined || chars === null ? " \t\n\r\x0b\x0c" : this.str(chars);
      let a = 0;
      let b = s.length;
      if (left) while (a < b && set.includes(s[a])) a++;
      if (right) while (b > a && set.includes(s[b - 1])) b--;
      return s.slice(a, b);
    };
    table("str", {
      upper: (s) => S(s).toUpperCase(),
      lower: (s) => S(s).toLowerCase(),
      strip: (s, a) => strip(S(s), a[0], true, true),
      lstrip: (s, a) => strip(S(s), a[0], true, false),
      rstrip: (s, a) => strip(S(s), a[0], false, true),
      split: (s, a, kw) => {
        const sep = kw.get("sep") ?? a[0];
        const max = Number(kw.get("maxsplit") ?? a[1] ?? -1);
        let parts: string[];
        if (sep === undefined || sep === null) {
          parts = S(s).trim().split(/\s+/).filter(Boolean);
          if (max >= 0 && parts.length > max + 1) {
            const words = S(s).trim().split(/(\s+)/);
            const kept: string[] = [];
            let rest = "";
            let count = 0;
            for (let i = 0; i < words.length; i += 2) {
              if (count < max) {
                kept.push(words[i]);
                count++;
              } else {
                rest = words.slice(i).join("");
                break;
              }
            }
            parts = [...kept, rest];
          }
        } else {
          const sp = this.str(sep);
          if (!sp) this.err("ValueError", "empty separator");
          parts = S(s).split(sp);
          if (max >= 0 && parts.length > max + 1) parts = [...parts.slice(0, max), parts.slice(max).join(sp)];
        }
        return this.list(parts);
      },
      splitlines: (s) =>
        this.list(
          S(s)
            .split(/\r?\n/)
            .filter((x, i, arr) => i < arr.length - 1 || x !== ""),
        ),
      join: (s, a) => {
        const items = this.items(a[0]);
        items.forEach((v, i) => {
          if (typeof v !== "string") this.err("TypeError", `sequence item ${i}: expected str instance, ${typeName(v)} found`);
        });
        return this.checkLen(items.join(S(s)));
      },
      replace: (s, a) => {
        const count = a[2] !== undefined ? int(a[2], "replace") : -1;
        const from = this.str(a[0]);
        const to = this.str(a[1]);
        if (count < 0) return this.checkLen(S(s).split(from).join(to));
        let out = S(s);
        let at = 0;
        for (let i = 0; i < count; i++) {
          const j = out.indexOf(from, at);
          if (j < 0) break;
          out = out.slice(0, j) + to + out.slice(j + from.length);
          at = j + to.length;
        }
        return out;
      },
      find: (s, a) => S(s).indexOf(this.str(a[0]), a[1] !== undefined ? int(a[1], "find") : 0),
      rfind: (s, a) => S(s).lastIndexOf(this.str(a[0])),
      index: (s, a) => {
        const i = S(s).indexOf(this.str(a[0]));
        if (i < 0) this.err("ValueError", "substring not found");
        return i;
      },
      count: (s, a) => {
        const sub = this.str(a[0]);
        if (!sub) return S(s).length + 1;
        return S(s).split(sub).length - 1;
      },
      startswith: (s, a) =>
        a[0] instanceof PyTuple ? a[0].items.some((p) => S(s).startsWith(this.str(p))) : S(s).startsWith(this.str(a[0])),
      endswith: (s, a) => (a[0] instanceof PyTuple ? a[0].items.some((p) => S(s).endsWith(this.str(p))) : S(s).endsWith(this.str(a[0]))),
      isdigit: (s) => /^\d+$/.test(S(s)),
      isnumeric: (s) => /^\d+$/.test(S(s)),
      isdecimal: (s) => /^\d+$/.test(S(s)),
      isalpha: (s) => /^[A-Za-z\u00c0-\uffff]+$/.test(S(s)),
      isalnum: (s) => /^[A-Za-z0-9\u00c0-\uffff]+$/.test(S(s)),
      isspace: (s) => /^\s+$/.test(S(s)),
      isupper: (s) => /[A-Z]/.test(S(s)) && S(s) === S(s).toUpperCase(),
      islower: (s) => /[a-z]/.test(S(s)) && S(s) === S(s).toLowerCase(),
      title: (s) =>
        S(s)
          .toLowerCase()
          .replace(/(^|[^A-Za-z])([a-z])/g, (_, p: string, c: string) => p + c.toUpperCase()),
      capitalize: (s) => S(s).charAt(0).toUpperCase() + S(s).slice(1).toLowerCase(),
      swapcase: (s) => [...S(s)].map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join(""),
      center: (s, a) => this.format(S(s), `${a[1] !== undefined ? this.str(a[1]) : " "}^${int(a[0], "center")}`),
      ljust: (s, a) => this.format(S(s), `${a[1] !== undefined ? this.str(a[1]) : " "}<${int(a[0], "ljust")}`),
      rjust: (s, a) => this.format(S(s), `${a[1] !== undefined ? this.str(a[1]) : " "}>${int(a[0], "rjust")}`),
      zfill: (s, a) => {
        const w = int(a[0], "zfill");
        const str = S(s);
        const sign = /^[+-]/.test(str) ? str[0] : "";
        return sign + str.slice(sign.length).padStart(w - sign.length, "0");
      },
      format: (s, a, kw) => {
        let auto = 0;
        return S(s).replace(/\{\{|\}\}|\{([^{}]*)\}/g, (whole, inside?: string) => {
          if (whole === "{{") return "{";
          if (whole === "}}") return "}";
          const [field, spec = ""] = (inside ?? "").split(/:(.*)/s);
          const [name, conv] = field.split("!");
          let v: Val;
          if (name === "") v = a[auto++];
          else if (/^\d+$/.test(name)) v = a[Number(name)];
          else v = kw.get(name) ?? null;
          if (v === undefined) this.err("IndexError", "Replacement index out of range for positional args tuple");
          return this.format(conv === "r" ? this.repr(v) : v, spec);
        });
      },
    });
    table("dict", {
      get: (s, a) => D(s).map.get(this.key(a[0]))?.[1] ?? (a[1] === undefined ? null : a[1]),
      keys: (s) =>
        this.iter(
          [...D(s).map.values()].map(([k]) => k),
          "dict_keys",
        ),
      values: (s) =>
        this.iter(
          [...D(s).map.values()].map(([, v]) => v),
          "dict_values",
        ),
      items: (s) =>
        this.iter(
          [...D(s).map.values()].map(([k, v]) => this.tuple([k, v])),
          "dict_items",
        ),
      pop: (s, a) => {
        const k = this.key(a[0]);
        const hit = D(s).map.get(k);
        if (!hit) {
          if (a.length > 1) return a[1];
          throw this.keyError(a[0]);
        }
        D(s).map.delete(k);
        return hit[1];
      },
      setdefault: (s, a) => {
        const hit = D(s).map.get(this.key(a[0]));
        if (hit) return hit[1];
        const v = a[1] ?? null;
        this.dictSet(D(s), a[0], v);
        return v;
      },
      update: (s, a, kw) => {
        if (a[0] instanceof PyDict) for (const [k, v] of a[0].map.values()) this.dictSet(D(s), k, v);
        for (const [k, v] of kw) this.dictSet(D(s), k, v);
        return null;
      },
      clear: (s) => (D(s).map.clear(), null),
      copy: (s) => this.dict([...D(s).map.values()]),
    });
    table("set", {
      add: (s, a) => (this.setAdd(T(s), a[0]), null),
      remove: (s, a) => {
        if (!T(s).map.delete(this.key(a[0]))) throw this.keyError(a[0]);
        return null;
      },
      discard: (s, a) => (T(s).map.delete(this.key(a[0])), null),
      pop: (s) => {
        const first = T(s).map.entries().next();
        if (first.done) this.err("KeyError", "'pop from an empty set'");
        T(s).map.delete(first.value[0]);
        return first.value[1];
      },
      clear: (s) => (T(s).map.clear(), null),
      union: (s, a) => this.set([...T(s).map.values(), ...a.flatMap((x) => this.items(x))]),
      intersection: (s, a) => {
        const other = this.set(this.items(a[0]));
        return this.set([...T(s).map.values()].filter((v) => other.map.has(this.key(v))));
      },
      difference: (s, a) => {
        const other = this.set(this.items(a[0]));
        return this.set([...T(s).map.values()].filter((v) => !other.map.has(this.key(v))));
      },
      issubset: (s, a) => {
        const other = this.set(this.items(a[0]));
        return [...T(s).map.keys()].every((k) => other.map.has(k));
      },
      copy: (s) => this.set([...T(s).map.values()]),
    });
    table("float", { is_integer: (s) => Number.isInteger((s as PyFloat).v) });
    table("int", {
      bit_length: (s) =>
        toBig(s as number | bigint)
          .toString(2)
          .replace("-", "")
          .replace(/^0$/, "").length,
    });
  }
}

/** Run a program a step at a time. */
export function runTrace(src: string, opts: { inputs?: string[]; maxSteps?: number } = {}): Trace {
  return new Interp(opts.inputs ?? [], opts.maxSteps ?? MAX_STEPS).run(src);
}
