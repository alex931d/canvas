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

/** Chapter 1: values, types and operators. */
export const CH1 = chapter(
  "values",
  "Values, types and operators",
  "What a program works with: numbers, strings and booleans, the operators that combine them, the empty values, and how JavaScript converts one type to another.",

  lesson(
    "numbers-and-strings",
    "Values: numbers and strings",
    "Write numbers and strings, combine them with operators, and run your first lines of JavaScript.",
    read(
      "What a program is",
      md`
A computer can do only a handful of very simple things: move some bits from here to there, add two numbers, compare two numbers, jump to a different instruction. Everything it seems to do, from games to spreadsheets to this page, is built from millions of those tiny steps. A **program** is a precise description of which steps to take, written in a language both people and the computer can read.

This course uses **JavaScript**, the language built into every web browser. It's a good first language: you need nothing but a browser to run it, the same language runs on servers and phones, and it has all the ideas this course is about: values, decisions, loops, functions, data structures and objects.

Inside the computer everything is **bits**, ones and zeros. To keep that manageable, JavaScript groups bits into **values**. Every value has a **type**, which decides what you can do with it. The simplest types are:

- **numbers**, like \`42\` and \`3.14\`;
- **strings**, pieces of text like \`"hello"\`;
- **booleans**, the two values \`true\` and \`false\`.

To see a value, a program **logs** it: \`console.log(1 + 2)\` prints \`3\`. Every code module in this course has a Run button. Change the code, run it again, and see what changes: that's how programmers learn a language.
      `,
    ),
    read(
      "Numbers and arithmetic",
      md`
Numbers are written the usual way: \`13\`, \`-7\`, \`9.81\`. Very big or small numbers can use **scientific notation**: \`2.998e8\` is $2.998 \times 10^8$.

The **arithmetic operators** combine numbers into new ones:

- \`+\`, \`-\`, \`*\` (times) and \`/\` (divide);
- \`%\`, the **remainder**: \`17 % 5\` is \`2\`, because 17 is 3 fives with 2 left over. It's handy for "is this even?" (\`n % 2\` is \`0\`) and for wrapping around, like hours on a clock.

Operators have **precedence**, as in maths: \`*\`, \`/\` and \`%\` come before \`+\` and \`-\`, so \`1 + 2 * 3\` is \`7\`. Brackets change the order: \`(1 + 2) * 3\` is \`9\`. When in doubt, add brackets.

JavaScript stores numbers in 64 bits, which is a lot but not unlimited. Whole numbers are exact up to about 9 quadrillion. Fractions are stored in binary, so some decimals can't be stored exactly: \`0.1 + 0.2\` is \`0.30000000000000004\`. That's not a JavaScript bug but how almost every computer stores fractions; it matters when you compare decimals for equality, and money is usually counted in whole cents for that reason.

Three special numbers exist: \`Infinity\`, \`-Infinity\`, and \`NaN\` ("not a number"), the result of a calculation with no meaningful answer, like \`0 / 0\`.
      `,
    ),
    read(
      "Strings",
      md`
A **string** is text, written between quotes. Single quotes, double quotes and backticks all work: \`'hi'\`, \`"hi"\` and \`hi\` are the same string. Use whichever doesn't clash with quotes inside the text.

Inside a string, a backslash starts an **escape**: \`\n\` is a new line, \`\"\` is a quote character, \`\\\` is a single backslash.

Strings can't be divided or multiplied, but \`+\` **joins** them (this is called concatenation): \`"con" + "cat"\` is \`"concat"\`. When one side of \`+\` is a string, the other is turned into a string first: \`"Score: " + 10\` is \`"Score: 10"\`.

Backtick strings are **template literals**, and they can contain values worked out on the spot: anything inside \`\${…}\` is computed and inserted.

~~~js
console.log(\`half of 100 is \${100 / 2}\`); // half of 100 is 50
~~~

Every string knows its **length**, the number of characters: \`"hello".length\` is \`5\`. The text after \`//\` above is a **comment**: notes for people, which JavaScript ignores.
      `,
    ),
    code(
      "First lines",
      md`
Run this, then change it: try your own numbers, the remainder of other divisions, and a template literal of your own.
      `,
      js`console.log(1 + 2 * 3);
console.log((1 + 2) * 3);
console.log(17 % 5);
console.log(0.1 + 0.2);
console.log("con" + "cat");
console.log(\`seconds in a day: \${24 * 60 * 60}\`);
console.log("hello".length);`,
      md`
Make it log the number of seconds in a **week**, and the length of your own name.
      `,
    ),
    practice(
      num(
        md`
What does \`console.log(20 % 6)\` print?
        `,
        2,
        md`
20 is three sixes (18) with 2 left over.
        `,
      ),
      choose(
        md`
What does \`console.log("2" + 3)\` print?
        `,
        [
          md`
\`5\`
          `,
          md`
\`23\`
          `,
          md`
an error
          `,
        ],
        1,
        md`
One side is a string, so \`+\` joins: \`"23"\`.
        `,
      ),
      program(
        md`
Set \`minutes\` to the number of minutes in a week, worked out with arithmetic (don't type the answer in).
        `,
        js`const minutes = 0;`,
        [
          test("minutes is a number", "typeof minutes === 'number'"),
          test("minutes is 10080", "minutes === 10080"),
        ],
        js`const minutes = 7 * 24 * 60;`,
        md`
7 days, 24 hours a day, 60 minutes an hour.
        `,
      ),
    ),
    quiz(
      num(
        md`
What is \`2 + 3 * 4 - 1\`?
        `,
        13,
        md`
\`3 * 4\` first: \`2 + 12 - 1\`.
        `,
      ),
      num(
        md`
What is \`(2 + 3) * (4 - 1)\`?
        `,
        15,
        md`
\`5 * 3\`.
        `,
      ),
      choose(
        md`
What is \`"ab".length + "cde".length\`?
        `,
        [
          md`
\`5\`
          `,
          md`
\`"abcde"\`
          `,
          md`
\`2\`
          `,
        ],
        0,
        md`
\`2 + 3\`: lengths are numbers.
        `,
      ),
      choose(
        md`
Which kind of string fills in a \`\${…}\` placeholder?
        `,
        [
          md`
backtick strings (template literals)
          `,
          md`
double-quoted strings
          `,
          md`
any string
          `,
        ],
        0,
        md`
Only template literals compute what's inside \`\${…}\`; in quotes it's just text.
        `,
      ),
      program(
        md`
Set \`label\` to the string \`"Total: 42"\` using a template literal and the arithmetic \`6 * 7\`.
        `,
        js`const label = "";`,
        [
          test("label is a string", "typeof label === 'string'"),
          test('label is "Total: 42"', 'label === "Total: 42"'),
        ],
        js`const label = \`Total: \${6 * 7}\`;`,
        md`
The template fills in the product.
        `,
      ),
    ),
  ),

  lesson(
    "booleans-and-conversion",
    "Booleans, comparisons and type conversion",
    "Compare values, combine conditions with logical operators, and predict how JavaScript converts between types.",
    read(
      "Comparisons and booleans",
      md`
Programs constantly ask yes-or-no questions: is the score high enough, is the list empty, has the user typed a name? The answers are **booleans**, a type with just two values, \`true\` and \`false\`.

**Comparison operators** produce booleans:

- \`<\`, \`>\`, \`<=\` (at most), \`>=\` (at least);
- \`===\` (equal) and \`!==\` (not equal).

So \`3 > 2\` is \`true\`, and \`10 === 9 + 1\` is \`true\`.

Strings compare too, letter by letter, by their character codes: \`"apple" < "banana"\` is \`true\`. Watch out: all capital letters come before all lowercase ones, so \`"Zebra" < "apple"\` is also \`true\`.

There's exactly one value in JavaScript that isn't equal to itself: \`NaN === NaN\` is \`false\`. Since \`NaN\` means "the result of a nonsensical calculation", one nonsense result shouldn't count as equal to another. To test for it, use \`Number.isNaN(x)\`.
      `,
    ),
    read(
      "Logical operators",
      md`
Booleans combine with three **logical operators**:

- \`&&\` (**and**) is \`true\` only when both sides are \`true\`;
- \`||\` (**or**) is \`true\` when at least one side is \`true\`;
- \`!\` (**not**) flips a boolean: \`!true\` is \`false\`.

So \`age >= 13 && age <= 19\` asks "is this a teenager?", and \`day === "Sat" || day === "Sun"\` asks "is it the weekend?". \`!\` binds tightest, then comparisons, then \`&&\`, then \`||\`; brackets make it clear when you mix them.

The **conditional operator** (or ternary, because it has three parts) chooses between two values:

~~~js
const price = isMember ? 13 : 20;
~~~

reads "if \`isMember\`, then 13, otherwise 20".

\`&&\` and \`||\` are **short-circuiting**: they only evaluate their right side when it's needed. \`false && anything\` is \`false\` without looking at the right, and \`true || anything\` is \`true\`. That matters when the right side would do something, or fail.
      `,
    ),
    read(
      "Empty values and automatic conversion",
      md`
Two special values mean "nothing here": \`undefined\` (a value that was never set, such as a missing property) and \`null\` (deliberately empty). You'll meet both often; they behave almost the same.

JavaScript tries hard to run whatever you give it, converting types quietly when an operator gets the "wrong" kind of value. This is **type coercion**:

- \`"5" * 2\` is \`10\`: \`*\` wants numbers, so \`"5"\` becomes 5.
- \`"5" + 2\` is \`"52"\`: \`+\` with a string joins.
- \`"five" * 2\` is \`NaN\`: the string isn't a number.

The loose equality operator \`==\` also converts, with rules that surprise people: \`"" == 0\` is \`true\`, and so is \`null == undefined\`. That's why this course uses \`===\` and \`!==\`, which never convert: \`"5" === 5\` is \`false\`.

When a non-boolean is used where a boolean is expected (in \`!\`, \`&&\`, \`||\` or an \`if\`), these count as **falsy**: \`false\`, \`0\`, \`""\`, \`null\`, \`undefined\` and \`NaN\`. Everything else is **truthy**, including \`"0"\` and \`"false"\`.

\`||\` actually returns one of its sides, not just \`true\` or \`false\`: the left if it's truthy, otherwise the right. So \`name || "friend"\` is a default. A newer operator, \`??\`, gives the right side only for \`null\` or \`undefined\`, so \`0 ?? 10\` keeps the 0.
      `,
    ),
    code(
      "Predict, then run",
      md`
Before you run this, predict each line. Then run it and see which ones surprised you.
      `,
      js`console.log(3 > 2 && 2 > 1);
console.log("Zebra" < "apple");
console.log(NaN === NaN);
console.log("5" * 2, "5" + 2, "five" * 2);
console.log("5" === 5, "5" == 5);
console.log("" || "default", 0 ?? 10);
const age = 15;
console.log(age >= 13 && age <= 19 ? "teen" : "not a teen");`,
      md`
Change \`age\` and run it again. Then make the last line say \`"adult"\` for ages 20 and up.
      `,
    ),
    practice(
      choose(
        md`
What is \`!(3 > 2) || 1 === 1\`?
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
\`!true\` is \`false\`, and \`false || true\` is \`true\`.
        `,
      ),
      choose(
        md`
Which of these is **truthy**?
        `,
        [
          md`
\`"0"\`
          `,
          md`
\`0\`
          `,
          md`
\`""\`
          `,
          md`
\`null\`
          `,
        ],
        0,
        md`
Any non-empty string is truthy, even \`"0"\`.
        `,
      ),
      program(
        md`
Set \`canVote\` to a **boolean** that is \`true\` when \`age\` is at least 18. (Use \`age\`: change it to 17 and run your code to check it gives \`false\`.)
        `,
        js`let age = 20;
const canVote = null;`,
        [
          test("canVote is true at 20", "canVote === true"),
          test("canVote is a boolean", "typeof canVote === 'boolean'"),
        ],
        js`let age = 20;
const canVote = age >= 18;`,
        md`
A comparison is already a boolean.
        `,
      ),
    ),
    quiz(
      choose(
        md`
What is \`"5" * "4"\`?
        `,
        [
          md`
\`20\`
          `,
          md`
\`"54"\`
          `,
          md`
\`NaN\`
          `,
        ],
        0,
        md`
\`*\` converts both strings to numbers.
        `,
      ),
      choose(
        md`
What is \`"10" === 10\`?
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
\`===\` never converts: a string isn't a number.
        `,
      ),
      choose(
        md`
What does \`null ?? "none"\` give?
        `,
        [
          md`
\`"none"\`
          `,
          md`
\`null\`
          `,
          md`
\`false\`
          `,
        ],
        0,
        md`
\`??\` falls back for \`null\` and \`undefined\`.
        `,
      ),
      choose(
        md`
What does \`0 || 7\` give?
        `,
        [
          md`
\`7\`
          `,
          md`
\`0\`
          `,
          md`
\`true\`
          `,
        ],
        0,
        md`
\`0\` is falsy, so \`||\` gives the right side.
        `,
      ),
      num(
        md`
How many of these are falsy: \`0\`, \`"false"\`, \`NaN\`, \`[]\`, \`undefined\`?
        `,
        3,
        md`
\`0\`, \`NaN\` and \`undefined\`. A non-empty string and an array are truthy.
        `,
      ),
      program(
        md`
Set \`size\` to \`"small"\` if \`n\` is less than 10 and \`"big"\` otherwise, with the conditional operator.
        `,
        js`const n = 4;
const size = "";`,
        [
          test("size is a string", "typeof size === 'string'"),
          test('size is "small" for 4', 'size === "small"'),
        ],
        js`const n = 4;
const size = n < 10 ? "small" : "big";`,
        md`
\`condition ? ifTrue : ifFalse\`.
        `,
      ),
    ),
  ),

  chapterTest(
    "values-test",
    "Chapter 1 test",
    md`
This test covers the chapter: numbers and arithmetic with precedence and remainders, strings and template literals, comparisons and logical operators, the empty values, and type conversion with \`==\` and \`===\`.

There are no hints. You need 70% to pass, and you can take it again.
    `,
    num(
      md`
What is \`10 - 4 / 2\`?
      `,
      8,
      md`
Division first: \`10 - 2\`.
      `,
    ),
    num(
      md`
What is \`29 % 4\`?
      `,
      1,
      md`
28 is seven fours.
      `,
    ),
    choose(
      md`
What does \`"3" + 4 + 5\` give?
      `,
      [
        md`
\`"345"\`
        `,
        md`
\`12\`
        `,
        md`
\`"39"\`
        `,
      ],
      0,
      md`
Left to right: \`"34"\`, then \`"345"\`.
      `,
    ),
    choose(
      md`
What does \`3 + 4 + "5"\` give?
      `,
      [
        md`
\`"75"\`
        `,
        md`
\`"345"\`
        `,
        md`
\`12\`
        `,
      ],
      0,
      md`
Left to right: \`7\`, then \`"75"\`.
      `,
    ),
    choose(
      md`
What is \`0.1 + 0.2 === 0.3\`?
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
Binary fractions: the sum is \`0.30000000000000004\`.
      `,
    ),
    choose(
      md`
What is \`!"" && 5 > 2\`?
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
\`""\` is falsy, so \`!""\` is \`true\`; \`5 > 2\` is \`true\`.
      `,
    ),
    choose(
      md`
What is \`typeof NaN\`?
      `,
      [
        md`
\`"number"\`
        `,
        md`
\`"NaN"\`
        `,
        md`
\`"undefined"\`
        `,
      ],
      0,
      md`
\`NaN\` is a number value: the result of a failed calculation.
      `,
    ),
    choose(
      md`
Which comparison never converts types?
      `,
      [
        md`
\`===\`
        `,
        md`
\`==\`
        `,
        md`
\`<\`
        `,
      ],
      0,
      md`
Strict equality.
      `,
    ),
    program(
      md`
Set \`message\` to \`"7 squared is 49"\`, built with a template literal from \`n\` (the tests read \`n\`).
      `,
      js`const n = 7;
const message = "";`,
      [
        test("message is a string", "typeof message === 'string'"),
        test('message is "7 squared is 49"', 'message === "7 squared is 49"'),
      ],
      js`const n = 7;
const message = \`\${n} squared is \${n * n}\`;`,
      md`
Two placeholders: \`n\` and \`n * n\`.
      `,
    ),
    program(
      md`
Set \`isWeekend\` to \`true\` when \`day\` is \`"Sat"\` or \`"Sun"\`.
      `,
      js`const day = "Sun";
const isWeekend = false;`,
      [
        test("isWeekend is a boolean", "typeof isWeekend === 'boolean'"),
        test("isWeekend is true on Sunday", "isWeekend === true"),
      ],
      js`const day = "Sun";
const isWeekend = day === "Sat" || day === "Sun";`,
      md`
Two comparisons joined by \`||\`.
      `,
    ),
  ),
);
