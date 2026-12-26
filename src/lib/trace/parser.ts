import { PySyntaxError, tokenize, unescapePy, type Tok } from "./lexer";

/*
 * Python's grammar, for the subset Studiables runs: statements (assignments,
 * if / while / for, def, class, return, try, import…) and expressions with
 * Python's precedence, comprehensions, slices, f-strings and lambdas.
 */

export type Expr =
  | { k: "num"; v: number; float: boolean; line: number }
  | { k: "str"; v: string; line: number }
  | { k: "fstr"; parts: (string | { e: Expr; spec: string; conv: string })[]; line: number }
  | { k: "const"; v: true | false | null; line: number }
  | { k: "name"; id: string; line: number }
  | { k: "list" | "tuple" | "set"; items: Expr[]; line: number }
  | { k: "dict"; keys: Expr[]; values: Expr[]; line: number }
  | {
      k: "comp";
      kind: "list" | "set" | "gen" | "dict";
      elt: Expr;
      value?: Expr;
      gens: { target: Expr; iter: Expr; ifs: Expr[] }[];
      line: number;
    }
  | { k: "bin"; op: string; l: Expr; r: Expr; line: number }
  | { k: "unary"; op: string; e: Expr; line: number }
  | { k: "bool"; op: "and" | "or"; l: Expr; r: Expr; line: number }
  | { k: "cmp"; first: Expr; ops: string[]; rest: Expr[]; line: number }
  | { k: "ifexp"; test: Expr; body: Expr; orelse: Expr; line: number }
  | { k: "call"; fn: Expr; args: Expr[]; kwargs: { name: string; value: Expr }[]; star?: Expr; line: number }
  | { k: "attr"; obj: Expr; name: string; line: number }
  | { k: "index"; obj: Expr; index: Expr; line: number }
  | { k: "slice"; lo?: Expr; hi?: Expr; step?: Expr; line: number }
  | { k: "lambda"; params: Param[]; body: Expr; line: number }
  | { k: "star"; e: Expr; line: number };

export type Param = { name: string; default?: Expr; star?: boolean };

export type Stmt =
  | { k: "expr"; e: Expr; line: number }
  | { k: "assign"; targets: Expr[]; value: Expr; line: number }
  | { k: "aug"; target: Expr; op: string; value: Expr; line: number }
  | { k: "if"; test: Expr; body: Stmt[]; orelse: Stmt[]; line: number }
  | { k: "while"; test: Expr; body: Stmt[]; orelse: Stmt[]; line: number }
  | { k: "for"; target: Expr; iter: Expr; body: Stmt[]; orelse: Stmt[]; line: number }
  | { k: "break" | "continue" | "pass"; line: number }
  | { k: "def"; name: string; params: Param[]; body: Stmt[]; line: number; end: number }
  | { k: "class"; name: string; base?: Expr; body: Stmt[]; line: number }
  | { k: "return"; value?: Expr; line: number }
  | { k: "global" | "nonlocal"; names: string[]; line: number }
  | { k: "del"; targets: Expr[]; line: number }
  | { k: "import"; names: { name: string; as: string }[]; from?: string; line: number }
  | {
      k: "try";
      body: Stmt[];
      handlers: { type?: Expr; name?: string; body: Stmt[]; line: number }[];
      orelse: Stmt[];
      final: Stmt[];
      line: number;
    }
  | { k: "raise"; e?: Expr; line: number }
  | { k: "assert"; test: Expr; msg?: Expr; line: number };

const AUG = new Set(["+=", "-=", "*=", "/=", "//=", "%=", "**=", "&=", "|=", "^=", "<<=", ">>="]);
const CMP = new Set(["<", ">", "==", ">=", "<=", "!="]);

class Parser {
  p = 0;
  constructor(public toks: Tok[]) {}

  get t() {
    return this.toks[this.p];
  }
  /** The current token's kind (a call, so TypeScript doesn't narrow it across next()). */
  kind(): Tok["kind"] {
    return this.toks[this.p].kind;
  }
  peek(n = 1) {
    return this.toks[Math.min(this.p + n, this.toks.length - 1)];
  }
  is(text: string, kind: Tok["kind"] = "op") {
    const t = this.t;
    return t.kind === kind && t.text === text;
  }
  isName(text: string) {
    return this.is(text, "name");
  }
  next() {
    return this.toks[this.p++];
  }
  fail(msg: string, t = this.t): never {
    throw new PySyntaxError(msg, t.line);
  }
  eat(text: string, kind: Tok["kind"] = "op") {
    if (!this.is(text, kind)) {
      const got = this.kind() === "newline" ? "the end of the line" : this.kind() === "eof" ? "the end" : `"${this.t.text}"`;
      this.fail(`Expected "${text}" but found ${got}`);
    }
    return this.next();
  }
  name() {
    if (this.kind() !== "name" || KEYWORDS.has(this.t.text))
      this.fail(`Expected a name but found "${this.t.text || "the end of the line"}"`);
    return this.next().text;
  }

