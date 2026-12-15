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

/** Chapter 5: higher-order functions. */
export const CH5 = chapter(
  "higher-order",
  "Higher-order functions",
  "Functions that take or return other functions: abstracting over actions, and the array methods forEach, filter, map, reduce, some, every and find.",

  lesson(
    "abstraction",
    "Abstraction and higher-order functions",
    "See why abstraction matters and write functions that take functions as arguments.",
    read(
      "Abstraction",
      md`
Compare two programs that add the numbers from 1 to 10. The first:

~~~js
let total = 0,
  count = 1;
while (count <= 10) {
  total += count;
  count += 1;
}
console.log(total);
~~~

The second: \`console.log(sum(range(1, 10)));\`

The second is shorter and much easier to check, because it's written in terms of ideas (a range, a sum) instead of mechanics (counters, conditions). The details didn't vanish; they moved into \`sum\` and \`range\`, which are written once and trusted after that.

That's **abstraction**: hiding details behind a name so you can think at a higher level. Every function you write is an abstraction. The question this chapter asks is how far it can go.

Plain functions abstract over _values_: \`square(x)\` works for any number. But often what varies between two pieces of code isn't a value but an **action**: "do something for each element", "keep the elements that pass some test". To abstract over actions, we need functions that take other functions.
      `,
    ),
    read(
      "Functions that take functions",
      md`
A **higher-order function** is one that takes a function as an argument or returns one. You've seen the second kind (\`multiplier\` in chapter 3). Here's the first kind:

~~~js
function repeat(n, action) {
  for (let i = 0; i < n; i++) action(i);
}
repeat(3, console.log);
repeat(3, (i) => console.log(\`step \${i}\`));
~~~

\`repeat\` knows _how often_; the function you pass in knows _what to do_. You can pass an existing function or write one on the spot with an arrow. A function passed in to be called later is often called a **callback**.

Higher-order functions can also wrap or change other functions:

~~~js
function noisy(f) {
  return (...args) => {
    const result = f(...args);
    console.log("called with", args, "returned", result);
    return result;
  };
}
noisy(Math.min)(3, 2, 1);
~~~

And they can build new control flow, like an \`unless\` that runs a callback only when a condition is false. Code that would otherwise be repeated with small differences can usually become one higher-order function plus a few small callbacks.
      `,
    ),
    read(
      "Composing behaviour",
      md`
Because functions are values, you can combine them like data. A tiny but handy example is **composition**: given two functions, make one that applies them in turn.

~~~js
const compose = (f, g) => (x) => f(g(x));
const double = (x) => x * 2;
const inc = (x) => x + 1;
const doubleThenInc = compose(inc, double);
doubleThenInc(5); // 11
~~~

Notice the order: \`compose(inc, double)\` runs \`double\` first, just as in maths $(f \circ g)(x) = f(g(x))$.

This style of programming, building programs out of small functions passed around as values, is called **functional programming**. JavaScript isn't purely functional, but it borrows the best parts, and the built-in array methods in the next lesson are its most used example.

There's a cost to keep in mind. Abstractions run a little slower than hand-written loops, since each callback is a function call. For nearly all programs that doesn't matter; clarity wins. Write the clear version first, and only hand-tune code you've _measured_ to be slow.
      `,
    ),
    code(
      "Your own higher-order functions",
      md`
\`repeat\` and \`compose\` in action. Run it, then try passing different callbacks.
      `,
      js`function repeat(n, action) {
  for (let i = 0; i < n; i++) action(i);
}
const lines = [];
repeat(4, (i) => lines.push("#".repeat(i + 1)));
console.log(lines.join("\n"));

const compose = (f, g) => (x) => f(g(x));
const double = (x) => x * 2;
const inc = (x) => x + 1;
console.log(compose(inc, double)(5), compose(double, inc)(5));

function unless(test, then) {
  if (!test) then();
}
repeat(6, (n) => unless(n % 2 === 1, () => console.log(n, "is even")));`,
      md`
Write \`twice(f)\` that returns a function applying \`f\` two times, and log \`twice(inc)(10)\`.
      `,
    ),
    practice(
      num(
        md`
With \`const compose = (f, g) => (x) => f(g(x));\`, what is \`compose((x) => x * x, (x) => x + 1)(3)\`?
        `,
        16,
        md`
\`x + 1\` first gives 4, then squared.
        `,
      ),
      program(
        md`
Write \`loop(start, test, update, body)\`: start a value at \`start\`; while \`test(value)\` is true, call \`body(value)\` and then set \`value\` to \`update(value)\`.
        `,
        js`function loop(start, test, update, body) {
}`,
        [
          test(
            "counts 3, 2, 1",
            "(() => { const seen = []; loop(3, (n) => n > 0, (n) => n - 1, (n) => seen.push(n)); return same(seen, [3, 2, 1]); })()",
          ),
          test(
            "stops at once if the test fails",
            "(() => { let calls = 0; loop(0, (n) => n > 0, (n) => n - 1, () => calls++); return calls === 0; })()",
          ),
        ],
        js`function loop(start, test, update, body) {
  for (let value = start; test(value); value = update(value)) {
    body(value);
  }
}`,
        md`
A \`for\` loop with the three callbacks in its three slots.
        `,
      ),
      program(
        md`
Write \`countWhere(array, test)\` that returns how many elements make \`test\` return true.
        `,
        js`function countWhere(array, test) {
  return 0;
}`,
        [
          test(
            "counts the even numbers",
            "countWhere([1, 2, 3, 4, 6], (n) => n % 2 === 0) === 3",
          ),
          test("an empty array gives 0", "countWhere([], () => true) === 0"),
        ],
        js`function countWhere(array, test) {
  let count = 0;
  for (const x of array) if (test(x)) count++;
  return count;
}`,
        md`
Call the callback on each element.
        `,
      ),
    ),
    quiz(
      choose(
        md`
What makes a function "higher-order"?
        `,
        [
          md`
it takes or returns a function
          `,
          md`
it calls itself
          `,
          md`
it has more than two parameters
          `,
        ],
        0,
        md`
Functions as arguments or results.
        `,
      ),
      choose(
        md`
What is abstraction?
        `,
        [
          md`
hiding details behind a name so you can think at a higher level
          `,
          md`
making code shorter by removing comments
          `,
          md`
running code faster
          `,
        ],
        0,
        md`
The details move into a function you trust.
        `,
      ),
      num(
        md`
\`const apply3 = (f) => f(f(f(1)));\` What is \`apply3((x) => x * 2)\`?
        `,
        8,
        md`
1, 2, 4, 8.
        `,
      ),
      choose(
        md`
In \`compose(f, g)(x)\` defined as \`f(g(x))\`, which function runs first?
        `,
        [
          md`
\`g\`
          `,
          md`
\`f\`
          `,
        ],
        0,
        md`
The inner call runs first.
        `,
      ),
      program(
        md`
Write \`once(f)\` that returns a function which calls \`f\` the first time it's called (returning its result) and does nothing on later calls (returning \`undefined\`).
        `,
        js`function once(f) {
  return f;
}`,
        [
          test(
            "calls f only once",
            "(() => { let n = 0; const g = once(() => ++n); g(); g(); g(); return n === 1; })()",
          ),
          test("returns f's result the first time", "once(() => 42)() === 42"),
        ],
        js`function once(f) {
  let done = false;
  return (...args) => {
    if (done) return undefined;
    done = true;
    return f(...args);
  };
}`,
        md`
A closure remembers whether it has run.
        `,
      ),
    ),
  ),

  lesson(
    "array-methods",
    "filter, map, reduce and friends",
    "Transform data with the built-in higher-order array methods and chain them together.",
    read(
      "filter and map",
      md`
Arrays have built-in higher-order methods that replace most hand-written loops. Each takes a callback, which is called with each element (and its index as a second argument, if you want it).

\`forEach(f)\` just calls \`f\` on every element, like a \`for … of\` loop.

\`filter(test)\` returns a **new array** with only the elements for which \`test\` returns something truthy:

~~~js
const scores = [72, 95, 48, 88, 61];
const passes = scores.filter((s) => s >= 60); // [72, 95, 88, 61]
~~~

\`map(f)\` returns a **new array** of the same length, with \`f\` applied to every element:

~~~js
const percents = scores.map((s) => s + "%"); // ["72%", "95%", …]
~~~

Neither changes the original array. They're **pure**: they build new arrays, which is what makes them safe to combine.

With an array of objects, \`map\` is perfect for pulling out one property (\`people.map((p) => p.name)\`) and \`filter\` for picking records (\`people.filter((p) => p.age >= 18)\`).
      `,
    ),
    read(
      "reduce",
      md`
The other common job with arrays is to compute **one value** from all of them: a sum, a maximum, a count. That's \`reduce\`, also called _fold_:

~~~js
const total = [1, 2, 3, 4].reduce((acc, n) => acc + n, 0); // 10
~~~

It takes a **combining function** and a **starting value**. It sets the accumulator \`acc\` to the start, then for each element replaces \`acc\` with \`combine(acc, element)\`, and returns the final \`acc\`. It's exactly the accumulator loop from chapter 2, packaged up.

You can leave out the starting value, and then the first element is used instead, but that fails on an empty array, so it's safest to give one.

\`reduce\` can build any kind of result, including objects:

~~~js
const longest = words.reduce((a, b) => (b.length > a.length ? b : a), "");
const byFirst = words.reduce((groups, w) => {
  (groups[w[0]] ??= []).push(w);
  return groups;
}, {});
~~~

When a \`reduce\` gets hard to read, a plain loop is fine. The goal is clear code, not clever code.
      `,
    ),
    read(
      "some, every, find, and chaining",
      md`
A few more methods answer common questions:

- \`some(test)\`: does **any** element pass? (\`true\`/\`false\`)
- \`every(test)\`: do **all** elements pass?
- \`find(test)\`: the **first** element that passes, or \`undefined\`;
- \`findIndex(test)\`: its index, or \`-1\`;
- \`sort(compare)\`: sorts **in place**, using a compare function that returns a negative number if \`a\` should come first: \`nums.sort((a, b) => a - b)\` for ascending numbers. Without one, \`sort\` compares as strings, so \`[10, 9, 1].sort()\` gives \`[1, 10, 9]\`.

Because \`filter\` and \`map\` return arrays, you can **chain** them into a pipeline that reads like a description of the job:

~~~js
const average = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const adultAges = people.filter((p) => p.age >= 18).map((p) => p.age);
console.log(average(adultAges));
~~~

"Take the adults, get their ages, average them." Each step is small and testable on its own, and none of them changes the original data.
      `,
    ),
    code(
      "A data pipeline",
      md`
A small dataset and a few questions about it. Run it, then ask your own questions.
      `,
      js`const languages = [
  { name: "JavaScript", year: 1995, typed: false },
  { name: "Python", year: 1991, typed: false },
  { name: "Java", year: 1995, typed: true },
  { name: "Rust", year: 2015, typed: true },
  { name: "Go", year: 2009, typed: true },
];

const typedNames = languages.filter((l) => l.typed).map((l) => l.name);
console.log("typed:", typedNames.join(", "));

const avgYear = languages.reduce((sum, l) => sum + l.year, 0) / languages.length;
console.log("average year:", avgYear);

console.log(languages.some((l) => l.year > 2010), languages.every((l) => l.year > 1990));
console.log(languages.find((l) => l.year === 1995).name);

const newestFirst = [...languages].sort((a, b) => b.year - a.year).map((l) => l.name);
console.log(newestFirst);`,
      md`
Find the names of languages from the 1990s, in alphabetical order.
      `,
    ),
    practice(
      choose(
        md`
What is \`[1, 2, 3, 4].filter((n) => n > 2).map((n) => n * 10)\`?
        `,
        [
          md`
\`[30, 40]\`
          `,
          md`
\`[10, 20, 30, 40]\`
          `,
          md`
\`[false, false, true, true]\`
          `,
        ],
        0,
        md`
Keep 3 and 4, then multiply.
        `,
      ),
      num(
        md`
What is \`[3, 1, 4, 1, 5].reduce((a, b) => Math.max(a, b), 0)\`?
        `,
        5,
        md`
The largest element.
        `,
      ),
      program(
        md`
Write \`namesOfAdults(people)\` that returns the names of people aged 18 or over, using \`filter\` and \`map\`.
        `,
        js`function namesOfAdults(people) {
  return [];
}`,
        [
          test(
            "picks Ann and Cy",
            'same(namesOfAdults([{ name: "Ann", age: 30 }, { name: "Bo", age: 12 }, { name: "Cy", age: 18 }]), ["Ann", "Cy"])',
          ),
          test(
            "no adults gives []",
            'same(namesOfAdults([{ name: "Kid", age: 5 }]), [])',
          ),
        ],
        js`function namesOfAdults(people) {
  return people.filter((p) => p.age >= 18).map((p) => p.name);
}`,
        md`
Filter first, then map.
        `,
      ),
      program(
        md`
Write \`flatten(arrays)\` using \`reduce\` and \`concat\`, turning an array of arrays into one array.
        `,
        js`function flatten(arrays) {
  return arrays;
}`,
        [
          test(
            "flattens [[1, 2, 3], [4, 5], [6]]",
            "same(flatten([[1, 2, 3], [4, 5], [6]]), [1, 2, 3, 4, 5, 6])",
          ),
          test("[] stays []", "same(flatten([]), [])"),
        ],
        js`function flatten(arrays) {
  return arrays.reduce((flat, a) => flat.concat(a), []);
}`,
        md`
Start from \`[]\` and concat each array on.
        `,
      ),
    ),
    quiz(
      choose(
        md`
What does \`[5, 10, 15].map((n, i) => i)\` give?
        `,
        [
          md`
\`[0, 1, 2]\`
          `,
          md`
\`[5, 10, 15]\`
          `,
          md`
\`[1, 2, 3]\`
          `,
        ],
        0,
        md`
The second callback argument is the index.
        `,
      ),
      choose(
        md`
What does \`[2, 4, 6].every((n) => n % 2 === 0)\` give?
        `,
        [
          md`
\`true\`
          `,
          md`
\`false\`
          `,
          md`
\`[true, true, true]\`
          `,
        ],
        0,
        md`
All are even.
        `,
      ),
      choose(
        md`
What is \`[10, 9, 1].sort()\`?
        `,
        [
          md`
\`[1, 10, 9]\`
          `,
          md`
\`[1, 9, 10]\`
          `,
          md`
\`[10, 9, 1]\`
          `,
        ],
        0,
        md`
Without a compare function, elements are compared as strings.
        `,
      ),
      choose(
        md`
What does \`[1, 2, 3].find((n) => n > 5)\` give?
        `,
        [
          md`
\`undefined\`
          `,
          md`
\`-1\`
          `,
          md`
\`[]\`
          `,
        ],
        0,
        md`
\`find\` gives undefined; \`findIndex\` would give -1.
        `,
      ),
      num(
        md`
What is \`["a", "bb", "ccc"].reduce((total, s) => total + s.length, 0)\`?
        `,
        6,
        md`
1 + 2 + 3.
        `,
      ),
      program(
        md`
Write \`average(numbers)\` with \`reduce\`, returning 0 for an empty array.
        `,
        js`function average(numbers) {
  return 0;
}`,
        [
          test("average([2, 4, 9]) is 5", "average([2, 4, 9]) === 5"),
          test("average([]) is 0", "average([]) === 0"),
        ],
        js`function average(numbers) {
  if (numbers.length === 0) return 0;
  return numbers.reduce((a, b) => a + b, 0) / numbers.length;
}`,
        md`
Sum with \`reduce\`, divide by the length, and handle empty first.
        `,
      ),
    ),
  ),

  chapterTest(
    "higher-order-test",
    "Chapter 5 test",
    md`
This test covers the chapter: abstraction, functions as arguments and results, composition, and the array methods \`forEach\`, \`filter\`, \`map\`, \`reduce\`, \`some\`, \`every\`, \`find\` and \`sort\`.

There are no hints. You need 70% to pass, and you can take it again.
    `,
    choose(
      md`
Which method returns an array the same length as the original?
      `,
      [
        md`
\`map\`
        `,
        md`
\`filter\`
        `,
        md`
\`reduce\`
        `,
      ],
      0,
      md`
One result per element.
      `,
    ),
    num(
      md`
What is \`[1, 2, 3, 4, 5].filter((n) => n % 2).length\`?
      `,
      3,
      md`
\`n % 2\` is truthy for the odd numbers.
      `,
    ),
    num(
      md`
What is \`[1, 2, 3].reduce((a, b) => a * b, 10)\`?
      `,
      60,
      md`
10 × 1 × 2 × 3.
      `,
    ),
    choose(
      md`
Which sorts numbers from largest to smallest?
      `,
      [
        md`
\`xs.sort((a, b) => b - a)\`
        `,
        md`
\`xs.sort((a, b) => a - b)\`
        `,
        md`
\`xs.sort()\`
        `,
      ],
      0,
      md`
A positive result puts \`b\` first.
      `,
    ),
    choose(
      md`
Does \`filter\` change the array it's called on?
      `,
      [
        md`
no, it returns a new array
        `,
        md`
yes
        `,
      ],
      0,
      md`
It's pure.
      `,
    ),
    choose(
      md`
What is \`[0, "", null].some((x) => x)\`?
      `,
      [
        md`
\`false\`
        `,
        md`
\`true\`
        `,
      ],
      0,
      md`
All three are falsy.
      `,
    ),
    num(
      md`
\`const twice = (f) => (x) => f(f(x));\` What is \`twice(twice((x) => x + 3))(0)\`?
      `,
      12,
      md`
The inner \`twice\` adds 6; doing that twice adds 12.
      `,
    ),
    choose(
      md`
Which describes a callback?
      `,
      [
        md`
a function passed to another function to be called by it
        `,
        md`
a function that returns itself
        `,
        md`
a function that calls the one that called it
        `,
      ],
      0,
      md`
Like the arrow you pass to \`map\`.
      `,
    ),
    program(
      md`
Write \`groupBy(array, keyOf)\` that returns an object whose keys are \`keyOf(element)\` and whose values are arrays of the elements with that key.
      `,
      js`function groupBy(array, keyOf) {
  return {};
}`,
      [
        test(
          "groups by length",
          'same(groupBy(["one", "two", "three"], (w) => w.length), { 3: ["one", "two"], 5: ["three"] })',
        ),
        test("[] gives {}", "same(groupBy([], (x) => x), {})"),
      ],
      js`function groupBy(array, keyOf) {
  const groups = {};
  for (const x of array) {
    const key = keyOf(x);
    if (!(key in groups)) groups[key] = [];
    groups[key].push(x);
  }
  return groups;
}`,
      md`
Make each group's array the first time you see its key.
      `,
    ),
    program(
      md`
Write \`mySome(array, test)\` **without** the built-in \`some\`: \`true\` if any element passes \`test\`.
      `,
      js`function mySome(array, test) {
  return false;
}`,
      [
        test(
          "finds an even number",
          "mySome([1, 3, 4], (n) => n % 2 === 0) === true",
        ),
        test("finds none", "mySome([1, 3], (n) => n % 2 === 0) === false"),
        test("empty is false", "mySome([], () => true) === false"),
      ],
      js`function mySome(array, test) {
  for (const x of array) {
    if (test(x)) return true;
  }
  return false;
}`,
      md`
Return as soon as one passes.
      `,
    ),
  ),
);
