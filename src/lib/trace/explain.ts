import type { ObjSnap, Step, Trace, TraceError, ValSnap } from "./interp";

/*
 * Words for what the program is doing: what changed between one step and
 * the next ("total changes from 3 to 6", "the list in nums is now [1, 2, 4]"),
 * and errors explained for students, with a hint on how to fix each one.
 */

/** A value as short text: 3, 'hi', [1, 2, 3], Node(…). */
export function show(v: ValSnap | undefined, heap: Record<number, ObjSnap>, depth = 0): string {
  if (!v) return "?";
  if (!("r" in v)) return v.p;
  const o = heap[v.r];
  if (!o) return "…";
  if (depth > 1) return o.kind === "dict" ? "{…}" : o.kind === "object" ? `${o.label}(…)` : "[…]";
  const more = o.more ? `, … ${o.more} more` : "";
  const inner = (x: ValSnap) => show(x, heap, depth + 1);
  switch (o.kind) {
    case "list":
      return `[${(o.items ?? []).map(inner).join(", ")}${more}]`;
    case "tuple":
      return o.items?.length === 1 ? `(${inner(o.items[0])},)` : `(${(o.items ?? []).map(inner).join(", ")}${more})`;
    case "set":
      return o.items?.length ? `{${o.items.map(inner).join(", ")}${more}}` : "set()";
    case "dict":
      return `{${(o.entries ?? []).map(([k, x]) => `${inner(k)}: ${inner(x)}`).join(", ")}${more}}`;
    case "iter":
      return `${o.label}(${(o.items ?? []).map(inner).join(", ")}${more})`;
    case "object":
      return `${o.label}(${(o.fields ?? []).map(([k, x]) => `${k}=${inner(x)}`).join(", ")})`;
  }
}

const clip = (s: string, n = 48) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const kindWord = (o: ObjSnap) =>
  o.kind === "object"
    ? `the ${o.label}`
    : `the ${o.label === "list" || o.label === "dict" || o.label === "set" || o.label === "tuple" ? o.label : "value"}`;

/** What happened between step i-1 and step i, in a sentence or two. */
export function explainStep(trace: Trace, i: number): string {
  const step = trace.steps[i];
  if (!step) return "";
  const prev = trace.steps[i - 1];
  const top = step.frames[step.frames.length - 1];
  if (step.event === "call") {
    const args = top.vars.map(([k, v]) => `${k} = ${clip(show(v, step.heap), 24)}`).join(", ");
    return `Calling ${top.name}(${args}): a new box for its variables.`;
  }
  if (step.event === "return") return `${top.name} gives back ${clip(show(top.ret, step.heap))}.`;
  if (!prev) return "Ready to run the first line.";
  const said: string[] = [];
  // Returning: the caller's turn again.
  if (prev.frames.length > step.frames.length) {
    const gone = prev.frames[prev.frames.length - 1];
    said.push(`Back from ${gone.name}.`);
  }
  const prevTop = prev.frames.find((f) => f.id === top.id);
  if (prevTop) {
    const before = new Map(prevTop.vars);
    for (const [k, v] of top.vars) {
      const old = before.get(k);
      const now = show(v, step.heap);
      if (!old)
        said.push(
          "t" in v && (v.t === "func" || v.t === "class")
            ? `${k} is defined: ${v.t === "func" ? "a function, run when it's called" : "a class"}.`
            : `${k} is set to ${clip(now)}.`,
        );
      else {
        const was = show(old, prev.heap);
        const sameObj = "r" in v && "r" in old && v.r === old.r;
        if (!sameObj && was !== now) said.push(`${k} changes from ${clip(was, 24)} to ${clip(now, 24)}.`);
        else if (!sameObj && "r" in v) said.push(`${k} now points at a new ${step.heap[v.r]?.label ?? "object"}.`);
      }
    }
    for (const [k] of prevTop.vars) if (!top.vars.some(([n]) => n === k)) said.push(`${k} is deleted.`);
  }
  // Lists, dicts and objects changed in place: name them by what points at them.
  for (const [id, o] of Object.entries(step.heap)) {
    const was = prev.heap[Number(id)];
    if (!was) continue;
    const a = show({ r: Number(id) }, step.heap);
    const b = show({ r: Number(id) }, prev.heap);
    if (a === b) continue;
    const names = step.frames.flatMap((f) => f.vars.filter(([, v]) => "r" in v && v.r === Number(id)).map(([k]) => k));
    if (names.length && said.some((s) => names.some((n) => s.startsWith(n + " ")))) continue;
    said.push(`${names.length ? `${kindWord(o)} in ${names.join(" and ")}` : kindWord(o)} is now ${clip(a)}.`.replace(/^the/, "The"));
  }
  if (step.out > prev.out) {
    const printed = trace.output.slice(prev.out, step.out).replace(/\n$/, "");
    said.push(`Printed ${clip(JSON.stringify(printed), 60)}.`);
  }
  if (!said.length) {
    if (prev.event === "call") return `Now inside ${top.name}.`;
    return `Line ${prev.line} ran: nothing changed.`;
  }
  return said.slice(0, 4).join(" ");
}