  // ------------------------------------------------------------ statements

  program(): Stmt[] {
    const out: Stmt[] = [];
    while (this.kind() !== "eof") {
      if (this.kind() === "newline") {
        this.next();
        continue;
      }
      if (this.kind() === "indent") this.fail("This line is indented, but nothing above it starts a block");
      out.push(...this.statement());
    }
    return out;
  }

  block(): Stmt[] {
    if (this.is("=")) this.fail('To compare two values, use "==" (one "=" stores a value)');
    this.eat(":");
    if (this.kind() !== "newline") return this.simpleLine();
    this.next();
    if (this.kind() !== "indent") this.fail("Expected an indented block after the colon");
    this.next();
    const out: Stmt[] = [];
    while (this.kind() !== "dedent" && this.kind() !== "eof") {
      if (this.kind() === "newline") {
        this.next();
        continue;
      }
      out.push(...this.statement());
    }
    if (this.kind() === "dedent") this.next();
    return out;
  }

  statement(): Stmt[] {
    const t = this.t;
    if (t.kind === "name") {
      switch (t.text) {
        case "if":
          return [this.ifStmt()];
        case "while": {
          this.next();
          const test = this.expr();
          const body = this.block();
          return [{ k: "while", test, body, orelse: this.elseBlock(), line: t.line }];
        }
        case "for": {
          this.next();
          const target = this.targetList();
          this.eat("in", "name");
          const iter = this.exprList();
          const body = this.block();
          return [{ k: "for", target, iter, body, orelse: this.elseBlock(), line: t.line }];
        }
        case "def":
          return [this.def()];
        case "class": {
          this.next();
          const name = this.name();
          let base: Expr | undefined;
          if (this.is("(")) {
            this.next();
            if (!this.is(")")) base = this.expr();
            this.eat(")");
          }
          return [{ k: "class", name, base, body: this.block(), line: t.line }];
        }
        case "try":
          return [this.tryStmt()];
        case "with":
          this.fail("with blocks aren't supported here");
      }
    }
    if (t.kind === "op" && t.text === "@") this.fail("Decorators (@) aren't supported here");
    return this.simpleLine();
  }

  elseBlock(): Stmt[] {
    if (this.isName("else")) {
      this.next();
      return this.block();
    }
    return [];
  }

  ifStmt(): Stmt {
    const line = this.next().line;
    const test = this.expr();
    const body = this.block();
    let orelse: Stmt[] = [];
    if (this.isName("elif")) orelse = [this.ifStmt()];
    else orelse = this.elseBlock();
    return { k: "if", test, body, orelse, line };
  }

  def(): Stmt {
    const line = this.next().line;
    const name = this.name();
    this.eat("(");
    const params = this.params(")");
    this.eat(")");
    if (this.is("->")) {
      this.next();
      this.expr();
    }
    const body = this.block();
    return { k: "def", name, params, body, line, end: this.toks[this.p - 1].line };
  }

  params(close: string): Param[] {
    const out: Param[] = [];
    while (!this.is(close)) {
      let star = false;
      if (this.is("*")) {
        this.next();
        star = true;
      }
      if (this.is("**")) this.fail("**kwargs isn't supported here");
      const name = this.name();
      if (close === ")" && this.is(":")) {
        // A type hint: read and ignore.
        this.next();
        this.expr();
      }
      let def: Expr | undefined;
      if (this.is("=")) {
        this.next();
        def = this.expr();
      }
      out.push({ name, default: def, star });
      if (!this.is(",")) break;
      this.next();
    }
    return out;
  }

