import {
  chapter,
  chapterTest,
  choose,
  example,
  expr,
  graph,
  lesson,
  num,
  practice,
  quiz,
  read,
  written,
} from "../../types";

const m = String.raw;

/** Chapter 7: identities, formulas and equations. */
export const CH7 = chapter(
  "analytic-trig",
  "Analytic trigonometry",
  "Proving identities, the addition and double-angle formulas, and solving trigonometric equations with inverse functions.",

  lesson(
    "trig-identities",
    "Trigonometric identities",
    "Simplify trigonometric expressions and prove identities step by step.",
    read(
      "Identities you already have",
      m`An **identity** is an equation true for every value of the variable where both sides are defined. You already know the fundamental ones:

- **Reciprocal**: $\csc x = \dfrac{1}{\sin x}$, $\sec x = \dfrac{1}{\cos x}$, $\cot x = \dfrac{1}{\tan x}$, and $\tan x = \dfrac{\sin x}{\cos x}$, $\cot x = \dfrac{\cos x}{\sin x}$.
- **Pythagorean**: $\sin^2 x + \cos^2 x = 1$, $\;\tan^2 x + 1 = \sec^2 x$, $\;1 + \cot^2 x = \csc^2 x$.
- **Even–odd**: $\sin(-x) = -\sin x$, $\cos(-x) = \cos x$, $\tan(-x) = -\tan x$.
- **Cofunction**: $\sin\left(\tfrac\pi2 - x\right) = \cos x$ and $\cos\left(\tfrac\pi2 - x\right) = \sin x$. (The "co" in cosine means "complement's sine".)

Each Pythagorean identity can be rearranged: $\cos^2 x = 1 - \sin^2 x$, $\sec^2 x - 1 = \tan^2 x$, and so on. Recognising these in disguise is half the skill.`,
    ),
    read(
      "Simplifying",
      m`To simplify a trigonometric expression, the most reliable approach is:
1. **Rewrite in sines and cosines.** Every other function is a quotient of these.
2. **Do the algebra**: common denominators, factoring, cancelling, exactly as with rational expressions.
3. **Look for a Pythagorean identity** to collapse $1 - \sin^2$ or $\sin^2 + \cos^2$.

For example,
$$\cos x + \sin x\tan x = \cos x + \frac{\sin^2 x}{\cos x} = \frac{\cos^2 x + \sin^2 x}{\cos x} = \frac{1}{\cos x} = \sec x.$$

Another frequent trick: multiply top and bottom by a **conjugate** to make a Pythagorean identity appear. $\dfrac{1}{1 - \sin x} \cdot \dfrac{1 + \sin x}{1 + \sin x} = \dfrac{1 + \sin x}{\cos^2 x}$.`,
    ),
    read(
      "Proving identities",
      m`To **prove** an identity, you must show that one side can be transformed into the other using known identities and algebra. The rules of the game:
- **Work on one side only**, usually the more complicated one, until it becomes the other side. Don't "do the same thing to both sides" as you would with an equation: that assumes what you're trying to prove.
- Try rewriting in sines and cosines, combining fractions, factoring, or using a conjugate.
- Keep the target in view: if the other side has only $\sin$ in it, steer towards $\sin$.

**Prove** $\dfrac{\sec x - \cos x}{\sec x} = \sin^2 x$:
$$\frac{\sec x - \cos x}{\sec x} = 1 - \frac{\cos x}{\sec x} = 1 - \cos^2 x = \sin^2 x.$$

Checking a claimed identity on a graph is a good sanity test (the two sides' graphs should coincide), but it's not a proof.`,
    ),
    graph(
      "Do the graphs agree?",
      m`Teal: $y = \cos x + \sin x\tan x$. Purple: $y = \sec x$. They lie exactly on top of each other, as the simplification above says. The grey curve is a "near miss", $y = \cos x + \tan x$, which is **not** the same function.`,
      {
        fns: [
          { expr: "cos(x) + sin(x)*tan(x)" },
          { expr: "1/cos(x)", color: "#8a6fc0" },
          { expr: "cos(x) + tan(x)", color: "#b9b5ab" },
        ],
        x: [-6, 6],
        y: [-5, 5],
      },
    ),
    example(
      "Prove an identity",
      m`Prove $\dfrac{\cos x}{1 - \sin x} = \sec x + \tan x$.`,
      m`Start with the left. Multiply top and bottom by $1 + \sin x$: $\dfrac{\cos x(1 + \sin x)}{1 - \sin^2 x}$.`,
      m`$1 - \sin^2 x = \cos^2 x$: $\dfrac{\cos x(1 + \sin x)}{\cos^2 x} = \dfrac{1 + \sin x}{\cos x}$.`,
      m`Split: $\dfrac{1}{\cos x} + \dfrac{\sin x}{\cos x} = \sec x + \tan x$. ✓`,
    ),
    practice(
      expr(
        m`Simplify $\sin x\cot x$ (answer in terms of sin, cos or tan of x).`,
        "cos(x)",
        m`$\sin x \cdot \dfrac{\cos x}{\sin x} = \cos x$.`,
        { domain: [0.2, 1.4] },
      ),
      expr(
        m`Simplify $(1 - \cos x)(1 + \cos x)$.`,
        "sin(x)^2",
        m`$1 - \cos^2 x = \sin^2 x$.`,
        { domain: [0, 3] },
      ),
      expr(
        m`Simplify $\sec^2 x - \tan^2 x$.`,
        "1",
        m`Rearranged Pythagorean identity.`,
        { domain: [0.1, 1.3] },
      ),
      written(
        m`Prove that $\tan x + \cot x = \sec x\csc x$.`,
        m`tan x + cot x = sin x / cos x + cos x / sin x = (sin^2 x + cos^2 x)/(sin x cos x) = 1/(sin x cos x) = sec x csc x.`,
        m`Common denominator: $\dfrac{\sin^2 x + \cos^2 x}{\sin x\cos x} = \dfrac{1}{\sin x\cos x} = \sec x\csc x$.`,
      ),
    ),
    quiz(
      expr(
        m`Simplify $\dfrac{\tan x}{\sec x}$.`,
        "sin(x)",
        m`$\dfrac{\sin x/\cos x}{1/\cos x} = \sin x$.`,
        { domain: [0.2, 1.3] },
      ),
      choose(
        m`$\sin\left(\tfrac\pi2 - x\right)$ equals…`,
        [m`$\cos x$`, m`$-\sin x$`, m`$\sin x$`, m`$-\cos x$`],
        0,
        m`A cofunction identity.`,
      ),
      expr(
        m`Simplify $\csc^2 x - \cot^2 x$.`,
        "1",
        m`From $1 + \cot^2 x = \csc^2 x$.`,
        { domain: [0.2, 1.4] },
      ),
      choose(
        m`When proving an identity you should…`,
        [
          m`do the same operation to both sides`,
          m`transform one side until it matches the other`,
          m`check a few values and stop`,
          m`square both sides first`,
        ],
        1,
        m`Working both sides at once assumes the result.`,
      ),
    ),
  ),

  lesson(
    "trig-formulas",
    "Addition and double-angle formulas",
    "Use the sum, difference, double-angle and half-angle formulas to find exact values and simplify.",
    read(
      "Sums and differences",
      m`$\sin(A + B)$ is **not** $\sin A + \sin B$: try $A = B = \tfrac\pi2$, which gives $0$ on the left and $2$ on the right. The correct formulas are:
$$\sin(A \pm B) = \sin A\cos B \pm \cos A\sin B$$
$$\cos(A \pm B) = \cos A\cos B \mp \sin A\sin B$$
$$\tan(A \pm B) = \frac{\tan A \pm \tan B}{1 \mp \tan A\tan B}$$
Note the sign flip in the cosine formula: cos of a **sum** has a **minus**.

(They can be derived by computing the distance between two points on the unit circle in two ways, which is a nice exercise in itself.)

Their first use is exact values at angles built from the special ones: $75^\circ = 45^\circ + 30^\circ$, so
$$\sin 75^\circ = \tfrac{\sqrt2}2 \cdot \tfrac{\sqrt3}2 + \tfrac{\sqrt2}2 \cdot \tfrac12 = \tfrac{\sqrt6 + \sqrt2}{4}.$$`,
    ),
    read(
      "Double angles",
      m`Put $B = A$ in the addition formulas, and the **double-angle formulas** drop out:
$$\sin 2x = 2\sin x\cos x$$
$$\cos 2x = \cos^2 x - \sin^2 x = 2\cos^2 x - 1 = 1 - 2\sin^2 x$$
$$\tan 2x = \frac{2\tan x}{1 - \tan^2 x}$$
The three forms of $\cos 2x$ come from swapping $\cos^2$ and $\sin^2$ using the Pythagorean identity; choose whichever matches the rest of the problem.

Solving the last two forms of $\cos 2x$ for the squares gives the **power-reducing** formulas, essential in calculus:
$$\sin^2 x = \frac{1 - \cos 2x}{2}, \qquad \cos^2 x = \frac{1 + \cos 2x}{2}.$$`,
    ),
    read(
      "Half angles and combining waves",
      m`Replace $x$ by $\tfrac u2$ in the power-reducing formulas and take square roots: the **half-angle formulas**
$$\sin\frac u2 = \pm\sqrt{\frac{1 - \cos u}{2}}, \qquad \cos\frac u2 = \pm\sqrt{\frac{1 + \cos u}{2}},$$
where the sign depends on the quadrant of $\tfrac u2$. So $\cos 15^\circ = \sqrt{\tfrac{1 + \cos30^\circ}{2}} = \tfrac{\sqrt{2 + \sqrt3}}{2}$.

A beautiful consequence of the addition formula: any combination $a\sin x + b\cos x$ is a **single** sine wave,
$$a\sin x + b\cos x = k\sin(x + \varphi), \qquad k = \sqrt{a^2 + b^2},$$
with $\cos\varphi = \tfrac ak$ and $\sin\varphi = \tfrac bk$. Adding two waves of the same period never makes anything but another wave of that period: $\sin x + \cos x = \sqrt2\sin\left(x + \tfrac\pi4\right)$.`,
    ),
    graph(
      "Two waves make one",
      m`Teal: $y = a\sin x + b\cos x$. Grey: the single wave $\sqrt{a^2 + b^2}\,\sin(x + \varphi)$ with $\varphi = \tan^{-1}\tfrac ba$ (that works while $a > 0$). They coincide for every $a$ and $b$.`,
      {
        fns: [
          { expr: "sqrt(a^2 + b^2)*sin(x + atan(b/a))", color: "#b9b5ab" },
          { expr: "a*sin(x) + b*cos(x)", color: "#277c78" },
        ],
        params: [
          { name: "a", value: 1, min: 0.2, max: 3 },
          { name: "b", value: 1, min: -3, max: 3 },
        ],
        x: [-7, 7],
        y: [-5, 5],
      },
    ),
    example(
      "Double angle from one value",
      m`$\sin x = \tfrac35$ with $x$ in quadrant II. Find $\sin 2x$ and $\cos 2x$.`,
      m`First $\cos x = -\tfrac45$ (negative in quadrant II).`,
      m`$\sin 2x = 2\left(\tfrac35\right)\left(-\tfrac45\right) = -\tfrac{24}{25}$.`,
      m`$\cos 2x = 1 - 2\sin^2 x = 1 - \tfrac{18}{25} = \tfrac{7}{25}$.`,
    ),
    practice(
      num(
        m`$\cos 75^\circ$ to 4 decimal places (use the difference or sum formula).`,
        Math.cos((75 * Math.PI) / 180),
        m`$\cos(45^\circ + 30^\circ) = \tfrac{\sqrt6 - \sqrt2}{4} \approx 0.2588$.`,
        { tol: 0.0005 },
      ),
      expr(
        m`Simplify $2\sin x\cos x$.`,
        "sin(2x)",
        m`The double-angle formula.`,
        { domain: [0, 3] },
      ),
      num(
        m`$\cos x = \tfrac13$. What is $\cos 2x$? (decimal, 4 places)`,
        -7 / 9,
        m`$2\cos^2 x - 1 = \tfrac29 - 1 = -\tfrac79$.`,
        { tol: 0.0005 },
      ),
    ),
    quiz(
      choose(
        m`$\cos(A + B) = ?$`,
        [
          m`$\cos A\cos B + \sin A\sin B$`,
          m`$\cos A\cos B - \sin A\sin B$`,
          m`$\cos A + \cos B$`,
          m`$\sin A\cos B + \cos A\sin B$`,
        ],
        1,
        m`Cosine of a sum has a minus.`,
      ),
      expr(
        m`Simplify $\cos^2 x - \sin^2 x$.`,
        "cos(2x)",
        m`A double-angle formula.`,
        { domain: [0, 3] },
      ),
      num(
        m`$\sin 15^\circ$ to 4 decimal places.`,
        Math.sin((15 * Math.PI) / 180),
        m`$\sin(45^\circ - 30^\circ) = \tfrac{\sqrt6 - \sqrt2}{4} \approx 0.2588$.`,
        { tol: 0.0005 },
      ),
      num(
        m`Write $3\sin x + 4\cos x$ as $k\sin(x + \varphi)$. What is $k$?`,
        5,
        m`$\sqrt{9 + 16} = 5$.`,
      ),
    ),
  ),

  lesson(
    "trig-equations",
    "Inverse functions and trigonometric equations",
    "Use inverse sine, cosine and tangent, and find all solutions of a trigonometric equation.",
    read(
      "Inverse trig functions",
      m`To solve $\sin x = 0.4$ we need to undo sine, but sine isn't one-to-one (every value repeats forever). As with $x^2$, we **restrict** the domain to a piece where it is one-to-one and takes every value once:
- $\sin^{-1} x$ (also written $\arcsin x$) is the angle in $\left[-\tfrac\pi2, \tfrac\pi2\right]$ whose sine is $x$;
- $\cos^{-1} x$ is the angle in $[0, \pi]$ whose cosine is $x$;
- $\tan^{-1} x$ is the angle in $\left(-\tfrac\pi2, \tfrac\pi2\right)$ whose tangent is $x$.

So $\sin^{-1}\tfrac12 = \tfrac\pi6$, $\cos^{-1}\left(-\tfrac12\right) = \tfrac{2\pi}3$, and $\tan^{-1}1 = \tfrac\pi4$. The domain of $\sin^{-1}$ and $\cos^{-1}$ is $[-1, 1]$: $\sin^{-1} 2$ doesn't exist.

Careful: $\sin^{-1}x$ is the inverse function, not $\dfrac{1}{\sin x}$ (that's $\csc x$). And $\sin^{-1}(\sin x) = x$ only for $x$ in the restricted interval: $\sin^{-1}(\sin\pi) = \sin^{-1} 0 = 0$, not $\pi$.`,
    ),
    read(
      "All the solutions",
      m`A trigonometric equation usually has **infinitely many** solutions, because the functions repeat. The method:
1. **Isolate** the trig function, as you would $x$.
2. Find the solutions in **one period**. Your calculator's inverse gives one of them; the unit circle gives the rest. Sine and cosine usually take each value **twice** per period.
3. Add multiples of the period to get **all** of them.

**Solve** $2\sin x - 1 = 0$. Then $\sin x = \tfrac12$. In $[0, 2\pi)$, the sine is $\tfrac12$ at $x = \tfrac\pi6$ and at $x = \pi - \tfrac\pi6 = \tfrac{5\pi}6$ (quadrant II, where sine is also positive). All solutions:
$$x = \frac\pi6 + 2k\pi \quad\text{or}\quad x = \frac{5\pi}6 + 2k\pi, \qquad k \text{ any integer}.$$

The second solution always comes from symmetry: for sine, $\pi - x$; for cosine, $-x$ (or $2\pi - x$); tangent has just one per period $\pi$.`,
    ),
    read(
      "Harder equations",
      m`Bigger equations reduce to the basic ones with algebra you already know.

- **Factoring.** $2\sin^2 x - \sin x - 1 = 0$ is a quadratic in $\sin x$: $(2\sin x + 1)(\sin x - 1) = 0$, so $\sin x = -\tfrac12$ or $\sin x = 1$. Solve each.
- **Using an identity** to get a single function. $\cos 2x = \sin x$ becomes $1 - 2\sin^2 x = \sin x$, a quadratic in $\sin x$.
- **Multiple angles.** For $\sin 2x = \tfrac{\sqrt3}2$, first solve for $2x$: $2x = \tfrac\pi3 + 2k\pi$ or $\tfrac{2\pi}3 + 2k\pi$. Then halve: $x = \tfrac\pi6 + k\pi$ or $\tfrac\pi3 + k\pi$. There are now **four** solutions in $[0, 2\pi)$, because $\sin 2x$ cycles twice as fast.

Don't divide by a trig function to simplify (as with $x^2 = 3x$, you'd lose the solutions where it's zero): move everything to one side and factor instead.`,
    ),
    graph(
      "Solutions are intersections",
      m`The solutions of $\sin x = k$ are where the wave meets the horizontal line $y = k$. In each period there are two (or one at the top and bottom, or none if $|k| > 1$).`,
      {
        fns: [{ expr: "sin(x)" }, { expr: "k", color: "#b9b5ab" }],
        params: [{ name: "k", value: 0.5, min: -1.5, max: 1.5 }],
        x: [-1, 13],
        y: [-1.7, 1.7],
      },
    ),
    example(
      "Factor, then solve",
      m`Find all solutions of $2\cos^2 x + \cos x - 1 = 0$ in $[0, 2\pi)$.`,
      m`Factor: $(2\cos x - 1)(\cos x + 1) = 0$.`,
      m`$\cos x = \tfrac12$: $x = \tfrac\pi3$ or $\tfrac{5\pi}3$.`,
      m`$\cos x = -1$: $x = \pi$.`,
      m`So $x = \tfrac\pi3,\ \pi,\ \tfrac{5\pi}3$.`,
    ),
    practice(
      num(
        m`$\sin^{-1}\left(-\tfrac12\right)$ in radians (decimal)?`,
        -Math.PI / 6,
        m`$-\tfrac\pi6 \approx -0.524$.`,
        { tol: 0.002 },
      ),
      num(
        m`$\cos^{-1}(0)$ in radians (decimal)?`,
        Math.PI / 2,
        m`$\tfrac\pi2 \approx 1.571$.`,
        { tol: 0.002 },
      ),
      num(
        m`How many solutions does $\sin x = \tfrac12$ have in $[0, 2\pi)$?`,
        2,
        m`$\tfrac\pi6$ and $\tfrac{5\pi}6$.`,
      ),
      num(
        m`The largest solution of $\tan x = 1$ in $[0, 2\pi)$ (decimal)?`,
        (5 * Math.PI) / 4,
        m`$\tfrac\pi4$ and $\tfrac\pi4 + \pi = \tfrac{5\pi}4 \approx 3.927$.`,
        { tol: 0.002 },
      ),
    ),
    quiz(
      num(
        m`$\tan^{-1}\left(\sqrt3\right)$ in radians (decimal)?`,
        Math.PI / 3,
        m`$\tfrac\pi3 \approx 1.047$.`,
        { tol: 0.002 },
      ),
      num(
        m`$\sin^{-1}(\sin\tfrac{5\pi}{6})$ in radians (decimal)?`,
        Math.PI / 6,
        m`$\sin\tfrac{5\pi}6 = \tfrac12$, and $\sin^{-1}\tfrac12 = \tfrac\pi6 \approx 0.524$.`,
        { tol: 0.002 },
      ),
      num(
        m`How many solutions does $\cos 2x = 0$ have in $[0, 2\pi)$?`,
        4,
        m`$2x = \tfrac\pi2, \tfrac{3\pi}2, \tfrac{5\pi}2, \tfrac{7\pi}2$.`,
      ),
      choose(
        m`Solve $\sin x = 2$.`,
        [
          m`$x = \tfrac\pi2$`,
          m`$x = \sin^{-1}2$`,
          m`no solution`,
          m`$x = 2\pi$`,
        ],
        2,
        m`Sine never exceeds 1.`,
      ),
    ),
  ),

  chapterTest(
    "test-analytic-trig",
    "Chapter 7 test",
    m`Ten questions on chapter 7: identities, the addition and double-angle formulas, inverse trig functions and trig equations.

No hints and no AI help. Answer everything, check it all at once, and score 70% to pass. You can try again as often as you like.`,
    expr(
      m`Simplify $\dfrac{1 - \sin^2 x}{\cos x}$.`,
      "cos(x)",
      m`$\dfrac{\cos^2 x}{\cos x}$.`,
      { domain: [0.1, 1.4] },
    ),
    expr(
      m`Simplify $\cot x\sec x$.`,
      "1/sin(x)",
      m`$\dfrac{\cos x}{\sin x} \cdot \dfrac{1}{\cos x} = \csc x$.`,
      { domain: [0.2, 1.4] },
    ),
    choose(
      m`$\tan(-x) = ?$`,
      [m`$\tan x$`, m`$-\tan x$`, m`$\cot x$`, m`$\tfrac1{\tan x}$`],
      1,
      m`Tangent is odd.`,
    ),
    num(
      m`$\sin 105^\circ$ to 4 decimal places.`,
      Math.sin((105 * Math.PI) / 180),
      m`$\sin(60^\circ + 45^\circ) = \tfrac{\sqrt6 + \sqrt2}{4} \approx 0.9659$.`,
      { tol: 0.0005 },
    ),
    num(
      m`$\sin x = \tfrac45$, $x$ in quadrant I. $\sin 2x = ?$ (decimal)`,
      0.96,
      m`$2 \cdot \tfrac45 \cdot \tfrac35 = \tfrac{24}{25}$.`,
    ),
    expr(
      m`Write $\sin^2 x$ without any squares, using $\cos 2x$.`,
      "(1 - cos(2x))/2",
      m`The power-reducing formula.`,
      { domain: [0, 3] },
    ),
    num(
      m`$\cos^{-1}\left(-\tfrac{\sqrt2}{2}\right)$ in radians (decimal)?`,
      (3 * Math.PI) / 4,
      m`$\tfrac{3\pi}4 \approx 2.356$.`,
      { tol: 0.002 },
    ),
    num(
      m`The smallest positive solution of $2\cos x + 1 = 0$ (decimal)?`,
      (2 * Math.PI) / 3,
      m`$\cos x = -\tfrac12$: $x = \tfrac{2\pi}3 \approx 2.094$.`,
      { tol: 0.002 },
    ),
    num(
      m`How many solutions does $2\sin^2 x - \sin x - 1 = 0$ have in $[0, 2\pi)$?`,
      3,
      m`$\sin x = 1$ gives $\tfrac\pi2$; $\sin x = -\tfrac12$ gives $\tfrac{7\pi}6$ and $\tfrac{11\pi}6$.`,
    ),
    num(
      m`How many solutions does $\sin 3x = 0$ have in $[0, \pi)$?`,
      3,
      m`$3x = 0, \pi, 2\pi$ in $[0, 3\pi)$, so $x = 0, \tfrac\pi3, \tfrac{2\pi}3$.`,
    ),
  ),
);
