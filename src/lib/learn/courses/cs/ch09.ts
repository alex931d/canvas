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

/** Chapter 9: asynchronous programming (Eloquent JavaScript's chapter 11). */
export const CH9 = chapter(
  "async",
  "Asynchronous programming",
  "Programs that wait: callbacks and the event loop, promises and their failures, async functions and await, and running work in parallel.",

  lesson(
    "promises",
    "Callbacks, the event loop and promises",
    "See why programs need to wait without stopping, and represent future values with promises.",
    read(
      "Waiting without stopping",
      md`
So far every program has run straight through: each line finishes before the next starts. That's **synchronous** programming. But much of what programs do involves **waiting**: for a file to load, a server to answer, a timer to go off, a user to click. A synchronous program would freeze until the wait is over, and in a browser a frozen page can't even scroll.

**Asynchronous** programming lets a program start a slow operation, carry on with other work, and be told when the result is ready.

The oldest way to do this is a **callback**: you pass a function that will be called when the operation finishes.

~~~js
setTimeout(() => console.log("Tick"), 500);
console.log("Started");
~~~

This logs "Started" first and "Tick" half a second later. \`setTimeout\` doesn't wait; it arranges for the callback to run later and returns at once.

Callbacks work, but they get awkward when one async step depends on another: each step's code ends up nested inside the previous one's callback, and handling a failure at each level means repeating error checks everywhere.
      `,
    ),
    read(
      "Promises",
      md`
A **promise** is an object that stands for a value that isn't available _yet_. It starts **pending**, and later becomes either **fulfilled** (with a value) or **rejected** (with an error). Once settled, it never changes.

You ask to be told about the result with \`then\`:

~~~js
const fifteen = Promise.resolve(15);
fifteen.then((value) => console.log("Got", value));
~~~

The trick that makes promises nicer than callbacks: \`then\` returns a **new promise** for whatever its callback returns. If the callback returns a promise, the new one waits for it. So async steps form a flat chain rather than a nest:

~~~js
loadUser(id)
  .then((user) => loadOrders(user))
  .then((orders) => console.log(orders.length));
~~~

To make a promise around callback-style code, use the \`Promise\` constructor. It calls your function with a \`resolve\` function (and a \`reject\` one) to call when the work is done:

~~~js
function delay(ms, value) {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}
delay(100, "done").then(console.log);
~~~
      `,
    ),
    read(
      "Failure and the event loop",
      md`
Async operations fail: networks drop, files don't exist. A promise for a failed operation is **rejected**, and the rejection travels down the chain, skipping \`then\` callbacks, until it reaches a \`catch\`:

~~~js
fetchData()
  .then((data) => process(data))
  .catch((error) => console.log("Failed:", error.message))
  .finally(() => console.log("Done either way"));
~~~

An exception thrown inside a \`then\` callback also rejects the promise, so one \`catch\` at the end handles failures from every step. You create a rejected promise with \`reject(new Error(…))\` in the constructor, or \`Promise.reject(error)\`.

How does JavaScript juggle all this? It runs on a single thread with an **event loop**: it runs your code until it finishes, then picks the next waiting job (a timer that's due, a promise that settled) and runs its callback, and so on. Callbacks never interrupt each other; each one runs to completion. This is why:

~~~js
Promise.resolve("promise").then(console.log);
console.log("sync");
~~~

logs "sync" first: even an already-settled promise's callback waits until the current code has finished. And it's why a long-running loop freezes everything else: nothing else can run until it's done.
      `,
    ),
    code(
      "Order of events",
      md`
Predict the order of the logs, then run it. The numbers say when each line was _written_, not when it runs.
      `,
      js`const delay = (ms, value) => new Promise((resolve) => setTimeout(() => resolve(value), ms));

console.log("1: start");
setTimeout(() => console.log("2: timeout after 0 ms"), 0);
Promise.resolve().then(() => console.log("3: promise callback"));
delay(50, "4: delayed value")
  .then((v) => {
    console.log(v);
    throw new Error("5: something broke");
  })
  .then(() => console.log("6: skipped"))
  .catch((e) => console.log("caught", e.message))
  .finally(() => console.log("7: finally"));
console.log("8: end of the script");

await delay(100);`,
      md`
Promise callbacks run before timers, even a 0 ms one. Change the \`throw\` to a \`return\` and see which lines run then.
      `,
    ),
    practice(
      choose(
        md`
What does \`setTimeout(f, 1000)\` return?
        `,
        [
          md`
immediately, before \`f\` runs
          `,
          md`
after \`f\` has run
          `,
          md`
\`f\`'s result
          `,
        ],
        0,
        md`
It only schedules \`f\`.
        `,
      ),
      choose(
        md`
Which states can a settled promise be in?
        `,
        [
          md`
fulfilled or rejected
          `,
          md`
pending or fulfilled
          `,
          md`
running or stopped
          `,
        ],
        0,
        md`
Pending is before it settles.
        `,
      ),
      program(
        md`
Write \`delay(ms, value)\` that returns a promise fulfilled with \`value\` after \`ms\` milliseconds.
        `,
        js`function delay(ms, value) {
  return value;
}`,
        [
          test("returns a promise", "delay(10, 1) instanceof Promise"),
          test(
            "fulfills with the value",
            'delay(10, "hi").then((v) => v === "hi")',
          ),
        ],
        js`function delay(ms, value) {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}`,
        md`
Wrap \`setTimeout\` in the \`Promise\` constructor.
        `,
      ),
    ),
    quiz(
      choose(
        md`
\`Promise.resolve(1).then(console.log); console.log(2);\` logs…
        `,
        [
          md`
2, then 1
          `,
          md`
1, then 2
          `,
          md`
only 2
          `,
        ],
        0,
        md`
\`then\` callbacks wait for the current code to finish.
        `,
      ),
      choose(
        md`
What does \`then\` return?
        `,
        [
          md`
a new promise for its callback's result
          `,
          md`
the callback's result itself
          `,
          md`
the same promise
          `,
        ],
        0,
        md`
That's what makes chains work.
        `,
      ),
      choose(
        md`
A \`then\` callback throws an error. What happens?
        `,
        [
          md`
the promise it returned is rejected, and a later \`catch\` gets the error
          `,
          md`
the program crashes at once
          `,
          md`
the error is ignored
          `,
        ],
        0,
        md`
Errors flow down the chain.
        `,
      ),
      num(
        md`
\`Promise.resolve(2).then((x) => x * 3).then((x) => x + 1)\` fulfills with what?
        `,
        7,
        md`
2 × 3 + 1.
        `,
      ),
      program(
        md`
Write \`withTimeout(promise, ms)\` that returns a promise which settles like \`promise\`, but rejects with \`new Error("Timed out")\` if \`promise\` hasn't settled after \`ms\` milliseconds.
        `,
        js`function withTimeout(promise, ms) {
  return promise;
}`,
        [
          test(
            "passes a quick value through",
            "withTimeout(Promise.resolve(5), 50).then((v) => v === 5)",
          ),
          test(
            "rejects a slow one",
            "withTimeout(new Promise((r) => setTimeout(r, 200)), 20).then(() => false, (e) => e.message === 'Timed out')",
          ),
        ],
        js`function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    setTimeout(() => reject(new Error("Timed out")), ms);
    promise.then(resolve, reject);
  });
}`,
        md`
Whichever of \`resolve\` and \`reject\` is called first wins; later calls are ignored.
        `,
      ),
    ),
  ),

  lesson(
    "async-await",
    "async functions and parallel work",
    "Write asynchronous code that reads like synchronous code with async and await, and run several operations at once.",
    read(
      "async and await",
      md`
Promise chains are better than nested callbacks, but they still break code into many small callbacks. **async functions** let you write asynchronous code in the ordinary top-to-bottom style:

~~~js
async function showOrders(id) {
  const user = await loadUser(id);
  const orders = await loadOrders(user);
  console.log(orders.length);
}
~~~

Inside an \`async\` function, \`await\` takes a promise and **pauses the function** until the promise settles, then gives its value. While it's paused, the rest of the program carries on as usual; the function resumes later, exactly where it left off.

An \`async\` function always returns a promise. Whatever it returns becomes the promise's value, and if it throws, the promise is rejected. So callers either \`await\` it too, or use \`then\`.

Errors are handled with plain \`try\`/\`catch\`: if an awaited promise rejects, \`await\` throws the error at that line.

~~~js
async function safeLoad(id) {
  try {
    return await loadUser(id);
  } catch (e) {
    console.log("Couldn't load:", e.message);
    return null;
  }
}
~~~
      `,
    ),
    read(
      "Sequential or parallel",
      md`
\`await\` makes it very easy to accidentally wait for things one at a time:

~~~js
const a = await fetchSlow("a"); // 1 second
const b = await fetchSlow("b"); // another second
~~~

If the two don't depend on each other, that wastes time. Start both first, _then_ wait:

~~~js
const [a, b] = await Promise.all([fetchSlow("a"), fetchSlow("b")]);
~~~

\`Promise.all\` takes an array of promises and returns one promise that fulfills with an **array of all their values** (in the same order) once every one has fulfilled, about one second here instead of two. If any of them rejects, the whole thing rejects at once.

Its relatives:

- \`Promise.allSettled\`: waits for all of them and reports each one's outcome, never rejecting;
- \`Promise.race\`: settles like whichever promise settles first;
- \`Promise.any\`: the first one to _fulfill_.

A typical pattern combines \`map\` and \`Promise.all\`: \`await Promise.all(ids.map((id) => loadUser(id)))\` loads a whole list in parallel.
      `,
    ),
    read(
      "Generators, concurrency and its pitfalls",
      md`
An async function pausing at each \`await\` is a lot like a generator pausing at each \`yield\` (chapter 6). In fact async functions were designed as generators that yield promises, with the event loop driving them.

Because code can pause in the middle of a function, **other code can run in between**. That's convenient, but it means the world may have changed by the time an \`await\` returns. A classic bug:

~~~js
let total = 0;
async function addLength(name) {
  total += (await loadFile(name)).length;
}
~~~

Running \`addLength\` on several files with \`Promise.all\` looks fine but gives the wrong total. \`total += …\` reads \`total\` _before_ the \`await\`, so each call adds to the stale value it read at the start, and they overwrite each other. The fix is to compute each result and combine them after:

~~~js
const lengths = await Promise.all(
  names.map(async (n) => (await loadFile(n)).length),
);
const total = lengths.reduce((a, b) => a + b, 0);
~~~

The general rule: avoid sharing changing state between async tasks. Let each task return its result, and combine the results in one place.
      `,
    ),
    code(
      "Sequential versus parallel",
      md`
\`fetchSlow\` pretends to be a slow network request. Run it and compare the two timings.
      `,
      js`const fetchSlow = (name, ms = 200) =>
  new Promise((resolve) => setTimeout(() => resolve(name.toUpperCase()), ms));

async function oneByOne(names) {
  const results = [];
  for (const n of names) results.push(await fetchSlow(n));
  return results;
}

async function allAtOnce(names) {
  return Promise.all(names.map((n) => fetchSlow(n)));
}

let start = Date.now();
console.log(await oneByOne(["a", "b", "c"]), Date.now() - start, "ms one by one");

start = Date.now();
console.log(await allAtOnce(["a", "b", "c"]), Date.now() - start, "ms in parallel");

const winner = await Promise.race([fetchSlow("tortoise", 300), fetchSlow("hare", 50)]);
console.log("first back:", winner);

try {
  await Promise.all([fetchSlow("ok"), Promise.reject(new Error("one failed"))]);
} catch (e) {
  console.log("Promise.all rejected:", e.message);
}`,
      md`
Use \`Promise.allSettled\` in the last part instead and log what it gives you.
      `,
    ),
    practice(
      choose(
        md`
What does an \`async\` function return?
        `,
        [
          md`
always a promise
          `,
          md`
whatever it returns, directly
          `,
          md`
\`undefined\`
          `,
        ],
        0,
        md`
Its return value becomes the promise's value.
        `,
      ),
      choose(
        md`
Two independent 1-second requests are awaited one after the other. About how long does it take?
        `,
        [
          md`
2 seconds
          `,
          md`
1 second
          `,
          md`
no time
          `,
        ],
        0,
        md`
Use \`Promise.all\` to overlap them.
        `,
      ),
      program(
        md`
Write an async function \`sumAll(promises)\` that waits for an array of promises of numbers and returns their sum.
        `,
        js`async function sumAll(promises) {
  return 0;
}`,
        [
          test(
            "sums three promises",
            "sumAll([Promise.resolve(1), Promise.resolve(2), Promise.resolve(3)]).then((s) => s === 6)",
          ),
          test("an empty list sums to 0", "sumAll([]).then((s) => s === 0)"),
          test(
            "works with plain numbers too",
            "sumAll([4, Promise.resolve(5)]).then((s) => s === 9)",
          ),
        ],
        js`async function sumAll(promises) {
  const values = await Promise.all(promises);
  return values.reduce((a, b) => a + b, 0);
}`,
        md`
\`Promise.all\`, then \`reduce\`. (\`Promise.all\` treats plain values as already fulfilled.)
        `,
      ),
    ),
    quiz(
      choose(
        md`
What does \`await\` do inside an async function?
        `,
        [
          md`
pauses that function until the promise settles
          `,
          md`
freezes the whole program
          `,
          md`
converts a promise to a callback
          `,
        ],
        0,
        md`
Other code keeps running.
        `,
      ),
      choose(
        md`
How do you handle a rejected promise you \`await\`?
        `,
        [
          md`
with \`try\`/\`catch\` around the \`await\`
          `,
          md`
with an \`if\` on the result
          `,
          md`
you can't
          `,
        ],
        0,
        md`
\`await\` throws the rejection.
        `,
      ),
      choose(
        md`
What does \`Promise.all\` do if one promise rejects?
        `,
        [
          md`
rejects at once with that error
          `,
          md`
skips it and fulfills with the rest
          `,
          md`
waits forever
          `,
        ],
        0,
        md`
\`allSettled\` is the one that never rejects.
        `,
      ),
      choose(
        md`
Which settles like the first promise to settle, fulfilled or rejected?
        `,
        [
          md`
\`Promise.race\`
          `,
          md`
\`Promise.any\`
          `,
          md`
\`Promise.all\`
          `,
        ],
        0,
        md`
\`any\` waits for the first fulfilled one.
        `,
      ),
      program(
        md`
Write \`retry(task, times)\`: an async function that calls \`task()\` (which returns a promise) and returns its value; if it rejects, try again, up to \`times\` attempts in all, then throw the last error.
        `,
        js`async function retry(task, times) {
  return task();
}`,
        [
          test(
            "succeeds on the third try",
            "(() => { let n = 0; const task = async () => { n++; if (n < 3) throw new Error('no'); return 'yes'; }; return retry(task, 5).then((v) => v === 'yes' && n === 3); })()",
          ),
          test(
            "gives up after the limit",
            "(() => { let n = 0; const task = async () => { n++; throw new Error('nope ' + n); }; return retry(task, 2).then(() => false, (e) => e.message === 'nope 2' && n === 2); })()",
          ),
        ],
        js`async function retry(task, times) {
  let lastError;
  for (let i = 0; i < times; i++) {
    try {
      return await task();
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}`,
        md`
\`return await\` inside \`try\`, so a rejection is caught here and the loop tries again.
        `,
      ),
    ),
  ),

  chapterTest(
    "async-test",
    "Chapter 9 test",
    md`
This test covers the chapter: callbacks, the event loop, promises with \`then\`, \`catch\` and \`finally\`, the \`Promise\` constructor, async functions and \`await\`, and \`Promise.all\` and its relatives.

There are no hints. You need 70% to pass, and you can take it again.
    `,
    choose(
      md`
\`setTimeout(() => console.log("A"), 0); console.log("B");\` logs…
      `,
      [
        md`
B, then A
        `,
        md`
A, then B
        `,
        md`
only B
        `,
      ],
      0,
      md`
The callback waits for the current code to finish.
      `,
    ),
    choose(
      md`
Which runs first: a 0 ms \`setTimeout\` callback, or a \`then\` callback on an already-resolved promise?
      `,
      [
        md`
the \`then\` callback
        `,
        md`
the timeout
        `,
        md`
it's random
        `,
      ],
      0,
      md`
Promise callbacks are handled before timers.
      `,
    ),
    choose(
      md`
Can a fulfilled promise later become rejected?
      `,
      [
        md`
no, a settled promise never changes
        `,
        md`
yes
        `,
      ],
      0,
      md`
Settled is final.
      `,
    ),
    num(
      md`
\`async function f() { return 4; }\` What value does \`f().then((x) => x * x)\` fulfill with?
      `,
      16,
      md`
\`f()\` is a promise for 4.
      `,
    ),
    choose(
      md`
\`Promise.reject(new Error("x")).then(() => 1).catch(() => 2)\` fulfills with…
      `,
      [
        md`
2
        `,
        md`
1
        `,
        md`
it rejects
        `,
      ],
      0,
      md`
The rejection skips \`then\` and \`catch\` handles it.
      `,
    ),
    choose(
      md`
Why does a long synchronous loop freeze a web page?
      `,
      [
        md`
the event loop can't run anything else until it finishes
        `,
        md`
loops are always slow in browsers
        `,
        md`
it uses up the memory
        `,
      ],
      0,
      md`
One thread, run to completion.
      `,
    ),
    choose(
      md`
What does \`await Promise.all([a(), b()])\` give?
      `,
      [
        md`
an array of both results, in that order
        `,
        md`
whichever result came first
        `,
        md`
the last result
        `,
      ],
      0,
      md`
Same order as the input array.
      `,
    ),
    choose(
      md`
What's risky about \`total += await getValue()\` in several async tasks at once?
      `,
      [
        md`
each reads \`total\` before waiting, so updates overwrite each other
        `,
        md`
nothing
        `,
        md`
\`+=\` doesn't work with promises
        `,
      ],
      0,
      md`
Return results and combine them instead.
      `,
    ),
    program(
      md`
Write an async function \`loadAll(ids, load)\` that calls \`load(id)\` for every id **in parallel** and returns an array of the results, in the same order as \`ids\`.
      `,
      js`async function loadAll(ids, load) {
  return [];
}`,
      [
        test(
          "keeps the order",
          "loadAll([3, 1, 2], (id) => new Promise((r) => setTimeout(() => r(id * 10), id * 10))).then((v) => same(v, [30, 10, 20]))",
        ),
        test(
          "runs in parallel",
          "(() => { const start = Date.now(); return loadAll([1, 2, 3, 4], () => new Promise((r) => setTimeout(r, 100))).then(() => Date.now() - start < 300); })()",
        ),
      ],
      js`async function loadAll(ids, load) {
  return Promise.all(ids.map((id) => load(id)));
}`,
      md`
\`map\` starts every load at once; \`Promise.all\` waits for them in order.
      `,
    ),
    program(
      md`
Write \`firstToFinish(tasks)\`: given an array of functions that each return a promise, start them all and return a promise for the first **fulfilled** value. (You can use \`Promise.any\`.)
      `,
      js`function firstToFinish(tasks) {
  return tasks[0]();
}`,
      [
        test(
          "the fastest success wins",
          'firstToFinish([() => new Promise((r) => setTimeout(() => r("slow"), 80)), () => new Promise((r) => setTimeout(() => r("fast"), 10))]).then((v) => v === "fast")',
        ),
        test(
          "a quick failure doesn't win",
          'firstToFinish([() => Promise.reject(new Error("x")), () => new Promise((r) => setTimeout(() => r("ok"), 20))]).then((v) => v === "ok")',
        ),
      ],
      js`function firstToFinish(tasks) {
  return Promise.any(tasks.map((task) => task()));
}`,
      md`
Start each task, then \`Promise.any\`.
      `,
    ),
  ),
);