  tryStmt(): Stmt {
    const line = this.next().line;
    const body = this.block();
    const handlers: Extract<Stmt, { k: "try" }>["handlers"] = [];
    while (this.isName("except")) {
      const hl = this.next().line;
      let type: Expr | undefined;
      let name: string | undefined;
      if (!this.is(":")) {
        type = this.expr();
        if (this.isName("as")) {
          this.next();
          name = this.name();
        }
      }
      handlers.push({ type, name, body: this.block(), line: hl });
    }
    const orelse = this.elseBlock();
    let final: Stmt[] = [];
    if (this.isName("finally")) {
      this.next();
      final = this.block();
    }
    if (!handlers.length && !final.length) this.fail("A try needs an except or a finally");
    return { k: "try", body, handlers, orelse, final, line };
  }

  /** One line of simple statements, separated by semicolons. */
  simpleLine(): Stmt[] {
    const out = [this.simple()];
    while (this.is(";")) {
      this.next();
      if (this.kind() === "newline") break;
      out.push(this.simple());
    }
    if (this.kind() !== "newline" && this.kind() !== "eof") {
      this.fail(this.t.text === "=" ? 'Can\'t assign to that (use "==" to compare)' : `Didn't expect "${this.t.text}" here`);
    }
    if (this.kind() === "newline") this.next();
    return out;
  }

  simple(): Stmt {
    const t = this.t;
    const line = t.line;
    if (t.kind === "name") {
      switch (t.text) {
        case "pass":
        case "break":
        case "continue":
          this.next();
          return { k: t.text, line };
        case "return": {
          this.next();
          const value = this.kind() === "newline" || this.is(";") ? undefined : this.exprList();
          return { k: "return", value, line };
        }
        case "global":
        case "nonlocal": {
          this.next();
          const names = [this.name()];
          while (this.is(",")) {
            this.next();
            names.push(this.name());
          }
          return { k: t.text, names, line };
        }
        case "del": {
          this.next();
          const targets = [this.expr()];
          while (this.is(",")) {
            this.next();
            targets.push(this.expr());
          }
          return { k: "del", targets, line };
        }
        case "import": {
          this.next();
          const names = [this.importName()];
          while (this.is(",")) {
            this.next();
            names.push(this.importName());
          }
          return { k: "import", names, line };
        }
        case "from": {
          this.next();
          const from = this.dotted();
          this.eat("import", "name");
          const names: { name: string; as: string }[] = [];
          if (this.is("*")) {
            this.next();
            names.push({ name: "*", as: "*" });
          } else {
            const paren = this.is("(");
            if (paren) this.next();
            names.push(this.importName());
            while (this.is(",")) {
              this.next();
              if (paren && this.is(")")) break;
              names.push(this.importName());
            }
            if (paren) this.eat(")");
          }
          return { k: "import", names, from, line };
        }
        case "raise": {
          this.next();
          const e = this.kind() === "newline" ? undefined : this.expr();
          return { k: "raise", e, line };
        }
        case "assert": {
          this.next();
          const test = this.expr();
          let msg: Expr | undefined;
          if (this.is(",")) {
            this.next();
            msg = this.expr();
          }
          return { k: "assert", test, msg, line };
        }
      }
    }
    const first = this.exprList(true);
    if (this.kind() === "op" && AUG.has(this.t.text)) {
      const op = this.next().text.slice(0, -1);
      checkTarget(first);
      return { k: "aug", target: first, op, value: this.exprList(), line };
    }
    if (this.is(":") && first.k === "name") {
      // An annotated assignment: x: int = 3.
      this.next();
      this.expr();
      if (!this.is("=")) return { k: "pass", line };
    }
    if (this.is("=")) {
      const targets = [first];
      let value: Expr = first;
      while (this.is("=")) {
        this.next();
        value = this.exprList(true);
        targets.push(value);
      }
      targets.pop();
      for (const tg of targets) checkTarget(tg);
      return { k: "assign", targets, value, line };
    }
    return { k: "expr", e: first, line };
  }

  dotted() {
    let n = this.name();
    while (this.is(".")) {
      this.next();
      n += "." + this.name();
    }
    return n;
  }
  importName() {
    const name = this.dotted();
    let as = name;
    if (this.isName("as")) {
      this.next();
      as = this.name();
    }
    return { name, as };
  }

  // ------------------------------------------------------------ expressions

