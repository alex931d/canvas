import {
  chapter,
  chapterTest,
  choose,
  code,
  lesson,
  num,
  practice,
  program,
  quiz,
  read,
  test,
} from "../../types";
import { js, md } from "./md";

/** Chapter 7: bugs and errors (Eloquent JavaScript's chapter 8). */
export const CH7 = chapter(
  "errors",
  "Bugs and errors",
  "Programs go wrong. Strict mode and types, testing, debugging, and handling failure with exceptions, try, catch and finally.",

  lesson(
    "finding-bugs",
    "Finding bugs: strict mode, testing and debugging",
    "Let the language catch mistakes for you, write tests that check your code, and track down a bug methodically.",
    read(
      "Bugs",
      md`
Flaws in programs are called **bugs**. Some are simple slips, like a misspelled name, and JavaScript catches them as soon as the code runs. Others are mistakes in thinking: the program runs fine but computes the wrong thing. Those are harder, because nothing complains.

JavaScript is a forgiving language, which is a mixed blessing: it will happily compute \`true * "monkey"\` (it's \`NaN\`) rather than stop and tell you you've done something odd. A wrong value can flow through many functions before anything visibly breaks, far from where the mistake was made.

Two kinds of errors to tell apart:

- **Syntax errors**: the code isn't valid JavaScript (a missing bracket, say). Nothing runs at all.
- **Runtime errors**: the code is valid but does something impossible while running, like calling something that isn't a function (\`TypeError\`) or using a binding that doesn't exist (\`ReferenceError\`). The program stops at that line with a message.

Read error messages carefully. They name the kind of error, describe it, and point at the line. "x is not defined" or "cannot read properties of undefined (reading 'length')" usually tell you exactly where to look.
      `,
    ),
    read(
      "Strict mode and types",
      md`
JavaScript can be made a little stricter. Putting the string \`"use strict";\` at the top of a file or function turns on **strict mode**, which turns some silent mistakes into errors. For example, assigning to a binding you forgot to declare normally creates a global binding without complaint; in strict mode it's an error. Classes and modules are always strict.

Many bugs come from using a value of the wrong **type**: passing a string where a number was expected, or an object without the property a function reads. JavaScript checks types only when a value is actually used, and quietly converts where it can.

Programmers fight this in a few ways:

- writing down what types a function expects in a comment, so readers know;
- checking arguments at the start of a function and failing loudly if they're wrong;
- using **TypeScript**, a dialect of JavaScript that adds type annotations (\`function square(x: number): number\`) and checks them _before_ the program runs.

The general rule: fail early and loudly. A program that stops with a clear message at the first sign of trouble is far easier to fix than one that carries on with a bad value.
      `,
    ),
    read(
      "Testing and debugging",
      md`
If the language won't find a bug, you have to. The most reliable way is **automated tests**: small programs that run your code on known inputs and check the outputs.

~~~js
function test(label, body) {
  if (!body()) console.log(\`Failed: \${label}\`);
}
test("convert Latin text to uppercase", () =>
  "hello".toUpperCase() === "HELLO");
test("don't convert case-less characters", () =>
  "مرحبا".toUpperCase() === "مرحبا");
~~~

Tests let you change code with confidence: run them after every change and you'll know at once if you broke something. The program questions in this course work exactly this way.

When a test fails or the output is wrong, **debug** methodically. Don't change things at random hoping it goes away. Instead:

1. **Reproduce** it: find a small input that shows the problem.
2. **Form a theory** about where the wrong value comes from.
3. **Check the theory** by logging values at key points (\`console.log\` is the simplest debugger there is), or by stepping through the code with a browser's debugger.
4. **Narrow it down**: if the value is right here and wrong there, the bug is in between.

Once fixed, add a test for that input, so the bug can't quietly come back.
      `,
    ),
    code(
      "Debug this",
      md`
\`numberToString\` is meant to write a number in any base, but \`numberToString(13, 10)\` prints a mess. Run it, add \`console.log\` lines inside the loop to see what \`n\` is doing, and fix it.
      `,
      js`function numberToString(n, base) {
  let result = "";
  let sign = "";
  if (n < 0) {
    sign = "-";
    n = -n;
  }
  do {
    result = String(n % base) + result;
    n /= base;
  } while (n > 0);
  return sign + result;
}
console.log(numberToString(13, 10));`,
      md`
The fix is one function call: \`n\` should drop its last digit, not become a fraction. (Try \`Math.floor\`.)
      `,
    ),
    practice(
      choose(
        md`
What kind of error is \`undefinedName + 1\` when nothing is called \`undefinedName\`?
        `,
        [
          md`
\`ReferenceError\`
          `,
          md`
\`SyntaxError\`
          `,
          md`
\`TypeError\`
          `,
        ],
        0,
        md`
A binding that doesn't exist.
        `,
      ),
      choose(
        md`
What kind of error is \`const n = 5; n();\`?
        `,
        [
          md`
\`TypeError\`
          `,
          md`
\`ReferenceError\`
          `,
          md`
\`RangeError\`
          `,
        ],
        0,
        md`
\`n\` exists but isn't a function.
        `,
      ),
      program(
        md`
This \`average\` has a bug: \`average([2, 4])\` should be 3. Find and fix it.
        `,
        js`function average(numbers) {
  let total = 0;
  for (let i = 1; i < numbers.length; i++) {
    total += numbers[i];
  }
  return total / numbers.length;
}`,
        [
          test("average([2, 4]) is 3", "average([2, 4]) === 3"),
          test("average([5]) is 5", "average([5]) === 5"),
        ],
        js`function average(numbers) {
  let total = 0;
  for (let i = 0; i < numbers.length; i++) {
    total += numbers[i];
  }
  return total / numbers.length;
}`,
        md`
The loop started at index 1, skipping the first number.
        `,
      ),
    ),
    quiz(
      choose(
        md`
What does \`"use strict";\` do with \`oops = 5;\` when \`oops\` was never declared?
        `,
        [
          md`
throws an error
          `,
          md`
creates a global binding
          `,
          md`
ignores the line
          `,
        ],
        0,
        md`
Strict mode refuses accidental globals.
        `,
      ),
      choose(
        md`
What's the main point of automated tests?
        `,
        [
          md`
to check code still works after every change
          `,
          md`
to make code run faster
          `,
          md`
to replace comments
          `,
        ],
        0,
        md`
They catch regressions at once.
        `,
      ),
      choose(
        md`
What's the first step in debugging?
        `,
        [
          md`
reproduce the problem with a small input
          `,
          md`
rewrite the function from scratch
          `,
          md`
change things until it works
          `,
        ],
        0,
        md`
You can't fix what you can't see.
        `,
      ),
      choose(
        md`
What is \`true * "monkey"\` in JavaScript?
        `,
        [
          md`
\`NaN\`
          `,
          md`
an error
          `,
          md`
\`"truemonkey"\`
          `,
        ],
        0,
        md`
It converts quietly, which is why bugs travel.
        `,
      ),
      program(
        md`
This \`countVowels\` gives 0 for \`"Education"\` when it should give 5. Fix it.
        `,
        js`function countVowels(text) {
  let count = 0;
  for (const ch of text) {
    if ("aeiou".includes(ch) === "true") count++;
  }
  return count;
}`,
        [
          test('"Education" has 5', 'countVowels("Education") === 5'),
          test('"rhythm" has 0', 'countVowels("rhythm") === 0'),
        ],
        js`function countVowels(text) {
  let count = 0;
  for (const ch of text.toLowerCase()) {
    if ("aeiou".includes(ch)) count++;
  }
  return count;
}`,
        md`
Two bugs: comparing a boolean to the string \`"true"\`, and the capital E.
        `,
      ),
    ),
  ),

  lesson(
    "exceptions",
    "Exceptions",
    "Signal failure with throw, recover with try and catch, clean up with finally, and decide which errors to catch.",
    read(
      "Error values or exceptions",
      md`
Not every problem is the programmer's fault. Users type nonsense, files go missing, networks drop. A program needs a way to handle those situations.

One way is to return a special value: \`indexOf\` returns \`-1\` when it can't find something, and many functions return \`null\` or \`undefined\`. That works, but every caller must remember to check, and when the function is called deep inside other functions, each layer has to check and pass the failure up. It's easy to forget, and then the special value travels on as if it were real data.

**Exceptions** are the alternative. When a function can't do its job, it **throws** an exception:

~~~js
function promptDirection(answer) {
  const result = answer.toLowerCase();
  if (result === "left") return "L";
  if (result === "right") return "R";
  throw new Error("Invalid direction: " + answer);
}
~~~

Throwing stops the function immediately and _unwinds_ the call stack: it jumps out of this function, the function that called it, and so on, until it reaches a \`try\` that catches it. If nothing catches it, the program stops with the error message. The code in between doesn't need to know or check anything.
      `,
    ),
    read(
      "try, catch and finally",
      md`
To handle an exception, wrap the code that might throw in a \`try\` block, followed by a \`catch\`:

~~~js
try {
  console.log("You went", promptDirection("up"));
} catch (error) {
  console.log("Not a valid direction:", error.message);
}
~~~

If anything inside \`try\` throws, the rest of the \`try\` block is skipped and the \`catch\` block runs with the thrown value bound to \`error\`. If nothing throws, \`catch\` is skipped.

You can throw any value, but \`new Error(message)\` is the convention: it records the message and the **stack trace** (which functions were running), which is invaluable for debugging. There are built-in kinds too: \`TypeError\`, \`RangeError\`, and so on.

A \`finally\` block runs **whatever happens**, after the \`try\` finishes normally, after a \`catch\`, or as an exception passes through:

~~~js
function withTimer(work) {
  const start = Date.now();
  try {
    return work();
  } finally {
    console.log("took", Date.now() - start, "ms");
  }
}
~~~

Use \`finally\` to undo state changes or release resources, so an exception can't leave things half-done.
      `,
    ),
    read(
      "Selective catching",
      md`
A \`catch\` block catches _everything_ thrown in its \`try\`, including bugs you didn't expect: a misspelled name throws a \`ReferenceError\`, and a careless \`catch\` will treat it as "invalid input". That hides real bugs.

So catch only what you mean to handle. Define your own error class for the failures you expect:

~~~js
class InputError extends Error {}

function readDirection(answer) {
  if (answer === "left" || answer === "right") return answer;
  throw new InputError("Invalid direction: " + answer);
}

try {
  readDirection("up");
} catch (e) {
  if (e instanceof InputError) {
    console.log("Please try again:", e.message);
  } else {
    throw e; // not ours: let it carry on
  }
}
~~~

Throwing \`e\` again (**rethrowing**) passes anything you didn't expect up to code that can deal with it, or to the console where you'll see it.

Another useful habit is **assertions**: checks for things that should never happen, which throw if they do (\`if (!list.length) throw new Error("empty list")\`). They don't handle errors; they make bugs show themselves early.
      `,
    ),
    code(
      "Throwing and catching",
      md`
Run it and follow which blocks run for each input.
      `,
      js`class InputError extends Error {}

function parseAge(text) {
  const age = Number(text);
  if (text.trim() === "" || Number.isNaN(age)) throw new InputError(\`"\${text}" isn't a number\`);
  if (age < 0 || age > 150) throw new InputError(\`\${age} isn't a believable age\`);
  return age;
}

for (const input of ["42", "forty", "-3", " "]) {
  try {
    console.log("age:", parseAge(input));
  } catch (e) {
    if (!(e instanceof InputError)) throw e;
    console.log("bad input:", e.message);
  } finally {
    console.log("  (checked", JSON.stringify(input) + ")");
  }
}`,
      md`
Add \`"12.5"\` to the inputs, then make \`parseAge\` reject ages that aren't whole numbers (\`Number.isInteger\`).
      `,
    ),
    practice(
      choose(
        md`
What happens to the rest of a \`try\` block after a line in it throws?
        `,
        [
          md`
it's skipped
          `,
          md`
it runs after the \`catch\`
          `,
          md`
it runs before the \`catch\`
          `,
        ],
        0,
        md`
Control jumps straight to \`catch\`.
        `,
      ),
      choose(
        md`
When does a \`finally\` block run?
        `,
        [
          md`
always, whether or not something was thrown
          `,
          md`
only if nothing was thrown
          `,
          md`
only after a \`catch\`
          `,
        ],
        0,
        md`
That's what it's for.
        `,
      ),
      program(
        md`
Write \`safeParse(text)\` that returns \`JSON.parse(text)\`, or \`null\` if the text isn't valid JSON (\`JSON.parse\` throws a \`SyntaxError\` then).
        `,
        js`function safeParse(text) {
  return JSON.parse(text);
}`,
        [
          test(
            'safeParse("[1, 2]") works',
            'same(safeParse("[1, 2]"), [1, 2])',
          ),
          test('safeParse("{oops") is null', 'safeParse("{oops") === null'),
        ],
        js`function safeParse(text) {
  try {
    return JSON.parse(text);
  } catch (e) {
    if (e instanceof SyntaxError) return null;
    throw e;
  }
}`,
        md`
Catch the \`SyntaxError\` and rethrow anything else.
        `,
      ),
    ),
    quiz(
      num(
        md`
\`function f() { try { return 1; } finally { console.log("x"); } }\` How many times is "x" logged by \`f()\`?
        `,
        1,
        md`
\`finally\` runs even when \`try\` returns.
        `,
      ),
      choose(
        md`
Why define a class like \`class InputError extends Error {}\`?
        `,
        [
          md`
to catch only the failures you expect, with \`instanceof\`
          `,
          md`
because \`Error\` can't be thrown
          `,
          md`
to make errors faster
          `,
        ],
        0,
        md`
Selective catching.
        `,
      ),
      choose(
        md`
In a \`catch\`, what should you usually do with an error you didn't expect?
        `,
        [
          md`
rethrow it
          `,
          md`
ignore it
          `,
          md`
log "invalid input"
          `,
        ],
        0,
        md`
Let it reach code that can handle it.
        `,
      ),
      choose(
        md`
What does an uncaught exception do?
        `,
        [
          md`
stops the program and reports the error
          `,
          md`
returns \`undefined\`
          `,
          md`
is silently ignored
          `,
        ],
        0,
        md`
It unwinds the whole stack.
        `,
      ),
      program(
        md`
Write \`reliableMultiply(a, b)\`, which calls \`primitiveMultiply(a, b)\` (already defined; it fails at random with a \`MultiplicatorUnitFailure\`) and keeps retrying until it succeeds. Rethrow any other kind of error.
        `,
        js`class MultiplicatorUnitFailure extends Error {}
function primitiveMultiply(a, b) {
  if (Math.random() < 0.5) return a * b;
  throw new MultiplicatorUnitFailure("Klunk");
}

function reliableMultiply(a, b) {
  return primitiveMultiply(a, b);
}`,
        [
          test(
            "8 × 8 is 64, every time",
            "Array.from({ length: 20 }, () => reliableMultiply(8, 8)).every((x) => x === 64)",
          ),
          test(
            "other errors still escape",
            "(() => { const old = primitiveMultiply; primitiveMultiply = () => { throw new TypeError('x'); }; try { reliableMultiply(1, 1); return false; } catch (e) { return e instanceof TypeError; } finally { primitiveMultiply = old; } })()",
          ),
        ],
        js`class MultiplicatorUnitFailure extends Error {}
function primitiveMultiply(a, b) {
  if (Math.random() < 0.5) return a * b;
  throw new MultiplicatorUnitFailure("Klunk");
}

function reliableMultiply(a, b) {
  for (;;) {
    try {
      return primitiveMultiply(a, b);
    } catch (e) {
      if (!(e instanceof MultiplicatorUnitFailure)) throw e;
    }
  }
}`,
        md`
A loop that only ends when the call returns; catch just the one error class.
        `,
      ),
    ),
  ),

  chapterTest(
    "errors-test",
    "Chapter 7 test",
    md`
This test covers the chapter: kinds of errors, strict mode, testing and debugging, and exceptions with \`throw\`, \`try\`, \`catch\`, \`finally\` and custom error classes.

There are no hints. You need 70% to pass, and you can take it again.
    `,
    choose(
      md`
A missing closing bracket causes a…
      `,
      [
        md`
\`SyntaxError\`, before anything runs
        `,
        md`
\`TypeError\` at that line
        `,
        md`
wrong result
        `,
      ],
      0,
      md`
Invalid code can't run at all.
      `,
    ),
    choose(
      md`
What does \`null.length\` throw?
      `,
      [
        md`
\`TypeError\`
        `,
        md`
\`ReferenceError\`
        `,
        md`
nothing: it's \`undefined\`
        `,
      ],
      0,
      md`
You can't read properties of null.
      `,
    ),
    choose(
      md`
What's the downside of returning special values like \`-1\` for failure?
      `,
      [
        md`
every caller must remember to check
        `,
        md`
they're slower
        `,
        md`
they can't be numbers
        `,
      ],
      0,
      md`
Forgotten checks let bad values travel.
      `,
    ),
    num(
      md`
\`let n = 0; try { n += 1; throw new Error(); n += 10; } catch { n += 100; } finally { n += 1000; }\` What is \`n\`?
      `,
      1101,
      md`
1, skip the 10, then 100 and 1000.
      `,
    ),
    choose(
      md`
Which is true of \`e instanceof InputError\` when \`InputError extends Error\`?
      `,
      [
        md`
it's true for InputErrors only, not every Error
        `,
        md`
it's true for every Error
        `,
        md`
it's always false
        `,
      ],
      0,
      md`
Subclasses narrow it.
      `,
    ),
    choose(
      md`
What does a stack trace show?
      `,
      [
        md`
which functions were running when the error was made
        `,
        md`
every value in the program
        `,
        md`
how long the program ran
        `,
      ],
      0,
      md`
A map back to the cause.
      `,
    ),
    choose(
      md`
What is TypeScript?
      `,
      [
        md`
JavaScript with type annotations that are checked before running
        `,
        md`
a JavaScript test library
        `,
        md`
a faster JavaScript engine
        `,
      ],
      0,
      md`
It catches type mistakes early.
      `,
    ),
    choose(
      md`
Which is the best way to find a bug?
      `,
      [
        md`
log values to narrow down where they go wrong
        `,
        md`
change random lines
        `,
        md`
add a \`catch\` that ignores everything
        `,
      ],
      0,
      md`
Methodical narrowing.
      `,
    ),
    program(
      md`
Write \`divide(a, b)\` that throws a \`RangeError\` with the message \`"Can't divide by zero"\` when \`b\` is 0, and returns \`a / b\` otherwise.
      `,
      js`function divide(a, b) {
  return a / b;
}`,
      [
        test("divide(9, 3) is 3", "divide(9, 3) === 3"),
        test(
          "divide(1, 0) throws a RangeError",
          '(() => { try { divide(1, 0); return false; } catch (e) { return e instanceof RangeError && e.message === "Can\'t divide by zero"; } })()',
        ),
      ],
      js`function divide(a, b) {
  if (b === 0) throw new RangeError("Can't divide by zero");
  return a / b;
}`,
      md`
Check first, throw, otherwise divide.
      `,
    ),
    program(
      md`
Write \`withBoxUnlocked(box, body)\`: set \`box.locked = false\`, call \`body()\`, and make sure \`box.locked\` is \`true\` again afterwards, **even if \`body\` throws** (let the error carry on). If the box was already unlocked, leave it unlocked.
      `,
      js`function withBoxUnlocked(box, body) {
  box.locked = false;
  body();
  box.locked = true;
}`,
      [
        test(
          "relocks after an error",
          "(() => { const box = { locked: true }; try { withBoxUnlocked(box, () => { throw new Error('x'); }); } catch {} return box.locked === true; })()",
        ),
        test(
          "the error still escapes",
          "(() => { try { withBoxUnlocked({ locked: true }, () => { throw new Error('pirates'); }); return false; } catch (e) { return e.message === 'pirates'; } })()",
        ),
        test(
          "leaves an unlocked box unlocked",
          "(() => { const box = { locked: false }; withBoxUnlocked(box, () => {}); return box.locked === false; })()",
        ),
      ],
      js`function withBoxUnlocked(box, body) {
  const wasLocked = box.locked;
  box.locked = false;
  try {
    return body();
  } finally {
    box.locked = wasLocked;
  }
}`,
      md`
Remember the old state and restore it in \`finally\`.
      `,
    ),
  ),
);
