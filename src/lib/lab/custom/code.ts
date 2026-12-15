/*
 * The toolbox and the code are one experiment: this finds the experiment's
 * parts in the Lua (the top-level world { … }, ball { … }, box { … },
 * spring { … }, rod { … } and force { … } statements, with where each field
 * is) and rewrites just those bits when something is dragged, added,
 * changed or deleted with the toolbox, leaving the rest of the code as
 * written. A part made inside a function or a loop, or a field worked out
 * by the code (x = 2 * r), is the code's to change, and says so.
 */

export const PART_KINDS = [
  "world",
  "ball",
  "box",
  "spring",
  "rod",
  "force",
] as const;
export type PartKind = (typeof PART_KINDS)[number];

export type Field = {
  key: string;
  /** The whole `key = value`. */
  from: number;
  to: number;
  valueFrom: number;
  valueTo: number;
  /** The value when it's written as a plain number, string or true/false; undefined if the code works it out. */
  value: number | string | boolean | undefined;
};

export type Part = {
  kind: PartKind;
  /** The statement, from its first word (or `local …` before it) to its closing bracket. */
  from: number;
  to: number;
  line: number;
  /** The table's `{` and `}`. */
  open: number;
  close: number;
  fields: Field[];
  /** Its name = "…", if written out. */
  name: string | null;
};

type Tok = {
  kind: "name" | "num" | "str" | "op";
  text: string;
  from: number;
  to: number;
  line: number;
};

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
  "goto",
  "if",
  "in",
  "local",
  "nil",
  "not",
  "or",
  "repeat",
  "return",
  "then",
  "true",
  "until",
  "while",
]);