  /** Expressions separated by commas: a tuple if there's more than one (or a trailing comma). */
  exprList(starOk = false): Expr {
    const line = this.t.line;
    const first = this.expr(starOk);
    if (!this.is(",")) return first;
    const items = [first];
    while (this.is(",")) {
      this.next();
      if (this.endsExpr()) break;
      items.push(this.expr(starOk));
    }
    return { k: "tuple", items, line };
  }
  /** A for loop's target: names (or tuples of them), stopping at "in". */
  targetList(): Expr {
    const line = this.t.line;
    // Below comparisons, so "in" ends the target.
    const first = this.bitor();
    if (!this.is(",")) return checkTarget(first);
    const items = [first];
    while (this.is(",")) {
      this.next();
      if (this.isName("in")) break;
      items.push(this.bitor());
    }
    return checkTarget({ k: "tuple", items, line });
  }
  endsExpr() {
    const t = this.t;
    return (
      t.kind === "newline" || t.kind === "eof" || (t.kind === "op" && [")", "]", "}", "=", ":", ";"].includes(t.text)) || AUG.has(t.text)
    );
  }

  expr(starOk = false): Expr {
    if (this.is("*") && starOk) {
      const line = this.next().line;
      return { k: "star", e: this.bitor(), line };
    }
    if (this.isName("lambda")) {
      const line = this.next().line;
      const params = this.params(":");
      this.eat(":");
      return { k: "lambda", params, body: this.expr(), line };
    }
    const body = this.or();
    if (this.isName("if")) {
      const line = this.next().line;
      const test = this.or();
      this.eat("else", "name");
      return { k: "ifexp", test, body, orelse: this.expr(), line };
    }
    return body;
  }
  or(): Expr {
    let l = this.and();
    while (this.isName("or")) {
      const line = this.next().line;
      l = { k: "bool", op: "or", l, r: this.and(), line };
    }
    return l;
  }
  and(): Expr {
    let l = this.not();
    while (this.isName("and")) {
      const line = this.next().line;
      l = { k: "bool", op: "and", l, r: this.not(), line };
    }
    return l;
  }
  not(): Expr {
    if (this.isName("not")) {
      const line = this.next().line;
      return { k: "unary", op: "not", e: this.not(), line };
    }
    return this.comparison();
  }
  comparison(): Expr {
    const line = this.t.line;
    const first = this.bitor();
    const ops: string[] = [];
    const rest: Expr[] = [];
    for (;;) {
      const t = this.t;
      if (t.kind === "op" && CMP.has(t.text)) ops.push(this.next().text);
      else if (this.isName("in")) {
        this.next();
        ops.push("in");
      } else if (this.isName("not") && this.peek().kind === "name" && this.peek().text === "in") {
        this.next();
        this.next();
        ops.push("not in");
      } else if (this.isName("is")) {
        this.next();
        if (this.isName("not")) {
          this.next();
          ops.push("is not");
        } else ops.push("is");
      } else break;
      rest.push(this.bitor());
    }
    return ops.length ? { k: "cmp", first, ops, rest, line } : first;
  }
  binLevel(ops: string[], nextLevel: () => Expr): Expr {
    let l = nextLevel();
    while (this.kind() === "op" && ops.includes(this.t.text)) {
      const t = this.next();
      l = { k: "bin", op: t.text, l, r: nextLevel(), line: t.line };
    }
    return l;
  }
  bitor = (): Expr => this.binLevel(["|"], this.bitxor);
  bitxor = (): Expr => this.binLevel(["^"], this.bitand);
  bitand = (): Expr => this.binLevel(["&"], this.shift);
  shift = (): Expr => this.binLevel(["<<", ">>"], this.arith);
  arith = (): Expr => this.binLevel(["+", "-"], this.term);
  term = (): Expr => this.binLevel(["*", "/", "//", "%", "@"], this.factor);
  factor = (): Expr => {
    if (this.kind() === "op" && (this.t.text === "-" || this.t.text === "+" || this.t.text === "~")) {
      const t = this.next();
      return { k: "unary", op: t.text, e: this.factor(), line: t.line };
    }
    return this.power();
  };
  power(): Expr {
    const base = this.primary();
    if (this.is("**")) {
      const line = this.next().line;
      return { k: "bin", op: "**", l: base, r: this.factor(), line };
    }
    return base;
  }