/** What a step is about to do, for the panel's heading. */
export function stepTitle(trace: Trace, i: number): string {
  const s = trace.steps[i];
  if (!s) return "";
  switch (s.event) {
    case "done":
      return trace.truncated ? `Finished (showing the first ${trace.steps.length - 1} steps)` : "Finished";
    case "error":
      return trace.error ? `${trace.error.type} on line ${trace.error.line}` : "Stopped";
    case "input":
      return "Waiting for input";
    case "call":
      return `Line ${s.line}: into ${s.frames[s.frames.length - 1].name}`;
    case "return":
      return `Line ${s.line}: returning`;
    default:
      return `About to run line ${s.line}`;
  }
}

const SUGGEST: Record<string, string> = {
  push: "append",
  add: "append",
  length: "len(…)",
  size: "len(…)",
  len: "len(…)",
  contains: "the in operator",
  toUpperCase: "upper",
  toLowerCase: "lower",
  trim: "strip",
  indexOf: "index (or find for strings)",
  substring: "slicing, like s[1:4]",
  remove_at: "pop",
};

/** How far apart two names are (for "did you mean"). */
function distance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[a.length][b.length];
}

/** A hint for an error, in plain words: what it means and what to try. */
export function errorHint(err: TraceError, last?: Step): string {
  const m = err.message;
  switch (err.type) {
    case "NameError": {
      const name = /'([^']+)'/.exec(m)?.[1] ?? "";
      const known = last ? last.frames.flatMap((f) => f.vars.map(([k]) => k)) : [];
      const close = known.filter(
        (k) => k !== name && distance(k.toLowerCase(), name.toLowerCase()) <= Math.max(1, Math.floor(name.length / 4)),
      );
      const builtinTypo = ["print", "input", "range", "len", "int", "str", "float"].find(
        (b) => b !== name && distance(b, name.toLowerCase()) === 1,
      );
      if (close.length) return `There's no variable called ${name}. Did you mean ${close[0]}?`;
      if (builtinTypo) return `Did you mean ${builtinTypo}? Python names must be spelled exactly, and capitals matter.`;
      return `${name} hasn't been given a value before this line. Check the spelling, or set it first. If it's meant to be text, put it in quotes.`;
    }
    case "UnboundLocalError": {
      const name = /'([^']+)'/.exec(m)?.[1] ?? "it";
      return `Because the function assigns to ${name}, Python treats ${name} as the function's own variable, which hasn't been set yet. To change the one outside, write "global ${name}" at the top of the function, or pass it in and return the new value.`;
    }
    case "IndexError":
      if (/pop from empty/.test(m)) return "The list is empty, so there's nothing to pop. Check its length first.";
      return "That index is past the end. A list with n items has indexes 0 to n − 1, so the last one is len(list) − 1. Check the loop's range.";
    case "KeyError":
      return `The dictionary has no key ${m}. Check the spelling, use "in" to check first, or use .get(key, default).`;
    case "TypeError":
      if (/can only concatenate str/.test(m) || /for \+: 'int' and 'str'|for \+: 'float' and 'str'/.test(m)) {
        return 'You can\'t join text and a number with +. Turn the number into text with str(…), or use an f-string: f"Score: {score}".';
      }
      if (/not supported between instances of 'str' and 'int'|'int' and 'str'/.test(m))
        return "Text and numbers can't be compared. If the text came from input(), turn it into a number with int(…) first.";
      if (/missing \d+ required positional argument/.test(m))
        return "The function was called with too few values. Give it one for each parameter in its def line.";
      if (/takes \d+ positional argument/.test(m))
        return "The function was called with too many values. Check its def line for how many it takes.";
      if (/object is not callable/.test(m))
        return "Something that isn't a function is being called with ( ). Is a variable using the same name as a function?";
      if (/object is not subscriptable/.test(m)) return "Square brackets only work on lists, strings, tuples and dictionaries.";
      if (/indices must be integers/.test(m))
        return "List positions must be whole numbers. If it came from a division, use // instead of /, or int(…).";
      if (/object is not iterable/.test(m))
        return "A for loop needs something to go through, like a list, a string or range(n). To repeat n times, use range(n).";
      if (/cannot be interpreted as an integer/.test(m)) return "range() needs whole numbers. Use int(…) or // to get one.";
      if (/unsupported operand/.test(m))
        return "Those two kinds of value can't be combined with that operator. Check what each one holds (look at the variables).";
      return "A value of the wrong kind was used here. Look at the variables to see what each one holds.";
    case "ZeroDivisionError":
      return "Dividing by zero isn't possible. Check the value is not 0 before dividing.";
    case "ValueError":
      if (/invalid literal for int/.test(m))
        return "int(…) can only turn text that's a whole number into a number. For decimals, use float(…).";
      if (/could not convert string to float/.test(m)) return 'float(…) needs text that\'s a number, like "3.5".';
      if (/unpack/.test(m)) return "The number of names on the left doesn't match the number of values on the right.";
      if (/math domain/.test(m)) return "That maths function can't take this value, like the square root of a negative number.";
      return "The value is the right kind but not allowed here.";
    case "AttributeError": {
      const attr = /attribute '([^']+)'/.exec(m)?.[1] ?? "";
      const typ = /^'([^']+)'/.exec(m)?.[1] ?? "";
      const alt = SUGGEST[attr];
      if (alt) return `In Python, use ${alt} instead of .${attr}.`;
      if (typ === "NoneType")
        return "The value is None. A function that doesn't return anything gives None; check the function returns a value, or that you didn't save the result of a method like .sort() that returns None.";
      return `A ${typ} doesn't have .${attr}. Check the spelling, or what kind of value this is.`;
    }
    case "RecursionError":
      return "The function keeps calling itself and never stops. Check it has a base case (an if that returns without calling itself) and that each call gets closer to it.";
    case "Stopped":
      return "Check the loop's condition becomes False at some point: is the variable it tests changed inside the loop?";
    case "ModuleNotFoundError":
      return "Only math, random and time can be imported here.";
    case "SyntaxError":
      if (/indent/.test(m)) return "Python uses indentation to group lines. Lines in the same block need the same number of spaces.";
      if (/Expected ":"/.test(m)) return "Lines starting with if, elif, else, for, while, def and class end with a colon (:).";
      if (/use "=="/.test(m)) return "One = stores a value; == compares two values. Inside an if or while, use ==.";
      if (/never closed/.test(m)) return "Every quote needs a matching quote at the other end of the text.";
      return "Python couldn't understand this line. Check brackets match, colons are there, and quotes are closed.";
    case "AssertionError":
      return "An assert's condition was False.";
  }
  return "";
}
