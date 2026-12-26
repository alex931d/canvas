import type { Param, Stmt, Expr } from "./parser";

/*
 * Python's values in Studiables' own small Python. Ints are JS numbers,
 * becoming BigInts when they outgrow 2^53; floats are wrapped so 3.0 stays
 * 3.0. Lists, tuples, dicts, sets and objects carry an id: that's how the
 * board shows two names pointing at the same list.
 */

export class PyFloat {
  constructor(public v: number) {}
}

export class Scope {
  vars = new Map<string, Val>();
  /** Names a function assigns to (its locals), for UnboundLocalError. */
  locals?: Set<string>;
  globals?: Set<string>;
  nonlocals?: Set<string>;
  /** A class body's scope: its names become the class's attributes, and methods can't see them. */
  isClass?: boolean;
  constructor(public parent: Scope | null) {}
}

export class PyList {
  constructor(
    public id: number,
    public items: Val[],
  ) {}
}
export class PyTuple {
  constructor(
    public id: number,
    public items: Val[],
  ) {}
}
/** Keys are kept by a key string, so 1, 1.0 and True are the same key, as in Python. */
export class PyDict {
  map = new Map<string, [Val, Val]>();
  constructor(public id: number) {}
}
export class PySet {
  map = new Map<string, Val>();
  constructor(public id: number) {}
}
/** What map, zip, enumerate, a generator expression or dict.keys() gives: worked out at once. */
export class PyIter {
  pos = 0;
  constructor(
    public id: number,
    public items: Val[],
    public label = "iterator",
  ) {}
}
export class PyRange {
  constructor(
    public start: number,
    public stop: number,
    public step: number,
  ) {}
  get length() {
    const n = this.step > 0 ? Math.ceil((this.stop - this.start) / this.step) : Math.ceil((this.start - this.stop) / -this.step);
    return Math.max(0, n);
  }
  at(i: number) {
    return this.start + i * this.step;
  }
}
export class PyFunc {
  constructor(
    public id: number,
    public name: string,
    public params: Param[],
    public defaults: (Val | undefined)[],
    public body: Stmt[] | Expr,
    public scope: Scope,
    public line: number,
    public locals: Set<string>,
    public globals: Set<string>,
    public nonlocals: Set<string>,
  ) {}
}
export type Kw = Map<string, Val>;
export class PyBuiltin {
  constructor(
    public name: string,
    public fn: (args: Val[], kw: Kw) => Val,
    /** A type (int, str, list…): type(x) gives it back, isinstance checks it. */
    public isType = false,
  ) {}
}
export class PyClass {
  attrs = new Map<string, Val>();
  constructor(
    public id: number,
    public name: string,
    public base: PyClass | PyExcType | null,
  ) {}
}
export class PyInstance {
  fields = new Map<string, Val>();
  /** For instances of an exception class: what it was made with. */
  excArgs?: Val[];
  constructor(
    public id: number,
    public cls: PyClass,
  ) {}
}
export class PyBound {
  constructor(
    public self: Val,
    public fn: PyFunc | PyBuiltin,
  ) {}
}
export class PyModule {
  constructor(
    public name: string,
    public attrs: Map<string, Val>,
  ) {}
}
/** A built-in exception type: ValueError, IndexError… */
export class PyExcType {
  constructor(
    public name: string,
    public base: PyExcType | null,
  ) {}
}
/** A raised (or caught) built-in exception. */
export class PyExc {
  constructor(
    public type: PyExcType,
    public args: Val[],
  ) {}
}

export type Val =
  | number
  | bigint
  | PyFloat
  | string
  | boolean
  | null
  | PyList
  | PyTuple
  | PyDict
  | PySet
  | PyIter
  | PyRange
  | PyFunc
  | PyBuiltin
  | PyClass
  | PyInstance
  | PyBound
  | PyModule
  | PyExcType
  | PyExc;

/** Something the board draws as an object of its own, with arrows to it. */
export type HeapObj = PyList | PyTuple | PyDict | PySet | PyInstance | PyIter;
export const isHeap = (v: Val): v is HeapObj =>
  v instanceof PyList ||
  v instanceof PyTuple ||
  v instanceof PyDict ||
  v instanceof PySet ||
  v instanceof PyInstance ||
  v instanceof PyIter;

export const isInt = (v: Val): v is number | bigint => typeof v === "number" || typeof v === "bigint";

/** Python's type name for a value, as in error messages. */
export function typeName(v: Val): string {
  if (v === null) return "NoneType";
  if (typeof v === "boolean") return "bool";
  if (isInt(v)) return "int";
  if (v instanceof PyFloat) return "float";
  if (typeof v === "string") return "str";
  if (v instanceof PyList) return "list";
  if (v instanceof PyTuple) return "tuple";
  if (v instanceof PyDict) return "dict";
  if (v instanceof PySet) return "set";
  if (v instanceof PyRange) return "range";
  if (v instanceof PyIter) return v.label;
  if (v instanceof PyFunc) return "function";
  if (v instanceof PyBuiltin) return v.isType ? "type" : "builtin_function_or_method";
  if (v instanceof PyBound) return "method";
  if (v instanceof PyClass || v instanceof PyExcType) return "type";
  if (v instanceof PyInstance) return v.cls.name;
  if (v instanceof PyModule) return "module";
  if (v instanceof PyExc) return v.type.name;
  return "object";
}

/** The key a dict or set keeps a value under; null when it can't be a key. */
export function hashKey(v: Val): string | null {
  if (v === null) return "N";
  if (typeof v === "boolean") return "n:" + (v ? 1 : 0);
  if (typeof v === "number") return "n:" + v;
  if (typeof v === "bigint") return "n:" + v.toString();
  if (v instanceof PyFloat) return "n:" + (Number.isInteger(v.v) ? BigInt(v.v).toString() : String(v.v));
  if (typeof v === "string") return "s:" + v;
  if (v instanceof PyTuple) {
    const parts = v.items.map(hashKey);
    return parts.includes(null) ? null : "t:(" + parts.join(",") + ")";
  }
  if (v instanceof PyInstance || v instanceof PyClass || v instanceof PyFunc || v instanceof PyBuiltin) return "o:" + objectKey(v);
  if (v instanceof PyRange) return `r:${v.start},${v.stop},${v.step}`;
  return null;
}
const keys = new WeakMap<object, number>();
let nextKey = 1;
function objectKey(o: object) {
  let k = keys.get(o);
  if (!k) keys.set(o, (k = nextKey++));
  return k;
}

/** Python's repr of a float: 3.0, 0.1, 1e-07, inf. */
export function floatRepr(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x > 0 ? "inf" : "-inf";
  if (Object.is(x, -0)) return "-0.0";
  if (Number.isInteger(x) && Math.abs(x) < 1e16) return x.toFixed(1);
  let s = String(x);
  if (Math.abs(x) >= 1e16 && !s.includes("e")) s = x.toExponential();
  return s.replace(/e([+-])(\d)$/, "e$10$2");
}

export function strRepr(s: string): string {
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = q;
  for (const c of s) {
    if (c === "\\") out += "\\\\";
    else if (c === q) out += "\\" + q;
    else if (c === "\n") out += "\\n";
    else if (c === "\t") out += "\\t";
    else if (c === "\r") out += "\\r";
    else if (c < " ") out += "\\x" + c.charCodeAt(0).toString(16).padStart(2, "0");
    else out += c;
  }
  return out + q;
}

export const fakeAddress = (id: number) => "0x7f3a" + (0x10000 + id * 48).toString(16).padStart(8, "0");