  primary(): Expr {
    let e = this.atom();
    for (;;) {
      if (this.is("(")) {
        const line = this.next().line;
        const args: Expr[] = [];
        const kwargs: { name: string; value: Expr }[] = [];
        let star: Expr | undefined;
        while (!this.is(")")) {
          if (this.is("*")) {
            this.next();
            star = this.expr();
          } else if (this.kind() === "name" && this.peek().text === "=" && this.peek().kind === "op") {
            const name = this.next().text;
            this.next();
            kwargs.push({ name, value: this.expr() });
          } else {
            if (kwargs.length) this.fail("A plain argument can't come after a named one");
            const a = this.expr();
            if (this.isName("for")) args.push(this.comprehension("gen", a, undefined, a.line));
            else args.push(a);
          }
          if (!this.is(",")) break;
          this.next();
        }
        this.eat(")");
        e = { k: "call", fn: e, args, kwargs, star, line };
      } else if (this.is("[")) {
        const line = this.next().line;
        const index = this.subscript();
        this.eat("]");
        e = { k: "index", obj: e, index, line };
      } else if (this.is(".")) {
        const line = this.next().line;
        e = { k: "attr", obj: e, name: this.name(), line };
      } else return e;
    }
  }

  subscript(): Expr {
    const line = this.t.line;
    const part = () => (this.is(":") || this.is("]") || this.is(",") ? undefined : this.expr());
    const one = (): Expr => {
      const lo = part();
      if (!this.is(":")) {
        if (!lo) this.fail("Expected an index");
        return lo;
      }
      this.next();
      const hi = part();
      let step: Expr | undefined;
      if (this.is(":")) {
        this.next();
        step = part();
      }
      return { k: "slice", lo, hi, step, line };
    };
    const first = one();
    if (!this.is(",")) return first;
    const items = [first];
    while (this.is(",")) {
      this.next();
      if (this.is("]")) break;
      items.push(one());
    }
    return { k: "tuple", items, line };
  }

  comprehension(kind: "list" | "set" | "gen" | "dict", elt: Expr, value: Expr | undefined, line: number): Expr {
    const gens: { target: Expr; iter: Expr; ifs: Expr[] }[] = [];
    while (this.isName("for")) {
      this.next();
      const target = this.targetList();
      this.eat("in", "name");
      const iter = this.or();
      const ifs: Expr[] = [];
      while (this.isName("if")) {
        this.next();
        ifs.push(this.or());
      }
      gens.push({ target, iter, ifs });
    }
    return { k: "comp", kind, elt, value, gens, line };
  }

  atom(): Expr {
    const t = this.t;
    const line = t.line;
    if (t.kind === "num") {
      this.next();
      return { k: "num", v: t.value as number, float: !!t.float, line };
    }
    if (t.kind === "str" || t.kind === "fstr") {
      // Adjacent strings join, as in Python.
      const parts: Extract<Expr, { k: "fstr" }>["parts"] = [];
      let anyF = false;
      while (this.kind() === "str" || this.kind() === "fstr") {
        const s = this.next();
        if (s.kind === "str") parts.push(s.value as string);
        else {
          anyF = true;
          parts.push(...fstringParts(s.text, s.line));
        }
      }
      if (!anyF) return { k: "str", v: parts.join(""), line };
      return { k: "fstr", parts, line };
    }
    if (t.kind === "name") {
      if (t.text === "True" || t.text === "False" || t.text === "None") {
        this.next();
        return { k: "const", v: t.text === "None" ? null : t.text === "True", line };
      }
      if (KEYWORDS.has(t.text)) this.fail(`"${t.text}" can't be used here`);
      this.next();
      return { k: "name", id: t.text, line };
    }
    if (t.kind === "op") {
      if (t.text === "(") {
        this.next();
        if (this.is(")")) {
          this.next();
          return { k: "tuple", items: [], line };
        }
        const first = this.expr();
        if (this.isName("for")) {
          const c = this.comprehension("gen", first, undefined, line);
          this.eat(")");
          return c;
        }
        if (!this.is(",")) {
          this.eat(")");
          return first;
        }
        const items = [first];
        while (this.is(",")) {
          this.next();
          if (this.is(")")) break;
          items.push(this.expr());
        }
        this.eat(")");
        return { k: "tuple", items, line };
      }
      if (t.text === "[") {
        this.next();
        const items: Expr[] = [];
        if (!this.is("]")) {
          const first = this.expr();
          if (this.isName("for")) {
            const c = this.comprehension("list", first, undefined, line);
            this.eat("]");
            return c;
          }
          items.push(first);
          while (this.is(",")) {
            this.next();
            if (this.is("]")) break;
            items.push(this.expr());
          }
        }
        this.eat("]");
        return { k: "list", items, line };
      }
      if (t.text === "{") {
        this.next();
        if (this.is("}")) {
          this.next();
          return { k: "dict", keys: [], values: [], line };
        }
        const first = this.expr();
        if (this.is(":")) {
          this.next();
          const v = this.expr();
          if (this.isName("for")) {
            const c = this.comprehension("dict", first, v, line);
            this.eat("}");
            return c;
          }
          const keys = [first];
          const values = [v];
          while (this.is(",")) {
            this.next();
            if (this.is("}")) break;
            keys.push(this.expr());
            this.eat(":");
            values.push(this.expr());
          }
          this.eat("}");
          return { k: "dict", keys, values, line };
        }
        if (this.isName("for")) {
          const c = this.comprehension("set", first, undefined, line);
          this.eat("}");
          return c;
        }
        const items = [first];
        while (this.is(",")) {
          this.next();
          if (this.is("}")) break;
          items.push(this.expr());
        }
        this.eat("}");
        return { k: "set", items, line };
      }
    }
    if (t.kind === "indent") this.fail("This line is indented more than it should be");
    if (t.kind === "newline" || t.kind === "eof") this.fail("This line ends too soon: something is missing at the end");
    this.fail(`Didn't expect "${t.text}" here`);
  }
}

