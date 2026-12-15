import {
  chapter,
  chapterTest,
  choose,
  example,
  graph,
  lesson,
  num,
  practice,
  quiz,
  read,
} from "../../types";

const m = String.raw;

/** Chapter 3: the derivative in graphing and applications. */
export const CH3 = chapter(
  "applications",
  "The derivative in graphing and applications",
  "What the first and second derivatives say about the shape of a graph, finding highest and lowest points, solving optimisation problems, and the mean-value theorem that holds it all together.",

  lesson(
    "increase-concavity",
    "Increasing, decreasing and concavity",
    "Use the sign of f' to find where a function rises and falls, and the sign of f'' to find how it bends.",
    read(
      "The first derivative and direction",
      m`The derivative is a slope, and the sign of a slope is a direction. On an interval:

- if $f'(x) > 0$ throughout, $f$ is **increasing** there;
- if $f'(x) < 0$ throughout, $f$ is **decreasing** there;
- if $f'(x) = 0$ throughout, $f$ is **constant** there.

(These need the mean-value theorem to prove properly; it's the last lesson of this chapter.)

So to find where $f$ rises and falls, find where $f'$ is positive and negative. $f'$ can only change sign where it's 0 or undefined, so those points split the line into intervals, and you test one point in each.

For $f(x) = x^3 - 12x$: $f'(x) = 3x^2 - 12 = 3(x - 2)(x + 2)$, which is 0 at $\pm2$.

- On $(-\infty, -2)$, try $x = -3$: $f' = 15 > 0$, increasing.
- On $(-2, 2)$, try $x = 0$: $f' = -12 < 0$, decreasing.
- On $(2, \infty)$, try $x = 3$: $f' = 15 > 0$, increasing.

The graph climbs to a peak at $x = -2$, falls to a valley at $x = 2$, then climbs for ever.`,
    ),
    read(
      "The second derivative and bending",
      m`Two curves can both be increasing yet look quite different: one bends upward like the right side of a bowl, the other bends downward like the left side of a dome. That's **concavity**, and the second derivative measures it.

- If $f''(x) > 0$ on an interval, $f'$ is increasing: slopes get steeper as you move right, and the graph is **concave up** (it holds water, it lies above its tangent lines).
- If $f''(x) < 0$, slopes decrease, and the graph is **concave down** (it lies below its tangents).

A point where the concavity changes is an **inflection point**. They can only happen where $f'' = 0$ or is undefined, and you must check that the sign of $f''$ actually changes: $f(x) = x^4$ has $f''(0) = 0$ but is concave up on both sides, so 0 is not an inflection point.

For $f(x) = x^3 - 12x$: $f''(x) = 6x$, negative for $x < 0$ and positive for $x > 0$. Concave down on the left, concave up on the right, with an inflection point at $(0, 0)$.

In motion, concavity has a meaning: if $s(t)$ is position, $s'' > 0$ means the velocity is increasing.`,
    ),
    read(
      "Putting the signs together",
      m`Combining the two derivatives gives four kinds of arc, and every smooth graph is built from them:

- $f' > 0$, $f'' > 0$: rising and bending up (getting steeper), like $e^x$.
- $f' > 0$, $f'' < 0$: rising but bending down (levelling off), like $\sqrt x$.
- $f' < 0$, $f'' > 0$: falling but bending up (levelling off), like $\frac1x$ for $x > 0$.
- $f' < 0$, $f'' < 0$: falling and bending down (getting steeper).

A good way to organise a problem is a **sign chart**: mark the zeros of $f'$ and $f''$ on a number line, find the signs in between, and read off the shape interval by interval.

Inflection points often have a practical meaning: where a rate of change is largest or smallest. If $P(t)$ is the number of people who've heard a rumour, $P$ grows slowly, then fast, then slowly again as everyone's heard; the inflection point is when the rumour is spreading fastest.`,
    ),
    graph(
      "Slopes and bending",
      m`$y = x^3 - 3x$ with its derivative drawn. Where the derivative is above the axis, the curve rises; where the derivative itself is rising, the curve is concave up.`,
      {
        fns: [{ expr: "x^3 - 3*x", derivative: true }],
        x: [-3, 3],
        y: [-6, 8],
      },
    ),
    example(
      "A full sign chart",
      m`Find where $f(x) = x^4 - 4x^3$ is increasing, decreasing, concave up and concave down, and its inflection points.`,
      m`$f'(x) = 4x^3 - 12x^2 = 4x^2(x - 3)$, zero at 0 and 3. It's negative on $(-\infty, 0)$ and $(0, 3)$ (since $x^2 \ge 0$ and $x - 3 < 0$) and positive on $(3, \infty)$. So $f$ decreases on $(-\infty, 3]$ and increases on $[3, \infty)$.`,
      m`$f''(x) = 12x^2 - 24x = 12x(x - 2)$, zero at 0 and 2: positive on $(-\infty, 0)$, negative on $(0, 2)$, positive on $(2, \infty)$.`,
      m`Concave up, then down, then up: inflection points at $x = 0$ and $x = 2$, that is $(0, 0)$ and $(2, -16)$.`,
    ),
    practice(
      choose(
        m`On what interval is $f(x) = x^2 - 6x$ increasing?`,
        [m`$(3, \infty)$`, m`$(-\infty, 3)$`, m`$(-\infty, \infty)$`],
        0,
        m`$f'(x) = 2x - 6 > 0$ when $x > 3$.`,
      ),
      num(
        m`At what $x$ does $f(x) = x^3 - 6x^2 + 5$ have an inflection point?`,
        2,
        m`$f'' = 6x - 12$ changes sign at 2.`,
      ),
      choose(
        m`$f'(x) > 0$ and $f''(x) < 0$ on an interval. The graph there is…`,
        [
          m`rising and levelling off`,
          m`rising and getting steeper`,
          m`falling and levelling off`,
        ],
        0,
        m`Rising, with the slope decreasing.`,
      ),
    ),
    quiz(
      choose(
        m`Where is $f(x) = x^3 - 3x^2$ decreasing?`,
        [m`$(0, 2)$`, m`$(-\infty, 0)$`, m`$(2, \infty)$`, m`$(-2, 0)$`],
        0,
        m`$f' = 3x(x - 2) < 0$ between 0 and 2.`,
      ),
      choose(
        m`$f(x) = x^4$ at $x = 0$…`,
        [
          m`is an inflection point`,
          m`is not an inflection point, though $f''(0) = 0$`,
          m`is concave down`,
        ],
        1,
        m`$f'' = 12x^2 \ge 0$ on both sides: no change of concavity.`,
      ),
      choose(
        m`Where is $f(x) = \dfrac{1}{x}$ concave up?`,
        [m`$x > 0$`, m`$x < 0$`, m`everywhere`],
        0,
        m`$f'' = \frac{2}{x^3} > 0$ for $x > 0$.`,
      ),
      num(
        m`The inflection point of $f(x) = 2x^3 + 3x^2 - 12x$ is at $x = ?$`,
        -0.5,
        m`$f'' = 12x + 6 = 0$ at $x = -\frac12$, and it changes sign there.`,
      ),
      choose(
        m`A population $P(t)$ has $P' > 0$ and $P'' < 0$. This means it is…`,
        [
          m`growing, but more and more slowly`,
          m`growing faster and faster`,
          m`shrinking`,
        ],
        0,
        m`Positive rate that is itself decreasing.`,
      ),
    ),
  ),

  lesson(
    "relative-extrema",
    "Relative extrema and graphing",
    "Find critical points, classify them as peaks or valleys with the first or second derivative test, and sketch a polynomial.",
    read(
      "Peaks, valleys and critical points",
      m`$f$ has a **relative maximum** at $c$ if $f(c)$ is at least as big as every value of $f$ nearby, a peak in the graph, though not necessarily the highest point overall. A **relative minimum** is a valley. Together they're **relative extrema**.

At a smooth peak or valley the tangent is horizontal, so $f'(c) = 0$. At a sharp one, like the bottom of $|x|$, there's no derivative at all. That's the whole story:

**If $f$ has a relative extremum at $c$, then $f'(c) = 0$ or $f'(c)$ doesn't exist.**

Points in the domain where $f' = 0$ or $f'$ doesn't exist are called **critical points**. They're the only candidates for relative extrema. But being a candidate isn't enough: $f(x) = x^3$ has $f'(0) = 0$, yet the graph goes straight through, rising on both sides. So each critical point needs a test.`,
    ),
    read(
      "The first and second derivative tests",
      m`**First derivative test.** Look at the sign of $f'$ on either side of a critical point $c$:

- $+$ then $-$: rising then falling, a **relative maximum**;
- $-$ then $+$: falling then rising, a **relative minimum**;
- no change of sign: neither.

**Second derivative test.** If $f'(c) = 0$:

- $f''(c) < 0$ (concave down, like a dome): a **relative maximum**;
- $f''(c) > 0$ (concave up, like a bowl): a **relative minimum**;
- $f''(c) = 0$: the test says nothing; go back to the first derivative test.

The second derivative test is quicker when $f''$ is easy to work out; the first derivative test always works and also covers points where $f'$ doesn't exist.

Example: $f(x) = x^3 - 12x$ has critical points $\pm2$, and $f''(x) = 6x$. $f''(-2) = -12 < 0$, a relative max with value $f(-2) = 16$; $f''(2) = 12 > 0$, a relative min with value $-16$.`,
    ),
    read(
      "Sketching a graph",
      m`With these tools you can sketch a graph from its formula, without plotting dozens of points. For a polynomial:

1. **Intercepts.** $f(0)$, and the zeros if you can find them.
2. **End behaviour.** The leading term decides it.
3. **First derivative.** Critical points; where $f$ rises and falls; relative extrema and their values.
4. **Second derivative.** Concavity and inflection points.
5. **Draw** through the key points, with the right direction and bend on each interval.

For a rational function also find vertical asymptotes (zeros of the bottom that don't cancel) and horizontal asymptotes (limits at $\pm\infty$), as in chapter 1.

Points worth marking where $f'$ doesn't exist:
- a **cusp**, where the slopes go to $+\infty$ on one side and $-\infty$ on the other, like $x^{2/3}$ at 0;
- a **vertical tangent**, where both sides go to the same infinity, like $x^{1/3}$ at 0.

A computer graph is quick, but the calculus tells you **what to look for** and where: features can hide outside a default window, or be too small to see.`,
    ),
    graph(
      "Peaks and valleys of a cubic",
      m`$y = x^3 + bx$. When $b < 0$ the cubic has a peak and a valley at $x = \pm\sqrt{-b/3}$; slide $b$ above 0 and they merge and disappear.`,
      {
        fns: [{ expr: "x^3 + b*x", derivative: true }],
        params: [{ name: "b", value: -3, min: -6, max: 3 }],
        x: [-3, 3],
        y: [-8, 8],
      },
    ),
    example(
      "Classify the critical points",
      m`Find and classify the critical points of $f(x) = x^4 - 8x^2$.`,
      m`$f'(x) = 4x^3 - 16x = 4x(x^2 - 4)$: critical points at $0$ and $\pm2$.`,
      m`$f''(x) = 12x^2 - 16$. $f''(0) = -16 < 0$: relative max, $f(0) = 0$. $f''(\pm2) = 32 > 0$: relative minima, $f(\pm2) = 16 - 32 = -16$.`,
      m`The graph is a "W": two valleys at height $-16$ with a peak at the origin between them.`,
    ),
    practice(
      num(
        m`What is the critical point of $f(x) = x^2 - 10x + 3$?`,
        5,
        m`$f' = 2x - 10 = 0$.`,
      ),
      choose(
        m`$f'(c) = 0$ and $f''(c) = 5$. At $c$, $f$ has…`,
        [m`a relative minimum`, m`a relative maximum`, m`an inflection point`],
        0,
        m`Concave up at a flat point: a valley.`,
      ),
      num(
        m`What is the relative maximum value of $f(x) = -x^2 + 4x + 1$?`,
        5,
        m`Critical point $x = 2$; $f(2) = 5$.`,
      ),
    ),
    quiz(
      choose(
        m`Which is a critical point of $f(x) = |x - 3|$?`,
        [m`$x = 3$, where $f'$ doesn't exist`, m`$x = 0$`, m`it has none`],
        0,
        m`A corner: $f'(3)$ doesn't exist.`,
      ),
      choose(
        m`$f(x) = x^3$ at $x = 0$ has…`,
        [
          m`a relative minimum`,
          m`a relative maximum`,
          m`a critical point that isn't an extremum`,
        ],
        2,
        m`$f' = 3x^2$ is positive on both sides.`,
      ),
      num(
        m`$f(x) = x^3 - 3x$. What is its relative maximum value?`,
        2,
        m`Critical points $\pm1$; $f''(-1) = -6 < 0$, so a max at $-1$: $f(-1) = 2$.`,
      ),
      num(
        m`$f(x) = x^3 - 3x$. At what $x$ is its relative minimum?`,
        1,
        m`$f''(1) = 6 > 0$.`,
      ),
      choose(
        m`$f'$ changes from negative to positive at $c$. Then $f$ has…`,
        [
          m`a relative minimum at $c$`,
          m`a relative maximum at $c$`,
          m`an inflection point at $c$`,
        ],
        0,
        m`Falling then rising.`,
      ),
      choose(
        m`$x^{2/3}$ at $x = 0$ has…`,
        [m`a cusp`, m`a vertical tangent`, m`a horizontal tangent`],
        0,
        m`The slopes go to $-\infty$ on the left and $+\infty$ on the right.`,
      ),
    ),
  ),

  lesson(
    "optimisation",
    "Absolute extrema and optimisation",
    "Find the largest and smallest values of a function on an interval, and set up and solve real optimisation problems.",
    read(
      "The largest and smallest values",
      m`The **absolute maximum** of $f$ on an interval is its largest value there; the **absolute minimum** the smallest. These are the questions that matter in practice: the cheapest design, the strongest beam, the greatest profit.

They don't always exist: $f(x) = x$ on $(0, 1)$ gets as close to 1 as you like but never reaches it. The **extreme value theorem** says when they're guaranteed:

**If $f$ is continuous on a closed interval $[a, b]$, it has both an absolute maximum and an absolute minimum there.**

And they can only occur at critical points inside the interval, or at the endpoints. That gives the **closed interval method**:

1. Find the critical points of $f$ in $(a, b)$.
2. Evaluate $f$ at those points and at $a$ and $b$.
3. The largest value is the absolute max; the smallest is the absolute min.

No tests needed: you just compare values. For $f(x) = x^3 - 3x$ on $[0, 3]$: the only critical point inside is $x = 1$, with $f(1) = -2$. The endpoints give $f(0) = 0$ and $f(3) = 18$. So the absolute max is 18 (at the endpoint 3) and the absolute min is $-2$.`,
    ),
    read(
      "Setting up an optimisation problem",
      m`Word problems are mostly about **setting up**; the calculus at the end is short. A method that works:

1. **Read and draw.** Sketch the situation and label every quantity.
2. **Name the target.** What's being maximised or minimised? Write it as a formula, $Q = \ldots$.
3. **Use the constraint** (a fixed perimeter, volume, cost…) to write $Q$ as a function of **one** variable.
4. **Find the domain** of that variable from the physical situation.
5. **Optimise**: critical points, plus endpoints if the domain is closed.
6. **Answer the question asked**, with units: often it wants a dimension, not the maximum itself.

Example: an open-top box is made from a 12 cm by 12 cm square of card by cutting out equal squares of side $x$ from the corners and folding up the sides. What $x$ gives the largest volume?

The base is $(12 - 2x)$ square and the height is $x$, so $V(x) = x(12 - 2x)^2$, with $0 \le x \le 6$.
$$V'(x) = (12 - 2x)^2 - 4x(12 - 2x) = (12 - 2x)(12 - 6x),$$
which is 0 at $x = 6$ (no box) and $x = 2$. $V(0) = V(6) = 0$ and $V(2) = 2\cdot 64 = 128$. Cut 2 cm squares; the box holds 128 cm³.`,
    ),
    read(
      "Open intervals and the one-critical-point shortcut",
      m`Often the domain isn't closed: a length can be any positive number, say. Then the closed interval method doesn't apply directly, but this does:

**If $f$ is continuous on an interval and has only one critical point there, and it's a relative minimum (or maximum), then it's the absolute minimum (or maximum).**

A single valley with no other turning points must be the lowest point overall.

Example: find the rectangle of area 100 m² with the smallest perimeter. With sides $x$ and $\frac{100}{x}$, $P(x) = 2x + \frac{200}{x}$ for $x > 0$.
$$P'(x) = 2 - \frac{200}{x^2} = 0 \quad\Longrightarrow\quad x = 10.$$
$P''(x) = \frac{400}{x^3} > 0$, so it's a relative minimum, and the only critical point, so it's the absolute minimum: a 10 by 10 square, perimeter 40 m.

Two checks on any answer: does it make physical sense (a positive length, inside the allowed range), and does it beat the values near the edges of the domain?`,
    ),
    graph(
      "The best box",
      m`$V(x) = x(12 - 2x)^2$, the volume of the folded box. The top of the hump is at $x = 2$.`,
      {
        fns: [{ expr: "x*(12 - 2*x)^2", tangent: 2 }],
        x: [0, 6],
        y: [-10, 150],
      },
    ),
    example(
      "A fence against a river",
      m`A farmer has 240 m of fencing to enclose a rectangular field along a straight river; no fence is needed along the river. What is the largest area?`,
      m`Let $x$ be the two sides perpendicular to the river and $y$ the side parallel to it. The fence gives $2x + y = 240$, so $y = 240 - 2x$.`,
      m`Area $A(x) = x(240 - 2x) = 240x - 2x^2$ for $0 \le x \le 120$.`,
      m`$A'(x) = 240 - 4x = 0$ at $x = 60$. $A(0) = A(120) = 0$, $A(60) = 60\cdot 120 = 7200$.`,
      m`The largest field is 7200 m², 60 m deep and 120 m along the river.`,
    ),
    practice(
      num(
        m`What is the absolute maximum of $f(x) = x^2 - 4x$ on $[0, 5]$?`,
        5,
        m`Critical point 2 gives $-4$; endpoints give $0$ and $5$.`,
      ),
      num(
        m`What is the absolute minimum of $f(x) = x^2 - 4x$ on $[0, 5]$?`,
        -4,
        m`At the critical point $x = 2$.`,
      ),
      num(
        m`Two positive numbers have product 64. What is their smallest possible sum?`,
        16,
        m`$S = x + \frac{64}{x}$, $S' = 0$ at $x = 8$: $8 + 8$.`,
      ),
    ),
    quiz(
      num(
        m`Absolute maximum of $f(x) = x^3 - 12x$ on $[-3, 5]$?`,
        65,
        m`Critical points $\pm2$: $f(-2) = 16$, $f(2) = -16$; endpoints $f(-3) = 9$, $f(5) = 65$.`,
      ),
      num(
        m`Absolute minimum of $f(x) = x^3 - 12x$ on $[-3, 5]$?`,
        -16,
        m`At $x = 2$.`,
      ),
      choose(
        m`The extreme value theorem needs $f$ to be…`,
        [
          m`continuous on a closed interval`,
          m`differentiable everywhere`,
          m`a polynomial`,
        ],
        0,
        m`Continuity on $[a, b]$ is enough.`,
      ),
      num(
        m`A rectangle has perimeter 36 cm. What is its largest possible area in cm²?`,
        81,
        m`$A = x(18 - x)$, max at $x = 9$.`,
      ),
      num(
        m`An open box with a square base has volume 32 cm³. What base side (cm) uses the least material?`,
        4,
        m`Surface $S = x^2 + 4x\cdot\frac{32}{x^2} = x^2 + \frac{128}{x}$; $S' = 2x - \frac{128}{x^2} = 0$ at $x^3 = 64$.`,
      ),
    ),
  ),

  lesson(
    "mean-value-theorem",
    "Rolle's theorem and the mean-value theorem",
    "State the mean-value theorem, find the point it promises, and use it to explain why f' tells you where f rises and falls.",
    read(
      "Rolle's theorem",
      m`Throw a ball up and catch it at the same height. Somewhere in between it stopped rising and started falling, and at that instant its vertical velocity was exactly zero. **Rolle's theorem** is that observation, made precise:

**If $f$ is continuous on $[a, b]$, differentiable on $(a, b)$, and $f(a) = f(b)$, then $f'(c) = 0$ for at least one $c$ in $(a, b)$.**

Why: by the extreme value theorem, $f$ has a max and a min on $[a, b]$. If both are at the endpoints, $f$ is constant (they have the same value) and $f' = 0$ everywhere. Otherwise one of them is inside the interval, and at an interior extremum the derivative is 0.

Both conditions matter. $f(x) = |x|$ on $[-1, 1]$ has equal ends, but its only turning point is a corner with no derivative, so Rolle's theorem doesn't apply and indeed there's no $c$ with $f'(c) = 0$.

Example: $f(x) = x^2 - 4x$ on $[0, 4]$: $f(0) = f(4) = 0$, so somewhere $f'(c) = 2c - 4 = 0$: at $c = 2$.`,
    ),
    read(
      "The mean-value theorem",
      m`Tilt Rolle's theorem and you get one of the most important results in calculus.

**Mean-value theorem.** If $f$ is continuous on $[a, b]$ and differentiable on $(a, b)$, then for at least one $c$ in $(a, b)$,
$$f'(c) = \frac{f(b) - f(a)}{b - a}.$$

The right side is the slope of the secant joining the endpoints, the **average** rate of change. The theorem says that at some moment the **instantaneous** rate equals the average: somewhere the tangent is parallel to the secant.

In motion: if you drive 150 km in 2 hours, your average speed was 75 km/h, so at some instant your speedometer read exactly 75. That's not a guess, it's a theorem. (Speed cameras that time you between two points rely on it.)

Finding $c$ for $f(x) = x^3$ on $[0, 2]$: the secant slope is $\frac{8 - 0}{2} = 4$, and $f'(c) = 3c^2 = 4$ gives $c = \frac{2}{\sqrt3} \approx 1.15$, which is indeed between 0 and 2.`,
    ),
    read(
      "What the theorem is for",
      m`The mean-value theorem is rarely used to find a $c$; its real job is to **prove** things the rest of calculus relies on.

**1. Zero derivative means constant.** If $f'(x) = 0$ on an interval, then for any two points $x_1 < x_2$ in it, $f(x_2) - f(x_1) = f'(c)(x_2 - x_1) = 0$. So $f$ takes the same value everywhere.

**2. Equal derivatives differ by a constant.** If $f' = g'$ on an interval, then $(f - g)' = 0$, so $f - g$ is constant. This is why antiderivatives are only determined up to "$+ C$", which you'll see in the next chapter.

**3. The sign of $f'$ gives the direction.** If $f' > 0$ on an interval and $x_1 < x_2$, then $f(x_2) - f(x_1) = f'(c)(x_2 - x_1) > 0$. So $f$ is increasing. This is the fact the first lesson of the chapter took on trust.

**4. Bounds.** If $|f'(x)| \le M$ everywhere, then $|f(b) - f(a)| \le M|b - a|$: a speed limit bounds the distance you can cover.`,
    ),
    graph(
      "Parallel to the secant",
      m`$y = x^3$ on $[0, 2]$, with its secant (grey) and the tangent at $c = \frac{2}{\sqrt3}$, which is parallel to it.`,
      {
        fns: [
          { expr: "x^3", tangent: 1.1547 },
          { expr: "4*x", color: "#b9b2a3" },
        ],
        x: [-0.5, 2.5],
        y: [-2, 10],
        points: [
          { x: 0, y: 0 },
          { x: 2, y: 8 },
        ],
      },
    ),
    example(
      "Find the mean-value point",
      m`Find the $c$ promised by the mean-value theorem for $f(x) = \sqrt{x}$ on $[0, 4]$.`,
      m`The secant slope is $\dfrac{\sqrt4 - \sqrt0}{4 - 0} = \dfrac12$.`,
      m`$f'(c) = \dfrac{1}{2\sqrt c} = \dfrac12$ gives $\sqrt c = 1$, so $c = 1$.`,
      m`And 1 is in $(0, 4)$, as promised.`,
    ),
    practice(
      num(
        m`Rolle's theorem for $f(x) = x^2 - 6x$ on $[0, 6]$: what is $c$?`,
        3,
        m`$f'(c) = 2c - 6 = 0$.`,
      ),
      num(
        m`Mean-value point for $f(x) = x^2$ on $[1, 5]$?`,
        3,
        m`Secant slope $\frac{25 - 1}{4} = 6 = 2c$.`,
      ),
      choose(
        m`Why doesn't Rolle's theorem apply to $\dfrac{1}{x^2}$ on $[-1, 1]$?`,
        [
          m`it isn't continuous on $[-1, 1]$`,
          m`$f(-1) \ne f(1)$`,
          m`it does apply`,
        ],
        0,
        m`It blows up at 0.`,
      ),
    ),
    quiz(
      num(
        m`Mean-value point for $f(x) = x^2 + 2x$ on $[0, 4]$?`,
        2,
        m`Secant slope $\frac{24 - 0}{4} = 6 = 2c + 2$.`,
      ),
      choose(
        m`A car travels 200 km in 2.5 hours. The mean-value theorem says…`,
        [
          m`at some moment its speed was exactly 80 km/h`,
          m`its speed was always 80 km/h`,
          m`it never went faster than 80 km/h`,
        ],
        0,
        m`The average speed is reached instantaneously at least once.`,
      ),
      choose(
        m`If $f'(x) = 0$ for every $x$ in an interval, then on that interval $f$ is…`,
        [m`constant`, m`zero`, m`linear with nonzero slope`],
        0,
        m`Consequence 1 of the mean-value theorem.`,
      ),
      choose(
        m`If $f' = g'$ on an interval, then…`,
        [m`$f = g$`, m`$f - g$ is constant`, m`$f = -g$`],
        1,
        m`They can differ by a constant.`,
      ),
      num(
        m`$|f'(x)| \le 3$ for all $x$, and $f(0) = 1$. What is the largest $f(4)$ could be?`,
        13,
        m`$f(4) - f(0) \le 3\cdot 4 = 12$.`,
      ),
    ),
  ),

  chapterTest(
    "applications-test",
    "Chapter 3 test",
    m`This test covers the chapter: increasing and decreasing, concavity and inflection points, critical points and the first and second derivative tests, absolute extrema on closed intervals, optimisation problems, and Rolle's and the mean-value theorem.

There are no hints. You need 70% to pass, and you can take it again.`,
    choose(
      m`Where is $f(x) = x^3 - 27x$ increasing?`,
      [m`$x < -3$ and $x > 3$`, m`$-3 < x < 3$`, m`$x > 0$`],
      0,
      m`$f' = 3(x^2 - 9) > 0$ when $|x| > 3$.`,
    ),
    num(
      m`Inflection point of $f(x) = x^3 + 6x^2 - x$: what is its $x$?`,
      -2,
      m`$f'' = 6x + 12 = 0$.`,
    ),
    num(
      m`Relative maximum value of $f(x) = x^3 - 27x$?`,
      54,
      m`At $x = -3$: $-27 + 81$.`,
    ),
    choose(
      m`$f'(2) = 0$ and $f''(2) = -1$. At $x = 2$, $f$ has…`,
      [m`a relative maximum`, m`a relative minimum`, m`an inflection point`],
      0,
      m`Concave down at a flat point.`,
    ),
    choose(
      m`For $f(x) = x^4 - 4x^3$, the critical point $x = 0$ is…`,
      [m`neither a max nor a min`, m`a relative max`, m`a relative min`],
      0,
      m`$f' = 4x^2(x - 3)$ is negative on both sides of 0.`,
    ),
    num(
      m`Absolute maximum of $f(x) = 2x^3 - 3x^2 - 12x$ on $[0, 4]$?`,
      32,
      m`Critical point 2 gives $-20$; endpoints $f(0) = 0$, $f(4) = 128 - 48 - 48 = 32$.`,
    ),
    num(
      m`Absolute minimum of $f(x) = 2x^3 - 3x^2 - 12x$ on $[0, 4]$?`,
      -20,
      m`At $x = 2$: $16 - 12 - 24$.`,
    ),
    num(
      m`A rectangle is inscribed under $y = 12 - x^2$ with its base on the $x$-axis, symmetric about the $y$-axis. What is its largest area?`,
      32,
      m`$A = 2x(12 - x^2) = 24x - 2x^3$; $A' = 24 - 6x^2 = 0$ at $x = 2$: $A = 4\cdot 8$.`,
    ),
    num(
      m`Find the number $x > 0$ for which $x + \dfrac{9}{x}$ is smallest.`,
      3,
      m`Derivative $1 - \frac{9}{x^2} = 0$.`,
    ),
    num(
      m`What is the mean-value point $c$ for $f(x) = x^3$ on $[-1, 2]$?`,
      1,
      m`The secant slope is $\frac{8 + 1}{3} = 3 = 3c^2$, so $c = \pm1$. It has to be inside $(-1, 2)$, and $-1$ is an endpoint, so $c = 1$.`,
    ),
    choose(
      m`Which is concave down and decreasing on $(0, \infty)$?`,
      [m`$-x^2$`, m`$\dfrac1x$`, m`$\sqrt x$`],
      0,
      m`$-x^2$: $f' = -2x < 0$, $f'' = -2 < 0$.`,
    ),
  ),
);
