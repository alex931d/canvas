import { MAP_STYLES, type MapStyleName } from "./styles";
/*
 * Orbit: a small language for mind maps, inspired by Lua.
 *
 *   -- A comment
 *   map "Calculus" do
 *     node "Limits" { color = "blue" } do
 *       node "One-sided limits"
 *     end
 *     local rules = { "Power rule", "Product rule", "Chain rule" }
 *     node "Derivatives" do
 *       for _, r in ipairs(rules) do node(r) end
 *     end
 *     node "Integrals" { id = "int" }
 *     link("Derivatives", "int", "undo each other")
 *   end
 *
 * Like Lua: nil, booleans, numbers, strings ("…", '…', [[…]]), tables,
 * local variables, functions, if/elseif/else, while, numeric for and
 * for … in ipairs()/pairs(), and, or, not, .., #, and a small standard
 * library (math, string, table, tostring, tonumber, type, print).
 * Added for mind maps: map (the centre), node (a branch, with an optional
 * options table and a do … end block of children) and link (a line
 * between two nodes, found by id or label).
 *
 * Running a program gives a tree of nodes plus where each node's code is
 * (src), so the visual editor can rewrite the code when a node is renamed,
 * added, recoloured or deleted (./edit.ts). Errors carry their position.
 * Pure TypeScript, no DOM: used by the canvas, the editor and the server.
 */

// ------------------------------------------------------------------ errors

export class OrbitError extends Error {
  constructor(
    message: string,
    readonly from: number,
    readonly to: number,
    readonly line: number,
    readonly col: number,
  ) {
    super(message);
    this.name = "OrbitError";
  }
}

// ------------------------------------------------------------------ lexer

type TokKind = "name" | "kw" | "num" | "str" | "op" | "eof";
type Tok = { kind: TokKind; value: string; num?: number; from: number; to: number; line: number; col: number };

const KEYWORDS = new Set([
  "and",
  "break",
  "do",
  "else",
  "elseif",
  "end",
  "false",
  "for",
  "function",
  "if",
  "in",
  "local",
  "nil",
  "not",
  "or",
  "return",
  "then",
  "true",
  "while",
  "map",
  "node",
]);
const OPS = ["...", "..", "==", "~=", "<=", ">=", "->", "+", "-", "*", "//", "/", "%", "^", "#", "<", ">", "=", "(", ")", "{", "}", "[", "]", ";", ":", ",", "."];

