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

/** Chapter 4: data structures, objects and arrays. */
export const CH4 = chapter(
  "data",
  "Data structures: objects and arrays",
  "Grouping values together: arrays for lists, objects for named properties, how mutation and identity work, and the tools for strings, rest parameters, destructuring and JSON.",

  lesson(
    "arrays",
    "Arrays",
    "Store lists of values, read and change them by index, and loop over them.",
    read(
      "Lists of values",
      md`
Numbers, strings and booleans are single values. Real programs work with _collections_: the scores in a game, the items in a basket, the lines of a file. The simplest collection is the **array**, an ordered list written in square brackets:

~~~js
const primes = [2, 3, 5, 7, 11];
console.log(primes[0]); // 2
console.log(primes[2]); // 5
console.log(primes.length); // 5
~~~

Each element has an **index**, its position, and **indexes start at 0**. So the first element is \`primes[0]\` and the last is \`primes[primes.length - 1]\`. Reading past the end gives \`undefined\`, not an error, which is a common source of quiet bugs.

Arrays can hold any mix of values, including other arrays: \`[[1, 2], [3, 4]]\` is a little grid, and \`grid[1][0]\` is \`3\`.

Elements can be changed by assigning to an index: \`primes[0] = 1\` replaces the first element. That works even if \`primes\` is a \`const\` binding: \`const\` stops the _binding_ from pointing at a different array, not the array's contents from changing.
      `,
    ),
    read(
      "Methods: adding and removing",
      md`
Values like arrays and strings have **properties**, reached with a dot: \`primes.length\`. Properties that hold functions are called **methods**, and you call them like functions: \`primes.push(13)\`.

The main array methods for changing the list:

- \`push(x)\` adds to the **end**; \`pop()\` removes and returns the last element;
- \`unshift(x)\` adds to the **start**; \`shift()\` removes and returns the first.

Using \`push\` and \`pop\` together makes a **stack** (last in, first out); \`push\` and \`shift\` make a **queue** (first in, first out).

And for finding and copying:

- \`includes(x)\` tells you whether \`x\` is in the array;
- \`indexOf(x)\` gives its first index, or \`-1\` if it's missing;
- \`slice(start, end)\` copies a part, from \`start\` up to but **not including** \`end\`;
- \`concat(other)\` joins two arrays into a new one;
- \`join(", ")\` glues the elements into one string.

Notice that some methods change the array (\`push\`, \`pop\`) and some return a new value and leave it alone (\`slice\`, \`concat\`). Knowing which is which saves a lot of debugging.
      `,
    ),
    read(
      "Looping over arrays",
      md`
To do something with every element, loop over the indexes:

~~~js
for (let i = 0; i < scores.length; i++) {
  console.log(scores[i]);
}
~~~

That's so common that there's a shorter loop, **for … of**, which hands you each element in turn:

~~~js
let total = 0;
for (const score of scores) {
  total += score;
}
const average = total / scores.length;
~~~

Use \`for … of\` when you only need the values, and the counting loop when you need the index too (to compare neighbours, say, or to fill a second array position by position).

A good habit is to wrap array calculations in functions that take the array as a parameter, like \`sum(numbers)\` or \`max(numbers)\`, so the same code works on any list.
      `,
    ),
    code(
      "Working with an array",
      md`
Run it and watch the list change. Then try the other methods from the reading.
      `,
      js`const todo = ["wash up", "read"];
todo.push("run");
todo.unshift("wake up");
console.log(todo, todo.length);

const done = todo.shift();
console.log("did:", done, "left:", todo.join(", "));
console.log(todo.includes("run"), todo.indexOf("read"), todo.slice(1));

let longest = "";
for (const task of todo) {
  if (task.length > longest.length) longest = task;
}
console.log("longest task:", longest);`,
      md`
Use \`pop\` to remove the last task, and log which one it was.
      `,
    ),
    practice(
      num(
        md`
What is \`[4, 8, 15, 16, 23, 42][3]\`?
        `,
        16,
        md`
Index 3 is the fourth element.
        `,
      ),
      choose(
        md`
What is \`[1, 2, 3, 4, 5].slice(1, 3)\`?
        `,
        [
          md`
\`[2, 3]\`
          `,
          md`
\`[1, 2, 3]\`
          `,
          md`
\`[2, 3, 4]\`
          `,
        ],
        0,
        md`
From index 1 up to, not including, index 3.
        `,
      ),
      program(
        md`
Write \`range(start, end)\` that returns an array of the whole numbers from \`start\` to \`end\`, **including** \`end\`.
        `,
        js`function range(start, end) {
  return [];
}`,
        [
          test(
            "range(1, 5) is [1, 2, 3, 4, 5]",
            "same(range(1, 5), [1, 2, 3, 4, 5])",
          ),
          test("range(3, 3) is [3]", "same(range(3, 3), [3])"),
        ],
        js`function range(start, end) {
  const result = [];
  for (let i = start; i <= end; i++) result.push(i);
  return result;
}`,
        md`
Start an empty array and \`push\` each number.
        `,
      ),
      program(
        md`
Write \`sum(numbers)\` that returns the total of an array of numbers (0 for an empty array).
        `,
        js`function sum(numbers) {
  return 0;
}`,
        [
          test("sum([1, 2, 3]) is 6", "sum([1, 2, 3]) === 6"),
          test("sum([]) is 0", "sum([]) === 0"),
          test("sum([10, -4]) is 6", "sum([10, -4]) === 6"),
        ],
        js`function sum(numbers) {
  let total = 0;
  for (const n of numbers) total += n;
  return total;
}`,
        md`
An accumulator with \`for … of\`.
        `,
      ),
    ),
    quiz(
      choose(
        md`
How do you read the last element of an array \`a\`?
        `,
        [
          md`
\`a[a.length - 1]\`
          `,
          md`
\`a[a.length]\`
          `,
          md`
\`a[-1]\`
          `,
        ],
        0,
        md`
Indexes run from 0 to \`length - 1\`.
        `,
      ),
      choose(
        md`
Which method changes the array it's called on?
        `,
        [
          md`
\`push\`
          `,
          md`
\`slice\`
          `,
          md`
\`concat\`
          `,
        ],
        0,
        md`
\`slice\` and \`concat\` return new arrays.
        `,
      ),
      num(
        md`
What is \`["a", "b", "c"].indexOf("z")\`?
        `,
        -1,
        md`
Missing elements give -1.
        `,
      ),
      choose(
        md`
\`const a = [1]; a.push(2);\` What happens?
        `,
        [
          md`
it works: \`a\` is \`[1, 2]\`
          `,
          md`
an error, because \`a\` is const
          `,
          md`
\`a\` stays \`[1]\`
          `,
        ],
        0,
        md`
\`const\` fixes the binding, not the array's contents.
        `,
      ),
      program(
        md`
Write \`reverseArray(array)\` that returns a **new** array with the elements in reverse order, without changing the original (and without the built-in \`reverse\`).
        `,
        js`function reverseArray(array) {
  return array;
}`,
        [
          test(
            "reverses [1, 2, 3]",
            "same(reverseArray([1, 2, 3]), [3, 2, 1])",
          ),
          test(
            "leaves the original alone",
            "(() => { const a = [1, 2]; reverseArray(a); return same(a, [1, 2]); })()",
          ),
          test(
            "is a new array",
            "(() => { const a = [1, 2]; return reverseArray(a) !== a; })()",
          ),
        ],
        js`function reverseArray(array) {
  const result = [];
  for (let i = array.length - 1; i >= 0; i--) result.push(array[i]);
  return result;
}`,
        md`
Walk the indexes backwards and push into a fresh array.
        `,
      ),
    ),
  ),

  lesson(
    "objects",
    "Objects and mutability",
    "Group named properties into objects, add and delete them, and see how two bindings can share one object.",
    read(
      "Objects",
      md`
An array is good for a list of similar things. When you have _different_ facts about one thing, use an **object**: a collection of named **properties**.

~~~js
const day = {
  weekday: "Tuesday",
  squirrel: false,
  events: ["work", "touched tree", "pizza"],
};
console.log(day.weekday); // Tuesday
console.log(day.wolf); // undefined
~~~

Each property has a name (the **key**) and a value, separated by a colon, with commas between properties.

There are two ways to reach a property. \`day.weekday\` uses a **dot** and a fixed name. \`day["weekday"]\` uses **square brackets** and any expression that works out to a name, which is what you need when the name is in a binding: \`const key = "weekday"; day[key]\`. Names that aren't valid binding names (like \`"touched tree"\`) also need quotes and brackets.

Assigning to a property creates it if it doesn't exist: \`day.wolf = false\`. The \`delete\` operator removes one: \`delete day.wolf\`. The \`in\` operator asks whether a property exists: \`"wolf" in day\`. And \`Object.keys(day)\` gives an array of the property names, which you can loop over.
      `,
    ),
    read(
      "Mutability and identity",
      md`
Numbers, strings and booleans are **immutable**: you can't change the value \`120\` or the string \`"cat"\`. You can only make new values. Objects (and arrays, which are a kind of object) are **mutable**: their contents can change.

That raises a question numbers never had: are two objects "the same"?

~~~js
const a = { value: 10 };
const b = a;
const c = { value: 10 };
console.log(a === b); // true
console.log(a === c); // false
b.value = 15;
console.log(a.value); // 15
~~~

\`a\` and \`b\` grasp the **same object**, so a change through \`b\` shows up through \`a\`. \`c\` is a _different_ object that happens to have the same contents. \`===\` on objects compares **identity** (is it the same object?), not contents.

This matters whenever you pass an object to a function. The function receives the same object, not a copy, so if it changes the object, the caller sees the change. Functions that change their arguments can surprise their callers; returning a new object is usually safer.

To make a shallow copy, use spread syntax: \`{ ...original }\` for objects and \`[...original]\` for arrays.
      `,
    ),
    read(
      "Arrays of objects",
      md`
Most real data is a list of records: an **array of objects**, where each object has the same properties.

~~~js
const journal = [
  { events: ["work", "pizza"], squirrel: false },
  { events: ["run", "peanuts"], squirrel: true },
  { events: ["work", "pizza", "tv"], squirrel: false },
];
~~~

Questions about the data become loops:

~~~js
let count = 0;
for (const entry of journal) {
  if (entry.events.includes("pizza")) count++;
}
~~~

That's how most programs work: pick a shape for your data (here, one object per day), then write small functions that answer questions about it. Picking a good shape is half the job; if a question is awkward to answer, a different shape often makes it easy.

Objects also make good **lookup tables**, mapping names to values: \`const prices = { apple: 0.5, pear: 0.75 }\`, then \`prices[fruit]\` for any fruit name you have in a binding.
      `,
    ),
    code(
      "Shared objects",
      md`
Predict each line before running. The second half counts with a lookup table.
      `,
      js`const a = { value: 10 };
const b = a;
const c = { ...a };
b.value = 15;
console.log(a.value, c.value, a === b, a === c);

const words = ["apple", "pear", "apple", "fig", "pear", "apple"];
const counts = {};
for (const w of words) {
  counts[w] = (counts[w] ?? 0) + 1;
}
console.log(counts);
console.log(Object.keys(counts));`,
      md`
Delete \`fig\` from \`counts\` and log it again. Then check \`"fig" in counts\`.
      `,
    ),
    practice(
      choose(
        md`
With \`const key = "size"; const box = { size: 3 };\`, which reads 3?
        `,
        [
          md`
\`box[key]\`
          `,
          md`
\`box.key\`
          `,
          md`
\`box["key"]\`
          `,
        ],
        0,
        md`
Brackets evaluate \`key\`; the dot uses the literal name "key".
        `,
      ),
      choose(
        md`
What does \`console.log({ x: 1 } === { x: 1 })\` log?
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
Two different objects, even with the same contents.
        `,
      ),
      program(
        md`
Write \`countBy(words)\` that returns an object counting how often each word appears.
        `,
        js`function countBy(words) {
  return {};
}`,
        [
          test(
            'counts ["a", "b", "a"]',
            'same(countBy(["a", "b", "a"]), { a: 2, b: 1 })',
          ),
          test("an empty list gives {}", "same(countBy([]), {})"),
        ],
        js`function countBy(words) {
  const counts = {};
  for (const w of words) counts[w] = (counts[w] ?? 0) + 1;
  return counts;
}`,
        md`
Use each word as a key; \`?? 0\` handles the first time.
        `,
      ),
    ),
    quiz(
      choose(
        md`
\`const p = { n: 1 }; const q = p; q.n = 2;\` What is \`p.n\`?
        `,
        [
          md`
\`2\`
          `,
          md`
\`1\`
          `,
          md`
undefined
          `,
        ],
        0,
        md`
\`p\` and \`q\` are the same object.
        `,
      ),
      choose(
        md`
What does \`"x" in { x: undefined }\` give?
        `,
        [
          md`
\`true\`
          `,
          md`
\`false\`
          `,
        ],
        0,
        md`
The property exists, even though its value is undefined.
        `,
      ),
      num(
        md`
What is \`Object.keys({ a: 1, b: 2, c: 3 }).length\`?
        `,
        3,
        md`
Three property names.
        `,
      ),
      choose(
        md`
Which makes a shallow copy of an object \`o\`?
        `,
        [
          md`
\`{ ...o }\`
          `,
          md`
\`const copy = o\`
          `,
          md`
\`o.copy()\`
          `,
        ],
        0,
        md`
Spread syntax copies the properties into a new object.
        `,
      ),
      program(
        md`
Write \`totalPrice(basket, prices)\`: \`basket\` is an array of item names and \`prices\` an object mapping names to prices. Return the total.
        `,
        js`function totalPrice(basket, prices) {
  return 0;
}`,
        [
          test(
            "two apples and a pear",
            'totalPrice(["apple", "pear", "apple"], { apple: 2, pear: 3 }) === 7',
          ),
          test("an empty basket is 0", "totalPrice([], { apple: 2 }) === 0"),
        ],
        js`function totalPrice(basket, prices) {
  let total = 0;
  for (const item of basket) total += prices[item];
  return total;
}`,
        md`
Look each item up with brackets.
        `,
      ),
    ),
  ),

  lesson(
    "strings-and-json",
    "Strings, rest parameters, destructuring and JSON",
    "Use string methods, write functions that take any number of arguments, unpack arrays and objects, and save data as JSON.",
    read(
      "String methods",
      md`
Strings behave a lot like read-only arrays of characters: \`"hello"[1]\` is \`"e"\`, and \`.length\` counts characters. They also have many methods. Since strings are immutable, **every one returns a new string** and leaves the original alone.

- \`slice(start, end)\` and \`indexOf(text)\` work like their array versions; \`includes(text)\` checks for a piece of text;
- \`toUpperCase()\` and \`toLowerCase()\` change case;
- \`trim()\` removes whitespace from both ends;
- \`padStart(width, fill)\` pads to a width, so \`"7".padStart(3, "0")\` is \`"007"\`;
- \`split(separator)\` breaks a string into an array, and the array method \`join(separator)\` glues it back;
- \`repeat(n)\` repeats it: \`"ab".repeat(3)\` is \`"ababab"\`.

\`split\` and \`join\` together are a powerful pair:

~~~js
const sentence = "the quick brown fox";
const words = sentence.split(" "); // ["the", "quick", "brown", "fox"]
console.log(words.length); // 4
console.log(words.join("-")); // the-quick-brown-fox
~~~
      `,
    ),
    read(
      "Rest parameters, spread and destructuring",
      md`
Some functions, like \`Math.max\`, accept any number of arguments. To write one, put three dots before the last parameter, a **rest parameter**, which collects the remaining arguments into an array:

~~~js
function max(...numbers) {
  let result = -Infinity;
  for (const n of numbers) if (n > result) result = n;
  return result;
}
max(4, 1, 9); // 9
~~~

The same three dots used in a call **spread** an array out into separate arguments: \`max(...[4, 1, 9])\`. In an array literal they spread one array into another: \`[0, ...nums, 100]\`.

**Destructuring** unpacks values into bindings in one go:

~~~js
const [first, second] = ["gold", "silver", "bronze"];
const { name, age } = { name: "Ada", age: 36 };
~~~

It also works in parameter lists, which makes functions that take an options object neat to write: \`function greet({ name, greeting = "Hello" }) { … }\`.

One more operator helps with missing data: **optional chaining**. \`user.address?.city\` gives \`undefined\` instead of crashing when \`address\` is missing.
      `,
    ),
    read(
      "JSON",
      md`
Objects live in the computer's memory. To save them to a file or send them over the network, you have to turn them into text, a process called **serialization**. The standard text format for that is **JSON** (JavaScript Object Notation), used by nearly every web service.

JSON looks like JavaScript object and array literals, with stricter rules: property names must be in double quotes, strings use double quotes, and there are no functions, comments or \`undefined\`.

~~~json
{ "name": "Ada", "languages": ["English", "French"], "active": true }
~~~

Two functions convert between the two:

- \`JSON.stringify(value)\` turns a value into a JSON string;
- \`JSON.parse(text)\` turns a JSON string back into a value.

~~~js
const text = JSON.stringify({ x: 1, tags: ["a"] });
console.log(text); // {"x":1,"tags":["a"]}
console.log(JSON.parse(text).tags); // ["a"]
~~~

A round trip through JSON is also a quick way to make a _deep_ copy of plain data, copying the nested objects and arrays too.
      `,
    ),
    code(
      "Strings, spread and JSON",
      md`
Run it, then experiment with each part.
      `,
      js`const raw = "  Ada Lovelace  ";
const name = raw.trim();
const [first, last] = name.split(" ");
console.log(first.toUpperCase(), last.length, "7".padStart(3, "0"));

function max(...numbers) {
  let result = -Infinity;
  for (const n of numbers) if (n > result) result = n;
  return result;
}
const nums = [3, 9, 4];
console.log(max(...nums, 12));

const user = { name, langs: ["en", "fr"], address: null };
const text = JSON.stringify(user);
console.log(text);
console.log(JSON.parse(text).langs[1], user.address?.city);`,
      md`
Write a function \`initials(fullName)\` that returns \`"A.L."\` for \`"Ada Lovelace"\`.
      `,
    ),
    practice(
      choose(
        md`
What is \`"a,b,,c".split(",").length\`?
        `,
        [
          md`
\`4\`
          `,
          md`
\`3\`
          `,
          md`
\`5\`
          `,
        ],
        0,
        md`
\`["a", "b", "", "c"]\`: the empty piece counts.
        `,
      ),
      choose(
        md`
What does \`const { x, y = 5 } = { x: 1 };\` give \`y\`?
        `,
        [
          md`
\`5\`
          `,
          md`
\`undefined\`
          `,
          md`
an error
          `,
        ],
        0,
        md`
A default fills a missing property.
        `,
      ),
      program(
        md`
Write \`capitalize(sentence)\` that makes the first letter of every word uppercase: \`"hello big world"\` becomes \`"Hello Big World"\`.
        `,
        js`function capitalize(sentence) {
  return sentence;
}`,
        [
          test(
            '"hello big world"',
            'capitalize("hello big world") === "Hello Big World"',
          ),
          test('"a"', 'capitalize("a") === "A"'),
        ],
        js`function capitalize(sentence) {
  const words = sentence.split(" ");
  for (let i = 0; i < words.length; i++) {
    words[i] = words[i][0].toUpperCase() + words[i].slice(1);
  }
  return words.join(" ");
}`,
        md`
Split into words, fix each one, join them back.
        `,
      ),
    ),
    quiz(
      choose(
        md`
What does \`"Hello".toUpperCase()\` do to the original string?
        `,
        [
          md`
nothing: it returns a new string
          `,
          md`
changes it to \`"HELLO"\`
          `,
          md`
throws an error
          `,
        ],
        0,
        md`
Strings are immutable.
        `,
      ),
      num(
        md`
\`function f(a, ...rest) { return rest.length; }\` What is \`f(1, 2, 3, 4)\`?
        `,
        3,
        md`
\`rest\` collects 2, 3 and 4.
        `,
      ),
      choose(
        md`
Which is valid JSON?
        `,
        [
          md`
\`{"a": [1, 2]}\`
          `,
          md`
\`{a: [1, 2]}\`
          `,
          md`
\`{'a': [1, 2]}\`
          `,
        ],
        0,
        md`
JSON needs double-quoted property names.
        `,
      ),
      choose(
        md`
What does \`const [a, , c] = [1, 2, 3];\` give \`c\`?
        `,
        [
          md`
\`3\`
          `,
          md`
\`2\`
          `,
          md`
undefined
          `,
        ],
        0,
        md`
The empty slot skips 2.
        `,
      ),
      program(
        md`
Write \`isPalindrome(text)\` that returns \`true\` when \`text\` reads the same backwards, ignoring case and spaces.
        `,
        js`function isPalindrome(text) {
  return false;
}`,
        [
          test(
            '"Never odd or even" is one',
            'isPalindrome("Never odd or even") === true',
          ),
          test('"racecar" is one', 'isPalindrome("racecar") === true'),
          test('"hello" isn\'t', 'isPalindrome("hello") === false'),
        ],
        js`function isPalindrome(text) {
  const clean = text.toLowerCase().split(" ").join("");
  return clean === clean.split("").reverse().join("");
}`,
        md`
Normalise, then compare with the reverse.
        `,
      ),
    ),
  ),

  chapterTest(
    "data-test",
    "Chapter 4 test",
    md`
This test covers the chapter: arrays and their methods, loops over arrays, objects and properties, identity and mutation, string methods, rest and spread, destructuring, and JSON.

There are no hints. You need 70% to pass, and you can take it again.
    `,
    num(
      md`
\`const a = [5, 6, 7]; a.push(8); a.shift();\` What is \`a.length\`?
      `,
      3,
      md`
Four after push, three after shift.
      `,
    ),
    choose(
      md`
What is \`[1, 2, 3].concat([4]).slice(-2)\`?
      `,
      [
        md`
\`[3, 4]\`
        `,
        md`
\`[1, 2]\`
        `,
        md`
\`[4]\`
        `,
      ],
      0,
      md`
A negative start counts from the end.
      `,
    ),
    choose(
      md`
\`const o = { a: 1 }; function f(x) { x.a = 9; } f(o);\` What is \`o.a\`?
      `,
      [
        md`
\`9\`
        `,
        md`
\`1\`
        `,
      ],
      0,
      md`
The function gets the same object.
      `,
    ),
    choose(
      md`
What is \`[1, 2] === [1, 2]\`?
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
Identity, not contents.
      `,
    ),
    num(
      md`
What is \`"one two three".split(" ")[2].length\`?
      `,
      5,
      md`
\`"three"\`.
      `,
    ),
    choose(
      md`
What is \`JSON.stringify({ b: [true, null] })\`?
      `,
      [
        md`
\`'{"b":[true,null]}'\`
        `,
        md`
\`'{b: [true, null]}'\`
        `,
        md`
\`"[object Object]"\`
        `,
      ],
      0,
      md`
Quoted keys, no spaces.
      `,
    ),
    num(
      md`
What is \`Math.max(...[3, 8], ...[1, 5])\`?
      `,
      8,
      md`
Spread passes 3, 8, 1, 5.
      `,
    ),
    choose(
      md`
What does \`user.profile?.photo\` give when \`user.profile\` is undefined?
      `,
      [
        md`
\`undefined\`
        `,
        md`
an error
        `,
        md`
\`null\`
        `,
      ],
      0,
      md`
Optional chaining stops at the missing value.
      `,
    ),
    program(
      md`
Write \`flattenOnce(arrays)\` that joins an array of arrays into one array: \`[[1, 2], [3], []]\` becomes \`[1, 2, 3]\`.
      `,
      js`function flattenOnce(arrays) {
  return [];
}`,
      [
        test(
          "flattens [[1, 2], [3], []]",
          "same(flattenOnce([[1, 2], [3], []]), [1, 2, 3])",
        ),
        test("an empty list stays empty", "same(flattenOnce([]), [])"),
      ],
      js`function flattenOnce(arrays) {
  const result = [];
  for (const inner of arrays) result.push(...inner);
  return result;
}`,
      md`
Spread each inner array into \`push\`.
      `,
    ),
    program(
      md`
Write \`oldest(people)\` that takes an array of \`{ name, age }\` objects and returns the **name** of the oldest.
      `,
      js`function oldest(people) {
  return "";
}`,
      [
        test(
          "finds Grace",
          'oldest([{ name: "Ada", age: 36 }, { name: "Grace", age: 85 }, { name: "Alan", age: 41 }]) === "Grace"',
        ),
        test(
          "works with one person",
          'oldest([{ name: "Solo", age: 1 }]) === "Solo"',
        ),
      ],
      js`function oldest(people) {
  let best = people[0];
  for (const person of people) {
    if (person.age > best.age) best = person;
  }
  return best.name;
}`,
      md`
Keep the best so far and compare each person to it.
      `,
    ),
  ),
);
