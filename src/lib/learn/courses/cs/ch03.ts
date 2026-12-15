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

/** Chapter 3: functions. */
export const CH3 = chapter(
  "functions",
  "Functions",
  "Wrapping code in a name: defining and calling functions, parameters and return values, scope, closures, and functions that call themselves.",

  lesson(
    "defining-functions",
    "Defining and calling functions",
    "Write functions with parameters and return values, in all three notations, and understand where bindings are visible.",
    read(
      "Why functions",
      md`
A **function** is a piece of program wrapped in a value, so it can be run whenever you need it, as often as you need it, with different inputs each time. You've already used some: \`console.log\`, \`Math.max\`.

Functions are the main tool for structuring programs. They let you:

- **avoid repetition**: write a calculation once and use it everywhere;
- **name ideas**: \`isLeapYear(2024)\` says what it means, where the formula inside doesn't;
- **split big problems** into small pieces you can understand and test one at a time.

Here's one:

~~~js
const square = function (x) {
  return x * x;
};
console.log(square(12)); // 144
~~~

The function has a **parameter**, \`x\`, a name for the input. Calling \`square(12)\` runs the body with \`x\` bound to \`12\`, the **argument**. \`return\` ends the function and gives back a value, which becomes the value of the call expression. A function with no \`return\` (or a bare \`return;\`) gives back \`undefined\`.

Functions can take any number of parameters, including none. Calling with too few arguments leaves the missing parameters \`undefined\`, and extra arguments are ignored, so it's worth giving a parameter a **default value** when it's optional: \`function power(base, exponent = 2)\`.
      `,
    ),
    read(
      "Three ways to write a function",
      md`
JavaScript has three notations for functions, which you'll see all the time.

A **function declaration** is a statement that defines a binding:

~~~js
function square(x) {
  return x * x;
}
~~~

Declarations are _hoisted_: you can call them in code above where they're written.

A **function expression** makes a function value you can store anywhere, as in \`const square = function (x) { … };\`.

An **arrow function** is a shorter expression, using \`=>\`:

~~~js
const square = (x) => x * x;
const add = (a, b) => a + b;
const greet = () => console.log("hi");
~~~

When the body after the arrow is a single expression, its value is returned automatically. For more than one statement, use braces and a \`return\`:

~~~js
const roundTo = (n, step) => {
  const steps = Math.round(n / step);
  return steps * step;
};
~~~

They're mostly interchangeable. This course uses declarations for named, top-level functions and arrows for short ones passed to other functions.
      `,
    ),
    read(
      "Scope",
      md`
Each binding has a **scope**, the part of the program where it's visible. Bindings created outside any function or block are **global**: visible everywhere. Bindings created inside a function, including its parameters, are **local**: they exist only inside that function, and they're made fresh on every call.

~~~js
const x = 10;
function halve(n) {
  const x = n / 2; // a different x, local to halve
  return x;
}
console.log(halve(100), x); // 50 10
~~~

Scopes nest: code can see the bindings of every scope around it, and inner bindings with the same name **shadow** outer ones. Here the \`x\` inside \`halve\` hides the global \`x\` without changing it.

This isolation is what makes functions safe to reuse: a function's local bindings can't clash with yours. The flip side is that a function that _changes_ a global binding has a hidden side effect. Functions that only use their parameters and return a result (**pure functions**) are the easiest to test and reason about, so prefer them when you can.
      `,
    ),
    code(
      "Three notations",
      md`
The same idea written three ways. Run it, then add your own.
      `,
      js`function cube(x) {
  return x * x * x;
}
const half = function (x) {
  return x / 2;
};
const isEven = (n) => n % 2 === 0;
const power = (base, exponent = 2) => base ** exponent;

console.log(cube(3), half(9), isEven(10), isEven(7));
console.log(power(5), power(2, 10));`,
      md`
Write \`average(a, b)\` as an arrow function and log \`average(3, 8)\`.
      `,
    ),
    practice(
      choose(
        md`
What does \`const f = (x) => { x * 2 }; console.log(f(3));\` log?
        `,
        [
          md`
\`undefined\`
          `,
          md`
\`6\`
          `,
          md`
an error
          `,
        ],
        0,
        md`
With braces, an arrow needs an explicit \`return\`.
        `,
      ),
      program(
        md`
Write a function \`min(a, b)\` that returns the smaller of its two arguments, without using \`Math.min\`.
        `,
        js`function min(a, b) {
  // your code
}`,
        [
          test("min(0, 10) is 0", "min(0, 10) === 0"),
          test("min(0, -10) is -10", "min(0, -10) === -10"),
          test("min(4, 4) is 4", "min(4, 4) === 4"),
        ],
        js`function min(a, b) {
  return a < b ? a : b;
}`,
        md`
One comparison chooses which to return.
        `,
      ),
      program(
        md`
Write an arrow function \`isLeapYear(year)\`: a year is a leap year if it's divisible by 4, except century years, which must be divisible by 400.
        `,
        js`const isLeapYear = (year) => false;`,
        [
          test("2024 is a leap year", "isLeapYear(2024) === true"),
          test("2023 isn't", "isLeapYear(2023) === false"),
          test("1900 isn't", "isLeapYear(1900) === false"),
          test("2000 is", "isLeapYear(2000) === true"),
        ],
        js`const isLeapYear = (year) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;`,
        md`
Combine the three rules with \`&&\` and \`||\`.
        `,
      ),
    ),
    quiz(
      choose(
        md`
What does a function return if it has no \`return\` statement?
        `,
        [
          md`
\`undefined\`
          `,
          md`
\`null\`
          `,
          md`
its last expression
          `,
        ],
        0,
        md`
Only arrow functions without braces return their expression.
        `,
      ),
      num(
        md`
With \`const p = (b, e = 2) => b ** e;\`, what is \`p(3)\`?
        `,
        9,
        md`
\`e\` defaults to 2.
        `,
      ),
      choose(
        md`
Which notation can be called in code _above_ where it's written?
        `,
        [
          md`
a function declaration
          `,
          md`
a function expression in \`const\`
          `,
          md`
an arrow function in \`const\`
          `,
        ],
        0,
        md`
Declarations are hoisted.
        `,
      ),
      choose(
        md`
\`let n = 1; function f(n) { n = 5; } f(n); console.log(n);\` logs…
        `,
        [
          md`
\`1\`
          `,
          md`
\`5\`
          `,
          md`
\`undefined\`
          `,
        ],
        0,
        md`
The parameter \`n\` shadows the global; assigning it doesn't touch the outer one.
        `,
      ),
      program(
        md`
Write \`countChar(text, ch)\` that returns how many times the character \`ch\` appears in \`text\`. (\`text[i]\` is the character at position \`i\`.)
        `,
        js`function countChar(text, ch) {
  return 0;
}`,
        [
          test(
            'countChar("banana", "a") is 3',
            'countChar("banana", "a") === 3',
          ),
          test('countChar("kiwi", "z") is 0', 'countChar("kiwi", "z") === 0'),
          test('countChar("BbB", "B") is 2', 'countChar("BbB", "B") === 2'),
        ],
        js`function countChar(text, ch) {
  let count = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === ch) count++;
  }
  return count;
}`,
        md`
Loop over the positions and count matches.
        `,
      ),
    ),
  ),

  lesson(
    "closure-and-recursion",
    "Closures and recursion",
    "Use functions as values, see how closures remember their environment, and solve problems with functions that call themselves.",
    read(
      "Functions are values",
      md`
A function is a value like a number or a string. You can store it in a binding, pass it as an argument, and return it from another function. That idea opens up a lot.

A function that _returns_ a function can make customised functions on demand:

~~~js
function multiplier(factor) {
  return (n) => n * factor;
}
const twice = multiplier(2);
const triple = multiplier(3);
console.log(twice(5), triple(5)); // 10 15
~~~

Notice what's happening. \`multiplier(2)\` runs, creates a local binding \`factor = 2\`, returns the arrow function, and finishes. Yet when we call \`twice(5)\` later, the arrow can still see \`factor\`.

That's a **closure**: a function remembers the bindings from the scope where it was _created_, even after that scope has finished running. Each call to \`multiplier\` creates a fresh \`factor\`, so \`twice\` and \`triple\` each keep their own.

Closures are how a function can carry private state around:

~~~js
function makeCounter() {
  let count = 0;
  return () => ++count;
}
const next = makeCounter();
next();
next();
console.log(next()); // 3
~~~

Nothing outside can reach \`count\` except through \`next\`.
      `,
    ),
    read(
      "Recursion",
      md`
A function may call itself. That's **recursion**, and it fits problems that contain smaller copies of themselves. For example, $b^n$ is $b$ times $b^{n-1}$:

~~~js
function power(base, exponent) {
  if (exponent === 0) return 1;
  return base * power(base, exponent - 1);
}
~~~

Every recursive function needs two parts:

- a **base case** that answers directly without recursing (here, any number to the power 0 is 1);
- a **recursive case** that calls itself on a _smaller_ problem, getting closer to the base case each time.

Forget the base case, or fail to shrink the problem, and the calls never end. JavaScript keeps a **call stack** of the functions waiting for an answer, and when it gets too deep you get "Maximum call stack size exceeded".

Recursion isn't always the fastest choice: a loop doing the same work usually runs faster and uses less memory. But for some problems, like exploring every possibility or walking a tree-shaped structure, the recursive version is far simpler to write and to get right.
      `,
    ),
    read(
      "Recursion that explores",
      md`
Here's a problem where recursion shines. Start from 1 and repeatedly either **add 5** or **multiply by 3**. Can you reach a given number, and how?

~~~js
function findSolution(target) {
  function find(current, history) {
    if (current === target) return history;
    if (current > target) return null;
    return (
      find(current + 5, \`(\${history} + 5)\`) ??
      find(current * 3, \`(\${history} * 3)\`)
    );
  }
  return find(1, "1");
}
console.log(findSolution(24)); // (((1 * 3) + 5) * 3)
~~~

The inner function \`find\` tries one path; if that path runs past the target it reports \`null\`, and \`??\` makes it try the other branch. It doesn't care how many steps it takes: the recursion explores every possibility until one works.

Writing this with loops would need you to keep track of all the paths still to try yourself. The recursive version leaves that bookkeeping to the call stack.

A good way to understand any recursive function is to trust it: assume the recursive call returns the right answer for the smaller problem, and check that this call combines it correctly.
      `,
    ),
    code(
      "Closures and a recursive search",
      md`
Run it, then try other targets for \`findSolution\`. Some numbers can't be reached at all: which?
      `,
      js`function makeCounter() {
  let count = 0;
  return () => ++count;
}
const a = makeCounter();
const b = makeCounter();
a(); a();
console.log("a:", a(), "b:", b());

function findSolution(target) {
  function find(current, history) {
    if (current === target) return history;
    if (current > target) return null;
    return find(current + 5, \`(\${history} + 5)\`) ??
           find(current * 3, \`(\${history} * 3)\`);
  }
  return find(1, "1");
}
console.log(findSolution(24));
console.log(findSolution(13));`,
      md`
Change \`makeCounter\` to take a \`step\` parameter, so \`makeCounter(10)\` counts 10, 20, 30.
      `,
    ),
    practice(
      num(
        md`
With \`const add = (a) => (b) => a + b;\`, what is \`add(3)(4)\`?
        `,
        7,
        md`
\`add(3)\` returns a function that adds 3.
        `,
      ),
      program(
        md`
Write a recursive \`factorial(n)\`: \`factorial(0)\` is 1, and \`factorial(n)\` is \`n * factorial(n - 1)\`.
        `,
        js`function factorial(n) {
  return 1;
}`,
        [
          test("factorial(0) is 1", "factorial(0) === 1"),
          test("factorial(5) is 120", "factorial(5) === 120"),
          test("factorial(10) is 3628800", "factorial(10) === 3628800"),
        ],
        js`function factorial(n) {
  if (n === 0) return 1;
  return n * factorial(n - 1);
}`,
        md`
Base case 0, recursive case \`n - 1\`.
        `,
      ),
      program(
        md`
Write \`isEven(n)\` **recursively**, for whole numbers 0 and up: 0 is even, 1 is odd, and \`n\` is even exactly when \`n - 2\` is. (No \`%\`.)
        `,
        js`function isEven(n) {
  return true;
}`,
        [
          test("50 is even", "isEven(50) === true"),
          test("75 is odd", "isEven(75) === false"),
          test("0 is even", "isEven(0) === true"),
        ],
        js`function isEven(n) {
  if (n === 0) return true;
  if (n === 1) return false;
  return isEven(n - 2);
}`,
        md`
Two base cases, then shrink by 2.
        `,
      ),
    ),
    quiz(
      choose(
        md`
What is a closure?
        `,
        [
          md`
a function together with the bindings from where it was created
          `,
          md`
a function that has finished running
          `,
          md`
a function with no parameters
          `,
        ],
        0,
        md`
It keeps access to its surrounding scope.
        `,
      ),
      num(
        md`
\`function make() { let n = 10; return () => n--; } const f = make(); f(); f();\` What does \`f()\` return the third time?
        `,
        8,
        md`
\`n--\` returns the old value: 10, 9, 8.
        `,
      ),
      choose(
        md`
What happens if a recursive function never reaches its base case?
        `,
        [
          md`
the call stack overflows with an error
          `,
          md`
it returns \`undefined\`
          `,
          md`
it loops quietly forever
          `,
        ],
        0,
        md`
"Maximum call stack size exceeded".
        `,
      ),
      num(
        md`
With \`const f = (n) => (n <= 1 ? n : f(n - 1) + f(n - 2));\`, what is \`f(10)\`?
        `,
        55,
        md`
It's the Fibonacci sequence: 0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55.
        `,
      ),
      program(
        md`
Write \`sumDigits(n)\` recursively: the sum of the digits of a whole number, so \`sumDigits(1234)\` is 10. (\`n % 10\` is the last digit and \`Math.floor(n / 10)\` drops it.)
        `,
        js`function sumDigits(n) {
  return 0;
}`,
        [
          test("sumDigits(1234) is 10", "sumDigits(1234) === 10"),
          test("sumDigits(7) is 7", "sumDigits(7) === 7"),
          test("sumDigits(9045) is 18", "sumDigits(9045) === 18"),
        ],
        js`function sumDigits(n) {
  if (n < 10) return n;
  return (n % 10) + sumDigits(Math.floor(n / 10));
}`,
        md`
A one-digit number is its own sum.
        `,
      ),
    ),
  ),

  chapterTest(
    "functions-test",
    "Chapter 3 test",
    md`
This test covers the chapter: function declarations, expressions and arrows, parameters, defaults and return values, scope and shadowing, closures, and recursion.

There are no hints. You need 70% to pass, and you can take it again.
    `,
    num(
      md`
What is \`((x, y = 10) => x * y)(4)\`?
      `,
      40,
      md`
\`y\` defaults to 10.
      `,
    ),
    choose(
      md`
\`const g = () => { return; }; g()\` gives…
      `,
      [
        md`
\`undefined\`
        `,
        md`
\`null\`
        `,
        md`
an error
        `,
      ],
      0,
      md`
A bare \`return\` gives \`undefined\`.
      `,
    ),
    choose(
      md`
\`let x = 1; function f() { x = 2; } f(); console.log(x);\` logs…
      `,
      [
        md`
\`2\`
        `,
        md`
\`1\`
        `,
        md`
an error
        `,
      ],
      0,
      md`
No local \`x\` here, so it changes the global one.
      `,
    ),
    num(
      md`
\`const adder = (n) => (m) => n + m; const add10 = adder(10);\` What is \`add10(add10(1))\`?
      `,
      21,
      md`
11, then 21.
      `,
    ),
    choose(
      md`
Which part of a recursive function stops the recursion?
      `,
      [
        md`
the base case
        `,
        md`
the recursive case
        `,
        md`
the return value
        `,
      ],
      0,
      md`
It answers without calling itself.
      `,
    ),
    num(
      md`
\`function r(n) { return n === 0 ? 0 : n + r(n - 1); }\` What is \`r(100)\`?
      `,
      5050,
      md`
1 + 2 + … + 100.
      `,
    ),
    choose(
      md`
Two counters made by separate calls to the same \`makeCounter()\`…
      `,
      [
        md`
each have their own count
        `,
        md`
share one count
        `,
        md`
can't both exist
        `,
      ],
      0,
      md`
Each call creates a new local binding.
      `,
    ),
    program(
      md`
Write \`clamp(value, low, high)\` that returns \`value\` limited to the range from \`low\` to \`high\`.
      `,
      js`function clamp(value, low, high) {
  return value;
}`,
      [
        test("clamp(5, 0, 10) is 5", "clamp(5, 0, 10) === 5"),
        test("clamp(-3, 0, 10) is 0", "clamp(-3, 0, 10) === 0"),
        test("clamp(42, 0, 10) is 10", "clamp(42, 0, 10) === 10"),
      ],
      js`function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}`,
      md`
\`Math.max\` raises it to \`low\`, \`Math.min\` lowers it to \`high\`.
      `,
    ),
    program(
      md`
Write a recursive \`gcd(a, b)\`, the greatest common divisor, using Euclid's rule: \`gcd(a, 0)\` is \`a\`, and \`gcd(a, b)\` is \`gcd(b, a % b)\`.
      `,
      js`function gcd(a, b) {
  return 1;
}`,
      [
        test("gcd(12, 18) is 6", "gcd(12, 18) === 6"),
        test("gcd(17, 5) is 1", "gcd(17, 5) === 1"),
        test("gcd(100, 75) is 25", "gcd(100, 75) === 25"),
      ],
      js`function gcd(a, b) {
  if (b === 0) return a;
  return gcd(b, a % b);
}`,
      md`
The remainder shrinks every step until it's 0.
      `,
    ),
  ),
);
