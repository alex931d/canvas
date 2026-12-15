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

/** Chapter 2: program structure. */
export const CH2 = chapter(
  "structure",
  "Program structure",
  "From single expressions to whole programs: statements and bindings, making decisions with if and switch, and repeating work with while and for loops.",

  lesson(
    "bindings",
    "Statements and bindings",
    "Tell expressions from statements, name values with let and const, and update them.",
    read(
      "Expressions and statements",
      md`
A piece of code that produces a value is an **expression**: \`42\`, \`"hi"\`, \`1 + 2\`, \`age >= 18\`. Expressions can nest inside each other like phrases in a sentence: \`(1 + 2) * 3\` contains \`1 + 2\`, which contains \`1\` and \`2\`.

A **statement** is a complete instruction, like a full sentence. The simplest kind is an expression followed by a semicolon: \`console.log("hi");\`. A **program** is a list of statements, run from top to bottom.

A statement like \`1 + 2;\` is legal but pointless: it works out \`3\` and then throws it away. Useful statements _change something_: they print, they store a value for later, or they decide which statements run next. Those effects on the world are called **side effects**.

Semicolons can usually be left out, because JavaScript inserts them at line ends. The rules for when it does are subtle, so this course always writes them.
      `,
    ),
    read(
      "Bindings",
      md`
To remember a value, a program gives it a name. That name is a **binding** (other languages call it a variable):

~~~js
let caught = 5 * 5;
console.log(caught * 2); // 50
~~~

After \`let caught = 25\`, the name \`caught\` refers to the value \`25\`. It's best to think of a binding as a tentacle that _grasps_ a value rather than a box that contains it: two bindings can grasp the same value, and a binding can let go of one value and grab another.

\`=\` gives a binding a new value. It's **assignment**, not mathematical equality: \`count = count + 1\` means "work out \`count + 1\`, then make \`count\` refer to that".

There are two common ways to create bindings:

- \`let\` makes a binding you can reassign later;
- \`const\` makes a binding that always refers to the same value. Use \`const\` by default and \`let\` only when the value has to change; readers then know which names move.

A binding created without a value holds \`undefined\`. Older code uses \`var\`, which works like \`let\` with some quirks; you can read it but needn't write it.
      `,
    ),
    read(
      "Names and shorthand updates",
      md`
Binding names can contain letters, digits, \`_\` and the dollar sign, but can't start with a digit, and can't be **keywords** such as \`let\`, \`if\` or \`return\`. They're case-sensitive: \`total\` and \`Total\` are different bindings.

JavaScript programmers write multi-word names in **camelCase**: \`fuzzyLittleTurtle\`, \`maxScore\`. Good names say what the value _means_ (\`secondsLeft\`, not \`x\`), which is most of what makes code readable.

Updating a binding from its own value is so common that there are shortcuts:

- \`total += 5\` means \`total = total + 5\` (likewise \`-=\`, \`*=\`, \`/=\`);
- \`count++\` adds one and \`count--\` subtracts one.

The **environment** is the set of bindings that exist while a program runs. It's never empty: it already contains things like \`console\`, \`Math\` (with \`Math.max\`, \`Math.sqrt\`, \`Math.round\` and more) and \`Number\`. You can call those functions as soon as the program starts.
      `,
    ),
    code(
      "Bindings in action",
      md`
Run it, then experiment: what happens if you change \`let\` to \`const\` for \`score\`? (You'll get an error, which is the point of \`const\`.)
      `,
      js`const name = "Ada";
let score = 0;
score += 10;
score += 5;
score++;
console.log(\`\${name} has \${score} points\`);

console.log(Math.max(4, 9, 2), Math.sqrt(144), Math.round(2.6));`,
      md`
Add a binding \`bonus\` and add it to \`score\` with \`+=\` before the log.
      `,
    ),
    practice(
      num(
        md`
What does this log? \`let n = 4; n *= 3; n -= 2; n++; console.log(n);\`
        `,
        11,
        md`
4, then 12, then 10, then 11.
        `,
      ),
      choose(
        md`
Which is a valid binding name?
        `,
        [
          md`
\`total_2\`
          `,
          md`
\`2total\`
          `,
          md`
\`let\`
          `,
          md`
\`my-total\`
          `,
        ],
        0,
        md`
Can't start with a digit, can't be a keyword, can't contain \`-\`.
        `,
      ),
      program(
        md`
Swap the values of \`a\` and \`b\` (so \`a\` ends up 2 and \`b\` ends up 1). You'll need a third binding.
        `,
        js`let a = 1;
let b = 2;
// swap them here
`,
        [test("a is 2", "a === 2"), test("b is 1", "b === 1")],
        js`let a = 1;
let b = 2;
const old = a;
a = b;
b = old;`,
        md`
Hold on to \`a\`'s value before overwriting it.
        `,
      ),
    ),
    quiz(
      choose(
        md`
What does \`const x = 1; x = 2;\` do?
        `,
        [
          md`
throws an error
          `,
          md`
sets \`x\` to 2
          `,
          md`
does nothing
          `,
        ],
        0,
        md`
A \`const\` binding can't be reassigned.
        `,
      ),
      choose(
        md`
Which line is an expression, not a statement?
        `,
        [
          md`
\`3 * age\`
          `,
          md`
\`let x = 3;\`
          `,
          md`
\`console.log(x);\`
          `,
        ],
        0,
        md`
It produces a value; the others are complete instructions.
        `,
      ),
      num(
        md`
What is \`count\` after \`let count = 10; count -= 3; count *= 2;\`?
        `,
        14,
        md`
\`(10 - 3) * 2\`.
        `,
      ),
      choose(
        md`
What does a binding hold if created with \`let x;\`?
        `,
        [
          md`
\`undefined\`
          `,
          md`
\`0\`
          `,
          md`
\`null\`
          `,
        ],
        0,
        md`
No value was given.
        `,
      ),
      program(
        md`
Set \`hypotenuse\` to the length of the long side of a right triangle with sides \`3\` and \`4\`, using \`Math.sqrt\`.
        `,
        js`const a = 3;
const b = 4;
const hypotenuse = 0;`,
        [
          test("hypotenuse is a number", "typeof hypotenuse === 'number'"),
          test("hypotenuse is 5", "hypotenuse === 5"),
        ],
        js`const a = 3;
const b = 4;
const hypotenuse = Math.sqrt(a * a + b * b);`,
        md`
Pythagoras: the square root of \`a * a + b * b\`.
        `,
      ),
    ),
  ),

  lesson(
    "conditionals",
    "Making decisions",
    "Choose which code runs with if, else if, else and switch.",
    read(
      "Control flow and if",
      md`
Statements normally run in order, top to bottom: that's **straight-line control flow**. Most programs need to branch, doing one thing in some situations and another in others.

The \`if\` statement runs a block of code only when a condition holds:

~~~js
if (temperature > 30) {
  console.log("Hot today.");
}
~~~

The condition goes in brackets. The **block** in braces \`{ }\` can hold any number of statements. If the condition is falsy, the whole block is skipped.

Add \`else\` for what to do otherwise, and chain \`else if\` for more than two cases:

~~~js
if (score >= 90) {
  grade = "A";
} else if (score >= 80) {
  grade = "B";
} else {
  grade = "C or below";
}
~~~

The conditions are tested in order and **only the first** that holds runs, so put the most specific cases first. A score of 95 is also at least 80, but it's caught by the first test and never reaches the second.
      `,
    ),
    read(
      "Indentation and blocks",
      md`
JavaScript doesn't care about indentation: the braces decide what's inside a block. People do care. Indenting the inside of every block by two (or four) spaces makes the shape of the program visible at a glance, so you can see which statements belong to which branch.

Blocks also limit where bindings live. A \`let\` or \`const\` created inside a block exists only inside it:

~~~js
if (true) {
  const inside = 1;
}
console.log(inside); // error: inside is not defined
~~~

If you need the value afterwards, create the binding before the \`if\` with \`let\` and assign it in each branch.

The braces can be left off when a branch is a single statement (\`if (x > 0) console.log("positive");\`), but writing them every time avoids a classic bug where a second statement added later is quietly outside the \`if\`.
      `,
    ),
    read(
      "switch",
      md`
When one value decides between many fixed cases, a \`switch\` can read more clearly than a long \`else if\` chain:

~~~js
switch (day) {
  case "Sat":
  case "Sun":
    console.log("Weekend!");
    break;
  case "Fri":
    console.log("Nearly there.");
    break;
  default:
    console.log("Work day.");
}
~~~

JavaScript jumps to the first \`case\` whose value equals (with \`===\`) the one in brackets, or to \`default\` if none match, and runs from there **until a \`break\`**. Without a \`break\`, it carries on into the next case's code, which is called _falling through_. That's how \`"Sat"\` and \`"Sun"\` share code above, and also how forgetting a \`break\` causes bugs.

For ranges ("90 or more"), stay with \`if\`: \`switch\` only compares for equality.
      `,
    ),
    code(
      "Grades",
      md`
Change \`score\` and run it a few times to see each branch.
      `,
      js`const score = 84;
let grade;
if (score >= 90) {
  grade = "A";
} else if (score >= 80) {
  grade = "B";
} else if (score >= 70) {
  grade = "C";
} else {
  grade = "F";
}
console.log(\`\${score} is a \${grade}\`);`,
      md`
Add a "D" grade for 60 to 69. Then swap the first two tests and see what goes wrong for a score of 95.
      `,
    ),
    practice(
      choose(
        md`
With \`x = 15\`, what does this log? \`if (x > 10) console.log("big"); else if (x > 5) console.log("medium"); else console.log("small");\`
        `,
        [
          md`
\`big\`
          `,
          md`
\`medium\`
          `,
          md`
\`big\` and \`medium\`
          `,
        ],
        0,
        md`
Only the first matching branch runs.
        `,
      ),
      choose(
        md`
In a \`switch\`, what happens if a matching case has no \`break\`?
        `,
        [
          md`
it carries on into the next case's code
          `,
          md`
an error
          `,
          md`
it stops at the end of the case
          `,
        ],
        0,
        md`
That's falling through.
        `,
      ),
      program(
        md`
Set \`sign\` to \`"positive"\`, \`"negative"\` or \`"zero"\` depending on \`n\`.
        `,
        js`const n = -3;
let sign = "";`,
        [
          test("sign is a string", "typeof sign === 'string'"),
          test('sign is "negative" for -3', 'sign === "negative"'),
        ],
        js`const n = -3;
let sign;
if (n > 0) {
  sign = "positive";
} else if (n < 0) {
  sign = "negative";
} else {
  sign = "zero";
}`,
        md`
Three cases: an \`if\`, an \`else if\` and an \`else\`.
        `,
      ),
    ),
    quiz(
      choose(
        md`
What does \`if ("") { console.log("a"); } else { console.log("b"); }\` log?
        `,
        [
          md`
\`b\`
          `,
          md`
\`a\`
          `,
          md`
nothing
          `,
        ],
        0,
        md`
The empty string is falsy.
        `,
      ),
      choose(
        md`
A \`const\` binding made inside an \`if\` block is…
        `,
        [
          md`
only usable inside that block
          `,
          md`
usable anywhere after it
          `,
          md`
a global binding
          `,
        ],
        0,
        md`
\`let\` and \`const\` are block-scoped.
        `,
      ),
      choose(
        md`
Which comparison does \`switch\` use to match cases?
        `,
        [
          md`
\`===\`
          `,
          md`
\`==\`
          `,
          md`
\`>=\`
          `,
        ],
        0,
        md`
Strict equality, so \`"1"\` doesn't match \`1\`.
        `,
      ),
      num(
        md`
With \`let n = 7;\` what does this log? \`if (n % 2 === 0) { n = n / 2; } else { n = 3 * n + 1; } console.log(n);\`
        `,
        22,
        md`
7 is odd, so \`3 * 7 + 1\`.
        `,
      ),
      program(
        md`
Set \`price\` to 0 when \`age\` is under 5, 8 when it's under 16, and 12 otherwise.
        `,
        js`const age = 10;
let price = -1;`,
        [
          test("price is a number", "typeof price === 'number'"),
          test("price is 8 for age 10", "price === 8"),
        ],
        js`const age = 10;
let price;
if (age < 5) {
  price = 0;
} else if (age < 16) {
  price = 8;
} else {
  price = 12;
}`,
        md`
Test the youngest case first.
        `,
      ),
    ),
  ),

  lesson(
    "loops",
    "Loops",
    "Repeat work with while, do and for loops, and stop early with break and continue.",
    read(
      "while loops",
      md`
Suppose you want to print the even numbers from 0 to 12. You could write seven \`console.log\` lines, but that doesn't scale to 1,000 or a million. A **loop** runs a block of code repeatedly:

~~~js
let number = 0;
while (number <= 12) {
  console.log(number);
  number = number + 2;
}
~~~

A \`while\` loop checks its condition, runs the body if the condition holds, and goes back to check again. Each pass is an **iteration**. Something in the body must eventually make the condition false, or the loop runs forever (an **infinite loop**). The code modules here stop a program after a few seconds, so an accidental infinite loop is harmless.

A \`do\` loop is the same except that it checks the condition _after_ the body, so the body always runs at least once. It's handy for "keep asking until the answer is valid".
      `,
    ),
    read(
      "for loops",
      md`
Most loops have the same shape: create a counter, test it, update it. The \`for\` loop puts those three parts together at the top:

~~~js
for (let i = 0; i <= 12; i = i + 2) {
  console.log(i);
}
~~~

The brackets hold three parts separated by semicolons: the **start** (runs once), the **condition** (checked before every iteration) and the **update** (runs after every iteration). This is exactly the \`while\` loop above, but you can see the whole pattern on one line.

A very common job for a loop is building up a result, called an **accumulator**:

~~~js
let total = 0;
for (let i = 1; i <= 10; i++) {
  total += i;
}
console.log(total); // 55
~~~

Start the accumulator at the "empty" value for the operation (0 for adding, 1 for multiplying, \`""\` for building a string), then fold each item in.
      `,
    ),
    read(
      "break and continue",
      md`
Sometimes a loop should stop as soon as it has found what it's looking for. \`break\` jumps straight out of the nearest loop:

~~~js
for (let n = 20; ; n++) {
  if (n % 7 === 0) {
    console.log(n); // 21
    break;
  }
}
~~~

This \`for\` has no condition, so only the \`break\` ends it: "count up from 20 and stop at the first multiple of 7".

\`continue\` skips the rest of the current iteration and moves on to the next one, useful for ignoring items you don't care about.

Loops can be **nested**: a loop inside a loop runs its whole inner loop once for each pass of the outer one. That's how you'd go over every row and column of a grid:

~~~js
for (let row = 1; row <= 3; row++) {
  let line = "";
  for (let col = 1; col <= 3; col++) line += row * col + " ";
  console.log(line);
}
~~~
      `,
    ),
    code(
      "Counting and summing",
      md`
Two loops: a sum and a little triangle. Change the numbers and run it again.
      `,
      js`let total = 0;
for (let i = 1; i <= 100; i++) {
  total += i;
}
console.log("1 + 2 + ... + 100 =", total);

let row = "";
while (row.length < 6) {
  row += "#";
  console.log(row);
}`,
      md`
Make the first loop add only the **odd** numbers (hint: \`continue\` when \`i % 2 === 0\`, or count by 2).
      `,
    ),
    code(
      "FizzBuzz",
      md`
A classic. For 1 to 20, print "Fizz" for multiples of 3, "Buzz" for multiples of 5, "FizzBuzz" for both, and the number otherwise.
      `,
      js`for (let n = 1; n <= 20; n++) {
  let output = "";
  if (n % 3 === 0) output += "Fizz";
  if (n % 5 === 0) output += "Buzz";
  console.log(output || n);
}`,
      md`
Notice how \`output || n\` uses the empty string being falsy. Add "Bazz" for multiples of 7.
      `,
    ),
    practice(
      num(
        md`
How many times does this log? \`for (let i = 0; i < 5; i++) console.log(i);\`
        `,
        5,
        md`
\`i\` is 0, 1, 2, 3, 4.
        `,
      ),
      num(
        md`
What does this log? \`let p = 1; for (let i = 1; i <= 5; i++) p *= i; console.log(p);\`
        `,
        120,
        md`
\`1 * 2 * 3 * 4 * 5\`, which is 5 factorial.
        `,
      ),
      program(
        md`
Set \`total\` to the sum of the multiples of 3 below 100 (3 + 6 + … + 99), with a loop.
        `,
        js`let total = 0;
`,
        [
          test("total is a number", "typeof total === 'number'"),
          test("total is 1683", "total === 1683"),
        ],
        js`let total = 0;
for (let i = 3; i < 100; i += 3) {
  total += i;
}`,
        md`
Count by 3 and accumulate.
        `,
      ),
      program(
        md`
Build \`line\`, a string of \`n\` stars separated by spaces, like \`"* * * *"\` for \`n = 4\` (no space at the end).
        `,
        js`const n = 4;
let line = "";`,
        [
          test("line is a string", "typeof line === 'string'"),
          test('line is "* * * *"', 'line === "* * * *"'),
        ],
        js`const n = 4;
let line = "";
for (let i = 0; i < n; i++) {
  if (i > 0) line += " ";
  line += "*";
}`,
        md`
Add the space before every star except the first.
        `,
      ),
    ),
    quiz(
      choose(
        md`
What's the difference between \`while\` and \`do … while\`?
        `,
        [
          md`
\`do\` always runs the body at least once
          `,
          md`
\`do\` can't use \`break\`
          `,
          md`
there is none
          `,
        ],
        0,
        md`
It checks the condition after the body.
        `,
      ),
      num(
        md`
What does this log? \`let n = 0; while (n * n < 50) n++; console.log(n);\`
        `,
        8,
        md`
7 × 7 = 49 is under 50, so it goes on to 8.
        `,
      ),
      choose(
        md`
What does \`continue\` do?
        `,
        [
          md`
skips to the next iteration
          `,
          md`
leaves the loop
          `,
          md`
restarts the loop from the beginning
          `,
        ],
        0,
        md`
\`break\` leaves; \`continue\` skips the rest of this pass.
        `,
      ),
      num(
        md`
How many times does the inner \`console.log\` run? \`for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) console.log(i, j);\`
        `,
        12,
        md`
3 inner passes for each of 4 outer ones.
        `,
      ),
      program(
        md`
Set \`firstSquare\` to the first perfect square (1, 4, 9, 16, …) that is greater than 500, using a loop and \`break\`.
        `,
        js`let firstSquare = 0;
`,
        [
          test("firstSquare is a number", "typeof firstSquare === 'number'"),
          test("firstSquare is 529", "firstSquare === 529"),
        ],
        js`let firstSquare = 0;
for (let i = 1; ; i++) {
  if (i * i > 500) {
    firstSquare = i * i;
    break;
  }
}`,
        md`
23 × 23 = 529; 22 × 22 = 484 is too small.
        `,
      ),
    ),
  ),

  chapterTest(
    "structure-test",
    "Chapter 2 test",
    md`
This test covers the chapter: expressions and statements, bindings with \`let\` and \`const\`, \`if\`/\`else\` and \`switch\`, and \`while\`, \`do\` and \`for\` loops with \`break\` and \`continue\`.

There are no hints. You need 70% to pass, and you can take it again.
    `,
    num(
      md`
What is \`x\` after \`let x = 3; x += x; x *= x;\`?
      `,
      36,
      md`
6, then 36.
      `,
    ),
    choose(
      md`
Which binding can be reassigned later?
      `,
      [
        md`
one made with \`let\`
        `,
        md`
one made with \`const\`
        `,
        md`
neither
        `,
      ],
      0,
      md`
\`const\` can't be reassigned.
      `,
    ),
    choose(
      md`
With \`t = 25\`: \`if (t > 30) a = "hot"; else if (t > 20) a = "warm"; else a = "cold";\` What is \`a\`?
      `,
      [
        md`
\`"warm"\`
        `,
        md`
\`"hot"\`
        `,
        md`
\`"cold"\`
        `,
      ],
      0,
      md`
25 isn't over 30 but is over 20.
      `,
    ),
    choose(
      md`
In \`switch (x) { case 1: s = "one"; case 2: s = "two"; break; }\`, what is \`s\` when \`x\` is 1?
      `,
      [
        md`
\`"two"\`
        `,
        md`
\`"one"\`
        `,
        md`
undefined
        `,
      ],
      0,
      md`
No \`break\` after case 1, so it falls through and sets \`"two"\`.
      `,
    ),
    num(
      md`
How many times does \`for (let i = 10; i > 0; i -= 3)\` run its body?
      `,
      4,
      md`
10, 7, 4, 1.
      `,
    ),
    num(
      md`
What does this log? \`let s = 0; for (let i = 1; i <= 10; i++) { if (i % 2 === 0) continue; s += i; } console.log(s);\`
      `,
      25,
      md`
1 + 3 + 5 + 7 + 9.
      `,
    ),
    choose(
      md`
What does a \`for\` loop with no condition, like \`for (let i = 0; ; i++)\`, need to stop?
      `,
      [
        md`
a \`break\` (or \`return\`) inside
        `,
        md`
nothing: it stops at 100
        `,
        md`
a \`continue\`
        `,
      ],
      0,
      md`
Otherwise it loops forever.
      `,
    ),
    program(
      md`
Set \`count\` to how many numbers from 1 to 1000 are divisible by 7 or by 11.
      `,
      js`let count = 0;
`,
      [
        test("count is a number", "typeof count === 'number'"),
        test("count is 220", "count === 220"),
      ],
      js`let count = 0;
for (let i = 1; i <= 1000; i++) {
  if (i % 7 === 0 || i % 11 === 0) count++;
}`,
      md`
142 multiples of 7 plus 90 of 11, minus the 12 multiples of 77 counted twice.
      `,
    ),
    program(
      md`
Build \`board\`, an 8 × 8 chessboard string: lines separated by \`"\n"\`, alternating \`" "\` and \`"#"\`, with the first line starting with a space.
      `,
      js`let board = "";
`,
      [
        test("board has 8 lines", "board.trimEnd().split('\\n').length === 8"),
        test(
          "rows alternate correctly",
          "same(board.trimEnd().split('\\n').slice(0, 2), [' # # # #', '# # # # '])",
        ),
      ],
      js`let board = "";
for (let y = 0; y < 8; y++) {
  for (let x = 0; x < 8; x++) {
    board += (x + y) % 2 === 0 ? " " : "#";
  }
  board += "\n";
}`,
      md`
A square is \`"#"\` when its row plus column is odd.
      `,
    ),
  ),
);
