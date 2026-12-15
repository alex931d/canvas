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
} from "../../types";

const m = String.raw;

/** Chapter 1: limits and continuity. */
export const CH1 = chapter(
  "limits",
  "Limits and continuity",
  "What a limit is, how to work one out, what happens as x runs off to infinity, and what it means for a function to have no breaks.",

  lesson(
    "limits-intuitive",
    "Limits: the idea",
    "Read a limit from a graph or a table, tell one-sided limits apart, and recognise when a limit doesn't exist.",
    read(
      "Why calculus needs limits",
      m`Calculus was invented to answer two questions that ordinary algebra can't: **how fast is something changing at one instant**, and **how much has built up** under a curve. Both lead to the same difficulty. To find a speed at one moment you would divide a distance by a time, but at a single instant the time is zero, and $\frac{0}{0}$ means nothing.

The way out is to stop asking what happens *at* the troublesome point and ask what happens *near* it. Take the average speed over shorter and shorter times and watch where those numbers are heading. That number they close in on is a **limit**.

Here is the idea in its simplest form. Let
$$f(x) = \frac{x^2 - 1}{x - 1}.$$
At $x = 1$ the formula gives $\frac{0}{0}$, so $f(1)$ isn't defined. But try values near 1:

- $f(0.9) = 1.9$, $f(0.99) = 1.99$, $f(0.999) = 1.999$
- $f(1.1) = 2.1$, $f(1.01) = 2.01$, $f(1.001) = 2.001$

The outputs close in on 2 from both sides. We write
$$\lim_{x \to 1} \frac{x^2 - 1}{x - 1} = 2,$$
read "the limit of $f(x)$ as $x$ approaches 1 is 2". The graph is the line $y = x + 1$ with a single point missing at $(1, 2)$: the limit is where that hole is.`,
    ),
    read(
      "What a limit says, and what it doesn't",
      m`$\lim_{x \to a} f(x) = L$ means: **you can make $f(x)$ as close to $L$ as you like by taking $x$ close enough to $a$, but not equal to $a$.**

Three things follow that are easy to forget.

1. **The value at $a$ doesn't matter.** $f(a)$ might be undefined, or something else entirely. Only the nearby values count. A function with $f(3) = 100$ but values near 7 on both sides of 3 has limit 7 at 3.
2. **Both sides must agree.** $x$ can approach $a$ from the left (values less than $a$) or from the right. The limit exists only if both approaches lead to the same number.
3. **"Close enough" is about the inputs, not the outputs.** The limit is a promise: name any tolerance around $L$, and there's a neighbourhood of $a$ where every $f(x)$ (except possibly at $a$) is within that tolerance.

Tables and graphs are good for *guessing* limits, and the next lesson gives algebra for *proving* them. Tables can mislead: $\sin\!\left(\frac{\pi}{x}\right)$ is 0 at $x = 1, \frac12, \frac13, \dots$, which might suggest a limit of 0 at $x = 0$, but between those points the function swings all the way between $-1$ and $1$, infinitely often. It has no limit at 0.`,
    ),
    read(
      "One-sided and infinite limits",
      m`Sometimes only one side makes sense, or the two sides disagree. We write
$$\lim_{x \to a^-} f(x) \quad\text{(from the left)}, \qquad \lim_{x \to a^+} f(x) \quad\text{(from the right)}.$$

For the step function $f(x) = \frac{|x|}{x}$ (which is $-1$ for negative $x$ and $1$ for positive $x$):
$$\lim_{x \to 0^-} \frac{|x|}{x} = -1, \qquad \lim_{x \to 0^+} \frac{|x|}{x} = 1,$$
so the two-sided limit at 0 **does not exist**. In general
$$\lim_{x \to a} f(x) = L \iff \lim_{x \to a^-} f(x) = L \text{ and } \lim_{x \to a^+} f(x) = L.$$

A function can also grow without bound. As $x \to 0^+$, $\frac{1}{x}$ takes values 10, 100, 1000, …, and we write $\lim_{x \to 0^+} \frac1x = +\infty$. From the left it goes to $-\infty$. Writing "$= \infty$" is a description of *how* the limit fails to exist, not a number. When a one-sided limit at $a$ is $\pm\infty$, the line $x = a$ is a **vertical asymptote**.

For a rational function, look for zeros of the denominator that don't cancel: $\dfrac{x + 2}{x - 3}$ has a vertical asymptote at $x = 3$, and near it the sign of the top ($+5$) and of the bottom tell you which way the graph heads: up on the right of 3, down on the left.`,
    ),
    graph(
      "Close in on the hole",
      m`$y = \dfrac{x^2 - h^2}{x - h}$ is the line $y = x + h$ with a hole at $x = h$. Move $h$: the limit at the hole is always $2h$, even though the function has no value there.`,
      {
        fns: [{ expr: "(x^2 - h^2)/(x - h)" }],
        params: [{ name: "h", value: 1, min: -3, max: 3 }],
        x: [-5, 5],
        y: [-6, 8],
      },
    ),
    example(
      "Reading limits off a piecewise function",
      m`Let $f(x) = x^2$ for $x < 2$ and $f(x) = 8 - x$ for $x \ge 2$. Find $\lim_{x \to 2^-} f(x)$, $\lim_{x \to 2^+} f(x)$ and $\lim_{x \to 2} f(x)$.`,
      m`From the left, $f(x) = x^2$, which approaches $4$.`,
      m`From the right, $f(x) = 8 - x$, which approaches $6$.`,
      m`The sides disagree, so $\lim_{x \to 2} f(x)$ does not exist, even though $f(2) = 6$ is defined.`,
    ),
    practice(
      num(
        m`Guess $\lim_{x \to 3} \dfrac{x^2 - 9}{x - 3}$ from values of $x$ near 3.`,
        6,
        m`For $x \ne 3$ the expression is $x + 3$, which is near 6.`,
      ),
      choose(
        m`If $f(4) = 10$ but $f(x)$ is near 2 for all $x$ near 4, then $\lim_{x \to 4} f(x)$ is…`,
        [m`2`, m`10`, m`it doesn't exist`],
        0,
        m`The value at 4 doesn't matter, only the values near it.`,
      ),
      choose(
        m`$\lim_{x \to 5^-} \dfrac{1}{x - 5}$ is…`,
        [m`$+\infty$`, m`$-\infty$`, m`0`],
        1,
        m`For $x$ just below 5 the bottom is a tiny negative number.`,
      ),
    ),
    quiz(
      num(
        m`$\lim_{x \to -2} \dfrac{x^2 - 4}{x + 2} = ?$`,
        -4,
        m`It's $x - 2$ away from $-2$, near $-4$.`,
      ),
      choose(
        m`$\lim_{x \to 0} \dfrac{|x|}{x}$…`,
        [m`is 1`, m`is $-1$`, m`is 0`, m`does not exist`],
        3,
        m`The left limit is $-1$ and the right limit is $1$.`,
      ),
      num(
        m`$f(x) = 2x + 1$ for $x < 1$, $f(x) = x + 2$ for $x \ge 1$. What is $\lim_{x \to 1} f(x)$?`,
        3,
        m`Both sides approach 3.`,
      ),
      choose(
        m`Where does $y = \dfrac{x + 1}{x^2 - 4}$ have vertical asymptotes?`,
        [m`$x = \pm 2$`, m`$x = -1$`, m`$x = 2$ only`, m`nowhere`],
        0,
        m`The bottom is zero at $\pm2$ and the top isn't.`,
      ),
      choose(
        m`Which is true about $\lim_{x \to a} f(x)$?`,
        [
          m`It always equals $f(a)$.`,
          m`It depends only on values of $f$ near $a$, not at $a$.`,
          m`It exists whenever $f(a)$ exists.`,
        ],
        1,
        m`That's the definition.`,
      ),
    ),
  ),

  lesson(
    "computing-limits",
    "Computing limits",
    "Use the limit laws, and when they give 0 over 0, factor, cancel or rationalise to find the limit.",
    read(
      "The limit laws",
      m`Guessing from tables is slow and can mislead. Fortunately limits behave well with arithmetic. If $\lim_{x \to a} f(x) = L$ and $\lim_{x \to a} g(x) = M$, then

- $\lim (f + g) = L + M$ and $\lim (f - g) = L - M$,
- $\lim (c\,f) = cL$ for any constant $c$,
- $\lim (f g) = LM$,
- $\lim \dfrac{f}{g} = \dfrac{L}{M}$, **provided $M \ne 0$**,
- $\lim \sqrt[n]{f} = \sqrt[n]{L}$ (with $L \ge 0$ when $n$ is even).

Together with the two obvious limits $\lim_{x \to a} c = c$ and $\lim_{x \to a} x = a$, these give the most useful fact in this chapter:

**For a polynomial $p$, $\lim_{x \to a} p(x) = p(a)$.** For a rational function $\frac{p}{q}$, the same is true wherever $q(a) \ne 0$. You just substitute.

So $\lim_{x \to 2} (x^3 - 4x + 1) = 8 - 8 + 1 = 1$, and $\lim_{x \to -1} \dfrac{x^2 + 3}{x - 1} = \dfrac{4}{-2} = -2$.`,
    ),
    read(
      "When substitution gives 0 over 0",
      m`The interesting limits are the ones where substituting breaks down. If the top and bottom both go to 0, the form $\frac00$ tells you **nothing yet**: the limit could be any number, or not exist. It's a signal to do some algebra first.

**Factor and cancel.** If a polynomial is 0 at $x = a$, then $(x - a)$ is a factor of it:
$$\lim_{x \to 2} \frac{x^2 - 5x + 6}{x - 2} = \lim_{x \to 2} \frac{(x - 2)(x - 3)}{x - 2} = \lim_{x \to 2} (x - 3) = -1.$$
Cancelling is allowed because a limit never looks at $x = 2$ itself, only at $x \ne 2$, where $\frac{x - 2}{x - 2} = 1$.

**Rationalise.** With square roots, multiply by the conjugate:
$$\frac{\sqrt{x} - 3}{x - 9} \cdot \frac{\sqrt{x} + 3}{\sqrt{x} + 3} = \frac{x - 9}{(x - 9)(\sqrt{x} + 3)} = \frac{1}{\sqrt{x} + 3} \to \frac16 \text{ as } x \to 9.$$

**Simplify a compound fraction.** Put everything over one denominator first:
$$\frac{\frac1x - \frac12}{x - 2} = \frac{\frac{2 - x}{2x}}{x - 2} = -\frac{1}{2x} \to -\frac14 \text{ as } x \to 2.$$

If instead the bottom goes to 0 and the top **doesn't**, the limit can't be a number: the function blows up, and the one-sided limits are $\pm\infty$.`,
    ),
    read(
      "The squeeze theorem",
      m`Some limits resist algebra. A classic is $\lim_{x \to 0} x^2 \sin\!\left(\frac1x\right)$: the sine wobbles faster and faster, and nothing cancels. The **squeeze theorem** handles it.

If $g(x) \le f(x) \le h(x)$ near $a$, and $\lim g = \lim h = L$, then $\lim f = L$ too. The function is trapped between two others that meet.

Since $-1 \le \sin\!\left(\frac1x\right) \le 1$, multiplying by $x^2 \ge 0$ gives
$$-x^2 \le x^2 \sin\!\left(\tfrac1x\right) \le x^2,$$
and both outer functions go to 0. So the limit is 0.

The same idea gives the most important trigonometric limit, which the derivative of sine depends on:
$$\lim_{x \to 0} \frac{\sin x}{x} = 1 \qquad (x \text{ in radians}).$$
Geometry on the unit circle shows $\cos x \le \frac{\sin x}{x} \le 1$ for small $x$, and $\cos x \to 1$. From it, for example, $\lim_{x \to 0} \frac{\sin 3x}{x} = \lim 3\cdot\frac{\sin 3x}{3x} = 3$.`,
    ),
    graph(
      "The squeeze",
      m`$y = x^2\sin(1/x)$ wobbles, but always between $-x^2$ and $x^2$, which pinch together at 0.`,
      {
        fns: [{ expr: "x^2*sin(1/x)" }, { expr: "x^2" }, { expr: "-x^2" }],
        x: [-0.6, 0.6],
        y: [-0.3, 0.3],
      },
    ),
    example(
      "Factor, cancel, substitute",
      m`Find $\lim_{x \to -3} \dfrac{x^2 + x - 6}{x^2 + 3x}$.`,
      m`Substituting gives $\frac{9 - 3 - 6}{9 - 9} = \frac00$: do algebra first.`,
      m`Factor: $\dfrac{(x + 3)(x - 2)}{x(x + 3)} = \dfrac{x - 2}{x}$ for $x \ne -3$.`,
      m`Now substitute: $\dfrac{-3 - 2}{-3} = \dfrac53$.`,
    ),
    practice(
      num(
        m`$\lim_{x \to 4} \dfrac{x^2 - 16}{x - 4} = ?$`,
        8,
        m`$(x - 4)(x + 4)$ over $x - 4$ leaves $x + 4 \to 8$.`,
      ),
      num(
        m`$\lim_{x \to 0} \dfrac{\sqrt{x + 4} - 2}{x} = ?$`,
        0.25,
        m`Multiply by $\sqrt{x + 4} + 2$: you get $\frac{1}{\sqrt{x + 4} + 2} \to \frac14$.`,
      ),
      num(
        m`$\lim_{x \to 0} \dfrac{\sin 5x}{x} = ?$`,
        5,
        m`$5 \cdot \frac{\sin 5x}{5x} \to 5$.`,
      ),
    ),
    quiz(
      num(
        m`$\lim_{x \to 1} (3x^2 - 2x + 7) = ?$`,
        8,
        m`Substitute: $3 - 2 + 7$.`,
      ),
      num(
        m`$\lim_{x \to 5} \dfrac{x^2 - 3x - 10}{x - 5} = ?$`,
        7,
        m`$(x - 5)(x + 2)$: the limit is $5 + 2$.`,
      ),
      num(
        m`$\lim_{x \to 9} \dfrac{x - 9}{\sqrt{x} - 3} = ?$`,
        6,
        m`$x - 9 = (\sqrt x - 3)(\sqrt x + 3)$, leaving $\sqrt x + 3 \to 6$.`,
      ),
      num(
        m`$\lim_{h \to 0} \dfrac{(2 + h)^2 - 4}{h} = ?$`,
        4,
        m`The top is $4h + h^2$; divide by $h$: $4 + h \to 4$.`,
      ),
      num(
        m`$\lim_{x \to 0} \dfrac{\sin 2x}{\sin 3x} = ?$ (decimal is fine)`,
        2 / 3,
        m`$\frac{\sin 2x}{2x} \cdot \frac{3x}{\sin 3x} \cdot \frac23 \to \frac23$.`,
      ),
      choose(
        m`A limit gives $\frac{0}{0}$ when you substitute. That means…`,
        [
          m`the limit is 0`,
          m`the limit doesn't exist`,
          m`you need to do more work: it could be anything`,
        ],
        2,
        m`$\frac00$ is an indeterminate form.`,
      ),
    ),
  ),

  lesson(
    "limits-at-infinity",
    "Limits at infinity and end behaviour",
    "Find what a function settles to as x grows without bound, and read off horizontal asymptotes.",
    read(
      "Where a graph ends up",
      m`So far $x$ has been approaching a number. Now let $x$ grow without bound: $\lim_{x \to +\infty} f(x)$ asks what $f(x)$ settles to as $x$ gets larger and larger. If it settles to $L$, the line $y = L$ is a **horizontal asymptote**, and the graph hugs it far to the right. The same goes for $x \to -\infty$ on the left.

The building block is
$$\lim_{x \to \pm\infty} \frac{1}{x^n} = 0 \qquad (n > 0).$$
Divide 1 by a huge number and you get almost nothing.

Polynomials have no horizontal asymptotes. For large $|x|$ the **leading term wins**: $2x^3 - 100x^2 + 5$ behaves like $2x^3$, so it goes to $+\infty$ as $x \to +\infty$ and $-\infty$ as $x \to -\infty$. The other terms matter near the origin but are swamped far out. This is the "end behaviour" you met in pre-calculus, now in the language of limits.`,
    ),
    read(
      "Rational functions: divide by the top power",
      m`For a ratio of polynomials, divide top and bottom by the highest power of $x$ **in the denominator**, then use $\frac{1}{x^n} \to 0$:
$$\lim_{x \to \infty} \frac{3x^2 - x + 4}{2x^2 + 5} = \lim_{x \to \infty} \frac{3 - \frac1x + \frac{4}{x^2}}{2 + \frac{5}{x^2}} = \frac{3}{2}.$$

Doing this in general gives three cases, by comparing degrees:

- **Top degree smaller:** the limit is 0. $\frac{x + 1}{x^2 - 3} \to 0$.
- **Same degree:** the limit is the ratio of the leading coefficients. $\frac{3x^2 - x + 4}{2x^2 + 5} \to \frac32$.
- **Top degree bigger:** no horizontal asymptote; the function goes to $\pm\infty$, like the ratio of the leading terms. $\frac{x^3}{x + 1}$ behaves like $x^2 \to \infty$.

The same "leading terms" thinking works with roots. For $x \to +\infty$, $\sqrt{4x^2 + x} \approx \sqrt{4x^2} = 2x$, so $\dfrac{\sqrt{4x^2 + x}}{3x - 1} \to \dfrac23$. Careful with $x \to -\infty$: there $\sqrt{x^2} = |x| = -x$, which flips a sign.`,
    ),
    read(
      "Infinity minus infinity",
      m`Like $\frac00$, the form $\infty - \infty$ is **indeterminate**. $\sqrt{x^2 + 6x} - x$ is a difference of two things that both grow without bound; the answer depends on how fast each grows. Rationalise:
$$\left(\sqrt{x^2 + 6x} - x\right)\frac{\sqrt{x^2 + 6x} + x}{\sqrt{x^2 + 6x} + x} = \frac{6x}{\sqrt{x^2 + 6x} + x}.$$
Now divide top and bottom by $x$: $\dfrac{6}{\sqrt{1 + \frac6x} + 1} \to \dfrac{6}{2} = 3$.

Other limits at infinity worth knowing:

- $e^x \to \infty$ and $e^{-x} \to 0$ as $x \to \infty$; so $e^{-x}$ has the horizontal asymptote $y = 0$ on the right.
- $\ln x \to \infty$ as $x \to \infty$, but slowly.
- $\sin x$ has **no** limit as $x \to \infty$: it keeps oscillating. But $\frac{\sin x}{x} \to 0$ by the squeeze theorem, since it's between $-\frac1x$ and $\frac1x$.`,
    ),
    graph(
      "Leading coefficients decide",
      m`$y = \dfrac{a x^2 + 1}{b x^2 - 3}$ settles to $y = \frac{a}{b}$ far out. Move $a$ and $b$ and watch the asymptote follow.`,
      {
        fns: [
          { expr: "(a*x^2 + 1)/(b*x^2 - 3)" },
          { expr: "a/b", color: "#d4d0c6" },
        ],
        params: [
          { name: "a", value: 3, min: -4, max: 4 },
          { name: "b", value: 2, min: 0.5, max: 4 },
        ],
        x: [-12, 12],
        y: [-6, 6],
      },
    ),
    example(
      "Horizontal asymptotes on both sides",
      m`Find the horizontal asymptotes of $f(x) = \dfrac{2x}{\sqrt{x^2 + 1}}$.`,
      m`For large $|x|$, $\sqrt{x^2 + 1} \approx \sqrt{x^2} = |x|$.`,
      m`As $x \to +\infty$, $|x| = x$, so $f(x) \to \frac{2x}{x} = 2$.`,
      m`As $x \to -\infty$, $|x| = -x$, so $f(x) \to \frac{2x}{-x} = -2$.`,
      m`Two horizontal asymptotes: $y = 2$ on the right, $y = -2$ on the left.`,
    ),
    practice(
      num(
        m`$\lim_{x \to \infty} \dfrac{5x^3 - x}{2x^3 + 7} = ?$`,
        2.5,
        m`Same degree: $\frac52$.`,
      ),
      num(
        m`$\lim_{x \to \infty} \dfrac{4x + 1}{x^2 - 3} = ?$`,
        0,
        m`The bottom has the bigger degree.`,
      ),
      choose(
        m`As $x \to -\infty$, $x^3 - 50x^2$ goes to…`,
        [m`$+\infty$`, m`$-\infty$`, m`0`],
        1,
        m`The leading term $x^3$ wins, and it's negative for large negative $x$.`,
      ),
    ),
    quiz(
      num(
        m`$\lim_{x \to \infty} \dfrac{6x^2 + x}{3x^2 - 4} = ?$`,
        2,
        m`$\frac63$.`,
      ),
      num(
        m`$\lim_{x \to \infty} \dfrac{x^2 + 1}{x^5} = ?$`,
        0,
        m`Bottom degree is bigger.`,
      ),
      num(
        m`$\lim_{x \to \infty} \left(\sqrt{x^2 + 4x} - x\right) = ?$`,
        2,
        m`Rationalise: $\frac{4x}{\sqrt{x^2 + 4x} + x} \to \frac42$.`,
      ),
      num(
        m`$\lim_{x \to -\infty} \dfrac{3x}{\sqrt{x^2 + 2}} = ?$`,
        -3,
        m`$\sqrt{x^2} = -x$ for negative $x$: $\frac{3x}{-x} = -3$.`,
      ),
      num(
        m`$\lim_{x \to \infty} e^{-2x} = ?$`,
        0,
        m`$e^{-2x} = \frac{1}{e^{2x}}$ and the bottom grows without bound.`,
      ),
      choose(
        m`$y = \dfrac{x^2 + 1}{x - 1}$ has…`,
        [
          m`the horizontal asymptote $y = 1$`,
          m`the horizontal asymptote $y = 0$`,
          m`no horizontal asymptote`,
        ],
        2,
        m`The top's degree is bigger, so it grows without bound.`,
      ),
    ),
  ),

  lesson(
    "continuity",
    "Continuity",
    "Say what it means for a function to be continuous, find and classify discontinuities, and use the intermediate value theorem.",
    read(
      "No breaks",
      m`Informally, a function is **continuous** if you can draw its graph without lifting your pen. Limits make that precise. $f$ is **continuous at $a$** when three things hold:

1. $f(a)$ is defined,
2. $\lim_{x \to a} f(x)$ exists, and
3. they are equal: $\lim_{x \to a} f(x) = f(a)$.

Condition 3 is the heart of it: near $a$, the function heads exactly where it is. Continuity is what makes "just substitute" work for a limit, and the last lesson showed that polynomials, and rational functions where their bottom isn't 0, are continuous.

When one of the three fails, $f$ has a **discontinuity** at $a$, and the way it fails tells you what kind:

- **Removable** (a hole): the limit exists but $f(a)$ is missing or different. $\frac{x^2 - 1}{x - 1}$ at $x = 1$. You could fix it by redefining one value.
- **Jump**: the one-sided limits exist but differ. $\frac{|x|}{x}$ at 0.
- **Infinite**: a one-sided limit is $\pm\infty$. $\frac1x$ at 0.`,
    ),
    read(
      "Continuous functions, combined",
      m`You rarely need to check the definition by hand, because continuity survives the usual ways of building functions. If $f$ and $g$ are continuous at $a$, so are $f + g$, $f - g$, $fg$, and $\frac{f}{g}$ when $g(a) \ne 0$. Compositions too: if $g$ is continuous at $a$ and $f$ is continuous at $g(a)$, then $f(g(x))$ is continuous at $a$.

Starting from a short list, that covers almost everything you'll meet. **These are continuous wherever they're defined:** polynomials, rational functions, roots, $\sin$, $\cos$, $\tan$ (away from where $\cos = 0$), $e^x$, $\ln x$ (for $x > 0$), and the inverse trig functions.

So $\sqrt{x^2 + 1}\,\cos(3x)$ is continuous everywhere, and $\dfrac{\ln x}{x - 2}$ is continuous on $(0, 2)$ and $(2, \infty)$.

The functions that need care are the **piecewise** ones, at the points where the formula changes. There, compare the left and right limits with the value. For example, to make
$$f(x) = \begin{cases} kx + 1 & x < 2 \\ x^2 - k & x \ge 2 \end{cases}$$
continuous, the two pieces must meet at $x = 2$: $2k + 1 = 4 - k$, so $k = 1$.`,
    ),
    read(
      "The intermediate value theorem",
      m`Continuity has a powerful consequence. **Intermediate value theorem:** if $f$ is continuous on $[a, b]$ and $N$ is any number between $f(a)$ and $f(b)$, then $f(c) = N$ for some $c$ in $(a, b)$.

A continuous graph that starts below a level and ends above it has to cross it somewhere: it can't jump over.

Its most common use is showing that an equation has a solution. Take $x^3 + x - 1 = 0$. With $f(x) = x^3 + x - 1$, $f(0) = -1 < 0$ and $f(1) = 1 > 0$, and polynomials are continuous, so there's a root between 0 and 1. Checking the middle, $f(0.5) = -0.375 < 0$, so the root is in $(0.5, 1)$; halving again and again (the **bisection method**) pins it down to any accuracy you want.

The theorem says a solution **exists**; it doesn't say how many or where exactly. And it really needs continuity: $\frac1x$ is $-1$ at $x = -1$ and $1$ at $x = 1$, but it's never 0, because it breaks at 0.`,
    ),
    graph(
      "Make the pieces meet",
      m`The red piece is $y = kx + 1$ (for $x < 2$) and the blue piece $y = x^2 - k$ (for $x \ge 2$). Only one value of $k$ joins them at $x = 2$. Find it.`,
      {
        fns: [
          { expr: "k*x + 1 + 0*sqrt(2 - x)", color: "#c9502f" },
          { expr: "x^2 - k + 0*sqrt(x - 2)", color: "#3f6fc4" },
        ],
        params: [{ name: "k", value: 2.5, min: -2, max: 4 }],
        x: [-2, 5],
        y: [-4, 12],
      },
      m`What value of $k$ makes the function continuous?`,
    ),
    example(
      "Classify the discontinuities",
      m`Where is $f(x) = \dfrac{x^2 - 4}{x^2 - x - 2}$ discontinuous, and what kind is each?`,
      m`Factor: $\dfrac{(x - 2)(x + 2)}{(x - 2)(x + 1)}$. The bottom is 0 at $x = 2$ and $x = -1$.`,
      m`At $x = 2$ the factor cancels: the limit is $\frac{2 + 2}{2 + 1} = \frac43$, but $f(2)$ is undefined. A **removable** discontinuity.`,
      m`At $x = -1$ the top is $-3$ and the bottom is 0: an **infinite** discontinuity (a vertical asymptote).`,
    ),
    practice(
      choose(
        m`$f(x) = \dfrac{x^2 - 9}{x - 3}$ has what kind of discontinuity at $x = 3$?`,
        [m`removable`, m`jump`, m`infinite`],
        0,
        m`The limit is 6 but $f(3)$ is undefined.`,
      ),
      num(
        m`For what $c$ is $f(x) = cx^2$ ($x \le 1$), $3x + 1$ ($x > 1$) continuous?`,
        4,
        m`At $x = 1$: $c = 4$.`,
      ),
      choose(
        m`$f(x) = x^3 - 4x + 1$. Which interval must contain a root, by the intermediate value theorem?`,
        [m`$(0, 1)$`, m`$(2, 3)$`, m`$(3, 4)$`],
        0,
        m`$f(0) = 1 > 0$ and $f(1) = -2 < 0$.`,
      ),
    ),
    quiz(
      choose(
        m`Which condition is **not** part of "f is continuous at a"?`,
        [
          m`$f(a)$ is defined`,
          m`$\lim_{x \to a} f(x)$ exists`,
          m`$f'(a)$ exists`,
          m`the limit equals $f(a)$`,
        ],
        2,
        m`Derivatives come in the next chapter; continuity needs only the three conditions.`,
      ),
      choose(
        m`$\dfrac{|x - 1|}{x - 1}$ at $x = 1$ has…`,
        [
          m`a removable discontinuity`,
          m`a jump discontinuity`,
          m`an infinite discontinuity`,
        ],
        1,
        m`The one-sided limits are $-1$ and $1$.`,
      ),
      num(
        m`What value should $f(2)$ have to make $f(x) = \dfrac{x^2 - 4}{x - 2}$ continuous at 2?`,
        4,
        m`The limit is $2 + 2$.`,
      ),
      num(
        m`For what $k$ is $f(x) = x + k$ ($x < 3$), $kx - 1$ ($x \ge 3$) continuous?`,
        2,
        m`$3 + k = 3k - 1$, so $k = 2$.`,
      ),
      choose(
        m`$f(x) = \cos x - x$. Since $f(0) = 1$ and $f(\tfrac{\pi}{2}) = -\tfrac{\pi}{2}$, the intermediate value theorem says…`,
        [
          m`$\cos x = x$ for some $x$ in $(0, \tfrac{\pi}{2})$`,
          m`$\cos x = x$ for exactly one $x$`,
          m`nothing, because $f$ isn't a polynomial`,
        ],
        0,
        m`$f$ is continuous and changes sign, so it has a zero in between. The theorem doesn't say how many.`,
      ),
      choose(
        m`On which set is $\dfrac{\sqrt{x}}{x - 4}$ continuous?`,
        [m`all real numbers`, m`$x \ge 0$, $x \ne 4$`, m`$x > 4$ only`],
        1,
        m`The root needs $x \ge 0$; the bottom can't be 0.`,
      ),
    ),
  ),

  chapterTest(
    "limits-test",
    "Chapter 1 test",
    m`This test covers the whole chapter: reading limits, one-sided and infinite limits, the limit laws, cancelling and rationalising, the squeeze theorem and $\frac{\sin x}{x}$, limits at infinity and horizontal asymptotes, continuity and its kinds of failure, and the intermediate value theorem.

There are no hints. You need 70% to pass, and you can take it again. Take your time and keep scrap paper handy.`,
    num(m`$\lim_{x \to 3} (x^3 - 2x) = ?$`, 21, m`Substitute: $27 - 6$.`),
    num(
      m`$\lim_{x \to -1} \dfrac{x^2 - 1}{x + 1} = ?$`,
      -2,
      m`$x - 1 \to -2$.`,
    ),
    num(
      m`$\lim_{x \to 16} \dfrac{\sqrt{x} - 4}{x - 16} = ?$`,
      0.125,
      m`$\frac{1}{\sqrt x + 4} \to \frac18$.`,
    ),
    num(
      m`$\lim_{x \to 0} \dfrac{\sin 4x}{2x} = ?$`,
      2,
      m`$2\cdot\frac{\sin 4x}{4x} \to 2$.`,
    ),
    choose(
      m`$\lim_{x \to 2^+} \dfrac{x}{2 - x}$ is…`,
      [m`$+\infty$`, m`$-\infty$`, m`0`, m`1`],
      1,
      m`Top near 2, bottom a small negative number.`,
    ),
    num(
      m`$\lim_{x \to \infty} \dfrac{7x^2 - 3}{2 - x^2} = ?$`,
      -7,
      m`Leading coefficients: $\frac{7}{-1}$.`,
    ),
    num(
      m`$\lim_{x \to \infty} \left(\sqrt{x^2 + 10x} - x\right) = ?$`,
      5,
      m`Rationalise: $\frac{10x}{\sqrt{x^2 + 10x} + x} \to 5$.`,
    ),
    choose(
      m`$\lim_{x \to 0} x \sin\!\left(\tfrac1x\right)$…`,
      [
        m`is 0, by squeezing between $\pm|x|$`,
        m`is 1`,
        m`doesn't exist, because $\sin\frac1x$ oscillates`,
      ],
      0,
      m`$-|x| \le x\sin\frac1x \le |x|$, and both sides go to 0.`,
    ),
    choose(
      m`$f(x) = \dfrac{x - 5}{x^2 - 25}$ at $x = -5$ has…`,
      [
        m`a removable discontinuity`,
        m`a jump discontinuity`,
        m`an infinite discontinuity`,
      ],
      2,
      m`It's $\frac{1}{x + 5}$ away from 5, which blows up at $-5$.`,
    ),
    num(
      m`For what $a$ is $f(x) = ax + 2$ ($x < 1$), $x^2 + 4$ ($x \ge 1$) continuous?`,
      3,
      m`$a + 2 = 5$.`,
    ),
    expr(
      m`Simplify $\dfrac{x^2 + 2x - 8}{x - 2}$ for $x \ne 2$ (so you can find its limit at 2).`,
      "x + 4",
      m`$(x - 2)(x + 4)$ over $x - 2$.`,
    ),
    choose(
      m`Which equation must have a solution in $(1, 2)$?`,
      [m`$x^3 = 5$`, m`$x^3 = 10$`, m`$x^2 = 5$`],
      0,
      m`$x^3$ runs continuously from 1 to 8 on $[1, 2]$, so it passes 5.`,
    ),
  ),
);
