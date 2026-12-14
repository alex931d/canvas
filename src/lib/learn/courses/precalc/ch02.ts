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

/** Chapter 2: functions, the main idea of the whole course. */
export const CH2 = chapter(
  "functions",
  "Functions",
  "What a function is, how to read its graph, how fast it changes, how to move and combine graphs, and how to undo a function.",

  lesson(
    "functions",
    "What a function is",
    "Use function notation, evaluate functions including piecewise ones, and find domains.",
    read(
      "A rule with one output",
      m`Much of science is about how one quantity depends on another: the area of a circle on its radius, a population on time, the cost of a taxi ride on the distance. A **function** captures that dependence.

**Definition.** A function $f$ is a rule that assigns to each element $x$ of a set (the **domain**) **exactly one** element $f(x)$ (the **value** of $f$ at $x$). The set of all values is the **range**.

It helps to picture a machine: $x$ goes in, $f(x)$ comes out. The words "exactly one" are the whole point: a machine that could give two different outputs for the same input wouldn't be much use for prediction.

You can describe a function four ways, and switching between them is a skill in itself:
- **in words**: "square the number and add one";
- **by a formula**: $f(x) = x^2 + 1$;
- **by a table** of inputs and outputs;
- **by a graph**: the points $(x, f(x))$.`,
    ),
    read(
      "Function notation",
      m`In $f(x)$, the $x$ is a placeholder. Whatever appears in the brackets replaces **every** $x$ in the formula. With $f(x) = 2x^2 - 3x$:
$$f(4) = 2(16) - 12 = 20, \qquad f(-1) = 2 + 3 = 5, \qquad f(a + h) = 2(a+h)^2 - 3(a+h).$$

That last kind of expression matters a great deal in calculus. The **difference quotient**
$$\frac{f(a + h) - f(a)}{h}$$
measures how fast $f$ changes near $a$, and simplifying it is pure algebra: expand $f(a+h)$, subtract $f(a)$, and the $h$ in the denominator will cancel.

Remember that $f(x)$ is a *number*, the output, while $f$ is the *rule*. And $f(a + h)$ is not $f(a) + f(h)$, just as $\sqrt{9 + 16}$ is not $\sqrt9 + \sqrt{16}$.

A **piecewise** function uses different formulas on different parts of its domain:
$$f(x) = \begin{cases} 1 - x & x \le 1 \\ x^2 & x > 1 \end{cases}$$
To evaluate it, first decide which piece the input belongs to: $f(0) = 1$, but $f(3) = 9$.`,
    ),
    read(
      "Finding the domain",
      m`When a function is given by a formula with no domain stated, its domain is every real number for which the formula makes sense. In practice there are only a few things that can go wrong:
- **dividing by zero**: leave out the $x$ that make a denominator zero;
- **even roots of negatives**: whatever is under a square root (or 4th root…) must be $\ge 0$;
- **logarithms** (chapter 4): need positive inputs.

$$f(x) = \frac{1}{x^2 - x} \quad\text{has domain}\quad \{x : x \ne 0, 1\}; \qquad g(x) = \sqrt{9 - x^2} \quad\text{has domain}\quad [-3, 3].$$

When both problems appear, both conditions apply: $h(x) = \dfrac{\sqrt{x}}{x - 4}$ needs $x \ge 0$ **and** $x \ne 4$, so its domain is $[0, 4) \cup (4, \infty)$.

In a real-world model the situation may restrict the domain further: a radius can't be negative, even if the formula would accept it.`,
    ),
    example(
      "A difference quotient",
      m`For $f(x) = x^2 - 3x$, simplify $\dfrac{f(a + h) - f(a)}{h}$.`,
      m`$f(a + h) = (a + h)^2 - 3(a + h) = a^2 + 2ah + h^2 - 3a - 3h$.`,
      m`Subtract $f(a) = a^2 - 3a$: $f(a+h) - f(a) = 2ah + h^2 - 3h$.`,
      m`Divide by $h$: $\dfrac{h(2a + h - 3)}{h} = 2a + h - 3$.`,
    ),
    practice(
      num(m`If $f(x) = 2x^2 - 3x$, what is $f(-2)$?`, 14, m`$8 + 6 = 14$.`),
      num(
        m`$f(x) = \begin{cases} 1 - x & x \le 1 \\ x^2 & x > 1\end{cases}$. What is $f(1) + f(2)$?`,
        4,
        m`$f(1)$ uses the first piece: $0$. $f(2) = 4$.`,
      ),
      choose(
        m`What is the domain of $h(x) = \dfrac{1}{x - 5}$?`,
        [m`All real numbers`, m`$x \ne 5$`, m`$x > 5$`, m`$x \ge 0$`],
        1,
        m`Only $x = 5$ makes the bottom zero.`,
      ),
      choose(
        m`What is the domain of $g(x) = \sqrt{x + 2}$?`,
        [
          m`$[-2, \infty)$`,
          m`$(-2, \infty)$`,
          m`$[2, \infty)$`,
          m`All real numbers`,
        ],
        0,
        m`$x + 2 \ge 0$, so $x \ge -2$, and $-2$ itself is fine.`,
      ),
    ),
    quiz(
      num(
        m`If $g(t) = \dfrac{t + 1}{t - 1}$, what is $g(3)$?`,
        2,
        m`$\tfrac42 = 2$.`,
      ),
      expr(
        m`For $f(x) = 3x + 2$, simplify $\dfrac{f(a + h) - f(a)}{h}$. (Use $a$ and $h$.)`,
        "3",
        m`$f(a+h) - f(a) = 3h$, so the quotient is $3$.`,
        { vars: ["a", "h"], domain: [1, 3] },
      ),
      choose(
        m`Which set of points could **not** be part of a function's graph?`,
        [
          m`$(1, 2)$ and $(2, 2)$`,
          m`$(1, 2)$ and $(1, 3)$`,
          m`$(0, 0)$ and $(5, 0)$`,
          m`$(2, 1)$ and $(3, 4)$`,
        ],
        1,
        m`The input 1 would have two outputs.`,
      ),
      choose(
        m`The domain of $f(x) = \dfrac{\sqrt{x}}{x - 4}$ is…`,
        [
          m`$[0, \infty)$`,
          m`$[0, 4) \cup (4, \infty)$`,
          m`$x \ne 4$`,
          m`$(0, 4)$`,
        ],
        1,
        m`Need $x \ge 0$ and $x \ne 4$.`,
      ),
    ),
  ),

  lesson(
    "graphs-of-functions",
    "Graphs and rates of change",
    "Read values, domain and range, increase and decrease, and extremes from a graph, and find average rates of change.",
    read(
      "The graph is the function",
      m`The **graph** of $f$ is the set of points $(x, f(x))$: above each input $x$, at height $f(x)$. Everything about the function is visible in it:
- the value $f(a)$ is the height of the graph above $x = a$;
- the **domain** is the shadow the graph casts on the $x$-axis, and the **range** is its shadow on the $y$-axis;
- the **zeros** (solutions of $f(x) = 0$) are where it crosses the $x$-axis.

A curve in the plane is the graph of a function exactly when it passes the **vertical line test**: no vertical line hits it more than once. (Two hits would mean one input with two outputs.) A circle fails, which is why a circle is described by an *equation* but not by a single function of $x$.

It helps to know the shapes of a few basic functions by heart: lines $mx + b$; the parabola $x^2$; the cubic $x^3$; the root $\sqrt x$, starting at the origin and bending over; the reciprocal $1/x$, with two branches; and the V of $|x|$.`,
    ),
    read(
      "Increasing, decreasing, and extremes",
      m`Reading a graph left to right:
- $f$ is **increasing** on an interval if its graph rises there: $f(x_1) < f(x_2)$ whenever $x_1 < x_2$;
- **decreasing** if it falls.

The places where it switches are the interesting ones. $f(a)$ is a **local maximum** if it's the highest value *near* $a$ (a hilltop), and a **local minimum** if it's the lowest near $a$ (a valley floor). The very highest value anywhere is the *absolute* maximum, if there is one.

Increasing and decreasing are stated on intervals of $x$, never $y$: "$f$ increases on $(-1, 2)$" describes inputs. Finding exact maxima and minima in general is a calculus job; for now, read them from graphs, or for parabolas, from the vertex (chapter 3).`,
    ),
    read(
      "Average rate of change",
      m`If you drive 150 km in 2 hours, your **average speed** is 75 km/h, even if you sped up and slowed down along the way. That idea works for any function:
$$\text{average rate of change of } f \text{ from } a \text{ to } b = \frac{f(b) - f(a)}{b - a}.$$

On the graph, it's the **slope of the secant line** joining $(a, f(a))$ and $(b, f(b))$.

- For a **linear** function the average rate of change is the same on every interval: it's the slope.
- For anything else it depends on the interval. For $f(x) = x^2$: from 1 to 3 it's $\tfrac{9 - 1}{2} = 4$, but from 3 to 5 it's $\tfrac{25 - 9}{2} = 8$. The graph is getting steeper.

Shrinking the interval down to a single point is exactly how calculus defines the **instantaneous** rate of change, the derivative. The difference quotient from the last lesson is the average rate of change from $a$ to $a + h$.`,
    ),
    graph(
      "Secant lines",
      m`The curve is $y = x^2$, and the grey line is the secant from $x = 1$ to $x = 1 + h$. Its slope is the average rate of change, $\dfrac{(1 + h)^2 - 1}{h} = 2 + h$.`,
      {
        fns: [
          { expr: "x^2" },
          { expr: "1 + (2 + h)*(x - 1)", color: "#b9b5ab" },
        ],
        params: [{ name: "h", value: 2, min: 0.05, max: 3 }],
        x: [-2, 5],
        y: [-1, 12],
        points: [{ x: 1, y: 1 }],
      },
      m`Shrink $h$ towards 0. The secant settles onto the tangent line, with slope 2: the instantaneous rate of change at $x = 1$.`,
    ),
    example(
      "Rate of change from a formula",
      m`A ball's height after $t$ seconds is $h(t) = 20t - 5t^2$ metres. Find its average velocity from $t = 1$ to $t = 3$.`,
      m`$h(1) = 15$ and $h(3) = 60 - 45 = 15$.`,
      m`Average rate of change: $\dfrac{15 - 15}{3 - 1} = 0$ m/s.`,
      m`It went up and came back to the same height, so on average it went nowhere, even though it was moving the whole time.`,
    ),
    practice(
      num(
        m`What is the average rate of change of $f(x) = x^2$ from $x = 1$ to $x = 3$?`,
        4,
        m`$\dfrac{9 - 1}{3 - 1} = 4$.`,
      ),
      num(
        m`What is the average rate of change of $g(x) = \sqrt x$ from $x = 4$ to $x = 9$?`,
        0.2,
        m`$\dfrac{3 - 2}{9 - 4} = \dfrac15$.`,
      ),
      choose(
        m`$f(x) = x^2 - 4x$ is decreasing on…`,
        [m`$(-\infty, 2)$`, m`$(2, \infty)$`, m`$(-\infty, 0)$`, m`$(0, 4)$`],
        0,
        m`Its graph is a U with its lowest point at $x = 2$, so it falls until $x = 2$.`,
      ),
    ),
    quiz(
      choose(
        m`Which curve fails the vertical line test?`,
        [m`$y = x^3$`, m`$x^2 + y^2 = 1$`, m`$y = |x|$`, m`$y = \sqrt{x}$`],
        1,
        m`A vertical line through the inside of the circle meets it twice.`,
      ),
      num(
        m`What is the range of $f(x) = x^2 + 3$? Give its smallest value.`,
        3,
        m`$x^2 \ge 0$, so $f(x) \ge 3$: the range is $[3, \infty)$.`,
      ),
      num(
        m`Average rate of change of $f(x) = 5 - 2x$ from $x = -10$ to $x = 10$?`,
        -2,
        m`A line: the slope, $-2$, on any interval.`,
      ),
      num(
        m`Average rate of change of $f(x) = x^3$ from $x = 0$ to $x = 2$?`,
        4,
        m`$\dfrac{8 - 0}{2} = 4$.`,
      ),
    ),
  ),

  lesson(
    "transformations",
    "Transformations of graphs",
    "Shift, stretch and reflect graphs, and tell even and odd functions apart.",
    read(
      "Shifting",
      m`Once you know the shape of $y = f(x)$, you know the shapes of a whole family of related graphs. Adding a constant **outside** the function moves the graph **vertically**:
- $y = f(x) + c$ is the graph shifted **up** $c$ units;
- $y = f(x) - c$ is shifted **down** $c$.

Changing the input moves it **horizontally**, and here the direction feels backwards:
- $y = f(x - c)$ is shifted **right** $c$ units;
- $y = f(x + c)$ is shifted **left** $c$.

Why right for a minus? In $y = f(x - 3)$, the output that $f$ used to give at $x = 0$ now appears when $x - 3 = 0$, that is at $x = 3$. Everything happens 3 units later.

So $y = (x - 2)^2 + 1$ is the parabola $y = x^2$ moved 2 right and 1 up, with its vertex at $(2, 1)$.`,
    ),
    read(
      "Stretching and reflecting",
      m`Multiplying **outside** stretches vertically: $y = a\,f(x)$ multiplies every height by $a$. If $a > 1$ the graph stretches away from the $x$-axis; if $0 < a < 1$ it shrinks towards it.

Multiplying **inside** does the opposite of what you'd guess, horizontally: $y = f(bx)$ **shrinks** the graph towards the $y$-axis by a factor $b$ when $b > 1$ (things happen $b$ times sooner) and stretches it when $0 < b < 1$.

A minus sign reflects:
- $y = -f(x)$ reflects in the **$x$-axis** (heights change sign);
- $y = f(-x)$ reflects in the **$y$-axis** (left and right swap).

When several transformations are combined, the safest order is: horizontal shift, then stretches and reflections, then vertical shift. Or simply plot a couple of key points: the vertex of $y = -2(x + 1)^2 + 3$ is at $(-1, 3)$, and the parabola opens downward and is narrower than $x^2$.`,
    ),
    read(
      "Even and odd functions",
      m`Some functions are their own mirror images.
- $f$ is **even** if $f(-x) = f(x)$ for every $x$ in its domain. Its graph is symmetric about the **$y$-axis**. Examples: $x^2$, $x^4 - 3x^2$, $|x|$, $\cos x$.
- $f$ is **odd** if $f(-x) = -f(x)$. Its graph is symmetric about the **origin**: rotating it half a turn leaves it unchanged. Examples: $x$, $x^3$, $1/x$, $\sin x$.

To test, substitute $-x$ and simplify. $f(x) = x^3 + x$ gives $f(-x) = -x^3 - x = -f(x)$: odd. $g(x) = x^2 + x$ gives $x^2 - x$, which is neither $g(x)$ nor $-g(x)$: most functions are **neither**.

The names come from powers: a polynomial with only even powers is even, and one with only odd powers is odd.`,
    ),
    graph(
      "Move the parabola",
      m`$y = a(x - h)^2 + k$: a stretch by $a$, a shift of $h$ right and $k$ up. The grey curve is $y = x^2$.`,
      {
        fns: [{ expr: "a*(x - h)^2 + k" }, { expr: "x^2", color: "#b9b5ab" }],
        params: [
          { name: "a", value: 1, min: -3, max: 3 },
          { name: "h", value: 2, min: -4, max: 4 },
          { name: "k", value: -1, min: -4, max: 4 },
        ],
        x: [-6, 6],
        y: [-6, 8],
      },
      m`Make $a$ negative to flip it, and make $|a| < 1$ to widen it. Notice that $h = 2$ moves it **right**, even though the formula says $x - 2$.`,
    ),
    example(
      "Describe the transformations",
      m`How is $y = 3 - \sqrt{x + 4}$ obtained from $y = \sqrt x$?`,
      m`Rewrite as $y = -\sqrt{x + 4} + 3$.`,
      m`$x + 4$: shift **left** 4. The minus in front: reflect in the $x$-axis. $+3$: shift **up** 3.`,
      m`The graph starts at $(-4, 3)$ and heads down and to the right.`,
    ),
    practice(
      choose(
        m`The graph of $y = (x + 3)^2$ is the graph of $y = x^2$ shifted…`,
        [m`3 right`, m`3 left`, m`3 up`, m`3 down`],
        1,
        m`$x + 3 = x - (-3)$: left 3.`,
      ),
      expr(
        m`Write $y = |x|$ shifted 2 right and 5 down.`,
        "abs(x - 2) - 5",
        m`$y = |x - 2| - 5$.`,
      ),
      choose(
        m`$f(x) = x^4 - 2x^2 + 1$ is…`,
        [m`even`, m`odd`, m`neither`],
        0,
        m`Only even powers: $f(-x) = f(x)$.`,
      ),
    ),
    quiz(
      choose(
        m`$y = -f(x)$ is $y = f(x)$ reflected in…`,
        [m`the $x$-axis`, m`the $y$-axis`, m`the origin`, m`the line $y = x$`],
        0,
        m`Every height changes sign.`,
      ),
      num(
        m`Where is the vertex of $y = -2(x + 1)^2 + 3$? Give its $x$-coordinate.`,
        -1,
        m`Shifted left 1 and up 3: vertex $(-1, 3)$.`,
      ),
      choose(
        m`Compared with $y = \sqrt x$, the graph of $y = \sqrt{4x}$ is…`,
        [
          m`shrunk horizontally by a factor 4`,
          m`stretched horizontally by 4`,
          m`shifted left 4`,
          m`stretched vertically by 4`,
        ],
        0,
        m`Inside multiplication by 4 squeezes towards the $y$-axis. (It also equals $2\sqrt x$, a vertical stretch by 2: two descriptions of one graph.)`,
      ),
      choose(
        m`$g(x) = x^3 - x + 1$ is…`,
        [m`even`, m`odd`, m`neither`],
        2,
        m`$g(-x) = -x^3 + x + 1$, which is neither $g(x)$ nor $-g(x)$ (the $+1$ spoils oddness).`,
      ),
    ),
  ),

  lesson(
    "composition-inverses",
    "Combining functions and inverses",
    "Add, multiply and compose functions, and find and graph inverse functions.",
    read(
      "Arithmetic and composition",
      m`Two functions can be combined with ordinary arithmetic, value by value: $(f + g)(x) = f(x) + g(x)$, and likewise $f - g$, $fg$ and $f/g$. The domain is wherever **both** are defined (and, for $f/g$, where $g(x) \ne 0$).

A more powerful way to combine is **composition**: feed the output of one into the other.
$$(f \circ g)(x) = f(g(x)).$$
Read it from the inside out: first $g$, then $f$. With $f(x) = \sqrt x$ and $g(x) = x - 4$: $(f \circ g)(x) = \sqrt{x - 4}$, while $(g \circ f)(x) = \sqrt x - 4$. **Order matters**; composition is not multiplication.

It's just as useful to see a complicated function as a composition of simple ones, and calculus relies on this constantly (the chain rule). $H(x) = (3x + 1)^5$ is $f(g(x))$ with $g(x) = 3x + 1$ inside and $f(x) = x^5$ outside.`,
    ),
    read(
      "One-to-one functions",
      m`An **inverse** should undo $f$: if $f$ sends 2 to 7, the inverse sends 7 back to 2. That only works if no two inputs share an output, or the inverse wouldn't know where to go.

A function is **one-to-one** if different inputs always give different outputs: $f(x_1) \ne f(x_2)$ whenever $x_1 \ne x_2$. On a graph that's the **horizontal line test**: no horizontal line meets the graph more than once.

$f(x) = x^3$ is one-to-one; $f(x) = x^2$ is not, since $f(-2) = f(2)$. But if we **restrict** $x^2$ to $x \ge 0$, it becomes one-to-one, and its inverse is $\sqrt x$. That's exactly why square roots are defined to be non-negative.`,
    ),
    read(
      "Finding and graphing inverses",
      m`For a one-to-one $f$ with domain $A$ and range $B$, the **inverse** $f^{-1}$ has domain $B$ and range $A$, and
$$f^{-1}(y) = x \iff f(x) = y.$$
So $f^{-1}(f(x)) = x$ and $f(f^{-1}(x)) = x$: each undoes the other. (Careful: $f^{-1}(x)$ does **not** mean $\dfrac{1}{f(x)}$.)

To find a formula:
1. Write $y = f(x)$.
2. Solve for $x$ in terms of $y$.
3. Swap the names: write $x$ for $y$ and $y$ for $x$. The result is $y = f^{-1}(x)$.

Since the inverse swaps every point $(a, b)$ of the graph to $(b, a)$, the graph of $f^{-1}$ is the graph of $f$ **reflected in the line $y = x$**.`,
    ),
    graph(
      "A function and its inverse",
      m`$f(x) = \tfrac12 x + k$ (teal) and its inverse $f^{-1}(x) = 2(x - k)$ (purple) are mirror images in the line $y = x$ (grey).`,
      {
        fns: [
          { expr: "x/2 + k" },
          { expr: "2*(x - k)", color: "#8a6fc0" },
          { expr: "x", color: "#b9b5ab" },
        ],
        params: [{ name: "k", value: 1, min: -3, max: 3 }],
        x: [-6, 6],
        y: [-4, 4],
      },
    ),
    example(
      "Find an inverse",
      m`Find the inverse of $f(x) = \dfrac{3x - 1}{2}$.`,
      m`Write $y = \dfrac{3x - 1}{2}$ and solve for $x$: $2y = 3x - 1$, so $x = \dfrac{2y + 1}{3}$.`,
      m`Swap names: $f^{-1}(x) = \dfrac{2x + 1}{3}$.`,
      m`Check: $f(1) = 1$ and $f^{-1}(1) = 1$; $f(3) = 4$ and $f^{-1}(4) = 3$. ✓`,
    ),
    practice(
      expr(
        m`With $f(x) = x^2$ and $g(x) = x - 1$, write $f(g(x))$.`,
        "(x-1)^2",
        m`$f(x - 1) = (x - 1)^2$.`,
      ),
      num(
        m`With $f(x) = 2x + 1$ and $g(x) = x^2$, what is $g(f(2))$?`,
        25,
        m`$f(2) = 5$, and $g(5) = 25$.`,
      ),
      expr(
        m`Find the inverse of $f(x) = 4x + 8$.`,
        "(x-8)/4",
        m`$x = \dfrac{y - 8}{4}$, then swap names.`,
      ),
    ),
    quiz(
      choose(
        m`$H(x) = \sqrt{x^2 + 1}$ is $f(g(x))$ with…`,
        [
          m`$f(x) = \sqrt x$, $g(x) = x^2 + 1$`,
          m`$f(x) = x^2 + 1$, $g(x) = \sqrt x$`,
          m`$f(x) = x^2$, $g(x) = \sqrt{x + 1}$`,
          m`$f(x) = \sqrt x + 1$, $g(x) = x^2$`,
        ],
        0,
        m`Inside: $x^2 + 1$; outside: the square root.`,
      ),
      choose(
        m`Which function is one-to-one?`,
        [
          m`$f(x) = x^2$`,
          m`$f(x) = |x|$`,
          m`$f(x) = x^3 + 1$`,
          m`$f(x) = x^4$`,
        ],
        2,
        m`$x^3 + 1$ is always increasing, so it passes the horizontal line test.`,
      ),
      expr(
        m`Find the inverse of $f(x) = x^3 - 2$.`,
        "cbrt(x + 2)",
        m`$x = \sqrt[3]{y + 2}$, so $f^{-1}(x) = \sqrt[3]{x + 2}$.`,
        { domain: [-1, 6] },
      ),
      num(
        m`If $f(5) = 12$, what is $f^{-1}(12)$?`,
        5,
        m`The inverse sends 12 back to 5.`,
      ),
    ),
  ),

  chapterTest(
    "test-functions",
    "Chapter 2 test",
    m`Ten questions on chapter 2: function notation and domains, reading graphs and average rates of change, transformations, symmetry, composition and inverses.

No hints and no AI help. Answer everything, check it all at once, and score 70% to pass. You can try again as often as you like.`,
    num(m`If $f(x) = 3x^2 - x$, what is $f(-1)$?`, 4, m`$3 + 1 = 4$.`),
    choose(
      m`The domain of $f(x) = \dfrac{1}{\sqrt{x - 3}}$ is…`,
      [m`$[3, \infty)$`, m`$(3, \infty)$`, m`$x \ne 3$`, m`All real numbers`],
      1,
      m`The root needs $x \ge 3$ and the denominator can't be 0, so $x > 3$.`,
    ),
    expr(
      m`For $f(x) = x^2$, simplify $\dfrac{f(a + h) - f(a)}{h}$.`,
      "2a + h",
      m`$\dfrac{2ah + h^2}{h} = 2a + h$.`,
      { vars: ["a", "h"], domain: [1, 3] },
    ),
    num(
      m`Average rate of change of $f(x) = x^2 - x$ from $x = 2$ to $x = 5$?`,
      6,
      m`$\dfrac{20 - 2}{3} = 6$.`,
    ),
    choose(
      m`$y = f(x - 4) + 1$ is $y = f(x)$ shifted…`,
      [m`4 left, 1 up`, m`4 right, 1 up`, m`4 right, 1 down`, m`1 right, 4 up`],
      1,
      m`$x - 4$: right 4; $+1$: up 1.`,
    ),
    expr(
      m`Write the parabola $y = x^2$ reflected in the $x$-axis, then shifted 3 up.`,
      "3 - x^2",
      m`$y = -x^2 + 3$.`,
    ),
    choose(
      m`$f(x) = x^5 - 3x$ is…`,
      [m`even`, m`odd`, m`neither`],
      1,
      m`Only odd powers: $f(-x) = -f(x)$.`,
    ),
    num(
      m`With $f(x) = x + 2$ and $g(x) = 3x$, what is $(f \circ g)(4) - (g \circ f)(4)$?`,
      -4,
      m`$f(g(4)) = 14$ and $g(f(4)) = 18$.`,
    ),
    expr(
      m`Find the inverse of $f(x) = \dfrac{x + 1}{3}$.`,
      "3x - 1",
      m`$y = 3x - 1$ after solving and swapping.`,
    ),
    choose(
      m`The graph of $f^{-1}$ is the graph of $f$ reflected in…`,
      [m`the $x$-axis`, m`the $y$-axis`, m`the line $y = x$`, m`the origin`],
      2,
      m`Inverses swap $x$ and $y$.`,
    ),
  ),
);