const KEYWORDS = new Set([
  "and",
  "as",
  "assert",
  "break",
  "class",
  "continue",
  "def",
  "del",
  "elif",
  "else",
  "except",
  "finally",
  "for",
  "from",
  "global",
  "if",
  "import",
  "in",
  "is",
  "lambda",
  "nonlocal",
  "not",
  "or",
  "pass",
  "raise",
  "return",
  "try",
  "while",
  "with",
  "yield",
]);

function checkTarget(e: Expr): Expr {
  if (e.k === "name" || e.k === "attr" || e.k === "index") return e;
  if (e.k === "star") {
    checkTarget(e.e);
    return e;
  }
  if (e.k === "tuple" || e.k === "list") {
    e.items.forEach(checkTarget);
    return e;
  }
  throw new PySyntaxError(e.k === "call" ? "Can't assign to a function call" : 'Can\'t assign to that (use "==" to compare)', e.line);
}

/** An f-string's text and {expression!conv:spec} parts. */
function fstringParts(body: string, line: number): Extract<Expr, { k: "fstr" }>["parts"] {
  const parts: Extract<Expr, { k: "fstr" }>["parts"] = [];
  let lit = "";
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === "{" && body[i + 1] === "{") {
      lit += "{";
      i++;
      continue;
    }
    if (c === "}" && body[i + 1] === "}") {
      lit += "}";
      i++;
      continue;
    }
    if (c !== "{") {
      lit += c;
      continue;
    }
    if (lit) parts.push(unescapePy(lit, line));
    lit = "";
    // Find the matching close brace, skipping nested brackets and strings.
    let depth = 0;
    let j = i + 1;
    let q = "";
    let colon = -1;
    let bang = -1;
    for (; j < body.length; j++) {
      const d = body[j];
      if (q) {
        if (d === q) q = "";
        continue;
      }
      if (d === "'" || d === '"') q = d;
      else if ("([{".includes(d)) depth++;
      else if (")]".includes(d) || (d === "}" && depth > 0)) depth--;
      else if (d === "}" && depth === 0) break;
      else if (d === ":" && depth === 0 && colon < 0) colon = j;
      else if (d === "!" && depth === 0 && body[j + 1] !== "=" && colon < 0) bang = j;
    }
    if (j >= body.length) throw new PySyntaxError("An f-string has a { without its }", line);
    const exprEnd = bang >= 0 ? bang : colon >= 0 ? colon : j;
    let src = body.slice(i + 1, exprEnd);
    const conv = bang >= 0 ? body.slice(bang + 1, colon >= 0 ? colon : j) : "";
    const spec = colon >= 0 ? body.slice(colon + 1, j) : "";
    // f"{x=}" prints "x=" then the value.
    if (src.trimEnd().endsWith("=") && !/[=!<>]=$/.test(src.trimEnd())) {
      parts.push(src);
      src = src.trimEnd().slice(0, -1);
    }
    const sub = new Parser(tokenize(src.trim()));
    const e = sub.expr();
    e.line = line;
    parts.push({ e: relineExpr(e, line), spec, conv });
    i = j;
  }
  if (lit) parts.push(unescapePy(lit, line));
  return parts;
}

/** An f-string's expressions report the f-string's own line. */
function relineExpr(e: Expr, line: number): Expr {
  return JSON.parse(JSON.stringify(e), (k, v) => (k === "line" ? line : v)) as Expr;
}

export function parse(src: string): Stmt[] {
  return new Parser(tokenize(src)).program();
}