function lex(src: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  let line = 1;
  let lineStart = 0;
  const err = (msg: string, from: number, to = from + 1): never => {
    throw new OrbitError(msg, from, to, line, from - lineStart + 1);
  };
  const newlines = (from: number, to: number) => {
    for (let k = from; k < to; k++) {
      if (src[k] === "\n") {
        line++;
        lineStart = k + 1;
      }
    }
  };
  const longBracket = (at: number): { end: number; content: string } | null => {
    // [[ … ]] or [==[ … ]==]
    const m = /^\[(=*)\[/.exec(src.slice(at, at + 64));
    if (!m) return null;
    const close = `]${m[1]}]`;
    const start = at + m[0].length;
    const end = src.indexOf(close, start);
    if (end < 0) err("This [[ string is never closed with ]]", at, at + m[0].length);
    let content = src.slice(start, end);
    if (content.startsWith("\n")) content = content.slice(1);
    return { end: end + close.length, content };
  };
  while (i < src.length) {
    const c = src[i];
    if (c === "\n") {
      i++;
      line++;
      lineStart = i;
      continue;
    }
    if (c === " " || c === "\t" || c === "\r") {
      i++;
      continue;
    }
    if (c === "-" && src[i + 1] === "-") {
      const lb = src[i + 2] === "[" ? longBracket(i + 2) : null;
      if (lb) {
        newlines(i, lb.end);
        i = lb.end;
      } else {
        while (i < src.length && src[i] !== "\n") i++;
      }
      continue;
    }
    const from = i;
    const col = i - lineStart + 1;
    const tokLine = line;
    if (/[A-Za-z_]/.test(c)) {
      while (i < src.length && /[A-Za-z0-9_]/.test(src[i])) i++;
      const word = src.slice(from, i);
      toks.push({ kind: KEYWORDS.has(word) ? "kw" : "name", value: word, from, to: i, line: tokLine, col });
      continue;
    }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      const m = /^(0[xX][0-9a-fA-F]+|(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?)/.exec(src.slice(i));
      const text = m![0];
      i += text.length;
      toks.push({ kind: "num", value: text, num: Number(text), from, to: i, line: tokLine, col });
      continue;
    }
    if (c === '"' || c === "'") {
      let out = "";
      i++;
      while (true) {
        if (i >= src.length || src[i] === "\n") err("This string is never closed", from, i);
        const ch = src[i];
        if (ch === c) {
          i++;
          break;
        }
        if (ch === "\\") {
          const nx = src[i + 1];
          const map: Record<string, string> = { n: "\n", t: "\t", "\\": "\\", '"': '"', "'": "'", r: "" };
          // Inside $math$, a LaTeX command like \theta or \neq keeps its backslash.
          const inMath = (out.match(/\$/g)?.length ?? 0) % 2 === 1 && /[a-zA-Z]{2}/.test(src.slice(i + 1, i + 3));
          if (nx !== undefined && nx in map && !inMath) {
            out += map[nx];
            i += 2;
            continue;
          }
          // Anything else (like \frac in LaTeX) is kept as written.
          out += "\\";
          i++;
          continue;
        }
        out += ch;
        i++;
      }
      toks.push({ kind: "str", value: out, from, to: i, line: tokLine, col });
      continue;
    }
    if (c === "[" && (src[i + 1] === "[" || src[i + 1] === "=")) {
      const lb = longBracket(i);
      if (lb) {
        newlines(i, lb.end);
        i = lb.end;
        toks.push({ kind: "str", value: lb.content, from, to: i, line: tokLine, col });
        continue;
      }
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) err(`Orbit doesn't know the symbol “${c}”`, i);
    i += op!.length;
    toks.push({ kind: "op", value: op!, from, to: i, line: tokLine, col });
  }
  toks.push({ kind: "eof", value: "", from: src.length, to: src.length, line, col: src.length - lineStart + 1 });
  return toks;
}

// ------------------------------------------------------------------ syntax tree

type Pos = { from: number; to: number; line: number; col: number };

export type Expr = Pos &
  (
    | { k: "nil" }
    | { k: "bool"; v: boolean }
    | { k: "num"; v: number }
    | { k: "str"; v: string }
    | { k: "name"; name: string }
    | { k: "index"; obj: Expr; key: Expr }
    | { k: "call"; fn: Expr; args: Expr[] }
    | { k: "method"; obj: Expr; name: string; args: Expr[] }
    | { k: "func"; params: string[]; body: Block }
    | { k: "table"; fields: { key: Expr | null; value: Expr; keyName?: string; from: number; to: number }[] }
    | { k: "bin"; op: string; a: Expr; b: Expr }
    | { k: "un"; op: string; a: Expr }
  );

type Block = { stmts: Stmt[] };

/** Where a node statement's parts are in the code, for editing it visually. */
export type NodeSyntax = {
  /** The whole statement, from `node` to its last `end` (or options table, or label). */
  from: number;
  to: number;
  line: number;
  /** The label when written as one string literal ("…" or '…'), else null. */
  label: { from: number; to: number } | null;
  /** Just after the label, or after the closing bracket of node(…). */
  argsEnd: number;
  /** The literal options table `{ … }`, if there is one. */
  table: { from: number; to: number; fields: { name: string; from: number; to: number; valueFrom: number; valueTo: number; text: boolean }[] } | null;
  /** Where the block's `end` keyword starts, if it has a `do … end` block. */
  blockEnd: number | null;
  /** The `do` keyword's end, if there's a block. */
  blockStart: number | null;
};

export type Stmt = Pos &
  (
    | { k: "local"; names: string[]; exprs: Expr[] }
    | { k: "assign"; targets: Expr[]; exprs: Expr[] }
    | { k: "call"; expr: Expr }
    | { k: "do"; body: Block }
    | { k: "while"; cond: Expr; body: Block }
    | { k: "if"; clauses: { cond: Expr; body: Block }[]; orElse: Block | null }
    | { k: "numfor"; name: string; start: Expr; limit: Expr; step: Expr | null; body: Block }
    | { k: "genfor"; names: string[]; exprs: Expr[]; body: Block }
    | { k: "function"; target: Expr; local: boolean; name: string; params: string[]; body: Block }
    | { k: "return"; exprs: Expr[] }
    | { k: "break" }
    | { k: "node"; kind: "map" | "node"; args: Expr[]; opts: Expr | null; body: Block | null; syntax: NodeSyntax }
  );

const BIN_PREC: Record<string, [number, number]> = {
  or: [1, 1],
  and: [2, 2],
  "<": [3, 3],
  ">": [3, 3],
  "<=": [3, 3],
  ">=": [3, 3],
  "~=": [3, 3],
  "==": [3, 3],
  "..": [5, 4], // right associative
  "+": [6, 6],
  "-": [6, 6],
  "*": [7, 7],
  "/": [7, 7],
  "//": [7, 7],
  "%": [7, 7],
  "^": [10, 9], // right associative
};
const UNARY_PREC = 8;

class Parser {
  private i = 0;
  constructor(
    private toks: Tok[],
    private src: string,
  ) {}

  private get t() {
    return this.toks[this.i];
  }
  private peek(n = 1) {
    return this.toks[Math.min(this.i + n, this.toks.length - 1)];
  }
  private err(msg: string, tok: Tok = this.t): never {
    throw new OrbitError(msg, tok.from, Math.max(tok.to, tok.from + 1), tok.line, tok.col);
  }
  private is(value: string, kind?: TokKind) {
    return this.t.value === value && (kind ? this.t.kind === kind : this.t.kind === "op" || this.t.kind === "kw");
  }
  private accept(value: string) {
    if (this.is(value)) {
      return this.toks[this.i++];
    }
    return null;
  }
  private expect(value: string, what?: string): Tok {
    const tok = this.accept(value);
    if (!tok) {
      const got = this.t.kind === "eof" ? "the end of the code" : `“${this.t.value}”`;
      this.err(what ?? `Expected “${value}” here, found ${got}`);
    }
    return tok;
  }
  private name(what = "a name"): Tok {
    if (this.t.kind !== "name") this.err(`Expected ${what} here`);
    return this.toks[this.i++];
  }
  private pos(tok: Tok): Pos {
    return { from: tok.from, to: tok.to, line: tok.line, col: tok.col };
  }
  private span(start: Tok): Pos {
    const prev = this.toks[this.i - 1] ?? start;
    return { from: start.from, to: prev.to, line: start.line, col: start.col };
  }

  program(): Block {
    const block = this.block();
    if (this.t.kind !== "eof") this.err(this.t.value === "end" ? "This “end” has nothing to close" : `Didn't expect “${this.t.value}” here`);
    return block;
  }

  private blockEnds() {
    return this.t.kind === "eof" || (this.t.kind === "kw" && ["end", "else", "elseif"].includes(this.t.value));
  }

  private block(): Block {
    const stmts: Stmt[] = [];
    while (!this.blockEnds()) {
      if (this.accept(";")) continue;
      const s = this.statement();
      stmts.push(s);
      if (s.k === "return" || s.k === "break") {
        this.accept(";");
        if (!this.blockEnds()) this.err(`Nothing can come after “${s.k}” in the same block`);
      }
    }
    return { stmts };
  }

  private closeBlock(opener: Tok, word: string) {
    if (!this.is("end")) {
      this.err(`The “${word}” on line ${opener.line} needs an “end”`, this.t.kind === "eof" ? opener : this.t);
    }
    return this.toks[this.i++];
  }

  private statement(): Stmt {
    const start = this.t;
    if (start.kind === "kw") {
      switch (start.value) {
        case "local": {
          this.i++;
          if (this.accept("function")) {
            const n = this.name("the function's name");
            const { params, body } = this.funcBody(start);
            return { k: "function", local: true, name: n.value, target: { k: "name", name: n.value, ...this.pos(n) }, params, body, ...this.span(start) };
          }
          const names = [this.name().value];
          while (this.accept(",")) names.push(this.name().value);
          const exprs = this.accept("=") ? this.exprList() : [];
          return { k: "local", names, exprs, ...this.span(start) };
        }
        case "function": {
          this.i++;
          const n = this.name("the function's name");
          let target: Expr = { k: "name", name: n.value, ...this.pos(n) };
          let full = n.value;
          while (this.accept(".")) {
            const key = this.name();
            full += "." + key.value;
            target = { k: "index", obj: target, key: { k: "str", v: key.value, ...this.pos(key) }, ...this.span(n) };
          }
          const { params, body } = this.funcBody(start);
          return { k: "function", local: false, name: full, target, params, body, ...this.span(start) };
        }
        case "if": {
          this.i++;
          const clauses = [{ cond: this.expr(), body: (this.expect("then", "Expected “then” after the condition"), this.block()) }];
          let orElse: Block | null = null;
          while (true) {
            if (this.accept("elseif")) {
              const cond = this.expr();
              this.expect("then", "Expected “then” after the condition");
              clauses.push({ cond, body: this.block() });
            } else if (this.accept("else")) {
              orElse = this.block();
              this.closeBlock(start, "if");
              break;
            } else {
              this.closeBlock(start, "if");
              break;
            }
          }
          return { k: "if", clauses, orElse, ...this.span(start) };
        }
        case "while": {
          this.i++;
          const cond = this.expr();
          this.expect("do", "Expected “do” after the condition");
          const body = this.block();
          this.closeBlock(start, "while");
          return { k: "while", cond, body, ...this.span(start) };
        }
        case "do": {
          this.i++;
          const body = this.block();
          this.closeBlock(start, "do");
          return { k: "do", body, ...this.span(start) };
        }
        case "for": {
          this.i++;
          const first = this.name("a loop variable");
          if (this.accept("=")) {
            const s = this.expr();
            this.expect(",", "Expected “,” and the end of the count, like for i = 1, 10 do");
            const limit = this.expr();
            const step = this.accept(",") ? this.expr() : null;
            this.expect("do", "Expected “do”");
            const body = this.block();
            this.closeBlock(start, "for");
            return { k: "numfor", name: first.value, start: s, limit, step, body, ...this.span(start) };
          }
          const names = [first.value];
          while (this.accept(",")) names.push(this.name("a loop variable").value);
          this.expect("in", "Expected “=” or “in”, like for i = 1, 10 do or for _, x in ipairs(list) do");
          const exprs = this.exprList();
          this.expect("do", "Expected “do”");
          const body = this.block();
          this.closeBlock(start, "for");
          return { k: "genfor", names, exprs, body, ...this.span(start) };
        }
        case "return": {
          this.i++;
          const exprs = this.blockEnds() || this.is(";") ? [] : this.exprList();
          return { k: "return", exprs, ...this.span(start) };
        }
        case "break":
          this.i++;
          return { k: "break", ...this.pos(start) };
        case "map":
        case "node":
          return this.nodeStatement();
      }
    }
    // An assignment or a call.
    const e = this.suffixed();
    if (this.is("=") || this.is(",")) {
      const targets = [e];
      while (this.accept(",")) targets.push(this.suffixed());
      for (const t of targets) if (t.k !== "name" && t.k !== "index") this.err("You can only give a value to a name or a table field", this.toks[this.i - 1]);
      this.expect("=");
      return { k: "assign", targets, exprs: this.exprList(), ...this.span(start) };
    }
    if (e.k !== "call" && e.k !== "method") {
      this.err(
        e.k === "name" && this.t.kind === "str"
          ? `Did you mean node "${this.t.value}"? Call ${e.name} with brackets: ${e.name}("…")`
          : "This line doesn't do anything: write node \"…\", a call like link(\"A\", \"B\"), or give a variable a value",
        start,
      );
    }
    return { k: "call", expr: e, ...this.span(start) };
  }

  private nodeStatement(): Stmt {
    const kw = this.toks[this.i++];
    const kind = kw.value as "map" | "node";
    let args: Expr[];
    let label: NodeSyntax["label"] = null;
    let argsEnd: number;
    if (this.t.kind === "str") {
      const s = this.toks[this.i++];
      args = [{ k: "str", v: s.value, ...this.pos(s) }];
      argsEnd = s.to;
      if (this.src[s.from] === '"' || this.src[s.from] === "'") label = { from: s.from, to: s.to };
    } else if (this.is("(")) {
      this.i++;
      args = this.is(")") ? [] : this.exprList();
      argsEnd = this.expect(")").to;
      const a = args[0];
      if (args.length === 1 && a?.k === "str" && (this.src[a.from] === '"' || this.src[a.from] === "'")) label = { from: a.from, to: a.to };
    } else {
      this.err(`Write the ${kind === "map" ? "map's title" : "node's label"} after “${kind}”, like ${kind} "Ideas"`);
    }
    let opts: Expr | null = null;
    let table: NodeSyntax["table"] = null;
    if (this.is("{")) {
      const tStart = this.t;
      opts = this.tableExpr();
      if (opts.k === "table") {
        table = {
          from: tStart.from,
          to: opts.to,
          fields: opts.fields
            .filter((f) => f.keyName)
            .map((f) => ({
              name: f.keyName!,
              from: f.from,
              to: f.to,
              valueFrom: f.value.from,
              valueTo: f.value.to,
              text: f.value.k === "str",
            })),
        };
      }
    }
    let body: Block | null = null;
    let blockEnd: number | null = null;
    let blockStart: number | null = null;
    if (this.is("do")) {
      blockStart = this.t.to;
      this.i++;
      body = this.block();
      blockEnd = this.closeBlock(kw, kind).from;
    } else if (kind === "map") {
      this.err(`The map needs its branches inside do … end, like map "Ideas" do … end`);
    }
    const span = this.span(kw);
    return {
      k: "node",
      kind,
      args,
      opts,
      body,
      syntax: { from: span.from, to: span.to, line: span.line, label, argsEnd: argsEnd!, table, blockEnd, blockStart },
      ...span,
    };
  }

  private funcBody(start: Tok) {
    this.expect("(", "Expected “(” and the function's parameters");
    const params: string[] = [];
    if (!this.is(")")) {
      do params.push(this.name("a parameter name").value);
      while (this.accept(","));
    }
    this.expect(")");
    const body = this.block();
    this.closeBlock(start, "function");
    return { params, body };
  }

  private exprList(): Expr[] {
    const list = [this.expr()];
    while (this.accept(",")) list.push(this.expr());
    return list;
  }

  private expr(limit = 0): Expr {
    const start = this.t;
    let left: Expr;
    if ((this.t.kind === "kw" && this.t.value === "not") || (this.t.kind === "op" && (this.t.value === "-" || this.t.value === "#"))) {
      const op = this.toks[this.i++].value;
      const a = this.expr(UNARY_PREC);
      left = { k: "un", op, a, ...this.span(start) };
    } else left = this.simple();
    while (true) {
      const op = this.t.value;
      const prec = (this.t.kind === "op" || this.t.kind === "kw") && BIN_PREC[op];
      if (!prec || prec[0] <= limit) break;
      this.i++;
      const b = this.expr(prec[1]);
      left = { k: "bin", op, a: left, b, ...this.span(start) };
    }
    return left;
  }

  private simple(): Expr {
    const t = this.t;
    switch (t.kind) {
      case "num":
        this.i++;
        return { k: "num", v: t.num!, ...this.pos(t) };
      case "str":
        this.i++;
        return { k: "str", v: t.value, ...this.pos(t) };
      case "kw":
        if (t.value === "nil") return this.i++, { k: "nil", ...this.pos(t) };
        if (t.value === "true" || t.value === "false") return this.i++, { k: "bool", v: t.value === "true", ...this.pos(t) };
        if (t.value === "function") {
          this.i++;
          const { params, body } = this.funcBody(t);
          return { k: "func", params, body, ...this.span(t) };
        }
        break;
      case "op":
        if (t.value === "{") return this.tableExpr();
        break;
    }
    return this.suffixed();
  }

  private primary(): Expr {
    const t = this.t;
    if (t.kind === "name") {
      this.i++;
      return { k: "name", name: t.value, ...this.pos(t) };
    }
    if (this.accept("(")) {
      const e = this.expr();
      this.expect(")");
      return e;
    }
    if (t.kind === "kw" && (t.value === "node" || t.value === "map")) {
      this.err(`“${t.value}” starts a line of its own, like ${t.value} "Ideas"`);
    }
    if (t.kind === "eof") this.err("The code stops in the middle of something");
    this.err(`Didn't expect “${t.value}” here`);
  }

  private suffixed(): Expr {
    const start = this.t;
    let e = this.primary();
    while (true) {
      if (this.accept(".")) {
        const key = this.name("a field name");
        e = { k: "index", obj: e, key: { k: "str", v: key.value, ...this.pos(key) }, ...this.span(start) };
      } else if (this.is("[") && this.t.kind === "op") {
        this.i++;
        const key = this.expr();
        this.expect("]");
        e = { k: "index", obj: e, key, ...this.span(start) };
      } else if (this.accept(":")) {
        const n = this.name("a method name");
        const args = this.callArgs();
        e = { k: "method", obj: e, name: n.value, args, ...this.span(start) };
      } else if (this.is("(") || this.t.kind === "str" || (this.is("{") && this.t.kind === "op")) {
        // Calls on the same line only, like Lua's f "x" and f { … }.
        if (this.t.line !== this.toks[this.i - 1].line && this.is("(")) break;
        const args = this.callArgs();
        e = { k: "call", fn: e, args, ...this.span(start) };
      } else break;
    }
    return e;
  }

  private callArgs(): Expr[] {
    if (this.t.kind === "str") {
      const s = this.toks[this.i++];
      return [{ k: "str", v: s.value, ...this.pos(s) }];
    }
    if (this.is("{")) return [this.tableExpr()];
    this.expect("(");
    const args = this.is(")") ? [] : this.exprList();
    this.expect(")", "Expected “)” to close the call");
    return args;
  }

  private tableExpr(): Expr {
    const start = this.expect("{");
    const fields: Extract<Expr, { k: "table" }>["fields"] = [];
    while (!this.is("}")) {
      const f = this.t;
      if (this.is("[")) {
        this.i++;
        const key = this.expr();
        this.expect("]");
        this.expect("=");
        const value = this.expr();
        fields.push({ key, value, from: f.from, to: value.to });
      } else if (this.t.kind === "name" && this.peek().value === "=" && this.peek().kind === "op") {
        const n = this.toks[this.i];
        this.i += 2;
        const value = this.expr();
        fields.push({ key: { k: "str", v: n.value, ...this.pos(n) }, keyName: n.value, value, from: f.from, to: value.to });
      } else {
        const value = this.expr();
        fields.push({ key: null, value, from: f.from, to: value.to });
      }
      if (!this.accept(",") && !this.accept(";")) break;
    }
    this.expect("}", `The “{” on line ${start.line} needs a “}”`);
    return { k: "table", fields, ...this.span(start) };
  }
}

export function parse(src: string): Block {
  return new Parser(lex(src), src).program();
}

// ------------------------------------------------------------------ values

export class Table {
  readonly hash = new Map<unknown, Value>();
  get(k: Value): Value {
    return this.hash.get(normKey(k)) ?? null;
  }
  set(k: Value, v: Value) {
    const key = normKey(k);
    if (v === null) this.hash.delete(key);
    else this.hash.set(key, v);
  }
  get length() {
    let n = 0;
    while (this.hash.has(n + 1)) n++;
    return n;
  }
}
type Fn = { kind: "fn"; name: string; params: string[]; body: Block; scope: Scope };
type Builtin = { kind: "builtin"; name: string; call: (args: Value[], at: Pos) => Value[] };
type Iter = { kind: "iter"; items: [Value, Value][] };
export type Value = null | boolean | number | string | Table | Fn | Builtin | Iter;

const normKey = (k: Value) => (typeof k === "number" && Object.is(k, -0) ? 0 : k);

function typeOf(v: Value): string {
  if (v === null) return "nil";
  if (typeof v === "boolean") return "boolean";
  if (typeof v === "number") return "number";
  if (typeof v === "string") return "string";
  if (v instanceof Table) return "table";
  return "function";
}

export function toStr(v: Value): string {
  if (v === null) return "nil";
  if (typeof v === "number") {
    if (Number.isInteger(v)) return String(v);
    if (!Number.isFinite(v)) return v > 0 ? "inf" : v < 0 ? "-inf" : "nan";
    return String(Number(v.toPrecision(14)));
  }
  if (typeof v === "string" || typeof v === "boolean") return String(v);
  if (v instanceof Table) return "table";
  return "function";
}

const truthy = (v: Value) => v !== null && v !== false;

class Scope {
  private vars = new Map<string, Value>();
  constructor(readonly parent: Scope | null) {}
  lookup(name: string): Scope | null {
    if (this.vars.has(name)) return this;
    return this.parent ? this.parent.lookup(name) : null;
  }
  get(name: string): Value {
    return this.lookup(name)?.vars.get(name) ?? null;
  }
  declare(name: string, v: Value) {
    this.vars.set(name, v);
  }
  assign(name: string, v: Value) {
    (this.lookup(name) ?? this.root()).vars.set(name, v);
  }
  private root(): Scope {
    return this.parent ? this.parent.root() : this;
  }
}

class BreakSignal {}
class ReturnSignal {
  constructor(readonly values: Value[]) {}
}

// ------------------------------------------------------------------ the map it makes

export const NODE_COLORS = {
  green: "#277c78",
  blue: "#3f6fc4",
  purple: "#7c5cc4",
  red: "#c94736",
  orange: "#d27a2c",
  gold: "#b8962e",
  pink: "#c4508a",
  teal: "#2a9d9a",
  grey: "#6b6a72",
} as const;
export type NodeColorName = keyof typeof NODE_COLORS;
export const NODE_SHAPES = ["pill", "box", "plain", "circle"] as const;
export type NodeShape = (typeof NODE_SHAPES)[number];

export type MapNode = {
  /** Order of creation: stable for the same code. */
  key: number;
  label: string;
  note: string | null;
  /** A colour name or #rrggbb, as written; null to take the branch's colour. */
  color: string | null;
  shape: NodeShape | null;
  /** Which side of the centre a top-level branch goes on; null to balance. */
  side: "left" | "right" | null;
  id: string | null;
  bold: boolean;
  /** Its branch is folded away (only a count of what's in it shows). */
  folded: boolean;
  children: MapNode[];
  depth: number;
  /** Where its code is; null for nodes made by a function or loop more than once. */
  src: NodeSyntax;
  /** How many times its statement ran: more than once means a loop or function made it. */
  runs: number;
};
export type MapLink = { from: MapNode; to: MapNode; label: string | null; color: string | null; at: Pos };
/**
 * How the map is laid out: branches either side (a mind map), a tree growing
 * down, an org chart, rings round the centre (radial), events along a line
 * (timeline), causes along a spine (fishbone), or a Hasse diagram.
 */
export const MAP_LAYOUTS = ["mind", "tree", "org", "radial", "timeline", "fishbone", "hasse"] as const;
export type MapLayoutKind = (typeof MAP_LAYOUTS)[number];
export type MindMap = { root: MapNode; links: MapLink[]; nodes: MapNode[]; output: string[]; layout: MapLayoutKind; style: MapStyleName };

export const LIMITS = { nodes: 600, steps: 300_000, depth: 120, label: 300, output: 200 };

// ------------------------------------------------------------------ interpreter

class Interp {
  steps = 0;
  depth = 0;
  nodes: MapNode[] = [];
  stack: MapNode[] = [];
  root: MapNode | null = null;
  links: { from: Value; to: Value; label: Value; opts: Value; at: Pos }[] = [];
  output: string[] = [];
  runs = new Map<number, number>();
  globals = new Scope(null);
  layout: MapLayoutKind = "mind";
  style: MapStyleName = "classic";

  constructor() {
    this.installStdlib();
  }

  err(msg: string, at: Pos): never {
    throw new OrbitError(msg, at.from, Math.max(at.to, at.from + 1), at.line, at.col);
  }

  private tick(at: Pos) {
    if (++this.steps > LIMITS.steps) this.err("This code runs for too long: is there a loop that never stops?", at);
  }

  private installStdlib() {
    const g = this.globals;
    const fn = (name: string, call: Builtin["call"]): Builtin => ({ kind: "builtin", name, call });
    const num = (v: Value, at: Pos, what: string) => {
      const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
      if (typeof n !== "number" || Number.isNaN(n)) this.err(`${what} needs a number, not ${typeOf(v)}`, at);
      return n;
    };
    const str = (v: Value, at: Pos, what: string) => {
      if (typeof v === "number") return toStr(v);
      if (typeof v !== "string") this.err(`${what} needs a string, not ${typeOf(v)}`, at);
      return v;
    };
    const tbl = (v: Value, at: Pos, what: string) => {
      if (!(v instanceof Table)) this.err(`${what} needs a table, not ${typeOf(v)}`, at);
      return v;
    };
    g.declare(
      "print",
      fn("print", (args) => {
        if (this.output.length < LIMITS.output) this.output.push(args.map(toStr).join("\t"));
        return [];
      }),
    );
    g.declare("tostring", fn("tostring", (a) => [toStr(a[0] ?? null)]));
    g.declare(
      "tonumber",
      fn("tonumber", (a) => {
        const v = a[0] ?? null;
        if (typeof v === "number") return [v];
        if (typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v))) return [Number(v)];
        return [null];
      }),
    );
    g.declare("type", fn("type", (a) => [typeOf(a[0] ?? null)]));
    g.declare(
      "ipairs",
      fn("ipairs", (a, at) => {
        const t = tbl(a[0] ?? null, at, "ipairs");
        const items: [Value, Value][] = [];
        for (let i = 1; t.hash.has(i); i++) items.push([i, t.get(i)]);
        return [{ kind: "iter", items }];
      }),
    );
    g.declare(
      "pairs",
      fn("pairs", (a, at) => {
        const t = tbl(a[0] ?? null, at, "pairs");
        const items: [Value, Value][] = [];
        // Array part first, in order; then the rest as written.
        const n = t.length;
        for (let i = 1; i <= n; i++) items.push([i, t.get(i)]);
        for (const [k, v] of t.hash) if (!(typeof k === "number" && Number.isInteger(k) && k >= 1 && k <= n)) items.push([k as Value, v]);
        return [{ kind: "iter", items }];
      }),
    );
    g.declare(
      "error",
      fn("error", (a, at) => this.err(toStr(a[0] ?? "error"), at)),
    );
    g.declare(
      "link",
      fn("link", (a, at) => {
        if (!this.root) this.err("link(…) goes inside the map, after the nodes it joins", at);
        this.links.push({ from: a[0] ?? null, to: a[1] ?? null, label: a[2] ?? null, opts: a[3] ?? null, at });
        return [];
      }),
    );

    const math = new Table();
    const m1 = (name: string, f: (x: number) => number) => math.set(name, fn(`math.${name}`, (a, at) => [f(num(a[0] ?? null, at, `math.${name}`))]));
    m1("floor", Math.floor);
    m1("ceil", Math.ceil);
    m1("abs", Math.abs);
    m1("sqrt", Math.sqrt);
    m1("sin", Math.sin);
    m1("cos", Math.cos);
    m1("tan", Math.tan);
    m1("exp", Math.exp);
    m1("log", Math.log);
    math.set("max", fn("math.max", (a, at) => [Math.max(...a.map((v) => num(v, at, "math.max")))]));
    math.set("min", fn("math.min", (a, at) => [Math.min(...a.map((v) => num(v, at, "math.min")))]));
    math.set("pi", Math.PI);
    math.set("huge", Infinity);
    g.declare("math", math);

    const string = new Table();
    string.set("upper", fn("string.upper", (a, at) => [str(a[0] ?? null, at, "string.upper").toUpperCase()]));
    string.set("lower", fn("string.lower", (a, at) => [str(a[0] ?? null, at, "string.lower").toLowerCase()]));
    string.set("len", fn("string.len", (a, at) => [str(a[0] ?? null, at, "string.len").length]));
    string.set(
      "rep",
      fn("string.rep", (a, at) => {
        const n = Math.max(0, Math.min(1000, Math.floor(num(a[1] ?? null, at, "string.rep"))));
        return [str(a[0] ?? null, at, "string.rep").repeat(n)];
      }),
    );
    string.set(
      "sub",
      fn("string.sub", (a, at) => {
        const s = str(a[0] ?? null, at, "string.sub");
        const len = s.length;
        let i = a[1] === undefined || a[1] === null ? 1 : Math.floor(num(a[1], at, "string.sub"));
        let j = a[2] === undefined || a[2] === null ? -1 : Math.floor(num(a[2], at, "string.sub"));
        if (i < 0) i = Math.max(len + i + 1, 1);
        else if (i === 0) i = 1;
        if (j < 0) j = len + j + 1;
        else if (j > len) j = len;
        return [i > j ? "" : s.slice(i - 1, j)];
      }),
    );
    string.set(
      "format",
      fn("string.format", (a, at) => {
        const fmt = str(a[0] ?? null, at, "string.format");
        let n = 1;
        const out = fmt.replace(/%(-?\d*)(?:\.(\d+))?([sdfqi%])/g, (_m, width: string, prec: string | undefined, kind: string) => {
          if (kind === "%") return "%";
          const v = a[n++] ?? null;
          let s: string;
          if (kind === "d" || kind === "i") s = String(Math.trunc(num(v, at, "string.format %d")));
          else if (kind === "f") s = num(v, at, "string.format %f").toFixed(prec === undefined ? 6 : Number(prec));
          else if (kind === "q") s = JSON.stringify(toStr(v));
          else s = toStr(v);
          const w = Number(width || 0);
          return Math.abs(w) > s.length ? (w < 0 ? s.padEnd(-w) : s.padStart(w)) : s;
        });
        return [out];
      }),
    );
    g.declare("string", string);

    const table = new Table();
    table.set(
      "insert",
      fn("table.insert", (a, at) => {
        const t = tbl(a[0] ?? null, at, "table.insert");
        if (a.length >= 3) {
          const pos = Math.floor(num(a[1], at, "table.insert"));
          const n = t.length;
          for (let i = n; i >= pos; i--) t.set(i + 1, t.get(i));
          t.set(pos, a[2] ?? null);
        } else t.set(t.length + 1, a[1] ?? null);
        return [];
      }),
    );
    table.set(
      "remove",
      fn("table.remove", (a, at) => {
        const t = tbl(a[0] ?? null, at, "table.remove");
        const n = t.length;
        const pos = a.length >= 2 ? Math.floor(num(a[1], at, "table.remove")) : n;
        const v = t.get(pos);
        for (let i = pos; i < n; i++) t.set(i, t.get(i + 1));
        t.set(n, null);
        return [v];
      }),
    );
    table.set(
      "concat",
      fn("table.concat", (a, at) => {
        const t = tbl(a[0] ?? null, at, "table.concat");
        const sep = a[1] === undefined || a[1] === null ? "" : str(a[1], at, "table.concat");
        const parts: string[] = [];
        for (let i = 1; i <= t.length; i++) parts.push(toStr(t.get(i)));
        return [parts.join(sep)];
      }),
    );
    g.declare("table", table);
  }

  // ---------------------------------------------------------------- statements

  block(b: Block, scope: Scope) {
    for (const s of b.stmts) this.stmt(s, scope);
  }

  private stmt(s: Stmt, scope: Scope) {
    this.tick(s);
    switch (s.k) {
      case "local": {
        const vals = this.evalList(s.exprs, scope);
        s.names.forEach((n, i) => scope.declare(n, vals[i] ?? null));
        return;
      }
      case "assign": {
        const vals = this.evalList(s.exprs, scope);
        s.targets.forEach((t, i) => this.assignTo(t, vals[i] ?? null, scope));
        return;
      }
      case "call":
        this.evalMulti(s.expr, scope);
        return;
      case "do":
        this.block(s.body, new Scope(scope));
        return;
      case "while":
        while (truthy(this.eval(s.cond, scope))) {
          this.tick(s);
          try {
            this.block(s.body, new Scope(scope));
          } catch (e) {
            if (e instanceof BreakSignal) break;
            throw e;
          }
        }
        return;
      case "if": {
        for (const c of s.clauses) {
          if (truthy(this.eval(c.cond, scope))) {
            this.block(c.body, new Scope(scope));
            return;
          }
        }
        if (s.orElse) this.block(s.orElse, new Scope(scope));
        return;
      }
      case "numfor": {
        const start = this.number(this.eval(s.start, scope), s.start, "The loop's start");
        const limit = this.number(this.eval(s.limit, scope), s.limit, "The loop's end");
        const step = s.step ? this.number(this.eval(s.step, scope), s.step, "The loop's step") : 1;
        if (step === 0) this.err("The loop's step can't be 0", s.step ?? s);
        for (let i = start; step > 0 ? i <= limit : i >= limit; i += step) {
          this.tick(s);
          const inner = new Scope(scope);
          inner.declare(s.name, i);
          try {
            this.block(s.body, inner);
          } catch (e) {
            if (e instanceof BreakSignal) break;
            throw e;
          }
        }
        return;
      }
      case "genfor": {
        const it = this.evalList(s.exprs, scope)[0] ?? null;
        if (!it || typeof it !== "object" || !("kind" in it) || it.kind !== "iter") {
          this.err("for … in needs ipairs(list) or pairs(table), like for _, x in ipairs(list) do", s.exprs[0] ?? s);
        }
        for (const [k, v] of (it as Iter).items) {
          this.tick(s);
          const inner = new Scope(scope);
          inner.declare(s.names[0], k);
          if (s.names[1]) inner.declare(s.names[1], v);
          try {
            this.block(s.body, inner);
          } catch (e) {
            if (e instanceof BreakSignal) break;
            throw e;
          }
        }
        return;
      }
      case "function": {
        const f: Fn = { kind: "fn", name: s.name, params: s.params, body: s.body, scope };
        if (s.local) {
          scope.declare(s.name, f);
          f.scope = scope;
        } else this.assignTo(s.target, f, scope);
        return;
      }
      case "return":
        throw new ReturnSignal(this.evalList(s.exprs, scope));
      case "break":
        throw new BreakSignal();
      case "node":
        this.node(s, scope);
        return;
    }
  }

  private node(s: Extract<Stmt, { k: "node" }>, scope: Scope) {
    const args = this.evalList(s.args, scope);
    const labelV = args[0] ?? null;
    if (labelV === null) this.err(`This ${s.kind} needs a label`, s);
    if (typeof labelV !== "string" && typeof labelV !== "number") this.err(`A ${s.kind}'s label must be text, not ${typeOf(labelV)}`, s.args[0] ?? s);
    const label = toStr(labelV).slice(0, LIMITS.label);

    let optsV: Value = args[1] ?? null;
    if (s.opts) {
      const lit = this.eval(s.opts, scope);
      if (optsV instanceof Table && lit instanceof Table) for (const [k, v] of lit.hash) optsV.set(k as Value, v);
      else optsV = lit;
    }
    if (optsV !== null && !(optsV instanceof Table)) this.err("A node's options go in a table, like { color = \"blue\" }", s.opts ?? s);

    if (s.kind === "map") {
      if (this.root) this.err("There can only be one map: put the other ideas inside it as nodes", s);
      if (this.stack.length) this.err("map goes at the top, around everything else", s);
    } else if (!this.stack.length) {
      this.err(this.root ? "This node is outside the map: move it before the map's “end”" : "Start with map \"Title\" do … end, and put the nodes inside it", s);
    }
    if (this.nodes.length >= LIMITS.nodes) this.err(`A mind map can have up to ${LIMITS.nodes} nodes`, s);

    const runs = (this.runs.get(s.from) ?? 0) + 1;
    this.runs.set(s.from, runs);
    const parent = this.stack[this.stack.length - 1];
    const n: MapNode = {
      key: this.nodes.length,
      label,
      note: null,
      color: null,
      shape: null,
      side: null,
      id: null,
      bold: false,
      folded: false,
      children: [],
      depth: parent ? parent.depth + 1 : 0,
      src: s.syntax,
      runs,
    };
    if (optsV instanceof Table) this.applyOptions(n, optsV, s.opts ?? s);
    this.nodes.push(n);
    if (parent) parent.children.push(n);
    else this.root = n;

    if (s.body) {
      this.stack.push(n);
      try {
        this.block(s.body, new Scope(scope));
      } finally {
        this.stack.pop();
      }
    }
  }

  private applyOptions(n: MapNode, t: Table, at: Pos) {
    for (const [k, v] of t.hash) {
      switch (k) {
        case "color":
          if (typeof v !== "string" || !(v in NODE_COLORS || /^#[0-9a-fA-F]{6}$/.test(v))) {
            this.err(`Colours are ${Object.keys(NODE_COLORS).join(", ")}, or like "#3f6fc4"`, at);
          }
          n.color = v as string;
          break;
        case "shape":
          if (typeof v !== "string" || !(NODE_SHAPES as readonly string[]).includes(v)) this.err(`Shapes are ${NODE_SHAPES.join(", ")}`, at);
          n.shape = v as NodeShape;
          break;
        case "note":
          n.note = toStr(v).slice(0, LIMITS.label);
          break;
        case "id":
          n.id = toStr(v);
          break;
        case "side":
          if (v !== "left" && v !== "right") this.err('side is "left" or "right"', at);
          n.side = v as "left" | "right";
          break;
        case "bold":
          n.bold = truthy(v);
          break;
        case "style":
          if (n.depth !== 0) this.err('Only the map has a style: put it in map "…" { style = "chalk" }', at);
          if (typeof v !== "string" || !(MAP_STYLES as readonly string[]).includes(v)) this.err(`style is ${MAP_STYLES.map((l) => `"${l}"`).join(", ").replace(/, ([^,]*)$/, " or $1")}`, at);
          this.style = v as MapStyleName;
          break;
        case "folded":
          n.folded = truthy(v);
          break;
        case "layout":
          if (n.depth !== 0) this.err("Only the map has a layout: put it in map \"…\" { layout = \"tree\" }", at);
          if (typeof v !== "string" || !(MAP_LAYOUTS as readonly string[]).includes(v)) this.err(`layout is ${MAP_LAYOUTS.map((l) => `"${l}"`).join(", ").replace(/, ([^,]*)$/, " or $1")}`, at);
          this.layout = v as MapLayoutKind;
          break;
        default:
          this.err(`A ${n.depth === 0 ? "map" : "node"} has no option “${toStr(k as Value)}”: use color, shape, note, id, side, bold or folded${n.depth === 0 ? ", or layout and style" : ""}`, at);
      }
    }
  }

  private assignTo(t: Expr, v: Value, scope: Scope) {
    if (t.k === "name") scope.assign(t.name, v);
    else if (t.k === "index") {
      const obj = this.eval(t.obj, scope);
      if (!(obj instanceof Table)) this.err(`Can't set a field on ${typeOf(obj)}`, t.obj);
      const key = this.eval(t.key, scope);
      if (key === null) this.err("A table key can't be nil", t.key);
      obj.set(key, v);
    }
  }

  // ---------------------------------------------------------------- expressions

  private number(v: Value, at: Pos, what: string): number {
    if (typeof v === "number") return v;
    if (typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v))) return Number(v);
    this.err(`${what} must be a number, not ${typeOf(v)}`, at);
  }

  evalList(exprs: Expr[], scope: Scope): Value[] {
    const out: Value[] = [];
    exprs.forEach((e, i) => {
      if (i === exprs.length - 1) out.push(...this.evalMulti(e, scope));
      else out.push(this.eval(e, scope));
    });
    return out;
  }

  /** Every value a call returns (other expressions give one). */
  private evalMulti(e: Expr, scope: Scope): Value[] {
    if (e.k === "call" || e.k === "method") {
      let fn: Value;
      let args: Value[];
      if (e.k === "method") {
        const obj = this.eval(e.obj, scope);
        if (typeof obj === "string") {
          const lib = this.globals.get("string") as Table;
          fn = lib.get(e.name);
          args = [obj, ...this.evalList(e.args, scope)];
        } else if (obj instanceof Table) {
          fn = obj.get(e.name);
          args = [obj, ...this.evalList(e.args, scope)];
        } else this.err(`Can't call :${e.name} on ${typeOf(obj)}`, e.obj);
        if (fn === null) this.err(`There's no method “${e.name}”`, e);
      } else {
        fn = this.eval(e.fn, scope);
        args = this.evalList(e.args, scope);
        if (fn === null) {
          const name = e.fn.k === "name" ? e.fn.name : "this";
          const meant = e.fn.k === "name" ? ["node", "map", "link", "print"].find((w) => nearly(name, w)) : undefined;
          if (meant) {
            const first = args[0];
            this.err(`There's no “${name}”: did you mean ${meant}${typeof first === "string" && meant !== "link" ? ` ${JSON.stringify(first)}` : "(…)"}?`, e.fn);
          }
          this.err(`${name} isn't a function${e.fn.k === "name" ? " (is it spelt right, or defined further down?)" : ""}`, e.fn);
        }
      }
      return this.call(fn!, args!, e);
    }
    return [this.eval(e, scope)];
  }

  call(fn: Value, args: Value[], at: Pos): Value[] {
    if (fn && typeof fn === "object" && "kind" in fn) {
      if (fn.kind === "builtin") return fn.call(args, at);
      if (fn.kind === "fn") {
        if (++this.depth > LIMITS.depth) this.err("Too many calls inside calls: does a function call itself forever?", at);
        const scope = new Scope(fn.scope);
        fn.params.forEach((p, i) => scope.declare(p, args[i] ?? null));
        try {
          this.block(fn.body, scope);
          return [];
        } catch (e) {
          if (e instanceof ReturnSignal) return e.values;
          if (e instanceof BreakSignal) this.err("break is only for loops", at);
          throw e;
        } finally {
          this.depth--;
        }
      }
    }
    this.err(`Can't call ${typeOf(fn)}`, at);
  }

  eval(e: Expr, scope: Scope): Value {
    switch (e.k) {
      case "nil":
        return null;
      case "bool":
      case "num":
      case "str":
        return e.v;
      case "name":
        return scope.get(e.name);
      case "index": {
        const obj = this.eval(e.obj, scope);
        const key = this.eval(e.key, scope);
        if (obj instanceof Table) return obj.get(key);
        if (typeof obj === "string" && typeof key === "string") return (this.globals.get("string") as Table).get(key);
        this.err(`Can't look up “${toStr(key)}” in ${typeOf(obj)}${e.obj.k === "name" ? ` (${e.obj.name} is ${typeOf(obj)})` : ""}`, e);
      }
      // falls through (unreachable)
      case "call":
      case "method":
        return this.evalMulti(e, scope)[0] ?? null;
      case "func":
        return { kind: "fn", name: "function", params: e.params, body: e.body, scope };
      case "table": {
        const t = new Table();
        let n = 1;
        e.fields.forEach((f, i) => {
          if (f.key) {
            const key = this.eval(f.key, scope);
            if (key === null) this.err("A table key can't be nil", f.key);
            t.set(key, this.eval(f.value, scope));
          } else if (i === e.fields.length - 1) {
            for (const v of this.evalMulti(f.value, scope)) t.set(n++, v);
          } else t.set(n++, this.eval(f.value, scope));
        });
        return t;
      }
      case "un": {
        const a = this.eval(e.a, scope);
        if (e.op === "not") return !truthy(a);
        if (e.op === "-") return -this.number(a, e.a, "Minus");
        if (typeof a === "string") return a.length;
        if (a instanceof Table) return a.length;
        this.err(`# needs a string or a table, not ${typeOf(a)}`, e.a);
      }
      // falls through (unreachable)
      case "bin": {
        if (e.op === "and") {
          const a = this.eval(e.a, scope);
          return truthy(a) ? this.eval(e.b, scope) : a;
        }
        if (e.op === "or") {
          const a = this.eval(e.a, scope);
          return truthy(a) ? a : this.eval(e.b, scope);
        }
        const a = this.eval(e.a, scope);
        const b = this.eval(e.b, scope);
        switch (e.op) {
          case "..": {
            const ok = (v: Value) => typeof v === "string" || typeof v === "number";
            if (!ok(a)) this.err(`Can't join ${typeOf(a)} with ..`, e.a);
            if (!ok(b)) this.err(`Can't join ${typeOf(b)} with ..`, e.b);
            return toStr(a) + toStr(b);
          }
          case "==":
            return a === b;
          case "~=":
            return a !== b;
          case "<":
          case ">":
          case "<=":
          case ">=": {
            if (!((typeof a === "number" && typeof b === "number") || (typeof a === "string" && typeof b === "string"))) {
              this.err(`Can't compare ${typeOf(a)} with ${typeOf(b)}`, e);
            }
            const x = a as number | string;
            const y = b as number | string;
            return e.op === "<" ? x < y : e.op === ">" ? x > y : e.op === "<=" ? x <= y : x >= y;
          }
        }
        const x = this.number(a, e.a, `“${e.op}”`);
        const y = this.number(b, e.b, `“${e.op}”`);
        switch (e.op) {
          case "+":
            return x + y;
          case "-":
            return x - y;
          case "*":
            return x * y;
          case "/":
            return x / y;
          case "//":
            return Math.floor(x / y);
          case "%":
            return x - Math.floor(x / y) * y;
          case "^":
            return x ** y;
        }
        this.err(`Unknown operator ${e.op}`, e);
      }
    }
  }
}

