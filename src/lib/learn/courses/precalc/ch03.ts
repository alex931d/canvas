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

/** Chapter 3: polynomials and rational functions. */
export const CH3 = chapter(
  "polynomials",
  "Polynomial and rational functions",
  "Parabolas and their vertices, the shapes of polynomial graphs, dividing polynomials to find their zeros, and the asymptotes of rational functions.",

  lesson(
    "quadratic-functions",
    "Quadratic functions",
    "Put a quadratic in standard form, read off its vertex, and find maximum and minimum values.",
    read(
      "The shape of a quadratic",
      m`A **quadratic function** is $f(x) = ax^2 + bx + c$ with $a \ne 0$. Its graph is always a **parabola**: the graph of $y = x^2$, shifted, stretched and perhaps flipped, as in the last chapter.

- If $a > 0$ it opens **upward** and has a lowest point.
- If $a < 0$ it opens **downward** and has a highest point.
- That turning point is the **vertex**, and the parabola is symmetric about the vertical line through it, the **axis of symmetry**.
- The bigger $|a|$ is, the narrower the parabola.

Because the graph is just a transformed $x^2$, everything comes down to writing $f$ in a form that shows the transformation.`,
    ),
    read(
      "Standard form and the vertex",
      m`The **standard form** (or vertex form) of a quadratic is
$$f(x) = a(x - h)^2 + k.$$
It says: take $x^2$, stretch by $a$, shift $h$ right and $k$ up. So the vertex is $(h, k)$ at a glance.

To get there from $ax^2 + bx + c$, **complete the square**:
$$2x^2 - 12x + 23 = 2(x^2 - 6x) + 23 = 2(x^2 - 6x + 9) + 23 - 18 = 2(x - 3)^2 + 5.$$
(Adding 9 inside the bracket really adds $2 \cdot 9 = 18$, so subtract 18 outside.) The vertex is $(3, 5)$.

Doing this in general shows the vertex is always at
$$x = -\frac{b}{2a},$$
which is a fast way to find it: here $x = \tfrac{12}{4} = 3$, and $f(3) = 18 - 36 + 23 = 5$.`,
    ),
    read(
      "Maximum and minimum values",
      m`The vertex gives the quadratic's **extreme value**:
- if $a > 0$, the **minimum** value is $f\!\left(-\tfrac{b}{2a}\right)$;
- if $a < 0$, the **maximum** value is $f\!\left(-\tfrac{b}{2a}\right)$.

That turns many practical questions into a one-line calculation. A ball thrown upward has height $h(t) = -5t^2 + 20t + 2$: it peaks at $t = -\tfrac{20}{2(-5)} = 2$ seconds, at $h(2) = 22$ metres.

The classic **optimization** problem: a farmer has 100 m of fence for three sides of a rectangular pen against a wall. With the two sides of length $x$, the third side is $100 - 2x$, so the area is $A(x) = x(100 - 2x) = -2x^2 + 100x$. Its maximum is at $x = \tfrac{100}{4} = 25$, giving $A = 25 \cdot 50 = 1250$ m².

The general approach: write the quantity to optimize as a function of one variable, check that it's quadratic, and find the vertex.`,
    ),
    graph(
      "Watch the vertex",
      m`$y = x^2 + bx + c$. The vertex sits at $x = -\tfrac b2$; change $b$ and see it slide along a curve of its own.`,
      {
        fns: [{ expr: "x^2 + b*x + c" }],
        params: [
          { name: "b", value: -4, min: -6, max: 6 },
          { name: "c", value: 1, min: -4, max: 6 },
        ],
        x: [-8, 8],
        y: [-8, 10],
      },
    ),
    example(
      "Vertex form",
      m`Write $f(x) = x^2 + 6x + 5$ in standard form and give its minimum.`,
      m`Half of 6 is 3; add and subtract $9$: $f(x) = (x^2 + 6x + 9) + 5 - 9$.`,
      m`$f(x) = (x + 3)^2 - 4$, so the vertex is $(-3, -4)$.`,
      m`It opens upward, so the minimum value is $-4$, at $x = -3$.`,
    ),
    practice(
      num(
        m`What is the $x$-coordinate of the vertex of $f(x) = 3x^2 - 12x + 1$?`,
        2,
        m`$-\tfrac{b}{2a} = \tfrac{12}{6} = 2$.`,
      ),
      num(
        m`What is the maximum value of $f(x) = -x^2 + 4x + 1$?`,
        5,
        m`Vertex at $x = 2$: $f(2) = -4 + 8 + 1 = 5$.`,
      ),
      expr(
        m`Write $x^2 - 8x + 10$ in the form $(x - h)^2 + k$.`,
        "(x - 4)^2 - 6",
        m`$(x^2 - 8x + 16) + 10 - 16 = (x - 4)^2 - 6$.`,
      ),
    ),
    quiz(
      choose(
        m`Which parabola opens downward and is narrower than $y = x^2$?`,
        [
          m`$y = -3x^2$`,
          m`$y = -\tfrac13x^2$`,
          m`$y = 3x^2$`,
          m`$y = x^2 - 3$`,
        ],
        0,
        m`$a = -3$: negative and $|a| > 1$.`,
      ),
      num(
        m`The vertex of $f(x) = 2(x + 1)^2 - 7$ has what $y$-coordinate?`,
        -7,
        m`Vertex $(-1, -7)$.`,
      ),
      num(
        m`A ball's height is $h(t) = -5t^2 + 30t$ metres. How high does it go?`,
        45,
        m`Peak at $t = 3$: $h(3) = -45 + 90 = 45$.`,
      ),
      num(
        m`Two numbers add to 20. What is the largest their product can be?`,
        100,
        m`$P = x(20 - x)$ peaks at $x = 10$: $100$.`,
      ),
    ),
  ),

  lesson(
    "polynomial-graphs",
    "Polynomial functions and their graphs",
    "Predict a polynomial's end behaviour and sketch it from its zeros and their multiplicities.",
    read(
      "End behaviour",
      m`A **polynomial function** of degree $n$ is
$$P(x) = a_nx^n + a_{n-1}x^{n-1} + \dots + a_1x + a_0, \qquad a_n \ne 0.$$
$a_n$ is the **leading coefficient**. Polynomial graphs are always smooth and unbroken: no corners, gaps or jumps.

Far to the left and right, the leading term $a_nx^n$ overwhelms all the others (at $x = 1000$, $x^3$ is a billion while $50x^2$ is only fifty million), so the graph's **end behaviour** is that of $a_nx^n$:
- **even** degree: both ends go the same way: both up if $a_n > 0$, both down if $a_n < 0$ (like a parabola);
- **odd** degree: the ends go opposite ways: down on the left and up on the right if $a_n > 0$, the reverse if $a_n < 0$ (like $x^3$).

We write this as, for example, $y \to \infty$ as $x \to \infty$.`,
    ),
    read(
      "Zeros and how the graph meets the axis",
      m`The **zeros** of $P$ are where $P(x) = 0$: the $x$-intercepts. If $c$ is a zero then $x - c$ is a **factor** of $P$, and vice versa (we'll see why in the next lesson). So a factored polynomial tells you its intercepts immediately:
$$P(x) = (x + 2)(x - 1)^2(x - 3) \quad\text{has zeros}\quad -2,\ 1,\ 3.$$

Between consecutive zeros, $P$ can't change sign (an unbroken graph would have to cross the axis to do so). That's the **intermediate value theorem**, and it means a sign chart, just as for inequalities, tells you where the graph is above or below the axis.

The **multiplicity** of a zero, the power of its factor, decides what the graph does there:
- **odd** multiplicity (like $x + 2$ or $(x - 3)^3$): the graph **crosses** the axis;
- **even** multiplicity (like $(x - 1)^2$): it **touches** and turns back, like a parabola's vertex.

A polynomial of degree $n$ has at most $n$ zeros and at most $n - 1$ turning points (local maxima and minima).`,
    ),
    read(
      "Sketching a polynomial",
      m`Putting it together, to sketch $P(x) = (x + 2)(x - 1)^2(x - 3)$:
1. **Degree and leading term.** Multiplying the $x$'s gives $x^4$: degree 4 with a positive leading coefficient, so both ends point up.
2. **Zeros.** $-2$ (crosses), $1$ (touches), $3$ (crosses).
3. **$y$-intercept.** $P(0) = (2)(1)(-3) = -6$.
4. **Signs between zeros.** Coming in from the left, above the axis: cross at $-2$ (now below); touch at 1 (stay below); cross at 3 (above again).
5. Join the pieces smoothly.

You don't get the exact heights of the turning points this way (that's what calculus is for), but you get the correct shape, which is usually what matters.`,
    ),
    graph(
      "Multiplicity",
      m`Two polynomials with the same zeros, $-2$, $1$ and $3$. In the teal one, $(x + 2)(x - 1)^2(x - 3)$, the zero at $1$ has multiplicity 2 and the graph bounces. In the grey one, $(x + 2)(x - 1)(x - 3)$, it has multiplicity 1 and the graph crosses. (Both are scaled to fit.)`,
      {
        fns: [
          { expr: "(x + 2)*(x - 1)^2*(x - 3)/4" },
          { expr: "(x + 2)*(x - 1)*(x - 3)/2", color: "#b9b5ab" },
        ],
        x: [-3, 4],
        y: [-6, 6],
        points: [
          { x: -2, y: 0 },
          { x: 1, y: 0 },
          { x: 3, y: 0 },
        ],
      },
      m`Notice the ends too: the teal one is degree 4 (both ends up), the grey one degree 3 (opposite ends).`,
    ),
    example(
      "End behaviour from the leading term",
      m`Describe the end behaviour of $P(x) = -2x^5 + 4x^2 - 1$.`,
      m`Leading term $-2x^5$: odd degree, negative coefficient.`,
      m`As $x \to \infty$, $-2x^5 \to -\infty$; as $x \to -\infty$, $-2x^5 \to +\infty$.`,
      m`So the graph starts high on the left and ends low on the right.`,
    ),
    practice(
      choose(
        m`The end behaviour of $P(x) = 3x^4 - x^3 + 5$:`,
        [
          m`both ends up`,
          m`both ends down`,
          m`down on the left, up on the right`,
          m`up on the left, down on the right`,
        ],
        0,
        m`Even degree, positive leading coefficient.`,
      ),
      choose(
        m`At $x = 2$, the graph of $P(x) = (x - 2)^2(x + 1)$…`,
        [
          m`crosses the axis`,
          m`touches the axis and turns back`,
          m`has a vertical asymptote`,
          m`isn't zero`,
        ],
        1,
        m`Multiplicity 2 is even.`,
      ),
      num(
        m`What is the most turning points a degree-5 polynomial can have?`,
        4,
        m`At most $n - 1 = 4$.`,
      ),
    ),
    quiz(
      num(
        m`What is the $y$-intercept of $P(x) = (x - 1)(x + 2)(x - 3)$?`,
        6,
        m`$P(0) = (-1)(2)(-3) = 6$.`,
      ),
      choose(
        m`For $P(x) = x(x - 4)$, which is true on $(0, 4)$?`,
        [m`$P(x) > 0$`, m`$P(x) < 0$`, m`$P(x) = 0$`, m`It changes sign`],
        1,
        m`$x > 0$ and $x - 4 < 0$, so the product is negative.`,
      ),
      choose(
        m`A polynomial with zeros only at $-1$ and $2$, both crossing, degree 2, and a negative leading coefficient is…`,
        [
          m`$(x + 1)(x - 2)$`,
          m`$-(x + 1)(x - 2)$`,
          m`$-(x - 1)(x + 2)$`,
          m`$(x + 1)^2(x - 2)$`,
        ],
        1,
        m`Factors $x + 1$ and $x - 2$, with a minus sign in front.`,
      ),
      choose(
        m`Can a polynomial of degree 3 have no real zeros?`,
        [m`Yes`, m`No`],
        1,
        m`Odd degree: its ends go in opposite directions, so the unbroken graph must cross the axis.`,
      ),
    ),
  ),

  lesson(
    "polynomial-zeros",
    "Dividing polynomials and finding zeros",
    "Divide polynomials, use the remainder and factor theorems, and find rational zeros.",
    read(
      "Long division and synthetic division",
      m`Polynomials divide just like whole numbers. For any $P(x)$ and non-zero $D(x)$ there are a **quotient** $Q(x)$ and **remainder** $R(x)$, with $R$ of lower degree than $D$, such that
$$P(x) = D(x)\,Q(x) + R(x).$$
**Long division** works term by term: divide the leading terms, multiply back, subtract, bring down, repeat.

When dividing by $x - c$ there's a much faster bookkeeping method, **synthetic division**. To divide $2x^3 - 7x^2 + 5$ by $x - 3$, write the coefficients (with a 0 for the missing $x$ term): $2,\ -7,\ 0,\ 5$.
- Bring down the 2.
- Multiply by $c = 3$: 6. Add to $-7$: $-1$.
- Multiply by 3: $-3$. Add to 0: $-3$.
- Multiply by 3: $-9$. Add to 5: $-4$.

The bottom row $2,\ -1,\ -3$ gives the quotient $2x^2 - x - 3$, and the last number $-4$ is the remainder.`,
    ),
    read(
      "The remainder and factor theorems",
      m`Put $x = c$ into $P(x) = (x - c)Q(x) + R$: the first term vanishes, leaving $P(c) = R$. That's the

**Remainder theorem.** Dividing $P(x)$ by $x - c$ leaves remainder $P(c)$.

So in the example above, $P(3) = 54 - 63 + 5 = -4$: synthetic division is also a quick way to **evaluate** a polynomial. And when the remainder is 0:

**Factor theorem.** $c$ is a zero of $P$ if and only if $x - c$ is a factor of $P$.

That turns finding zeros into finding factors, and every zero you find lets you divide it out, leaving a smaller polynomial to work on. Once you're down to a quadratic, factor it or use the quadratic formula.`,
    ),
    read(
      "Where to look for zeros",
      m`Guessing zeros blindly would be hopeless, but for polynomials with integer coefficients there's a short list of candidates.

**Rational zeros theorem.** If $P(x) = a_nx^n + \dots + a_0$ has integer coefficients, every rational zero has the form $\dfrac{p}{q}$, where $p$ divides the constant term $a_0$ and $q$ divides the leading coefficient $a_n$.

For $P(x) = 2x^3 + x^2 - 13x + 6$: $p$ is one of $\pm1, \pm2, \pm3, \pm6$ and $q$ is $1$ or $2$, so the candidates are $\pm1, \pm2, \pm3, \pm6, \pm\tfrac12, \pm\tfrac32$. Test them (synthetic division is quickest) until one gives remainder 0, divide it out, and repeat.

**Descartes' rule of signs** narrows things further: the number of positive real zeros is the number of sign changes in the coefficients, or less than that by an even number. $2x^3 + x^2 - 13x + 6$ has signs $+ + - +$: two changes, so 2 or 0 positive zeros. For negative zeros, apply the rule to $P(-x)$.`,
    ),
    example(
      "Factor a cubic completely",
      m`Find all zeros of $P(x) = 2x^3 + x^2 - 13x + 6$.`,
      m`Try $x = 2$: $16 + 4 - 26 + 6 = 0$. So $x - 2$ is a factor.`,
      m`Synthetic division by 2 on $2,\ 1,\ -13,\ 6$ gives $2,\ 5,\ -3$ with remainder 0: $P(x) = (x - 2)(2x^2 + 5x - 3)$.`,
      m`Factor the quadratic: $2x^2 + 5x - 3 = (2x - 1)(x + 3)$.`,
      m`Zeros: $2,\ \tfrac12,\ -3$.`,
    ),
    practice(
      num(
        m`What is the remainder when $x^3 - 4x + 7$ is divided by $x + 2$?`,
        7,
        m`Remainder theorem with $c = -2$: $-8 + 8 + 7 = 7$.`,
      ),
      choose(
        m`Is $x - 1$ a factor of $x^4 - 3x^2 + 2$?`,
        [m`Yes`, m`No`],
        0,
        m`$P(1) = 1 - 3 + 2 = 0$.`,
      ),
      expr(
        m`Divide $x^2 + 5x + 6$ by $x + 2$. What is the quotient?`,
        "x + 3",
        m`$(x + 2)(x + 3) = x^2 + 5x + 6$, remainder 0.`,
      ),
      num(
        m`$x = 3$ is a zero of $x^3 - 3x^2 - 4x + 12$. What is the positive zero of what's left?`,
        2,
        m`Dividing by $x - 3$ leaves $x^2 - 4$, with zeros $\pm 2$.`,
      ),
    ),
    quiz(
      choose(
        m`Which is **not** a possible rational zero of $3x^3 - x + 4$?`,
        [m`$\tfrac43$`, m`$-2$`, m`$\tfrac32$`, m`$\tfrac13$`],
        2,
        m`$p$ must divide 4 and $q$ must divide 3; $\tfrac32$ has $q = 2$.`,
      ),
      num(
        m`$P(x) = 2x^3 - 5x^2 + x - 2$. Use the remainder theorem to find $P(3)$.`,
        10,
        m`$54 - 45 + 3 - 2 = 10$.`,
      ),
      num(
        m`How many positive real zeros can $x^3 + 2x^2 + x + 5$ have?`,
        0,
        m`No sign changes, so none.`,
      ),
      expr(
        m`Synthetic division of $x^3 - 2x^2 - 5x + 6$ by $x - 1$ gives what quotient?`,
        "x^2 - x - 6",
        m`Coefficients $1, -2, -5, 6$ with $c = 1$: $1, -1, -6$, remainder 0.`,
      ),
    ),
  ),

  lesson(
    "rational-functions",
    "Rational functions",
    "Find the vertical and horizontal asymptotes of a rational function and sketch its graph.",
    read(
      "Asymptotes",
      m`A **rational function** is a quotient of polynomials, $r(x) = \dfrac{P(x)}{Q(x)}$. The simplest is $\dfrac1x$, and it already shows the two behaviours that make rational functions special:
- as $x$ approaches 0, $\dfrac1x$ blows up: it goes to $+\infty$ from the right and $-\infty$ from the left. The line $x = 0$ is a **vertical asymptote**;
- as $x$ gets huge in either direction, $\dfrac1x$ shrinks to 0. The line $y = 0$ is a **horizontal asymptote**.

An asymptote is a line the graph approaches more and more closely. The graph can never touch a vertical asymptote, but it **may** cross a horizontal one in the middle: horizontal asymptotes describe only the far left and right.

Transformations of $\dfrac1x$ move the asymptotes with them: $y = \dfrac{2}{x - 3} + 1$ has asymptotes $x = 3$ and $y = 1$.`,
    ),
    read(
      "Finding the asymptotes",
      m`First **factor** top and bottom completely and cancel any common factors. Then, for $r(x) = \dfrac{P(x)}{Q(x)}$ in lowest terms:

**Vertical asymptotes** are at the zeros of the denominator: $x = a$ wherever $Q(a) = 0$.

**Horizontal asymptote**: compare degrees. Let $P$ have degree $n$ and leading coefficient $a$, and $Q$ have degree $m$ and leading coefficient $b$.
- $n < m$: the bottom wins, and $y = 0$ is the asymptote.
- $n = m$: the leading terms balance, and the asymptote is $y = \dfrac ab$.
- $n > m$: there's no horizontal asymptote. If $n = m + 1$, long division gives a **slant** asymptote $y = $ (the quotient).

If a factor cancels, say $\dfrac{(x-2)(x+1)}{(x-2)(x+3)}$, then $x = 2$ is not an asymptote but a **hole**: a single missing point in the graph.`,
    ),
    read(
      "Sketching",
      m`A complete sketch of a rational function uses everything so far:
1. **Factor**, cancel, and note any holes.
2. **Intercepts**: $x$-intercepts where the (cancelled) numerator is zero; the $y$-intercept is $r(0)$.
3. **Vertical asymptotes**, and which way the graph goes on each side: test a value just beside each one, or use a sign chart.
4. **Horizontal (or slant) asymptote** for the ends.
5. Plot a few extra points if needed, and join everything without crossing a vertical asymptote.

Example: $r(x) = \dfrac{2x^2 - 8}{x^2 - 1} = \dfrac{2(x-2)(x+2)}{(x-1)(x+1)}$ has $x$-intercepts $\pm 2$, $y$-intercept $8$, vertical asymptotes $x = \pm1$, and horizontal asymptote $y = \tfrac21 = 2$.`,
    ),
    graph(
      "Move the asymptotes",
      m`$y = \dfrac{a}{x - h} + k$: the graph of $\dfrac1x$ stretched by $a$ and moved so its asymptotes are $x = h$ and $y = k$ (the grey lines).`,
      {
        fns: [
          { expr: "a/(x - h) + k" },
          { expr: "k", color: "#b9b5ab" },
          { expr: "x - h = 0", kind: "xy", color: "#b9b5ab" },
        ],
        params: [
          { name: "a", value: 1, min: -4, max: 4 },
          { name: "h", value: 2, min: -4, max: 4 },
          { name: "k", value: 1, min: -3, max: 3 },
        ],
        x: [-8, 8],
        y: [-5, 5],
      },
    ),
    example(
      "All the features",
      m`Find the asymptotes and intercepts of $r(x) = \dfrac{3x + 6}{x - 1}$.`,
      m`Vertical: the bottom is zero at $x = 1$ (and the top isn't), so $x = 1$.`,
      m`Horizontal: both degree 1, leading coefficients 3 and 1, so $y = 3$.`,
      m`$x$-intercept: $3x + 6 = 0$ gives $x = -2$. $y$-intercept: $r(0) = -6$.`,
    ),
    practice(
      num(
        m`What is the vertical asymptote of $r(x) = \dfrac{x + 1}{x - 4}$? Give $x$.`,
        4,
        m`The bottom is zero at $x = 4$.`,
      ),
      num(
        m`What is the horizontal asymptote of $r(x) = \dfrac{6x^2 + 1}{2x^2 - x}$? Give $y$.`,
        3,
        m`Equal degrees: $y = \tfrac62 = 3$.`,
      ),
      choose(
        m`$r(x) = \dfrac{x^2 - 4}{x - 2}$ has, at $x = 2$…`,
        [
          m`a vertical asymptote`,
          m`a hole`,
          m`an $x$-intercept`,
          m`nothing unusual`,
        ],
        1,
        m`It simplifies to $x + 2$ for $x \ne 2$: a line with one point missing.`,
      ),
    ),
    quiz(
      num(
        m`Horizontal asymptote of $r(x) = \dfrac{5x}{x^2 + 1}$? Give $y$.`,
        0,
        m`The bottom's degree is higher: $y = 0$.`,
      ),
      choose(
        m`Which has a slant asymptote?`,
        [
          m`$\dfrac{x^2 + 1}{x - 1}$`,
          m`$\dfrac{x + 1}{x^2 - 1}$`,
          m`$\dfrac{2x}{x + 3}$`,
          m`$\dfrac{x^3}{x - 2}$`,
        ],
        0,
        m`The top's degree is exactly one more than the bottom's.`,
      ),
      num(
        m`How many vertical asymptotes does $\dfrac{1}{x^2 - 9}$ have?`,
        2,
        m`$x = 3$ and $x = -3$.`,
      ),
      choose(
        m`Can a graph cross its horizontal asymptote?`,
        [m`Never`, m`Yes, it describes only the ends`, m`Only at $x = 0$`],
        1,
        m`For example $\dfrac{x}{x^2 + 1}$ crosses $y = 0$ at the origin.`,
      ),
    ),
  ),

  chapterTest(
    "test-polynomials",
    "Chapter 3 test",
    m`Ten questions on chapter 3: quadratic functions and their vertices, polynomial graphs, dividing polynomials and finding zeros, and rational functions.

No hints and no AI help. Answer everything, check it all at once, and score 70% to pass. You can try again as often as you like.`,
    num(
      m`What is the minimum value of $f(x) = x^2 - 6x + 11$?`,
      2,
      m`$(x - 3)^2 + 2$.`,
    ),
    expr(
      m`Write $2x^2 + 8x + 3$ as $a(x - h)^2 + k$.`,
      "2(x + 2)^2 - 5",
      m`$2(x^2 + 4x + 4) + 3 - 8$.`,
    ),
    num(
      m`A rectangle has perimeter 40. What is its largest possible area?`,
      100,
      m`Sides $x$ and $20 - x$: area peaks at $x = 10$.`,
    ),
    choose(
      m`End behaviour of $P(x) = -x^3 + 2x$:`,
      [
        m`both ends up`,
        m`up on the left, down on the right`,
        m`down on the left, up on the right`,
        m`both ends down`,
      ],
      1,
      m`Odd degree, negative leading coefficient.`,
    ),
    choose(
      m`At $x = -1$, the graph of $(x + 1)^3(x - 2)$…`,
      [m`crosses the axis`, m`bounces off the axis`, m`has an asymptote`],
      0,
      m`Multiplicity 3 is odd.`,
    ),
    num(
      m`What is the remainder when $x^4 + x - 1$ is divided by $x - 2$?`,
      17,
      m`$P(2) = 16 + 2 - 1 = 17$.`,
    ),
    num(
      m`$x = -1$ is a zero of $x^3 + 2x^2 - 5x - 6$. What is the largest zero?`,
      2,
      m`Dividing by $x + 1$ leaves $x^2 + x - 6 = (x + 3)(x - 2)$.`,
    ),
    choose(
      m`Possible rational zeros of $2x^3 - 3x + 1$ are…`,
      [
        m`$\pm1, \pm\tfrac12$`,
        m`$\pm1, \pm2$`,
        m`$\pm1, \pm3$`,
        m`$\pm\tfrac12$ only`,
      ],
      0,
      m`$p$ divides 1, $q$ divides 2.`,
    ),
    num(
      m`Horizontal asymptote of $\dfrac{4x - 1}{2x + 5}$? Give $y$.`,
      2,
      m`$\tfrac42 = 2$.`,
    ),
    choose(
      m`$\dfrac{x^2 - x}{x^2 - 1}$ has which vertical asymptote?`,
      [m`$x = 1$`, m`$x = -1$`, m`both $x = \pm1$`, m`none`],
      1,
      m`$\dfrac{x(x - 1)}{(x - 1)(x + 1)}$: $x = 1$ cancels (a hole), leaving $x = -1$.`,
    ),
  ),
);
