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

/** Chapter 6: the secret life of objects. */
export const CH6 = chapter(
  "objects",
  "Classes and objects",
  "Object-oriented programming in JavaScript: methods and this, prototypes, classes, private fields, getters, Map, inheritance and the iterator interface.",

  lesson(
    "classes",
    "Methods, prototypes and classes",
    "Give objects methods, see how this and prototypes work, and define your own classes.",
    read(
      "Methods and this",
      md`
Big programs need a way to keep their parts from tangling. **Object-oriented programming** organises a program into objects that each bundle some data with the functions that work on it. Code outside an object uses it only through a small set of methods, its **interface**, and doesn't touch the details inside. Those details can then change without breaking anything else. That separation is called **encapsulation**.

A **method** is just a property that holds a function:

~~~js
const rabbit = {
  type: "white",
  speak(line) {
    console.log(\`The \${this.type} rabbit says '\${line}'\`);
  },
};
rabbit.speak("I'm late!");
~~~

Inside a method, the special binding \`this\` refers to the object the method was called on: \`rabbit.speak(…)\` sets \`this\` to \`rabbit\`. That's how one method can serve many objects.

\`this\` is decided by _how_ a function is called, not where it's written. Arrow functions are different: they don't get their own \`this\`, but see the \`this\` of the code around them. That makes arrows good for callbacks _inside_ methods, and a poor choice for the methods themselves.
      `,
    ),
    read(
      "Prototypes",
      md`
Try this: \`const empty = {}; console.log(empty.toString());\`. It prints \`[object Object]\`. Where did \`toString\` come from, on an object with no properties?

Almost every object has a **prototype**, another object it falls back on. When you read a property an object doesn't have, JavaScript looks in its prototype, then the prototype's prototype, and so on. This is the **prototype chain**. Plain objects inherit from \`Object.prototype\`, which supplies \`toString\` and a few others. Arrays inherit from \`Array.prototype\`, which is where \`push\`, \`map\` and the rest live; functions from \`Function.prototype\`.

You can make an object with a chosen prototype:

~~~js
const protoRabbit = {
  speak(line) {
    console.log(\`The \${this.type} rabbit says '\${line}'\`);
  },
};
const blackRabbit = Object.create(protoRabbit);
blackRabbit.type = "black";
blackRabbit.speak("Hi");
~~~

Shared behaviour lives once, on the prototype; each object only stores what's different about it. Assigning a property always sets it on the object itself, so an object can **override** a prototype's property for itself without affecting the others.
      `,
    ),
    read(
      "Classes",
      md`
Setting up prototypes by hand gets tedious. A **class** declares the shape of a kind of object in one place: how to construct one, and which methods its instances share.

~~~js
class Rabbit {
  constructor(type) {
    this.type = type;
  }
  speak(line) {
    console.log(\`The \${this.type} rabbit says '\${line}'\`);
  }
}
const killer = new Rabbit("killer");
killer.speak("Hello");
~~~

\`new Rabbit("killer")\` creates an object whose prototype holds the class's methods, then runs \`constructor\` with \`this\` bound to the new object so it can set up its own properties. The object is an **instance** of the class; \`killer instanceof Rabbit\` is \`true\`. Class names start with a capital letter by convention.

To keep internals truly private, name properties and methods with a \`#\`:

~~~js
class Counter {
  #count = 0;
  increment() {
    this.#count++;
  }
  get value() {
    return this.#count;
  }
}
~~~

Code outside the class can't read or change \`#count\`; trying is an error. The \`get value()\` part is a **getter**: it's read like a property (\`counter.value\`, no brackets) but runs a method. **Setters** (\`set value(v) { … }\`) do the same for assignment. \`static\` methods belong to the class itself rather than its instances: \`Temperature.fromFahrenheit(212)\`.
      `,
    ),
    code(
      "A class",
      md`
A bank account with a private balance. Run it, then try to cheat by setting \`account.#balance\` directly (you'll get an error).
      `,
      js`class Account {
  #balance = 0;
  constructor(owner) {
    this.owner = owner;
  }
  deposit(amount) {
    if (amount <= 0) throw new Error("Deposits must be positive");
    this.#balance += amount;
    return this;
  }
  withdraw(amount) {
    if (amount > this.#balance) throw new Error("Not enough money");
    this.#balance -= amount;
    return this;
  }
  get balance() {
    return this.#balance;
  }
  toString() {
    return \`\${this.owner}: \${this.#balance}\`;
  }
}

const acct = new Account("Ada");
acct.deposit(100).withdraw(30);
console.log(acct.balance, String(acct), acct instanceof Account);`,
      md`
Add a static method \`Account.withOpening(owner, amount)\` that creates an account and deposits \`amount\`.
      `,
    ),
    practice(
      choose(
        md`
In \`obj.method()\`, what is \`this\` inside \`method\`?
        `,
        [
          md`
\`obj\`
          `,
          md`
the method itself
          `,
          md`
the global object
          `,
        ],
        0,
        md`
The object before the dot.
        `,
      ),
      choose(
        md`
Where does \`[1, 2].map\` come from?
        `,
        [
          md`
\`Array.prototype\`
          `,
          md`
the array itself
          `,
          md`
\`Object.prototype\`
          `,
        ],
        0,
        md`
Arrays inherit their methods from their prototype.
        `,
      ),
      program(
        md`
Write a class \`Vec\` with properties \`x\` and \`y\` set by the constructor, a method \`plus(other)\` returning a new \`Vec\`, and a getter \`length\` giving the distance from the origin.
        `,
        js`class Vec {
  constructor(x, y) {
  }
}`,
        [
          test(
            "plus adds",
            "(() => { const v = new Vec(1, 2).plus(new Vec(2, 3)); return v instanceof Vec && v.x === 3 && v.y === 5; })()",
          ),
          test("length of (3, 4) is 5", "new Vec(3, 4).length === 5"),
        ],
        js`class Vec {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }
  plus(other) {
    return new Vec(this.x + other.x, this.y + other.y);
  }
  get length() {
    return Math.sqrt(this.x * this.x + this.y * this.y);
  }
}`,
        md`
\`get length()\` makes \`length\` read like a property.
        `,
      ),
    ),
    quiz(
      choose(
        md`
What does \`new\` do with a class?
        `,
        [
          md`
creates an instance and runs the constructor on it
          `,
          md`
copies the class
          `,
          md`
calls a static method
          `,
        ],
        0,
        md`
The new object's prototype holds the methods.
        `,
      ),
      choose(
        md`
What's special about a \`#name\` property?
        `,
        [
          md`
only code inside the class can use it
          `,
          md`
it's shared by all instances
          `,
          md`
it's read-only
          `,
        ],
        0,
        md`
It's private.
        `,
      ),
      choose(
        md`
How do you read a getter called \`area\` on \`shape\`?
        `,
        [
          md`
\`shape.area\`
          `,
          md`
\`shape.area()\`
          `,
          md`
\`shape.get("area")\`
          `,
        ],
        0,
        md`
Getters are read like properties.
        `,
      ),
      choose(
        md`
When you assign \`obj.x = 1\` and \`x\` exists only on the prototype…
        `,
        [
          md`
\`obj\` gets its own \`x\`, the prototype is unchanged
          `,
          md`
the prototype's \`x\` changes
          `,
          md`
an error
          `,
        ],
        0,
        md`
Assignment overrides on the object itself.
        `,
      ),
      program(
        md`
Write a class \`Stack\` with \`push(x)\`, \`pop()\` (returning the item, or \`undefined\` when empty) and a getter \`size\`. Keep the items in a private field.
        `,
        js`class Stack {
}`,
        [
          test(
            "last in, first out",
            "(() => { const s = new Stack(); s.push(1); s.push(2); return s.pop() === 2 && s.pop() === 1 && s.pop() === undefined; })()",
          ),
          test(
            "size counts items",
            "(() => { const s = new Stack(); s.push('a'); s.push('b'); return s.size === 2; })()",
          ),
        ],
        js`class Stack {
  #items = [];
  push(x) {
    this.#items.push(x);
  }
  pop() {
    return this.#items.pop();
  }
  get size() {
    return this.#items.length;
  }
}`,
        md`
An array does the work; the class gives it a tidy interface.
        `,
      ),
    ),
  ),

  lesson(
    "inheritance-and-iterators",
    "Maps, polymorphism, inheritance and iterators",
    "Use Map for lookups, write code that works with any object that has the right interface, extend classes, and make objects iterable.",
    read(
      "Map",
      md`
Chapter 4 used plain objects as lookup tables, mapping keys to values. That has pitfalls: an object's keys are always strings, and it inherits properties from its prototype, so \`"toString" in {}\` is \`true\` even though you never added it.

The \`Map\` class is built for the job:

~~~js
const ages = new Map();
ages.set("Boris", 39);
ages.set("Liang", 22);
console.log(ages.get("Liang")); // 22
console.log(ages.has("toString")); // false
console.log(ages.size); // 2
for (const [name, age] of ages) console.log(name, age);
~~~

Keys can be any value, including objects and numbers, and a \`Map\` remembers insertion order. Use objects for records with known property names, and \`Map\` when the keys are data you don't know in advance.

Its sibling \`Set\` holds unique values: \`new Set([1, 2, 2, 3]).size\` is 3. It's the quickest way to remove duplicates: \`[...new Set(list)]\`.
      `,
    ),
    read(
      "Polymorphism and inheritance",
      md`
When you call \`String(value)\`, JavaScript calls the value's \`toString\` method. Give your class its own \`toString\`, and \`String\` works on your objects too, without knowing anything about them. Code that works with **any object that has a certain interface** is **polymorphic**: \`for … of\` works on arrays, strings, maps and sets for this reason.

Sometimes you want a class that's like an existing one with a few changes. **Inheritance** lets a class extend another:

~~~js
class Shape {
  constructor(name) {
    this.name = name;
  }
  area() {
    return 0;
  }
  describe() {
    return \`\${this.name} with area \${this.area()}\`;
  }
}
class Square extends Shape {
  constructor(side) {
    super("square");
    this.side = side;
  }
  area() {
    return this.side ** 2;
  }
}
new Square(3).describe(); // "square with area 9"
~~~

\`extends\` makes \`Square\`'s prototype inherit from \`Shape\`'s. \`super(…)\` calls the parent constructor, and \`super.method()\` calls the parent's version of a method. \`describe\` is written once, in \`Shape\`, but calls whichever \`area\` the object has.

Inheritance is powerful but couples the classes tightly: changing the parent can break the children. Often it's better to have an object _contain_ another (composition) than to _be_ one.
      `,
    ),
    read(
      "Iterators",
      md`
What does \`for … of\` actually need? An object with a method named by the special symbol \`Symbol.iterator\`. That method returns an **iterator**: an object with a \`next()\` method that returns \`{ value, done }\` each time it's called, with \`done: true\` when there's nothing left.

You rarely write \`next()\` by hand, though. A **generator** method, marked with \`*\`, produces an iterator for you: each \`yield\` hands out one value and pauses until the next one is asked for.

~~~js
class Range {
  constructor(from, to) {
    this.from = from;
    this.to = to;
  }
  *[Symbol.iterator]() {
    for (let i = this.from; i <= this.to; i++) yield i;
  }
}
for (const n of new Range(1, 3)) console.log(n); // 1 2 3
console.log([...new Range(5, 8)]); // [5, 6, 7, 8]
~~~

Now your class works with \`for … of\`, spread and destructuring, like a built-in collection. That's polymorphism again: those features don't know about \`Range\`; they only need the iterator interface.
      `,
    ),
    code(
      "Inheritance and an iterable",
      md`
A small shape hierarchy and an iterable class. Run it and read the output alongside the code.
      `,
      js`class Shape {
  constructor(name) { this.name = name; }
  area() { return 0; }
  toString() { return \`\${this.name} (\${this.area().toFixed(1)})\`; }
}
class Circle extends Shape {
  constructor(r) { super("circle"); this.r = r; }
  area() { return Math.PI * this.r ** 2; }
}
class Rect extends Shape {
  constructor(w, h) { super("rect"); this.w = w; this.h = h; }
  area() { return this.w * this.h; }
}
const shapes = [new Circle(1), new Rect(2, 3), new Circle(2)];
console.log(shapes.map(String));
console.log(shapes.reduce((sum, s) => sum + s.area(), 0).toFixed(2));

class Countdown {
  constructor(from) { this.from = from; }
  *[Symbol.iterator]() {
    for (let i = this.from; i > 0; i--) yield i;
    yield "liftoff!";
  }
}
console.log([...new Countdown(3)]);

const seen = new Map();
for (const s of shapes) seen.set(s.name, (seen.get(s.name) ?? 0) + 1);
console.log(seen);`,
      md`
Add a \`Square\` class that extends \`Rect\` and passes the same side twice to \`super\`.
      `,
    ),
    practice(
      choose(
        md`
Why might you use \`Map\` instead of a plain object for a lookup table?
        `,
        [
          md`
keys can be any value, and nothing is inherited
          `,
          md`
it's always faster
          `,
          md`
objects can't hold numbers
          `,
        ],
        0,
        md`
No prototype surprises, and any key type.
        `,
      ),
      num(
        md`
What is \`new Set("mississippi").size\`?
        `,
        4,
        md`
m, i, s, p.
        `,
      ),
      program(
        md`
Write a class \`Group\` (a simple set) with \`add(value)\`, \`has(value)\`, \`delete(value)\` and a static \`Group.from(iterable)\` that builds a group. Adding a value twice keeps one copy. Don't use \`Set\`.
        `,
        js`class Group {
}`,
        [
          test(
            "from and has",
            "(() => { const g = Group.from([10, 20]); return g.has(10) && !g.has(30); })()",
          ),
          test(
            "add twice, delete once",
            "(() => { const g = new Group(); g.add(1); g.add(1); g.delete(1); return !g.has(1); })()",
          ),
        ],
        js`class Group {
  #members = [];
  add(value) {
    if (!this.has(value)) this.#members.push(value);
  }
  delete(value) {
    this.#members = this.#members.filter((v) => v !== value);
  }
  has(value) {
    return this.#members.includes(value);
  }
  static from(iterable) {
    const group = new Group();
    for (const value of iterable) group.add(value);
    return group;
  }
}`,
        md`
Only push a value that isn't there yet; \`delete\` filters it out.
        `,
      ),
    ),
    quiz(
      choose(
        md`
What does \`super(...)\` do in a subclass constructor?
        `,
        [
          md`
calls the parent class's constructor
          `,
          md`
creates a second object
          `,
          md`
calls the constructor again
          `,
        ],
        0,
        md`
It must run before you use \`this\`.
        `,
      ),
      choose(
        md`
What does \`for … of\` require of an object?
        `,
        [
          md`
a \`Symbol.iterator\` method
          `,
          md`
a \`length\` property
          `,
          md`
that it's an array
          `,
        ],
        0,
        md`
The iterator interface.
        `,
      ),
      choose(
        md`
What does \`yield\` do in a generator?
        `,
        [
          md`
hands out one value and pauses
          `,
          md`
ends the generator
          `,
          md`
returns an array
          `,
        ],
        0,
        md`
It resumes when the next value is asked for.
        `,
      ),
      choose(
        md`
Calling a method that each class defines in its own way, through the same interface, is called…
        `,
        [
          md`
polymorphism
          `,
          md`
encapsulation
          `,
          md`
recursion
          `,
        ],
        0,
        md`
One call, many forms.
        `,
      ),
      program(
        md`
Write a class \`Evens\` whose instances iterate over the even numbers from 0 up to and including \`max\`, using a generator: \`[...new Evens(6)]\` is \`[0, 2, 4, 6]\`.
        `,
        js`class Evens {
  constructor(max) {
    this.max = max;
  }
}`,
        [
          test("[...new Evens(6)]", "same([...new Evens(6)], [0, 2, 4, 6])"),
          test("[...new Evens(1)]", "same([...new Evens(1)], [0])"),
        ],
        js`class Evens {
  constructor(max) {
    this.max = max;
  }
  *[Symbol.iterator]() {
    for (let n = 0; n <= this.max; n += 2) yield n;
  }
}`,
        md`
A generator method named \`[Symbol.iterator]\`.
        `,
      ),
    ),
  ),

  chapterTest(
    "objects-test",
    "Chapter 6 test",
    md`
This test covers the chapter: methods and \`this\`, prototypes, classes and constructors, private fields, getters and static methods, \`Map\` and \`Set\`, inheritance with \`extends\` and \`super\`, and iterators.

There are no hints. You need 70% to pass, and you can take it again.
    `,
    choose(
      md`
Where does a class instance find its methods?
      `,
      [
        md`
on its prototype
        `,
        md`
copied into each instance
        `,
        md`
in the global scope
        `,
      ],
      0,
      md`
Methods are shared through the prototype.
      `,
    ),
    choose(
      md`
\`class A { hi() { return "A"; } } class B extends A { hi() { return "B" + super.hi(); } }\` What is \`new B().hi()\`?
      `,
      [
        md`
\`"BA"\`
        `,
        md`
\`"B"\`
        `,
        md`
\`"AB"\`
        `,
      ],
      0,
      md`
\`super.hi()\` calls A's version.
      `,
    ),
    choose(
      md`
What is \`new B() instanceof A\` for those classes?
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
A \`B\` is also an \`A\`.
      `,
    ),
    num(
      md`
\`const m = new Map([["a", 1]]); m.set("a", 5); m.set("b", 2);\` What is \`m.size\`?
      `,
      2,
      md`
Setting \`"a"\` again replaces it.
      `,
    ),
    choose(
      md`
What is \`this\` inside an arrow function written in a method?
      `,
      [
        md`
the method's \`this\`
        `,
        md`
the arrow function itself
        `,
        md`
always undefined
        `,
      ],
      0,
      md`
Arrows see the surrounding \`this\`.
      `,
    ),
    choose(
      md`
Which is called with the class name rather than an instance?
      `,
      [
        md`
a static method
        `,
        md`
a getter
        `,
        md`
a private method
        `,
      ],
      0,
      md`
Like \`Group.from\`.
      `,
    ),
    num(
      md`
What is \`[...new Set([3, 1, 3, 2, 1])].length\`?
      `,
      3,
      md`
Duplicates go.
      `,
    ),
    choose(
      md`
Which best describes encapsulation?
      `,
      [
        md`
hiding an object's internals behind a small interface
        `,
        md`
making a class inherit from another
        `,
        md`
storing objects in arrays
        `,
      ],
      0,
      md`
Outside code uses only the interface.
      `,
    ),
    program(
      md`
Write a class \`Temperature\` storing Celsius in a property \`celsius\` set by the constructor, with a getter and a setter \`fahrenheit\` (F = C × 1.8 + 32), and a static \`Temperature.fromFahrenheit(f)\`.
      `,
      js`class Temperature {
  constructor(celsius) {
    this.celsius = celsius;
  }
}`,
      [
        test("100 °C is 212 °F", "new Temperature(100).fahrenheit === 212"),
        test(
          "setting fahrenheit",
          "(() => { const t = new Temperature(0); t.fahrenheit = 32 + 18; return t.celsius === 10; })()",
        ),
        test(
          "fromFahrenheit",
          "Temperature.fromFahrenheit(212).celsius === 100",
        ),
      ],
      js`class Temperature {
  constructor(celsius) {
    this.celsius = celsius;
  }
  get fahrenheit() {
    return this.celsius * 1.8 + 32;
  }
  set fahrenheit(f) {
    this.celsius = (f - 32) / 1.8;
  }
  static fromFahrenheit(f) {
    return new Temperature((f - 32) / 1.8);
  }
}`,
      md`
The setter does the conversion in reverse.
      `,
    ),
    program(
      md`
Write a class \`Matrix\` built from \`width\`, \`height\` and an array of rows, with \`get(x, y)\` and a generator \`[Symbol.iterator]\` that yields \`{ x, y, value }\` for every cell, row by row.
      `,
      js`class Matrix {
  constructor(width, height, rows) {
    this.width = width;
    this.height = height;
    this.rows = rows;
  }
}`,
      [
        test(
          "get reads a cell",
          "new Matrix(2, 2, [[1, 2], [3, 4]]).get(1, 0) === 2",
        ),
        test(
          "iterates row by row",
          "same([...new Matrix(2, 2, [[1, 2], [3, 4]])].map((c) => c.value), [1, 2, 3, 4])",
        ),
      ],
      js`class Matrix {
  constructor(width, height, rows) {
    this.width = width;
    this.height = height;
    this.rows = rows;
  }
  get(x, y) {
    return this.rows[y][x];
  }
  *[Symbol.iterator]() {
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        yield { x, y, value: this.get(x, y) };
      }
    }
  }
}`,
      md`
Two nested loops in a generator.
      `,
    ),
  ),
);