function lex(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  let line = 1;
  const n = src.length;
  const longClose = (at: number): number | null => {
    // [[ or [==[ at `at`: the index just after the closing bracket, or the end.
    const m = /^\[(=*)\[/.exec(src.slice(at, at + 64));
    if (!m) return null;
    const close = `]${m[1]}]`;
    const end = src.indexOf(close, at + m[0].length);
    return end < 0 ? n : end + close.length;
  };
  while (i < n) {
    const c = src[i];
    if (c === "\n") {
      line++;
      i++;
      continue;
    }
    if (c === " " || c === "\t" || c === "\r") {
      i++;
      continue;
    }
    if (c === "-" && src[i + 1] === "-") {
      const end = longClose(i + 2);
      const stop = end ?? (src.indexOf("\n", i) < 0 ? n : src.indexOf("\n", i));
      for (let k = i; k < stop; k++) if (src[k] === "\n") line++;
      i = stop;
      continue;
    }
    if (c === '"' || c === "'") {
      let k = i + 1;
      while (k < n && src[k] !== c && src[k] !== "\n")
        k += src[k] === "\\" ? 2 : 1;
      out.push({
        kind: "str",
        text: src.slice(i, Math.min(n, k + 1)),
        from: i,
        to: Math.min(n, k + 1),
        line,
      });
      i = k + 1;
      continue;
    }
    if (c === "[" && (src[i + 1] === "[" || src[i + 1] === "=")) {
      const end = longClose(i);
      if (end !== null) {
        out.push({
          kind: "str",
          text: src.slice(i, end),
          from: i,
          to: end,
          line,
        });
        for (let k = i; k < end; k++) if (src[k] === "\n") line++;
        i = end;
        continue;
      }
    }
    const num =
      /^(?:0[xX][0-9a-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(
        src.slice(i, i + 64),
      );
    if (num && /[\d.]/.test(c)) {
      out.push({
        kind: "num",
        text: num[0],
        from: i,
        to: i + num[0].length,
        line,
      });
      i += num[0].length;
      continue;
    }
    const word = /^[A-Za-z_]\w*/.exec(src.slice(i, i + 256));
    if (word) {
      out.push({
        kind: "name",
        text: word[0],
        from: i,
        to: i + word[0].length,
        line,
      });
      i += word[0].length;
      continue;
    }
    const op =
      ["...", "..", "==", "~=", "<=", ">=", "//", "::", "<<", ">>"].find((o) =>
        src.startsWith(o, i),
      ) ?? c;
    out.push({ kind: "op", text: op, from: i, to: i + op.length, line });
    i += op.length;
  }
  return out;
}

function literal(toks: Tok[]): number | string | boolean | undefined {
  if (toks.length === 1) {
    const t = toks[0];
    if (t.kind === "num") return Number(t.text);
    if (t.kind === "name" && (t.text === "true" || t.text === "false"))
      return t.text === "true";
    if (
      t.kind === "str" &&
      (t.text.startsWith('"') || t.text.startsWith("'")) &&
      t.text.length >= 2 &&
      t.text.endsWith(t.text[0]) &&
      !t.text.includes("\\")
    )
      return t.text.slice(1, -1);
  }
  if (toks.length === 2 && toks[0].text === "-" && toks[1].kind === "num")
    return -Number(toks[1].text);
  return undefined;
}

/** The experiment's parts, in the order they're written. */
function findParts(src: string): Part[] {
  const toks = lex(src);
  const parts: Part[] = [];
  let block = 0;
  let bracket = 0;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.kind === "name" && KEYWORDS.has(t.text)) {
      if (
        t.text === "function" ||
        t.text === "if" ||
        t.text === "do" ||
        t.text === "repeat"
      )
        block++;
      else if (t.text === "end" || t.text === "until")
        block = Math.max(0, block - 1);
      continue;
    }
    if (t.kind === "op") {
      if (t.text === "(" || t.text === "{" || t.text === "[") bracket++;
      else if (t.text === ")" || t.text === "}" || t.text === "]")
        bracket = Math.max(0, bracket - 1);
      continue;
    }
    if (
      block !== 0 ||
      bracket !== 0 ||
      t.kind !== "name" ||
      !(PART_KINDS as readonly string[]).includes(t.text)
    )
      continue;
    const prev = toks[i - 1];
    if (prev && (prev.text === "." || prev.text === ":")) continue;
    // ball { … } or ball({ … })
    let j = i + 1;
    let paren = false;
    if (toks[j]?.text === "(" && toks[j + 1]?.text === "{") {
      paren = true;
      j++;
    }
    if (toks[j]?.text !== "{") continue;
    const open = j;
    let depth = 0;
    let close = -1;
    for (let k = open; k < toks.length; k++) {
      const x = toks[k].text;
      if (toks[k].kind !== "op") continue;
      if (x === "{" || x === "(" || x === "[") depth++;
      else if (x === "}" || x === ")" || x === "]") {
        depth--;
        if (depth === 0) {
          close = k;
          break;
        }
      }
    }
    if (close < 0) continue;
    let end = close;
    if (paren) {
      if (toks[close + 1]?.text !== ")") continue;
      end = close + 1;
    }
    // `local name = ball { … }` belongs to the statement too.
    let start = i;
    if (
      prev?.text === "=" &&
      toks[i - 2]?.kind === "name" &&
      toks[i - 3]?.text === "local"
    )
      start = i - 3;
    else if (
      prev?.text === "=" &&
      toks[i - 2]?.kind === "name" &&
      !KEYWORDS.has(toks[i - 2].text)
    )
      start = i - 2;
    // Fields: key = value, at the table's own level.
    const fields: Field[] = [];
    let k = open + 1;
    while (k < close) {
      const key = toks[k];
      if (
        key.kind === "name" &&
        toks[k + 1]?.text === "=" &&
        toks[k + 1].kind === "op"
      ) {
        const vStart = k + 2;
        let d = 0;
        let v = vStart;
        while (v < close) {
          const x = toks[v];
          if (x.kind === "op") {
            if (x.text === "{" || x.text === "(" || x.text === "[") d++;
            else if (x.text === "}" || x.text === ")" || x.text === "]") d--;
            else if (d === 0 && (x.text === "," || x.text === ";")) break;
          }
          v++;
        }
        const valueToks = toks.slice(vStart, v);
        if (valueToks.length) {
          fields.push({
            key: key.text,
            from: key.from,
            to: valueToks[valueToks.length - 1].to,
            valueFrom: valueToks[0].from,
            valueTo: valueToks[valueToks.length - 1].to,
            value: literal(valueToks),
          });
        }
        k = v + 1;
      } else {
        // A positional item or something else: skip to the next separator.
        let d = 0;
        while (k < close) {
          const x = toks[k];
          if (x.kind === "op") {
            if (x.text === "{" || x.text === "(" || x.text === "[") d++;
            else if (x.text === "}" || x.text === ")" || x.text === "]") d--;
            else if (d === 0 && (x.text === "," || x.text === ";")) break;
          }
          k++;
        }
        k++;
      }
    }
    const nameField = fields.find((f) => f.key === "name");
    parts.push({
      kind: t.text as PartKind,
      from: toks[start].from,
      to: toks[end].to,
      line: toks[start].line,
      open: toks[open].from,
      close: toks[close].from,
      fields,
      name: typeof nameField?.value === "string" ? nameField.value : null,
    });
    i = end;
  }
  return parts;
}

/** A number as code: short and exact enough (millimetres, thousandths). */
export function numText(v: number): string {
  const r = Number(
    v.toFixed(Math.abs(v) >= 1000 ? 1 : Math.abs(v) < 0.01 && v !== 0 ? 6 : 3),
  );
  return String(Object.is(r, -0) ? 0 : r);
}

function valueText(v: number | string | boolean): string {
  if (typeof v === "number") return numText(v);
  if (typeof v === "boolean") return String(v);
  return JSON.stringify(v);
}

export type Value = number | string | boolean;
export type Changes = Record<string, Value | null>;
export type Edit = { ok: true; code: string } | { ok: false; error: string };

/**
 * An experiment's code, read for its parts. It doesn't change: each edit
 * gives back new code (or why it can't), for the editor to put in place,
 * so the code editor's undo history keeps every step.
 */
export class ExperimentCode {
  private found: Part[] | null = null;

  constructor(readonly source: string) {}

  /** The parts, in the order they're written (worked out once). */
  get parts(): Part[] {
    return (this.found ??= findParts(this.source));
  }

  /** The world { … } statement, if there is one. */
  get world(): Part | null {
    return this.parts.find((p) => p.kind === "world") ?? null;
  }

  /** The springs, rods and forces. */
  get ties(): Part[] {
    return this.parts.filter(
      (p) => p.kind === "spring" || p.kind === "rod" || p.kind === "force",
    );
  }

  /** The part a body is written as, if the toolbox can edit it (written out once, by name). */
  body(name: string): Part | null {
    const found = this.parts.filter(
      (p) => (p.kind === "ball" || p.kind === "box") && p.name === name,
    );
    return found.length === 1 ? found[0] : null;
  }

  /** The names of the bodies the toolbox can edit. */
  get editableBodies(): Set<string> {
    return new Set(
      this.parts.filter((p) => p.name && this.body(p.name)).map((p) => p.name!),
    );
  }

  /** A part as a line of code, from its fields in order. */
  static partText(kind: PartKind, fields: Record<string, Value>): string {
    const inner = Object.entries(fields)
      .map(([k, v]) => `${k} = ${valueText(v)}`)
      .join(", ");
    return `${kind} { ${inner} }`;
  }

  /** A name not used yet: ball, ball2, ball3… */
  freshName(base: string, taken: string[] = []): string {
    const used = new Set([
      ...this.parts.map((p) => p.name).filter((n): n is string => !!n),
      ...taken,
    ]);
    if (!used.has(base)) return base;
    let i = 2;
    while (used.has(`${base}${i}`)) i++;
    return `${base}${i}`;
  }

  /**
   * Change some of a part's fields: set to a value, or null to take the field
   * out. A field the code works out is left alone, and the edit says why.
   */
  setFields(part: Part, changes: Changes): Edit {
    const src = this.source;
    const edits: { from: number; to: number; text: string }[] = [];
    const adds: string[] = [];
    for (const [key, value] of Object.entries(changes)) {
      const f = part.fields.find((x) => x.key === key);
      if (f && f.value === undefined)
        return {
          ok: false,
          error: `${key} is worked out in the code (line ${part.line}): change it there`,
        };
      if (value === null) {
        if (!f) continue;
        // Take out `key = value` and one comma next to it.
        let from = f.from;
        let to = f.to;
        const after = /^\s*[,;]/.exec(src.slice(to));
        if (after) to += after[0].length;
        else {
          const before = /[,;]\s*$/.exec(src.slice(part.open + 1, from));
          if (before) from -= before[0].length;
        }
        edits.push({ from, to, text: "" });
      } else if (f) {
        if (f.value !== value)
          edits.push({
            from: f.valueFrom,
            to: f.valueTo,
            text: valueText(value),
          });
      } else adds.push(`${key} = ${valueText(value)}`);
    }
    if (adds.length) {
      const trimmed = src.slice(part.open + 1, part.close).replace(/\s+$/, "");
      const empty = trimmed.trim() === "";
      const glue = empty || /[,;]$/.test(trimmed) ? " " : ", ";
      const at = part.open + 1 + trimmed.length;
      edits.push({
        from: at,
        to: at,
        text: `${glue}${adds.join(", ")}${empty ? " " : ""}`,
      });
    }
    edits.sort((a, b) => b.from - a.from);
    let code = src;
    for (const e of edits)
      code = code.slice(0, e.from) + e.text + code.slice(e.to);
    return { ok: true, code };
  }

  /** Change a body's fields, by name. */
  setBody(name: string, changes: Changes): Edit {
    const part = this.body(name);
    return part
      ? this.setFields(part, changes)
      : { ok: false, error: `"${name}" is made by the code: change it there` };
  }

  /** The world's settings, or a world { } to add them to. */
  setWorld(changes: Changes): Edit {
    if (this.world) return this.setFields(this.world, changes);
    const fields = Object.fromEntries(
      Object.entries(changes).filter(
        (e): e is [string, Value] => e[1] !== null,
      ),
    );
    const lead = /^(?:\s*--[^\n]*\n)*/.exec(this.source)?.[0] ?? "";
    return {
      ok: true,
      code: `${lead}${ExperimentCode.partText("world", fields)}\n${this.source.slice(lead.length)}`,
    };
  }

  /** A new part (`ball { … }` text) after the last one, before the functions. */
  add(text: string): string {
    const src = this.source;
    const last = this.parts[this.parts.length - 1];
    if (!last) {
      // After the opening comments.
      const lead = /^(?:[ \t]*--[^\n]*\n)*/.exec(src)![0];
      return `${lead}${text}\n${src.slice(lead.length)}`;
    }
    const lineEnd = src.indexOf("\n", last.to);
    const at = lineEnd < 0 ? src.length : lineEnd;
    return `${src.slice(0, at)}\n${text}${src.slice(at)}${lineEnd < 0 ? "\n" : ""}`;
  }

  /** Take a part out, with its line if it's alone on it. */
  remove(part: Part): string {
    return removePart(this.source, part);
  }

  /** Take a body out, with the springs, rods and forces that hold or push it. */
  removeBody(name: string): Edit {
    const body = this.body(name);
    if (!body)
      return {
        ok: false,
        error: `"${name}" is made by the code: take it out there`,
      };
    const attached = this.ties.filter((p) =>
      p.fields.some(
        (f) =>
          (f.key === "a" || f.key === "b" || f.key === "on") &&
          f.value === name,
      ),
    );
    let code = this.source;
    for (const p of [body, ...attached].sort((a, b) => b.from - a.from))
      code = removePart(code, p);
    return { ok: true, code };
  }
}

function removePart(src: string, part: Part): string {
  let from = part.from;
  let to = part.to;
  const lineStart = src.lastIndexOf("\n", from - 1) + 1;
  const lineEndIdx = src.indexOf("\n", to);
  const lineEnd = lineEndIdx < 0 ? src.length : lineEndIdx;
  if (
    src.slice(lineStart, from).trim() === "" &&
    src.slice(to, lineEnd).trim() === ""
  ) {
    from = lineStart;
    to = lineEndIdx < 0 ? lineEnd : lineEnd + 1;
  }
  return src.slice(0, from) + src.slice(to);
}