// ------------------------------------------------------------------ running

/** One letter added, missing, changed or swapped, case aside. */
function nearly(a: string, b: string) {
  a = a.toLowerCase();
  if (a === b || Math.abs(a.length - b.length) > 1) return a === b;
  let i = 0;
  while (i < Math.min(a.length, b.length) && a[i] === b[i]) i++;
  const rest = (x: string, y: string) => x === y;
  return (
    rest(a.slice(i + 1), b.slice(i + 1)) ||
    rest(a.slice(i), b.slice(i + 1)) ||
    rest(a.slice(i + 1), b.slice(i)) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(a.slice(i + 2), b.slice(i + 2)))
  );
}

export type RunResult = { ok: true; map: MindMap } | { ok: false; error: OrbitError };

/** Run Orbit code into a mind map, or the first error in it. */
export function run(src: string): RunResult {
  try {
    const program = parse(src);
    const it: Interp = new Interp();
    try {
      it.block(program, new Scope(it.globals));
    } catch (e) {
      if (e instanceof BreakSignal) throw new OrbitError("break is only for loops", 0, 1, 1, 1);
      if (e instanceof ReturnSignal) {
        /* a return at the top level just stops */
      } else throw e;
    }
    if (!it.root) throw new OrbitError('Start with map "Title" do … end, and put the nodes inside it', 0, Math.min(src.length, 1), 1, 1);
    const root = it.root;
    // A statement that ran again later (a loop's next turn) makes all its nodes "made more than once".
    for (const n of it.nodes) n.runs = it.runs.get(n.src.from) ?? 1;
    // Links: by id first, then by label (which must be unique).
    const find = (v: Value, at: Pos): MapNode => {
      if (typeof v !== "string" && typeof v !== "number") it.err("link(…) joins two nodes, named by id or label: link(\"A\", \"B\")", at);
      const key = toStr(v);
      const byId = it.nodes.find((n) => n.id === key);
      if (byId) return byId;
      const byLabel = it.nodes.filter((n) => n.label === key);
      if (byLabel.length === 1) return byLabel[0];
      if (byLabel.length > 1) it.err(`More than one node is called “${key}”: give one an id, like { id = "${key.toLowerCase().replace(/\W+/g, "-")}" }`, at);
      return it.err(`There's no node “${key}” to link`, at);
    };
    const links: MapLink[] = it.links.map((l) => {
      const from = find(l.from, l.at);
      const to = find(l.to, l.at);
      let color: string | null = null;
      if (l.opts instanceof Table) {
        const c = l.opts.get("color");
        if (typeof c === "string" && (c in NODE_COLORS || /^#[0-9a-fA-F]{6}$/.test(c))) color = c;
      }
      return { from, to, label: l.label === null ? null : toStr(l.label).slice(0, LIMITS.label), color, at: l.at };
    });
    return { ok: true, map: { root, links, nodes: it.nodes, output: it.output, layout: it.layout, style: it.style } };
  } catch (e) {
    if (e instanceof OrbitError) return { ok: false, error: e };
    if (e instanceof RangeError) return { ok: false, error: new OrbitError("This code goes too deep (a function calling itself?)", 0, 1, 1, 1) };
    throw e;
  }
}

/** A colour name or hex as a hex colour. */
export function colorOf(c: string | null | undefined): string | null {
  if (!c) return null;
  return c in NODE_COLORS ? NODE_COLORS[c as NodeColorName] : /^#[0-9a-fA-F]{6}$/.test(c) ? c : null;
}

/** A starting map for a new mind map. */
export function starterCode(title = "My topic") {
  return `-- A mind map in Orbit. Edit the code, or the map on the right.
map ${JSON.stringify(title)} do
  node "First idea" do
    node "A detail"
  end
  node "Second idea"
  node "Third idea"
end
`;
}
