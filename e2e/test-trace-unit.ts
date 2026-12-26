import { errorHint, explainStep, stepTitle } from "../src/lib/trace/explain";
import { runTrace, MAX_STEPS } from "../src/lib/trace/interp";

/*
 * Studiables' own small Python (src/lib/trace): each program's output and
 * error (type, message and line) match what real Python 3 gives (recorded
 * from CPython), and the steps, explanations and hints the board and the
 * panel show.
 */

let passed = 0;
let failed = 0;
function check(label: string, cond: boolean, extra = "") {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL  ${label}${extra ? `  (${extra})` : ""}`);
  }
}

/** Programs and what CPython printed (and raised: type, message, line; null message: any wording). */
const CASES: { src: string; out: string; err?: [string, string | null, number] }[] = [
  {
    src: '\ntotal = 0\nfor i in range(1, 6):\n    total += i\nprint("total", total)\n',
    out: "total 15\n",
  },
  {
    src: "\ndef fact(n):\n    if n <= 1:\n        return 1\n    return n * fact(n - 1)\nprint(fact(5), fact(25))\n",
    out: "120 15511210043330985984000000\n",
  },
  {
    src: "\nnums = [5, 3, 8, 1, 9, 2]\nfor i in range(len(nums)):\n    for j in range(len(nums) - 1 - i):\n        if nums[j] > nums[j + 1]:\n            nums[j], nums[j + 1] = nums[j + 1], nums[j]\nprint(nums)\n",
    out: "[1, 2, 3, 5, 8, 9]\n",
  },
  {
    src: "\na = [1, 2, 3]\nb = a\nb.append(4)\nc = a[:]\nc.append(5)\nprint(a, b, c, a is b, a == c[:4])\n",
    out: "[1, 2, 3, 4] [1, 2, 3, 4] [1, 2, 3, 4, 5] True True\n",
  },
  {
    src: '\nd = {"apple": 3, "pear": 5}\nd["kiwi"] = 1\nfor k, v in d.items():\n    print(f"{k:>6}: {v:03d}")\nprint(sorted(d, key=lambda k: d[k]), d.get("x", 0))\n',
    out: " apple: 003\n  pear: 005\n  kiwi: 001\n['kiwi', 'apple', 'pear'] 0\n",
  },
  {
    src: '\nclass Node:\n    def __init__(self, value, next=None):\n        self.value = value\n        self.next = next\nhead = Node(1, Node(2, Node(3)))\ncur = head\nwhile cur:\n    print(cur.value, end=" ")\n    cur = cur.next\nprint()\n',
    out: "1 2 3 \n",
  },
  {
    src: '\nprint(7 / 2, 7 // 2, -7 // 2, -7 % 3, 2 ** 10, 2 ** -1, 0.1 + 0.2, 10 / 5, 1e-7, 3.0, round(2.5), round(3.5), round(2.675, 2))\nprint(int("42") + 1, float("3.5"), str(12) + "a", 10 ** 20, -0.0, 1/3)\n',
    out: "3.5 3 -4 2 1024 0.5 0.30000000000000004 2.0 1e-07 3.0 2 4 2.67\n43 3.5 12a 100000000000000000000 -0.0 0.3333333333333333\n",
  },
  {
    src: '\ns = "Hello, World"\nprint(s.lower(), s.upper(), s.split(", "), s[::-1], s[1:5], len(s), s.count("l"), s.find("W"), "-".join(["a","b"]))\nprint("%d apples and %.2f pears" % (3, 2.5), "{} + {} = {}".format(1, 2, 3), f"{3.14159:.2f}|{42:>5}|{\'x\':^5}|{1234567:,}")\n',
    out: "hello, world HELLO, WORLD ['Hello', 'World'] dlroW ,olleH ello 12 3 7 a-b\n3 apples and 2.50 pears 1 + 2 = 3 3.14|   42|  x  |1,234,567\n",
  },
  {
    src: '\nsquares = [x * x for x in range(10) if x % 2 == 0]\npairs = {x: x ** 2 for x in range(4)}\nprint(squares, pairs, sum(squares), max(squares), min([3,1,2]), list(zip([1,2],[3,4])), list(enumerate("ab")))\n',
    out: "[0, 4, 16, 36, 64] {0: 0, 1: 1, 2: 4, 3: 9} 120 64 1 [(1, 3), (2, 4)] [(0, 'a'), (1, 'b')]\n",
  },
  {
    src: "\ndef binary_search(arr, target):\n    lo, hi = 0, len(arr) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if arr[mid] == target:\n            return mid\n        elif arr[mid] < target:\n            lo = mid + 1\n        else:\n            hi = mid - 1\n    return -1\nprint(binary_search([1, 3, 5, 7, 9, 11], 7), binary_search([1,2], 5))\n",
    out: "3 -1\n",
  },
  {
    src: '\ntry:\n    x = int("abc")\nexcept ValueError as e:\n    print("bad:", e)\nfinally:\n    print("done")\ntry:\n    [1][5]\nexcept IndexError:\n    print("index")\n',
    out: "bad: invalid literal for int() with base 10: 'abc'\ndone\nindex\n",
  },
  {
    src: "\ncount = 0\ndef inc():\n    global count\n    count += 1\ninc(); inc()\nprint(count)\n",
    out: "2\n",
  },
  {
    src: "\nnums = [1, 2, 3]\nprint(nums[3])\n",
    out: "",
    err: ["IndexError", "list index out of range", 3],
  },
  {
    src: "\nx = 5\ndef f():\n    x += 1\nf()\n",
    out: "",
    err: ["UnboundLocalError", "cannot access local variable 'x' where it is not associated with a value", 4],
  },
  {
    src: "\nprint(totl)\n",
    out: "",
    err: ["NameError", "name 'totl' is not defined", 2],
  },
  {
    src: '\nprint("a" + 1)\n',
    out: "",
    err: ["TypeError", 'can only concatenate str (not "int") to str', 2],
  },
  {
    src: '\ndef fib(n):\n    a, b = 0, 1\n    out = []\n    while len(out) < n:\n        out.append(a)\n        a, b = b, a + b\n    return out\nprint(fib(15))\nprint(set([3,1,3,2]), {1,2} | {3}, tuple([1]), (1,2) + (3,), [0] * 3, "ab" * 2)\n',
    out: "[0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377]\n{1, 2, 3} {1, 2, 3} (1,) (1, 2, 3) [0, 0, 0] abab\n",
  },
  {
    src: "\nimport math, random\nprint(math.sqrt(16), math.floor(3.7), math.pi, math.gcd(12, 18), math.factorial(10))\nprint(abs(-3), abs(-2.5), divmod(17, 5), pow(2, 10, 1000), 17 % 5, bin(10), hex(255))\n",
    out: "4.0 3 3.141592653589793 6 3628800\n3 2.5 (3, 2) 24 2 0b1010 0xff\n",
  },
  {
    src: '\nmatrix = [[1, 2], [3, 4]]\nmatrix[0][1] = 9\nprint(matrix, [row[0] for row in matrix], len(matrix[0]))\nstack = []\nstack.append(1); stack.append(2)\nprint(stack.pop(), stack, "x" in "xyz", 3 in [1,2], None is None, not [])\n',
    out: "[[1, 9], [3, 4]] [1, 3] 2\n2 [1] True False True True\n",
  },
  {
    src: '\nclass Stack:\n    def __init__(self):\n        self.items = []\n    def push(self, x):\n        self.items.append(x)\n    def pop(self):\n        return self.items.pop()\n    def __len__(self):\n        return len(self.items)\n    def __str__(self):\n        return "Stack" + str(self.items)\ns = Stack()\ns.push(1); s.push(2)\nprint(s, len(s), s.pop())\n',
    out: "Stack[1] 2 2\n",
  },
  {
    src: "\ndef f(n):\n    return f(n + 1)\nf(0)\n",
    out: "",
    err: ["RecursionError", "maximum recursion depth exceeded", 3],
  },
  {
    src: "\nx = 10\nprint(x / 0)\n",
    out: "",
    err: ["ZeroDivisionError", "division by zero", 3],
  },
  {
    src: '\nfor i in range(3):\n    if i == 1:\n        continue\n    print(i)\nelse:\n    print("end")\nwords = "the cat sat".split()\nprint(words, " ".join(reversed(words)), sorted(words, reverse=True), [w.upper() for w in words])\n',
    out: "0\n2\nend\n['the', 'cat', 'sat'] sat cat the ['the', 'sat', 'cat'] ['THE', 'CAT', 'SAT']\n",
  },
  {
    src: "\ngrid = [[0] * 3] * 3\ngrid[0][0] = 1\nprint(grid)\ngood = [[0] * 3 for _ in range(3)]\ngood[0][0] = 1\nprint(good)\n",
    out: "[[1, 0, 0], [1, 0, 0], [1, 0, 0]]\n[[1, 0, 0], [0, 0, 0], [0, 0, 0]]\n",
  },
  {
    src: "\ndef outer():\n    count = 0\n    def inc():\n        nonlocal count\n        count += 1\n        return count\n    inc(); inc()\n    return inc()\nprint(outer())\n",
    out: "3\n",
  },
  {
    src: '\nclass Animal:\n    def __init__(self, name):\n        self.name = name\n    def speak(self):\n        return "..."\n    def describe(self):\n        return f"{self.name} says {self.speak()}"\nclass Dog(Animal):\n    def speak(self):\n        return "Woof"\nprint(Dog("Rex").describe(), Animal("Cat").describe(), isinstance(Dog("a"), Animal))\n',
    out: "Rex says Woof Cat says ... True\n",
  },
  {
    src: '\ns = "  Hello World  "\nprint(s.strip().split(), s.replace("l", "L"), s.strip().lower().count("o"), "abc".upper().center(9, "*"), "5".zfill(3), "a,b,,c".split(","))\nprint("Python"[::-2], "Python"[-3:], "Python"[10:], "x".join("abc"), "hello world".title(), "ABC".isupper(), "12a".isdigit())\n',
    out: "['Hello', 'World']   HeLLo WorLd   2 ***ABC*** 005 ['a', 'b', '', 'c']\nnhy hon  axbxc Hello World True False\n",
  },
  {
    src: '\npeople = [("Ann", 31), ("Bob", 25), ("Cy", 31)]\nprint(sorted(people, key=lambda p: p[1]), sorted(people, key=lambda p: -p[1]), max(people, key=lambda p: p[1]))\nprint({n: a for n, a in people if a > 26}, sum(a for _, a in people), [n for n, a in people][::-1])\n',
    out: "[('Bob', 25), ('Ann', 31), ('Cy', 31)] [('Ann', 31), ('Cy', 31), ('Bob', 25)] ('Ann', 31)\n{'Ann': 31, 'Cy': 31} 87 ['Cy', 'Bob', 'Ann']\n",
  },
  {
    src: '\ndef f():\n    try:\n        print("try")\n        return 1\n    finally:\n        print("finally")\nprint(f())\ntry:\n    print(1 / 0)\nexcept ZeroDivisionError as e:\n    print("caught", e)\nelse:\n    print("no error")\ntry:\n    pass\nexcept Exception:\n    print("x")\nelse:\n    print("else ran")\n',
    out: "try\nfinally\n1\ncaught division by zero\nelse ran\n",
  },
  {
    src: '\nprint(f"{3.14159:8.3f}|{-5:+d}|{255:x}|{255:08b}|{0.25:.0%}|{1e6:,.1f}|{\'hi\':>5}|{\'hi\':*<6}|{12:^7}|")\nprint("{:.3e}".format(12345.678), "{0} {1} {0}".format("a", "b"), "{name}!".format(name="Zed"))\n',
    out: "   3.142|-5|ff|11111111|25%|1,000,000.0|   hi|hi****|  12   |\n1.235e+04 a b a Zed!\n",
  },
  {
    src: '\nn = 2 ** 64\nprint(n, n // 3, n % 1000, -n // 7, n * n, 10 ** 30 + 1, 7 ** 25 % 13)\nprint(int("123456789012345678901234567890") + 1)\n',
    out: "18446744073709551616 6148914691236517205 616 -2635249153387078803 340282366920938463463374607431768211456 1000000000000000000000000000001 7\n123456789012345678901234567891\n",
  },
  {
    src: '\nnums = list(range(10))\nprint(nums[::3], nums[8:2:-2], nums[-1], nums[:-7], nums[2:5])\nnums[1:4] = ["a"]\nprint(nums, len(nums))\ndel nums[0]\ndel nums[-2:]\nprint(nums)\n',
    out: "[0, 3, 6, 9] [8, 6, 4] 9 [0, 1, 2] [2, 3, 4]\n[0, 'a', 4, 5, 6, 7, 8, 9] 8\n['a', 4, 5, 6, 7]\n",
  },
  {
    src: "\ntotal = 0\ndef add(x):\n    total = total + x\nadd(1)\n",
    out: "",
    err: ["UnboundLocalError", "cannot access local variable 'total' where it is not associated with a value", 4],
  },
  {
    src: '\ni = 0\nwhile i < 5:\n    i += 1\n    if i == 10:\n        break\nelse:\n    print("loop ended without break", i)\n',
    out: "loop ended without break 5\n",
  },
  {
    src: '\nfrom math import sqrt, pi\nimport random\nrandom.seed(1)\nprint(round(sqrt(2), 4), round(pi, 2), type(3), type(3.0), type("s"), type([]) == list, type(None))\n',
    out: "1.4142 3.14 <class 'int'> <class 'float'> <class 'str'> True <class 'NoneType'>\n",
  },
  {
    src: "\ndef is_prime(n):\n    if n < 2:\n        return False\n    for d in range(2, int(n ** 0.5) + 1):\n        if n % d == 0:\n            return False\n    return True\nprint([p for p in range(30) if is_prime(p)])\n",
    out: "[2, 3, 5, 7, 11, 13, 17, 19, 23, 29]\n",
  },
  {
    src: '\nword = "racecar"\nprint(word == word[::-1], list(reversed([1, 2, 3])), "".join(sorted("banana")), set("banana") == {"a", "b", "n"})\ncounts = {}\nfor ch in "banana":\n    counts[ch] = counts.get(ch, 0) + 1\nprint(counts, sorted(counts.items(), key=lambda kv: kv[1], reverse=True))\n',
    out: "True [3, 2, 1] aaabnn True\n{'b': 1, 'a': 3, 'n': 2} [('a', 3), ('n', 2), ('b', 1)]\n",
  },
  {
    src: "\nx = [1, 2, 3]\ny = x\nx = x + [4]\nprint(x, y)\ny += [5]\nprint(x, y)\n",
    out: "[1, 2, 3, 4] [1, 2, 3]\n[1, 2, 3, 4] [1, 2, 3, 5]\n",
  },
  {
    src: '\ndef greet(name, greeting="Hello", *rest):\n    return greeting + ", " + name + "!" + str(len(rest))\nprint(greet("Ann"), greet("Bob", "Hi"), greet("Cy", "Yo", 1, 2), greet(greeting="Hey", name="Di"))\ngreet()\n',
    out: "Hello, Ann!0 Hi, Bob!0 Yo, Cy!2 Hey, Di!0\n",
    err: ["TypeError", "greet() missing 1 required positional argument: 'name'", 5],
  },
  {
    src: "\nstack = [1]\nstack.pop()\nstack.pop()\n",
    out: "",
    err: ["IndexError", "pop from empty list", 4],
  },
  {
    src: '\nd = {"a": 1}\nprint(d["b"])\n',
    out: "",
    err: ["KeyError", "'b'", 3],
  },
  {
    src: '\nage = input("Age? ")\nprint(age + 1)\n',
    out: "Age? 20\n",
    err: ["TypeError", 'can only concatenate str (not "int") to str', 3],
  },
  {
    src: '\nprint(int("3.5"))\n',
    out: "",
    err: ["ValueError", "invalid literal for int() with base 10: '3.5'", 2],
  },
  {
    src: "\nitems = [3, 1, 2]\nresult = items.sort()\nprint(result.append(4))\n",
    out: "",
    err: ["AttributeError", "'NoneType' object has no attribute 'append'", 4],
  },
  {
    src: "\nfor i in range(3)\n    print(i)\n",
    out: "",
    err: ["SyntaxError", null, 2],
  },
  {
    src: '\nprint(10 > 9 > 8, 1 < 2 == 2, not 0, 0 or "x", 3 and 4, None or [] or 0, [] == [], [1] is [1], "a" < "b", (1, 2) < (1, 3), 5 // 2.0, 2 ** 0.5, abs(-0.0), -7 % -3, 7 % -3)\n',
    out: "True True True x 4 0 True False True True 2.0 1.4142135623730951 0.0 -1 -2\n",
  },
  {
    src: "\na, b = 1, 2\na, b = b, a\n(c, d), e = (3, 4), 5\nfirst, *rest = [1]\n",
    out: "",
  },
  {
    src: '\nclass Point:\n    def __init__(self, x, y):\n        self.x = x\n        self.y = y\n    def __repr__(self):\n        return f"Point({self.x}, {self.y})"\n    def __add__(self, other):\n        return Point(self.x + other.x, self.y + other.y)\n    def __eq__(self, other):\n        return self.x == other.x and self.y == other.y\nprint(Point(1, 2) + Point(3, 4), [Point(0, 0)], Point(1, 1) == Point(1, 1))\n',
    out: "Point(4, 6) [Point(0, 0)] True\n",
  },
  {
    src: '\nclass BankError(Exception):\n    pass\ndef withdraw(balance, amount):\n    if amount > balance:\n        raise BankError("not enough money")\n    return balance - amount\ntry:\n    withdraw(5, 10)\nexcept BankError as e:\n    print("Error:", e)\nraise ValueError("bad value")\n',
    out: "Error: not enough money\n",
    err: ["ValueError", "bad value", 12],
  },
];

CASES.forEach((c, i) => {
  const t = runTrace(c.src, { inputs: ["20"] });
  const name = `program ${i + 1} (${c.src.trim().split("\n")[0].slice(0, 40)})`;
  check(`${name}: output`, t.output === c.out, JSON.stringify(t.output) + " vs " + JSON.stringify(c.out));
  if (c.err) {
    const e = t.error;
    check(
      `${name}: ${c.err[0]}`,
      !!e && e.type === c.err[0] && (c.err[1] === null || e.message === c.err[1]) && e.line === c.err[2],
      JSON.stringify(e),
    );
  } else check(`${name}: no error`, !t.error, JSON.stringify(t.error));
});

// ------------------------------------------------------------ steps
{
  const t = runTrace("a = [1, 2]\nb = a\nb.append(3)\ndef f(n):\n    return n * 2\nx = f(len(a))");
  const kinds = t.steps.map((s) => `${s.event}:${s.line}`).join(" ");
  check(
    "a step before each line, into and out of calls, and the end",
    kinds === "line:1 line:2 line:3 line:4 line:6 call:4 line:5 return:5 done:6",
    kinds,
  );
  const s3 = t.steps[3];
  const [, a] = s3.frames[0].vars[0];
  const [, b] = s3.frames[0].vars[1];
  check("two names for one list point at the same object", "r" in a && "r" in b && a.r === b.r);
  check(
    "the list's items are in the snapshot",
    JSON.stringify(s3.heap[(a as { r: number }).r].items) ===
      JSON.stringify([
        { t: "int", p: "1" },
        { t: "int", p: "2" },
        { t: "int", p: "3" },
      ]),
  );
  check(
    "a call has its own frame with its arguments",
    t.steps[5].frames.length === 2 && t.steps[5].frames[1].name === "f" && t.steps[5].frames[1].vars[0][1].toString() !== "",
  );
  check("the return step shows what it gives back", JSON.stringify(t.steps[7].frames[1].ret) === JSON.stringify({ t: "int", p: "6" }));
  check("explaining a change in place names both", explainStep(t, 3) === "The list in a and b is now [1, 2, 3].", explainStep(t, 3));
  check("explaining a call", explainStep(t, 5) === "Calling f(n = 3): a new box for its variables.", explainStep(t, 5));
  check("explaining a return", explainStep(t, 7) === "f gives back 6.", explainStep(t, 7));
  check("explaining after it", explainStep(t, 8) === "Back from f. x is set to 6.", explainStep(t, 8));
  check("step titles", stepTitle(t, 0) === "About to run line 1" && stepTitle(t, 8) === "Finished" && stepTitle(t, 5) === "Line 4: into f");
}
{
  const t = runTrace("while True:\n    pass");
  check("an endless loop is stopped", t.error?.type === "Stopped" && t.truncated && t.steps.length === MAX_STEPS, JSON.stringify(t.error));
  check("with a hint about the condition", errorHint(t.error!).includes("condition"));
}
{
  const t = runTrace("def f(n):\n    return f(n + 1)\nf(0)");
  check("runaway recursion is Python's RecursionError", t.error?.type === "RecursionError" && t.error.line === 2, JSON.stringify(t.error));
  check("and its last step shows the stack of calls", t.steps[t.steps.length - 1].frames.length > 100);
  check("with a hint about the base case", errorHint(t.error!).includes("base case"));
}
{
  const t = runTrace("n = int(input('n? '))\nprint(n * 2)");
  check("input() with nothing given waits", t.waitingForInput && !t.error && t.steps[t.steps.length - 1].event === "input");
  const u = runTrace("n = int(input('n? '))\nprint(n * 2)", { inputs: ["21"] });
  check("given input, it runs on (echoing what was typed)", u.output === "n? 21\n42\n", JSON.stringify(u.output));
}
{
  const t = runTrace("import random\nprint(random.randint(1, 100), random.choice('abc'))");
  check(
    "random numbers are the same every run (so steps don't change)",
    t.output === runTrace("import random\nprint(random.randint(1, 100), random.choice('abc'))").output,
  );
}
{
  const err = runTrace("total = 5\nprint(totl)").error!;
  check(
    "a misspelt name suggests the right one",
    errorHint(err, runTrace("total = 5\nprint(totl)").steps.at(-1)).includes("Did you mean total?"),
  );
  check("print misspelt", errorHint(runTrace("prnt(1)").error!).includes("Did you mean print?"));
  check("adding text to a number", errorHint(runTrace("print('a' + 1)").error!).includes("str("));
  check("list.push", errorHint(runTrace("a = []\na.push(1)").error!).includes("append"));
  check("x += 1 in a function", errorHint(runTrace("x = 0\ndef f():\n    x += 1\nf()").error!).includes("global x"));
  check("a missing colon", errorHint(runTrace("if True\n    pass").error!).includes("colon"));
  check(
    "= instead of ==",
    runTrace("if x = 1:\n    pass").error?.type === "SyntaxError" && errorHint(runTrace("if x = 1:\n    pass").error!).includes("=="),
  );
  check("curly quotes from handwriting", runTrace("print(\u201chi\u201d)").error?.message.includes("straight quotes") === true);
  check("a bad indent", runTrace("x = 1\n  y = 2").error?.type === "SyntaxError");
  check(
    "an import that isn't available",
    runTrace("import numpy").error?.type === "ModuleNotFoundError" && errorHint(runTrace("import numpy").error!).includes("math, random"),
  );
}
{
  const big = runTrace("nums = list(range(100))\nprint(len(nums))");
  const last = big.steps.at(-1)!;
  const list = Object.values(last.heap)[0];
  check("long lists show the first 40 items and how many more", list.items?.length === 40 && list.more === 60);
  check("huge work is stopped, not frozen", runTrace("x = sum(range(10**9))").error?.type === "Stopped");
  check("huge strings are refused", runTrace("s = 'a' * 10**8").error?.type === "MemoryError");
}

console.log(`trace: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
